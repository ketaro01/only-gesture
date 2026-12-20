'use strict';
const $ = id => document.getElementById(id);
OG.decorate();

let state;
const renderPreferences = OG.bindPreferences(async change => {
  try {
    render(await OG.update(change));
  } catch {
    renderPreferences(state);
    $('error').textContent = '설정을 저장하지 못했습니다. 다시 시도하세요.';
  }
});
function render(next) {
  state = next;
  $('error').textContent = '';
  renderPreferences(state);
}

OG.watchState(render);
OG.readState().then(initial => {
  if (!state) render(initial);
}).catch(() => { $('error').textContent = '설정을 읽을 수 없습니다.'; });

async function openOptions(section) {
  try {
    const url = chrome.runtime.getURL('options.html');
    const [tab] = await chrome.tabs.query({ currentWindow: true, url });
    // 이미 열린 편집기에서는 문서를 다시 로드하지 않고 화면만 전환한다.
    const target = url + '#' + section;
    if (tab) await chrome.tabs.update(tab.id, { active: true, url: target });
    else await chrome.tabs.create({ url: target });
    window.close();
  } catch {
    $('error').textContent = '제스처 설정 화면을 열 수 없습니다.';
  }
}
$('settings').onclick = () => openOptions('settings');
$('edit').onclick = () => openOptions('edit');
