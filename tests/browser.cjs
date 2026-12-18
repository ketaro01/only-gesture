"use strict";

// node tests/browser.cjs — Playwright와 설치된 Chrome 필요. 사용자 프로필을 사용하지 않는다.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, errors } = require("playwright");

const origin = "https://only-gesture.test";
const fixture = `<!doctype html><meta charset="utf-8">
  <style>body { height: 3600px } a, span { position: fixed; top: 20px; left: 20px }
    a { width: 160px; padding: 16px; background: lavender }
    span { top: 110px; font: 20px sans-serif }</style>
  <a href="/link">드래그할 링크</a>
  <span>마우스 &amp; 검색</span>
  <script>
    window.menus = 0;
    document.addEventListener("contextmenu", event => {
      if (!event.defaultPrevented) window.menus++;
      event.preventDefault();
    });
    window.wheels = [];
    document.addEventListener("wheel", event => {
      if (!event.defaultPrevented) window.wheels.push(Math.sign(event.deltaY));
    }, { passive: true });
    window.drops = [];
    document.addEventListener("dragover", event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    });
    document.addEventListener("drop", event => {
      if (!event.defaultPrevented) {
        const url = event.dataTransfer.getData("text/uri-list").trim();
        window.drops.push(url || event.dataTransfer.getData("text/plain"));
      }
      event.preventDefault();
    });
  </script>`;

async function draw(page, pattern, cancel = false) {
  let x = 450, y = 300;
  const vectors = { U: [0, -120], D: [0, 120], L: [-120, 0], R: [120, 0] };
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  for (const direction of pattern) {
    const [dx, dy] = vectors[direction];
    x += dx;
    y += dy;
    await page.mouse.move(x, y, { steps: 8 });
  }
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up({ button: "right" });
}

