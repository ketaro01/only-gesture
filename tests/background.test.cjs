const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const worker = new vm.Script(fs.readFileSync(require.resolve("../extension/background.js"), "utf8"));
const tab = { id: 41, windowId: 7, active: true, index: 0, pinned: false, incognito: false };
const sender = { id: "og", tab, url: "https://example.org" };

// 실제로 메시지를 수신하는 리스너에서 시작하고 Chrome API 호출만 기록한다.
function setup(action, options = {}) {
  const gesture = { pattern: "L", action, enabled: true, ...options };
  const state = { enabled: true, gestures: [gesture] };
  const calls = [];
  let listener;
  let click;
  const results = {
    "tabs.query": [{ id: 93, index: 2 }, tab, { id: 25, index: 1 }],
    "tabs.getZoom": 1,
    "windows.get": { state: "maximized" },
    "sessions.getRecentlyClosed": [{ window: { sessionId: "w" } }, { tab: { sessionId: "t" } }]
  };
  const record = (method) => async (...args) => {
    calls.push([method, ...structuredClone(args)]);
    return results[method];
  };
  const chrome = {
    action: { onClicked: { addListener(fn) { click = fn; } } },
    runtime: {
      id: "og",
      onMessage: { addListener(fn) { listener = fn; } },
      openOptionsPage: record("runtime.openOptionsPage")
    }
  };
  for (const api of ["tabs", "windows", "sessions"]) {
    chrome[api] = new Proxy({}, { get: (_, method) => record(api + "." + method) });
  }
  worker.runInNewContext({ chrome, URL, OG: { readState: async () => state }, importScripts() {} });

  const send = (changes = {}, source = sender) => new Promise((resolve) => {
    const message = { type: "perform", pattern: gesture.pattern, ...changes };
    assert.equal(listener(message, source, resolve), true);
  });
  return { send, click, calls, state, results };
}

test("제스처가 꺼져 있어도 툴바 아이콘은 설정 화면을 바로 연다", async () => {
  const { click, calls, state } = setup("back");
  state.enabled = false;
  await click();
  assert.deepEqual(calls, [["runtime.openOptionsPage"]]);
});

test("저장한 제스처와 발신 탭 기준으로만 실행한다", async () => {
  const { send, calls, state } = setup("back");
  for (const source of [{}, { ...sender, id: "other" }, { ...sender, tab: { ...tab, active: false } }]) {
    assert.equal((await send({}, source)).ok, false);
  }
  assert.equal((await send({ pattern: "LU" })).ok, false);
  assert.equal((await send({ trigger: "link" })).ok, false);
  state.enabled = false;
  assert.equal((await send()).ok, false);
  state.enabled = true;
  state.gestures[0].enabled = false;
  assert.equal((await send()).ok, false);
  state.gestures[0].enabled = true;
  assert.equal((await send({ action: "closeTab", tabId: 100 })).ok, false);
  assert.equal((await send()).ok, true);
  assert.deepEqual(calls, [["tabs.goBack", 41]]);
});

test("현재 창 안에서 탭을 순환하며 탭 순서를 지킨다", async () => {
  for (const [action, id] of [["prevTab", 93], ["nextTab", 25]]) {
    const { send, calls } = setup(action);
    assert.equal((await send()).ok, true);
    assert.deepEqual(calls, [["tabs.query", { windowId: 7 }], ["tabs.update", id, { active: true }]]);
  }
});

test("최근 닫은 창을 건너뛰고 개별 탭만 복구한다", async () => {
  const { send, calls, results } = setup("reopenTab");
  assert.equal((await send()).ok, true);
  assert.deepEqual(calls.at(-1), ["sessions.restore", "t"]);
  results["sessions.getRecentlyClosed"] = [];
  assert.match((await send()).error, /탭이 없습니다/);
});

test("현재 탭과 창 상태에 맞춰 동작을 적용한다", async () => {
  const cases = [
    ["hardReload", "tabs.reload", 41, { bypassCache: true }],
    ["pinTab", "tabs.update", 41, { pinned: true }],
    ["muteTab", "tabs.update", 41, { muted: true }],
    ["maximizeWindow", "windows.update", 7, { state: "normal" }],
    ["closeWindow", "windows.remove", 7],
    ["zoomIn", "tabs.setZoom", 41, 1.1],
    ["zoomOut", "tabs.setZoom", 41, 0.9],
    ["resetZoom", "tabs.setZoom", 41, 0],
    ["options", "runtime.openOptionsPage"]
  ];
  for (const [action, ...call] of cases) {
    const { send, calls } = setup(action);
    assert.equal((await send()).ok, true);
    assert.deepEqual(calls.at(-1), call);
  }
});

test("지정한 주소를 현재 탭, 오른쪽 새 탭 또는 배경 탭에서 연다", async () => {
  const url = "https://example.org/";
  for (const [action, active] of [["openUrl", true], ["openUrlBackground", false]]) {
    const { send, calls } = setup(action, { url });
    assert.equal((await send()).ok, true);
    assert.deepEqual(calls, [["tabs.create", { windowId: 7, index: 1, active, url }]]);
  }
  const { send, calls } = setup("openUrlHere", { url });
  assert.equal((await send()).ok, true);
  assert.deepEqual(calls, [["tabs.update", 41, { url }]]);
});

test("내부 페이지, 스크립트, 잘못된 주소는 열지 않는다", async () => {
  for (const action of ["openUrlHere", "openUrl", "openUrlBackground"]) {
    for (const url of ["chrome://settings", "javascript:alert(1)", "invalid", "https://user:pw@example.net"]) {
      const { send, calls } = setup(action, { url });
      assert.equal((await send()).ok, false);
      assert.deepEqual(calls, []);
    }
  }
});
