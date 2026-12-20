'use strict';

// 팝업과 설정 창은 같은 컨트롤을 사용하고, 변경된 항목만 최신 설정에 반영한다.
OG.bindPreferences = function (commit) {
  const $ = id => document.getElementById(id);
  const controls = $('gestureControls');
  function colorPicker(key, label, codeId) {
    return `
      <label class="custom-color" title="${label} 직접 선택">
        <input type="color" id="${key}" aria-label="${label} 직접 선택">
        <span id="${codeId}"></span>${OG.icon('down', 14)}
      </label>`;
  }
  controls.innerHTML = `
    <label class="bar">전체 제스처 사용<input type="checkbox" role="switch" id="enabled"></label>
    <div>
      <label class="bar">마우스 궤적 표시<input type="checkbox" role="switch" id="trail"></label>
      <div class="colors" role="group" aria-labelledby="colorLabel">
        <div class="bar">
          <label id="colorLabel" for="pointerColor">포인터 색상</label>
          <svg id="colorPreview" width="76" height="22" viewBox="0 0 76 22" aria-hidden="true">
            <path d="M3 16C20 16 20 3 33 6S45 21 68 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <circle cx="68" cy="7" r="5.5" fill="currentColor" stroke="white" stroke-width="2"/>
          </svg>
        </div>
        <div class="bar palette">
          <div class="swatches" id="swatches"></div>
          ${colorPicker('pointerColor', '포인터 색상', 'colorCode')}
        </div>
        <p id="trailNote" hidden>궤적 표시를 켜면 웹페이지에 포인터가 보입니다.</p>
      </div>
    </div>
    <div>
      <label class="bar">동작 이름 표시<input type="checkbox" role="switch" id="hints"></label>
      <div class="colors" role="group" aria-labelledby="hintColorLabel">
        <div class="bar">
          <span id="hintColorLabel">제스처 메시지 배경색</span>
          <span id="hintPreview" aria-hidden="true">←　뒤로</span>
        </div>
        <label class="link-color">
          <input type="checkbox" id="hintUsePointerColor" checked>포인터 색상과 동일하게 설정
        </label>
        <div class="bar palette" id="hintPalette" hidden>
          <div class="swatches" id="hintSwatches"></div>
          ${colorPicker('hintColor', '제스처 메시지 배경색', 'hintColorCode')}
        </div>
      </div>
    </div>
    <div>
      <label class="bar" for="threshold">방향 인식 거리<output id="distance" for="threshold"></output></label>
      <input type="range" id="threshold" min="8" max="48" step="1" aria-describedby="distanceHelp">
      <p id="distanceHelp">거리가 짧을수록 작은 움직임에도 반응합니다.</p>
    </div>`;

  const save = (key, value) => commit(s => ({ ...s, [key]: value }));
  const presets = [
    ['청록색 (기본값)', OG.defaultPointerColor], ['파란색', '#2867df'], ['보라색', '#824adc'],
    ['분홍색', '#dc3572'], ['주황색', '#e06419'], ['검정색', '#252c35'],
  ];
  function bindPalette(key) {
    const input = $(key);
    const swatches = input.closest('.palette').querySelector('.swatches');
    const code = input.nextElementSibling;
    for (const [name, value] of presets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = name;
      button.setAttribute('aria-label', name);
      button.value = value;
      button.style.backgroundColor = value;
      button.innerHTML = OG.icon('check', 15);
      button.onclick = () => save(key, value);
      swatches.append(button);
    }
    input.oninput = () => showColors({ ...current, [key]: input.value });
    input.onchange = () => save(key, input.value);
    return value => {
      input.value = value;
      code.textContent = input.value.toUpperCase();
      for (const button of swatches.children) {
        button.setAttribute('aria-pressed', String(button.value === input.value));
      }
    };
  }

  let current;
  const showPointer = bindPalette('pointerColor');
  const showHint = bindPalette('hintColor');
  function showColors(state) {
    showPointer(state.pointerColor);
    $('colorPreview').style.color = state.pointerColor;
    const hintColor = OG.getHintColor(state);
    showHint(hintColor);
    $('hintPalette').hidden = state.hintUsePointerColor;
    OG.styleHint($('hintPreview'), hintColor);
  }

  const switches = ['enabled', 'trail', 'hints', 'hintUsePointerColor'];
  for (const key of [...switches, 'threshold']) {
    $(key).onchange = () => {
      const value = key === 'threshold' ? $(key).valueAsNumber : $(key).checked;
      save(key, value);
    };
  }
  $('threshold').oninput = () => { $('distance').textContent = $('threshold').value + ' px'; };
  return state => {
    current = state;
    for (const key of switches) $(key).checked = state[key];
    $('trailNote').hidden = state.trail;
    $('threshold').value = state.threshold;
    $('distance').textContent = state.threshold + ' px';
    showColors(state);
    controls.disabled = false;
  };
};
