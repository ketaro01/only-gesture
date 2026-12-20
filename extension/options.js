'use strict';
let state, toastTimer;
const renderPreferences = OG.bindPreferences(commit);

function toast(message) {
  $('toast').textContent = message;
  $('toast').showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').hidePopover(), 2600);
}

function confirmChange(question, warning, button, destructive = false) {
  $('question').textContent = question;
  $('warning').textContent = warning;
  $('yes').textContent = button;
  $('yes').classList.toggle('danger', destructive);
  const box = $('confirm');
  box.returnValue = '';
  return new Promise(resolve => {
    box.addEventListener('close', () => resolve(box.returnValue === 'ok'), { once: true });
    box.showModal();
  });
}


function render(next) {
  state = next;
  renderPreferences(state);
  OG.styleHint($('result'), OG.getHintColor(state));
  $('paused').hidden = state.enabled;
  $('count').textContent = state.gestures.length;
  renderList();
}

function renderList() {
  const query = $('search').value.toLowerCase().replaceAll(/\s/g, '');
  const list = $('list');
  list.replaceChildren();
  for (const g of state.gestures) {
    const label = OG.label(g);
    const text = [label, OG.actions[g.action], g.url, OG.arrows(g.pattern)];
    if (query && !text.some(s => s.toLowerCase().replaceAll(/\s/g, '').includes(query)) &&
        g.pattern !== query.toUpperCase()) continue;
    const button = document.createElement('button');
    button.className = 'item';
    button.dataset.action = g.action;
    button.classList.toggle('off', !g.enabled);
    button.setAttribute('aria-current', String(g.id === editor.selected?.id));
    button.title = `${label} · ${OG.arrows(g.pattern)}` + (g.enabled ? '' : ' · 사용 안 함');
    button.setAttribute('aria-label', button.title);
    button.innerHTML = `${OG.actionIcon(g.action)}<span class="label"></span>
      ${g.enabled ? '' : '<small>꺼짐</small>'}<span class="keys">${OG.keys(g.pattern)}</span>`;
    button.querySelector('.label').textContent = label;
    button.onclick = () => requestSelection(g);
    list.append(button);
  }
  if (list.childElementCount) return;
  const empty = document.createElement('p');
  empty.className = 'empty';
  empty.textContent = query ? '일치하는 제스처가 없습니다.' : '새 제스처를 등록해 보세요.';
  list.append(empty);
}

function select(g) {
  editor.select(g, state.gestures);
  renderList();
  const active = $('list').querySelector('[aria-current=true]');
  if (active) {
    const bounds = active.getBoundingClientRect();
    const list = $('list').getBoundingClientRect();
    if (bounds.top < list.top) $('list').scrollTop -= list.top - bounds.top;
    if (bounds.bottom > list.bottom) $('list').scrollTop += bounds.bottom - list.bottom;
  }
}

async function requestSelection(g) {
  if (editor.selected?.id !== g?.id) {
    if (editor.dirty() && !await confirmChange('편집을 그만둘까요?', '저장하지 않은 변경사항이 사라집니다.', '변경사항 버리기', true)) return;
    select(g);
  }
  if (matchMedia('(max-width: 760px)').matches) $('editor').scrollIntoView({ block: 'start' });
}

$('add').onclick = () => requestSelection(null);
$('cancel').onclick = () => select(editor.selected || state.gestures[0]);
$('search').oninput = renderList;
document.addEventListener('keydown', event => {
  if (event.key === '/' && !document.querySelector('dialog[open]') && !event.target.matches('input, select')) {
    event.preventDefault();
    $('search').focus();
  }
});
for (const node of document.querySelectorAll('[data-dismiss]')) node.onclick = () => node.closest('dialog').close();

