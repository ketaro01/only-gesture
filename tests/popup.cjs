'use strict';
const assert = require('node:assert/strict');

// 테스트 페이지의 닫힌 Shadow DOM 안에서 실제로 표시된 안내 문구와 궤적을 확인한다.
async function checkFeedback(page, session, { pointerColor, hintColor = pointerColor, textColor, trail }) {
  await page.bringToFront();
  await page.mouse.move(450, 300);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(550, 300, { steps: 4 });
  const { documents: [{ nodes, layout }], strings } = await session.send('DOMSnapshot.captureSnapshot', {
    computedStyles: ['color', 'border-top-color', 'background-color'],
  });
  const text = nodes.nodeValue.findIndex(id => /^→\s+앞으로$/.test(strings[id]));
  assert.ok(text >= 0, '오른쪽 제스처의 방향과 동작 이름');
  const hint = layout.nodeIndex.indexOf(nodes.parentIndex[text]);
  assert.ok(hint >= 0, '안내 문구가 화면에 표시됨');
  const rgb = `rgb(${[...Buffer.from(hintColor.slice(1), 'hex')].join(', ')})`;
  assert.deepEqual(layout.styles[hint].map(id => strings[id]), [textColor, rgb, rgb], '메시지 배경 전체에 선택한 색을 적용하고 글자색 자동 선택');

  const attributes = name => {
    const index = nodes.nodeName.findIndex(id => strings[id].toLowerCase() === name);
    if (index < 0) return;
    const attrs = nodes.attributes[index];
    const values = {};
    for (let i = 0; i < attrs.length; i += 2) values[strings[attrs[i]]] = strings[attrs[i + 1]];
    return values;
  };
  const line = attributes('polyline');
  const tip = attributes('circle');
  if (trail) {
    assert.equal(line.stroke, pointerColor);
    assert.equal(tip.fill, pointerColor);
    assert.deepEqual([tip.cx, tip.cy], ['550', '300']);
  } else {
    assert.equal(line, undefined);
    assert.equal(tip, undefined);
  }
  await page.keyboard.press('Escape');
  await page.mouse.up({ button: 'right' });
}

module.exports = async function exercisePopup({ browser, id, page, session, worker }) {
  const context = page.context();
  const extension = `chrome-extension://${id}/`;
  const { targetInfos } = await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const { targetId } = targetInfos.find(tab => tab.url === page.url());
  async function openPopup() {
    await page.bringToFront();
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      browser.send('Extensions.triggerAction', { id, targetId }),
    ]);
    await popup.waitForURL(extension + 'popup.html');
    await popup.waitForSelector('#gestureControls:enabled');
    return popup;
  }

  await worker.evaluate(() => chrome.storage.local.set({ state: { ...OG.defaults(), enabled: false } }));
  let popup = await openPopup();
  assert.equal(await popup.isChecked('#enabled'), false);
  assert(await popup.isChecked('#hintUsePointerColor'));
  assert(await popup.isHidden('#hintColor'));
  assert.equal(context.pages().length, 2, '툴바에서는 팝업만 열린다');
  await popup.click('#enabled');
  await popup.waitForFunction(async () => (await OG.readState()).enabled);
  await popup.getByRole('button', { name: '파란색' }).click();
  await popup.waitForSelector('#swatches [aria-pressed=true][title="파란색"]');
  const pointerColor = '#b32345';
  await popup.fill('#pointerColor', pointerColor);
  await popup.waitForFunction(async c => (await OG.readState()).pointerColor === c, pointerColor);
  const [options] = await Promise.all([context.waitForEvent('page'), popup.click('#settings')]);
  await options.waitForURL(extension + 'options.html');
  await options.waitForSelector('#preferences[open] #pointerColor:enabled');
  assert.equal(await options.inputValue('#pointerColor'), pointerColor);
  await options.keyboard.press('Escape');
  await options.fill('#name', '편집 중');
  await checkFeedback(page, session, { pointerColor, textColor: 'rgb(255, 255, 255)', trail: true });

  popup = await openPopup();
  assert.equal(await popup.inputValue('#pointerColor'), pointerColor);
  await popup.uncheck('#hintUsePointerColor');
  await popup.click('#hintSwatches [title="파란색"]');
  await popup.waitForSelector('#hintSwatches [title="파란색"][aria-pressed=true]');
  const hintColor = '#ff0000';
  await popup.fill('#hintColor', hintColor);
  await popup.waitForFunction(async c => (await OG.readState()).hintColor === c, hintColor);
  await popup.click('#settings');
  await options.waitForSelector('#preferences[open] #hintColor:visible');
  assert.equal(await options.inputValue('#hintColor'), hintColor);
  await checkFeedback(page, session, { pointerColor, hintColor, textColor: 'rgb(0, 0, 0)', trail: true });

  popup = await openPopup();
  await popup.check('#hintUsePointerColor');
  await popup.waitForSelector('#hintColor', { state: 'hidden' });
  const lightColor = '#ffec80';
  await popup.fill('#pointerColor', lightColor);
  await popup.waitForFunction(async c => (await OG.readState()).pointerColor === c, lightColor);
  await popup.uncheck('#hintUsePointerColor');
  await popup.waitForSelector('#hintColor:visible');
  assert.equal(await popup.inputValue('#hintColor'), hintColor, '다시 연동을 풀면 이전에 선택한 메시지 색상 복원');
  await popup.check('#hintUsePointerColor');
  await popup.waitForSelector('#hintColor', { state: 'hidden' });
  await popup.click('#trail');
  await popup.waitForSelector('#trailNote');
  await popup.click('#settings');
  await options.waitForSelector('#preferences[open]');
  assert.equal(await options.isChecked('#trail'), false);
  await checkFeedback(page, session, { pointerColor: lightColor, textColor: 'rgb(0, 0, 0)', trail: false });

  popup = await openPopup();
  await popup.click('#edit');
  await options.waitForSelector('#preferences', { state: 'hidden' });
  assert.equal(await options.inputValue('#name'), '편집 중', '편집 중인 탭을 그대로 사용');
  await options.click('#cancel');
  await worker.evaluate(() => chrome.storage.local.remove('state'));
  await options.waitForFunction(() => document.getElementById('pointerColor').value === '#008776');
  console.log('통과  툴바 팝업, 포인터와 안내 문구 색상, 배경 대비, 궤적 숨기기, 설정 및 편집 화면 이동');
  return options;
};