async function nextFrame(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function dragRight(page, source) {
  const box = await source.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(420, y, { steps: 15 });
  await page.mouse.up();
}

async function exercise(context) {
  const browser = await context.browser().newBrowserCDPSession();
  const { id } = await browser.send("Extensions.loadUnpacked", { path: path.resolve(__dirname, "../extension") });
  const belongsToExtension = worker => worker.url().startsWith(`chrome-extension://${id}/`);
  const worker = context.serviceWorkers().find(belongsToExtension)
    || await context.waitForEvent("serviceworker", belongsToExtension);
  const page = context.pages()[0];
  const serve = route => route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture });
  // 새 탭의 첫 요청은 페이지가 생성되기 전에 발생할 수 있어 컨텍스트에서도 가로챈다.
  await context.route(/^https?:\/\//, route =>
    new URL(route.request().url()).origin === origin ? serve(route) : route.abort());
  await page.route(origin + "/**", serve);
  await page.goto(origin);
  await nextFrame(page);

  await page.mouse.click(450, 300, { button: "right" });
  assert.equal(await page.evaluate(() => window.menus), 1, "일반 우클릭 메뉴");
  await draw(page, "D", true);
  await nextFrame(page);
  assert.equal(await page.evaluate(() => scrollY), 0, "Esc 취소");

  // 페이지가 부드러운 스크롤을 지정해도 버튼을 놓는 즉시 끝에 도달해야 한다.
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "smooth"; });
  const bottom = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
  assert.ok(bottom > 0);
  await draw(page, "RD");
  await nextFrame(page);
  assert.equal(await page.evaluate(() => scrollY), 0, "→↓는 기본 스크롤에서 제외");
  await draw(page, "D");
  assert.equal(await page.evaluate(() => scrollY), bottom, "↓ 즉시 맨 아래");
  await draw(page, "RU");
  await nextFrame(page);
  assert.equal(await page.evaluate(() => scrollY), bottom, "→↑는 기본 스크롤에서 제외");
  await draw(page, "U");
  assert.equal(await page.evaluate(() => scrollY), 0, "↑ 즉시 맨 위");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = ""; });
  console.log("통과  우클릭 메뉴, Esc 취소, ↑·↓ 즉시 이동, 중복 스크롤 제거");

  await page.evaluate(() => history.pushState({}, "", "/next"));
  await draw(page, "L");
  await page.waitForURL(origin + "/");
  await draw(page, "R");
  await page.waitForURL(origin + "/next");
  console.log("통과  뒤로, 앞으로");

  // Playwright의 mouse.wheel은 누른 버튼을 전달하지 않아 CDP로 함께 보낸다.
  const session = await context.newCDPSession(page);
  await page.mouse.move(450, 300);
  for (const [button, buttons, deltaY] of [["right", 2, -120], ["left", 1, 120]]) {
    await page.evaluate(() => scrollTo(0, 1800));
    await nextFrame(page);
    await page.mouse.down({ button });
    await session.send("Input.dispatchMouseEvent", {
      type: "mouseWheel", buttons, x: 450, y: 300, deltaX: 0, deltaY,
    });
    await page.waitForFunction(direction =>
      window.wheels.at(-1) === direction && Math.sign(scrollY - 1800) === direction, Math.sign(deltaY));
    await page.mouse.up({ button });
    assert(await page.evaluate(() => Math.abs(scrollY - 1800) < innerHeight), "휠이 페이지 끝으로 이동하지 않음");
  }
  console.log("통과  좌우 버튼을 누른 상태에서도 일반 휠 스크롤 유지");

  await page.evaluate(() => scrollTo(0, 0));
  await nextFrame(page);
  await dragRight(page, page.locator("a"));
  const text = page.locator("span");
  await text.evaluate(node => getSelection().selectAllChildren(node));
  await dragRight(page, text);
  await nextFrame(page);
  assert.deepEqual(await page.evaluate(() => window.drops), [origin + "/link", "마우스 & 검색"]);
  assert.equal(context.pages().length, 1, "드래그로 새 탭이 열리지 않음");
  console.log("통과  링크와 선택한 텍스트를 왼쪽 버튼으로 끌면 웹페이지에 그대로 전달");

  // 설정 화면과 동일한 저장소에 기록하고, 열린 페이지가 변경을 실시간 반영하는지 확인한다.
  const state = await worker.evaluate(() => globalThis.OG.readState());
  assert.equal(state.gestures.length, 14);
  assert.ok(state.gestures.every(g => g.url === ""), "설치 시 등록된 웹 주소 없음");
  await worker.evaluate(async () => {
    const old = OG.defaults();
    for (const [pattern, keep] of [["RU", "U"], ["RD", "D"], ["DUD", "DR"], ["URU", "DRU"], ["DRD", "URD"]]) {
      const primary = old.gestures.find(g => g.pattern === keep);
      old.gestures.push({ ...primary, id: "mouse-" + pattern, pattern });
    }
    await chrome.storage.local.set({ state: old });
  });
  assert.deepEqual(await worker.evaluate(() => OG.readState()), state, "저장된 중복 기본값만 제거");
  await nextFrame(page);
  await draw(page, "RD");
  await nextFrame(page);
  assert.equal(await page.evaluate(() => scrollY), 0, "열린 페이지의 설정 변경에도 적용");
  const gesture = { id: "test", pattern: "DL", action: "newTab", enabled: true, name: "", url: "" };
  assert(!state.gestures.some(g => g.pattern === "DL"), "DL은 테스트용 미등록 패턴");
  state.gestures.push(gesture);
  async function save() {
    await worker.evaluate(state => chrome.storage.local.set({ state }), state);
    await nextFrame(page);
  }

  await save();
  const [created] = await Promise.all([context.waitForEvent("page"), draw(page, "DL")]);
  await created.close();
  await page.bringToFront();

  Object.assign(gesture, { action: "openUrl", url: origin + "/custom" });
  await save();
  const [custom] = await Promise.all([context.waitForEvent("page"), draw(page, "DL")]);
  await custom.waitForURL(gesture.url);
  await custom.close();
  await page.bringToFront();

  gesture.enabled = false;
  await save();
  await Promise.all([
    assert.rejects(context.waitForEvent("page", { timeout: 600 }), errors.TimeoutError),
    draw(page, "DL"),
  ]);
  console.log("통과  새 탭 제스처 등록, 웹 주소 동작으로 수정, 비활성화");

  // 툴바 버튼으로 설정을 직접 열고 편집 테스트는 초기 상태에서 시작한다.
  await worker.evaluate(() => chrome.storage.local.remove("state"));
  const { targetInfos } = await browser.send("Target.getTargets", { filter: [{ type: "tab" }] });
  assert.equal(targetInfos.length, 1);
  const [options] = await Promise.all([
    context.waitForEvent("page"),
    browser.send("Extensions.triggerAction", { id, targetId: targetInfos[0].targetId }),
  ]);
  await options.waitForURL(`chrome-extension://${id}/options.html`);
  console.log("통과  툴바 버튼으로 설정 화면 바로 열기");
  await require("./options.cjs")(options);
}

async function main() {
  let context;
  try {
    // 빈 경로를 넘기면 Playwright가 테스트 전용 임시 프로필을 만들고 종료 시 정리한다.
    context = await chromium.launchPersistentContext("", {
      channel: "chrome", headless: true, viewport: { width: 900, height: 640 },
      ignoreDefaultArgs: ["--disable-extensions"], args: ["--enable-unsafe-extension-debugging"],
    });
    context.setDefaultTimeout(5000);
    await exercise(context);
  } finally {
    await context?.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