$('editor').onsubmit = async event => {
  event.preventDefault();
  const draft = editor.read();
  const creating = !draft.id;
  if (creating) draft.id = crypto.randomUUID();
  try {
    OG.checkGesture(draft, state.gestures.filter(g => g.id !== draft.id));
    state = await OG.update(current => {
      const index = current.gestures.findIndex(g => g.id === draft.id);
      if (!creating && index < 0) throw new Error('이미 삭제된 제스처입니다.');
      if (creating) current.gestures.unshift(draft);
      else current.gestures[index] = draft;
      return current;
    });
    $('search').value = '';
    render(state);
    select(draft);
    toast(creating ? '새 제스처를 등록했습니다.' : '제스처를 저장했습니다.');
  } catch (error) {
    $('conflict').textContent = error.message;
  }
};

$('delete').onclick = async () => {
  const g = editor.selected;
  if (!g || !await confirmChange('제스처를 삭제할까요?', `${OG.arrows(g.pattern)}  ‘${OG.label(g)}’ 동작이 삭제됩니다.`, '삭제', true)) return;
  const index = state.gestures.findIndex(item => item.id === g.id);
  if (await commit(s => ({ ...s, gestures: s.gestures.filter(item => item.id !== g.id) }), '제스처를 삭제했습니다.')) {
    $('search').value = '';
    select(state.gestures[Math.min(index, state.gestures.length - 1)]);
  }
};

async function commit(change, message = '') {
  try {
    render(await OG.update(change));
    if (message) toast(message);
    return true;
  } catch (error) {
    render(state);
    toast('저장하지 못했습니다. ' + error.message);
    return false;
  }
}


function selectInitial() {
  $('search').value = '';
  const compact = matchMedia('(max-width: 760px)').matches;
  const example = state.gestures.find(g => g.id === 'mouse-DR');
  select(compact ? state.gestures[0] : example || state.gestures[0]);
}
$('paused').onclick = () => commit(s => ({ ...s, enabled: true }));

function openPreferences() {
  $('settingsError').textContent = '';
  $('preferences').showModal();
}
$('settings').onclick = openPreferences;

function showSection() {
  const section = location.hash;
  if (section !== '#settings' && section !== '#edit') return;
  history.replaceState(null, '', location.pathname);
  if ($('confirm').open) return;
  $('trainer').close();
  if (section === '#settings') openPreferences();
  else $('preferences').close();
}
window.addEventListener('hashchange', showSection);
showSection();

$('reset').onclick = async () => {
  if (await confirmChange('기본값으로 복원할까요?', '추가하거나 수정한 제스처와 모든 설정이 기본값으로 바뀝니다. 필요하면 먼저 설정을 내보내세요.', '복원', true)) {
    if (await commit(OG.defaults, '기본 제스처와 설정을 복원했습니다.')) {
      selectInitial();
      $('preferences').close();
    }
  }
};
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  a.download = 'only-gesture.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  $('settingsError').textContent = '';
  try {
    if (file.size > 2_000_000) throw new Error('2MB 이하의 설정 파일을 선택하세요.');
    const data = OG.validate(JSON.parse(await file.text()));
    const message = `현재 설정을 파일에 있는 제스처 ${data.gestures.length}개와 설정으로 교체합니다. 신뢰하는 파일만 가져오세요.`;
    if (await confirmChange('설정을 가져올까요?', message, '가져오기') && await commit(() => data, '설정을 가져왔습니다.')) {
      selectInitial();
      $('preferences').close();
    }
  } catch (error) {
    $('settingsError').textContent = error instanceof SyntaxError ? '올바른 JSON 파일을 선택하세요.' : error.message;
  }
};


OG.watchState(next => {
  const previous = editor.selected;
  const refresh = previous && !editor.dirty();
  render(next);
  if (refresh) select(next.gestures.find(g => g.id === previous.id) || next.gestures[0]);
});
OG.readState().then(initial => {
  if (!state) {
    render(initial);
    selectInitial();
  }
}).catch(() => toast('설정을 읽을 수 없습니다. 저장소 접근을 확인하세요.'));
