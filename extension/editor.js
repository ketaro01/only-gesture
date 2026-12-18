'use strict';
const $ = id => document.getElementById(id);
OG.decorate();

const editor = (() => {
  let saved, pattern, others;
  for (const [name, values] of Object.entries(OG.groups)) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const [id, text] of Object.entries(values)) group.append(new Option(text, id));
    $('action').append(group);
  }

  function read() {
    const action = $('action').value;
    let url = OG.needsUrl(action) ? $('url').value.trim() : '';
    if (url && !/^[\w+.-]+:/i.test(url)) url = 'https://' + url;
    return {
      id: saved?.id, pattern, action, enabled: $('active').checked,
      name: $('name').value.trim(), url,
    };
  }

  function updateFields() {
    $('activeText').textContent = $('active').checked ? '사용 중' : '사용 안 함';
    $('urlField').hidden = !OG.needsUrl($('action').value);
    $('name').placeholder = $('urlField').hidden ? OG.actions[$('action').value] : '사이트 주소 사용';
    $('conflict').textContent = '';
  }

  function setPattern(value, drawing = false) {
    pattern = value;
    if (!drawing) $('drawPad').innerHTML = OG.diagram(value) || OG.icon('test', 42);
    $('padCaption').hidden = drawing;
    $('inputKeys').innerHTML = OG.keys(value);
    $('inputKeys').setAttribute('aria-label', OG.arrows(value));
    if (!value) $('inputKeys').textContent = '최대 8방향';
    $('undo').disabled = $('clear').disabled = !value;
    for (const d of 'LRUD') {
      $('keypad').querySelector('.key-' + d).disabled = value.at(-1) === d || value.length >= 8;
    }
    const conflict = others.find(g => g.pattern === value);
    $('conflict').textContent = value.length > 8 ? '방향은 최대 8개까지 입력하세요.' :
      conflict && !drawing ? `‘${OG.label(conflict)}’에 등록된 방향입니다. 다른 방향을 입력하세요.` : '';
  }

  function select(g, gestures) {
    saved = g;
    others = gestures.filter(item => item.id !== g?.id);
    $('editorTitle').textContent = g ? '제스처 편집' : '새 제스처';
    $('delete').hidden = !g;
    $('active').checked = g?.enabled ?? true;
    $('name').value = g?.name || '';
    $('url').value = g?.url || '';
    $('action').value = g?.action || 'newTab';
    updateFields();
    setPattern(g?.pattern || '');
  }

  function dirty() {
    const g = read();
    if (!saved) return Boolean(g.pattern || g.name || g.url || g.action !== 'newTab' || !g.enabled);
    return Object.keys(g).some(key => g[key] !== saved[key]);
  }
  $('active').onchange = $('action').onchange = updateFields;
  $('clear').onclick = () => setPattern('');
  $('undo').onclick = () => setPattern(pattern.slice(0, -1));
  for (const d of 'LRUD') {
    $('keypad').querySelector('.key-' + d).onclick = () => setPattern(pattern + d);
  }

  return { read, dirty, select, setPattern, get selected() { return saved; } };
})();

// 편집 및 연습 영역 모두 페이지에서 사용하는 동일한 인식기를 사용한다.
function attachPad(node, change, current) {
  let pointer, pen, line, bounds, previous;
  function addPoint(event) {
    const point = line.ownerSVGElement.createSVGPoint();
    point.x = event.clientX - bounds.left;
    point.y = event.clientY - bounds.top;
    line.points.appendItem(point);
  }
  node.oncontextmenu = e => e.preventDefault();
  node.onpointerdown = event => {
    if (pointer != null || ![0, 2].includes(event.button)) return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    previous = current?.() || '';
    pen = OG.createRecognizer(state.threshold);
    pen.start(event.clientX, event.clientY);
    node.classList.add('drawing');
    node.innerHTML = '<svg class="pen"><polyline fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/></svg>';
    line = node.querySelector('polyline');
    bounds = line.ownerSVGElement.getBoundingClientRect();
    addPoint(event);
  };
  function move(event) {
    if (event.pointerId !== pointer) return;
    const last = pen.pattern;
    const value = pen.move(event.clientX, event.clientY);
    addPoint(event);
    if (value !== last) change(value, true);
  }
  node.onpointermove = node.onpointerup = move;
  node.onlostpointercapture = event => {
    if (pointer !== event.pointerId) return;
    pointer = undefined;
    node.classList.remove('drawing');
    change(pen.pattern || previous);
  };
}
attachPad($('drawPad'), editor.setPattern, () => editor.read().pattern);

function practice(value, drawing) {
  if (!drawing) $('testPad').innerHTML = OG.diagram(value) || OG.icon('test', 44);
  const result = $('result');
  result.innerHTML = OG.keys(value);
  if (!value) return;
  const match = state.gestures.find(g => g.pattern === value);
  const status = !match ? '등록되지 않은 제스처' : OG.label(match) + (state.enabled && match.enabled ? '' : ' (사용 안 함)');
  const text = document.createElement('strong');
  text.textContent = value.length > 8 ? '최대 8방향까지 인식합니다.' : status;
  result.append(text);
}
$('practice').onclick = () => {
  practice('');
  $('trainer').showModal();
};
attachPad($('testPad'), practice);
