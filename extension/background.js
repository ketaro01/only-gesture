"use strict";

importScripts("model.js");

class GestureError extends Error {}

function webUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new GestureError("올바른 웹 주소가 필요합니다.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new GestureError("로그인 정보가 없는 HTTP 또는 HTTPS 주소만 사용할 수 있습니다.");
  }
  return url.href;
}

async function switchTab(tab, offset) {
  const tabs = await chrome.tabs.query({ windowId: tab.windowId });
  tabs.sort((a, b) => a.index - b.index);
  const current = tabs.findIndex((item) => item.id === tab.id);
  if (current < 0) throw new GestureError("현재 탭을 찾을 수 없습니다.");
  const target = tabs[(current + offset + tabs.length) % tabs.length];
  return chrome.tabs.update(target.id, { active: true });
}

async function reopenTab(tab) {
  if (tab.incognito) throw new GestureError("시크릿 창에서는 닫은 탭을 복구할 수 없습니다.");
  const sessions = await chrome.sessions.getRecentlyClosed();
  const recent = sessions.find((session) => session.tab?.sessionId);
  if (!recent) throw new GestureError("다시 열 수 있는 탭이 없습니다.");
  return chrome.sessions.restore(recent.tab.sessionId);
}

async function changeZoom(tabId, increase) {
  const steps = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
  const current = await chrome.tabs.getZoom(tabId);
  const next = increase
    ? steps.find((step) => step > current + 0.001)
    : steps.reverse().find((step) => step < current - 0.001);
  if (next) return chrome.tabs.setZoom(tabId, next);
}

async function execute(tab, gesture) {
  const { id, windowId } = tab;
  const { action, url } = gesture;

  switch (action) {
    case "back": return chrome.tabs.goBack(id);
    case "forward": return chrome.tabs.goForward(id);
    case "reload": return chrome.tabs.reload(id);
    case "hardReload": return chrome.tabs.reload(id, { bypassCache: true });
    case "reloadAll": {
      const tabs = await chrome.tabs.query({ windowId });
      return Promise.all(tabs.map((item) => chrome.tabs.reload(item.id)));
    }
    case "closeTab": return chrome.tabs.remove(id);
    case "reopenTab": return reopenTab(tab);
    case "prevTab": return switchTab(tab, -1);
    case "nextTab": return switchTab(tab, 1);
    case "newTab": return chrome.tabs.create({ windowId, index: tab.index + 1 });
    case "duplicateTab": return chrome.tabs.duplicate(id);
    case "pinTab": return chrome.tabs.update(id, { pinned: !tab.pinned });
    case "muteTab": return chrome.tabs.update(id, { muted: !tab.mutedInfo?.muted });
    case "newWindow": return chrome.windows.create({ incognito: tab.incognito });
    case "closeWindow": return chrome.windows.remove(windowId);
    case "maximizeWindow": {
      const current = await chrome.windows.get(windowId);
      const state = current.state === "maximized" ? "normal" : "maximized";
      return chrome.windows.update(windowId, { state });
    }
    case "zoomIn": return changeZoom(id, true);
    case "zoomOut": return changeZoom(id, false);
    case "resetZoom": return chrome.tabs.setZoom(id, 0);
    case "options": return chrome.runtime.openOptionsPage();
    case "openUrlHere": return chrome.tabs.update(id, { url: webUrl(url) });
    case "openUrl":
    case "openUrlBackground":
      return chrome.tabs.create({ windowId, index: tab.index + 1, active: action === "openUrl", url: webUrl(url) });
    default: throw new GestureError("지원하지 않는 동작입니다.");
  }
}

async function perform(message, sender) {
  const tab = sender.tab;
  if (sender.id !== chrome.runtime.id || !Number.isInteger(tab?.id) || tab.id < 0 ||
      !Number.isInteger(tab.windowId) || tab.windowId < 0 || !tab.active) {
    throw new GestureError("활성 웹 페이지에서만 사용할 수 있습니다.");
  }

  // 구버전 입력이 같은 방향의 오른쪽 버튼 제스처로 실행되는 것을 방지한다.
  if (typeof message.pattern !== "string" || Object.keys(message).length !== 2) {
    throw new GestureError("페이지를 새로고침한 뒤 다시 시도하세요.");
  }
  const state = await globalThis.OG.readState();
  const gesture = state.gestures.find((item) => item.pattern === message.pattern);
  if (!state.enabled || !gesture?.enabled) throw new GestureError("활성화된 제스처가 없습니다.");
  await execute(tab, gesture);
}

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "perform") return;
  perform(message, sender).then(
    () => respond({ ok: true }),
    (error) => respond({
      ok: false,
      error: error instanceof GestureError ? error.message : "이 페이지에서 동작을 실행할 수 없습니다."
    })
  );
  return true;
});
