(() => {
  const { OG } = globalThis;
  let state, stroke, overlay, hideTimer;
  let blockMenu = false;

  function hide() {
    clearTimeout(hideTimer);
    overlay?.host.remove();
    overlay = null;
  }

  function cancel() {
    stroke?.controller.abort();
    stroke = null;
    hide();
  }

  function feedback() {
    if (overlay) return overlay;
    const host = document.createElement("div");
    host.style.cssText = `
      all: initial !important; position: fixed !important; inset: 0 !important;
      display: block !important; pointer-events: none !important;
      z-index: 2147483647 !important; contain: strict !important;
    `;
    const root = host.attachShadow({ mode: "closed" });
    const hint = document.createElement("div");
    hint.style.cssText = `
      display: none; position: absolute; bottom: 14%; left: 50%; transform: translateX(-50%);
      width: max-content; max-width: 80%; box-sizing: border-box; overflow-wrap: anywhere;
      color: white; background: rgba(7,48,43,.96); border: 1px solid #008776;
      border-radius: 14px; padding: 12px 20px; text-align: center;
      font: 600 16px/1.5 system-ui, sans-serif; box-shadow: 0 6px 28px #061b1642;
    `;
    root.append(hint);
    document.documentElement.append(host);
    overlay = { host, root, hint };
    return overlay;
  }

  function say(message, duration) {
    const { hint } = feedback();
    hint.textContent = message;
    hint.style.display = "block";
    clearTimeout(hideTimer);
    if (duration) hideTimer = setTimeout(hide, duration);
  }

  function appendPoint(line, x, y) {
    const point = line.ownerSVGElement.createSVGPoint();
    point.x = x;
    point.y = y;
    line.points.appendItem(point);
  }

  function draw(x, y) {
    const view = feedback();
    if (!view.line) {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.style.cssText = "position: absolute; inset: 0; width: 100%; height: 100%";
      const line = document.createElementNS(ns, "polyline");
      line.style.cssText = "fill: none; stroke: #008776; stroke-width: 5; stroke-linejoin: round; stroke-linecap: round";
      svg.append(line);
      appendPoint(line, stroke.x, stroke.y);
      view.root.prepend(svg);
      view.line = line;
    }
    const points = view.line.points;
    const last = points.getItem(points.numberOfItems - 1);
    if (Math.abs(last.x - x) + Math.abs(last.y - y) >= 2) {
      appendPoint(view.line, x, y);
    }
  }

  function advance(event) {
    const { pen } = stroke;
    const before = pen.pattern;
    const pattern = pen.move(event.clientX, event.clientY);
    if (!pattern) return;
    blockMenu = true;
    if (state.trail) draw(event.clientX, event.clientY);
    const gesture = pen.overflow ? null : state.gestures.find(g => g.enabled && g.pattern === pattern);
    if (state.hints && before !== pattern) {
      const label = gesture ? OG.label(gesture) : "등록되지 않은 제스처";
      say(pen.overflow ? "방향은 최대 8개까지 인식합니다" : OG.arrows(pattern) + "　" + label);
    }
    return gesture;
  }

  function scroll(action, path) {
    const element = path.find(node => node instanceof Element &&
      node.scrollHeight > node.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY))
      || document.scrollingElement;
    const top = {
      scrollTop: 0,
      scrollBottom: element.scrollHeight,
      pageUp: element.scrollTop - element.clientHeight,
      pageDown: element.scrollTop + element.clientHeight,
    }[action];
    const instant = action === "scrollTop" || action === "scrollBottom" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ top, behavior: instant ? "instant" : "smooth" });
  }

  async function copyUrl() {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(location.href);
    // 클립보드 API를 제공하지 않는 HTTP 문서에서만 복사 이벤트를 사용한다.
    const write = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      event.clipboardData.setData("text/plain", location.href);
    };
    window.addEventListener("copy", write, true);
    try {
      if (!document.execCommand("copy")) throw new Error();
    } finally {
      window.removeEventListener("copy", write, true);
    }
  }

  async function execute({ action, pattern }, path) {
    try {
      if (["scrollTop", "scrollBottom", "pageUp", "pageDown"].includes(action)) {
        scroll(action, path);
      } else if (action === "copyUrl") {
        await copyUrl();
        if (state.hints && !stroke) say("페이지 주소를 복사했습니다", 1000);
      } else {
        const response = await chrome.runtime.sendMessage({ type: "perform", pattern });
        if (!response?.ok && !stroke) say(response?.error || "동작을 실행할 수 없습니다", 2000);
      }
    } catch {
      if (!stroke) say(action === "copyUrl" ? "페이지 주소를 복사하지 못했습니다" : "동작 실행에 실패했습니다. 페이지를 새로고침해 주세요.", 2000);
    }
  }

  function press(event) {
    if (event.button !== 2) {
      if (stroke) cancel();
      return;
    }
    blockMenu = false;
    cancel();
    if (event.buttons !== 2 || event.shiftKey || !state?.enabled ||
        !chrome.runtime.id || !state.gestures.some(g => g.enabled)) return;
    const { clientX: x, clientY: y } = event;
    const pen = OG.createRecognizer(state.threshold);
    pen.start(x, y);
    // 오른쪽 버튼을 누른 동안에만 그리기와 취소 이벤트를 관찰한다.
    const controller = new AbortController();
    stroke = { path: event.composedPath(), pen, x, y, controller };
    listen("mousemove", move, controller.signal);
    listen("mouseup", release, controller.signal);
    listen("keydown", e => {
      if (e.key === "Escape" || e.key === "Shift") cancel();
    }, controller.signal);
    listen("blur", e => { if (e.target === window) cancel(); }, controller.signal);
    listen("mouseout", e => { if (!e.relatedTarget) cancel(); }, controller.signal);
  }

  function move(event) {
    if (event.shiftKey || event.buttons !== 2) return cancel();
    advance(event);
  }

  function release(event) {
    if (event.button !== 2 || event.buttons !== 0 || event.shiftKey) return cancel();
    const { path } = stroke;
    const gesture = advance(event);
    cancel();
    if (gesture) execute(gesture, path);
  }

  function listen(type, handler, signal) {
    window.addEventListener(type, event => {
      if (event.isTrusted) handler(event);
    }, { capture: true, signal });
  }

  listen("mousedown", press);
  listen("contextmenu", event => {
    if (!blockMenu || event.button !== 2 || event.shiftKey) return;
    blockMenu = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  });
  OG.watchState(next => { state = next; cancel(); });
  OG.readState().then(initial => { state ??= initial; });
})();
