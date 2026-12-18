(() => {
  'use strict';
  const paths = {
    mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
    settings: '<path d="m10 2-.6 2.5-2.1 1.2L4.8 5 2.6 8.8l1.9 1.8v2.8l-1.9 1.8L4.8 19l2.5-.7 2.1 1.2L10 22h4l.6-2.5 2.1-1.2 2.5.7 2.2-3.8-1.9-1.8v-2.8l1.9-1.8L19.2 5l-2.5.7-2.1-1.2L14 2Z"/><circle cx="12" cy="12" r="3.5"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    test: '<path d="M8 3v2M3 8h2m.2-2.8L3.8 3.8m8.6 1.6 1.5-1.5M5.4 12.4l-1.5 1.5M8 8l5 13 2-5 5 5 1-1-5-5 5-2Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
    undo: '<path d="M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v1"/>',
    delete: '<path d="M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    upload: '<path d="M4 15v5h16v-5M12 3v12M6 9l6-6 6 6"/>',
    download: '<path d="M4 15v5h16v-5M12 3v12m-6-6 6 6 6-6"/>',
    eraser: '<path d="M7 20 2.8 15.8a2 2 0 0 1 0-2.8l10-10a2 2 0 0 1 2.8 0l5.4 5.4a2 2 0 0 1 0 2.8L12.2 20H7ZM7 9l8.2 8.2M12 20h10"/>',
    tab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18"/>',
    closeTab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 10 4 4m0-4-4 4"/>',
    reopenTab: '<path d="M4 8h11a6 6 0 1 1 0 12h-4M9 3 4 8l5 5"/>',
    scrollTop: '<path d="M5 4h14m-7 4v13m-6-7 6-6 6 6"/>',
    scrollBottom: '<path d="M5 20h14m-7-4V3M6 10l6 6 6-6"/>',
    reload: '<path d="M20 10a8 8 0 1 0-.7 6m.7-12v6h-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    zoom: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
    window: '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 4V3h14v14h-1"/>',
    prevTab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m13 9-3 3 3 3"/>',
    nextTab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m11 9 3 3-3 3"/>',
  };
  function actionIcon(action) {
    const map = {
      back: 'arrow', forward: 'arrow', hardReload: 'reload', reloadAll: 'reload',
      pageUp: 'scrollTop', pageDown: 'scrollBottom', copyUrl: 'copy', duplicateTab: 'copy',
      options: 'settings', newWindow: 'window', closeWindow: 'window', maximizeWindow: 'window',
      zoomIn: 'zoom', zoomOut: 'zoom', resetZoom: 'zoom',
    };
    const id = OG.needsUrl(action) ? 'globe' : map[action] ?? (paths[action] ? action : 'tab');
    return icon(id, 19);
  }
  function icon(id, size = 18) {
    return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[id]}</svg>`;
  }
  function decorate() {
    for (const node of document.querySelectorAll('[data-icon]')) {
      node.insertAdjacentHTML('afterbegin', icon(node.dataset.icon, node.dataset.size || 18));
    }
  }
  function keys(pattern) {
    return [...pattern].map(d => `<kbd class="key-${d}">${icon('arrow', 16)}</kbd>`).join('');
  }

  const steps = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
  function diagram(pattern) {
    if (!pattern) return '';
    let x = 0, y = 0, lastX = 0, lastY = 0;
    const raw = [[0, 0]];
    for (const d of pattern) {
      const [dx, dy] = steps[d];
      // 반대 방향으로 되짚는 선은 살짝 벌려서 두 획을 모두 보이게 한다.
      const back = dx === -lastX && dy === -lastY;
      x += dx + (back && dy ? 0.34 : 0);
      y += dy + (back && dx ? 0.34 : 0);
      raw.push([x, y]);
      lastX = dx;
      lastY = dy;
    }
    const xs = raw.map(p => p[0]), ys = raw.map(p => p[1]);
    const midX = (Math.max(...xs) + Math.min(...xs)) / 2;
    const midY = (Math.max(...ys) + Math.min(...ys)) / 2;
    const scale = Math.min(110 / (Math.max(...xs) - Math.min(...xs)), 64 / (Math.max(...ys) - Math.min(...ys)));
    const pts = raw.map(([x, y]) => [82 + (x - midX) * scale, 48 + (y - midY) * scale]);
    function toward(a, b, n) {
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      return a.map((v, i) => v + (b[i] - v) * Math.min(n / dist, 0.46));
    }
    const [sx, sy] = pts[0];
    let line = `M${sx},${sy}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      line += ` L${toward(p, pts[i-1], 5)} Q${p} ${toward(p, pts[i+1], 5)}`;
    }
    const prev = pts.at(-2);
    let end = pts.at(-1);
    if (Math.hypot(end[0] - sx, end[1] - sy) < 13) end = toward(end, prev, 14);
    const angle = Math.atan2(end[1] - prev[1], end[0] - prev[0]) * 180 / Math.PI;
    return `<svg class="diagram" viewBox="0 0 164 96" fill="none" aria-hidden="true">
      <g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="${line} L${end}"/>
        <path d="M-7 -7 0 0-7 7" transform="translate(${end}) rotate(${angle})"/>
      </g>
      <circle cx="${sx}" cy="${sy}" r="8" fill="currentColor" opacity=".12"/>
      <circle cx="${sx}" cy="${sy}" r="4" fill="white" stroke="currentColor" stroke-width="2.6"/>
    </svg>`;
  }
  Object.assign(globalThis.OG, { icon, decorate, keys, diagram, actionIcon });
})();
