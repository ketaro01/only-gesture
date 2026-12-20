'use strict';
const assert = require('node:assert/strict');

// 실제 옵션 화면에서 저장소를 직접 조작하지 않고 설정한다.
module.exports = async function exerciseOptions(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const defaultCount = 14;
  const defaultColor = '#008776';
  const pointerColor = '#a52fc7';
  const hintColor = '#ff0000';
  const colors = selector => page.locator(selector).evaluate(el => {
    const { color, backgroundColor } = getComputedStyle(el);
    return [color, backgroundColor];
  });
  async function checkDrawingColor(pad) {
    const pen = page.locator(`${pad} svg.pen`);
    assert.equal(await pen.locator('polyline').first().getAttribute('stroke'), pointerColor, '그리는 중 궤적 색상');
    assert.equal(await pen.locator('circle').last().getAttribute('fill'), pointerColor, '그리는 중 포인터 색상');
  }
  async function checkDefaultActions() {
    const actions = await page.locator('#list .item').evaluateAll(items => items.map(item => item.dataset.action));
    assert.equal(actions.length, defaultCount);
    assert.equal(new Set(actions).size, defaultCount, '기본 목록에서 동작당 한 항목만 표시');
  }
  const count = () => page.locator('.item').count();
  const click = selector => page.locator(selector).first().click();
  const save = () => click('#editor button[type=submit]');
  await page.waitForSelector('.item');
  await checkDefaultActions();
  assert.equal(await page.title(), 'Only Gesture · 내 제스처');
  assert.equal(await page.locator('#action option').count(), 28);
  assert.equal(await page.locator('#trigger').count(), 0);
  await click('#settings');
  assert.equal(await page.inputValue('#pointerColor'), defaultColor);
  assert(await page.isChecked('#hintUsePointerColor'), '기본값은 포인터 색상과 연동');
  assert(await page.isHidden('#hintColor'));
  await page.fill('#pointerColor', pointerColor);
  await page.waitForFunction(async color => (await OG.readState()).pointerColor === color, pointerColor);
  assert.deepEqual(await colors('#hintPreview'), ['rgb(255, 255, 255)', 'rgb(165, 47, 199)'], '포인터와 연동한 보라색 배경에 흰 글자');
  await page.uncheck('#hintUsePointerColor');
  await page.fill('#hintColor', hintColor);
  await page.waitForFunction(async color => (await OG.readState()).hintColor === color, hintColor);
  const preview = await colors('#hintPreview');
  assert.deepEqual(preview, ['rgb(0, 0, 0)', 'rgb(255, 0, 0)'], '빨간 배경에 검정 글자');
  assert.equal(await page.inputValue('#pointerColor'), pointerColor, '메시지 색상을 바꿔도 포인터 색상 유지');
  await page.keyboard.press('Escape');

  await click('.item');
  assert.equal(await page.inputValue('#action'), 'back');
  await page.fill('#name', '미저장');
  await click('#add');
  await page.waitForSelector('#confirm[open]');
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#name'), '미저장');
  await click('#cancel');
  await click('#add');
  await click('#keypad .key-L');
  await save();
  await page.waitForSelector('#conflict:not(:empty)');
  assert.match(await page.textContent('#conflict'), /뒤로/);
  const { x, y } = await page.locator('#drawPad').boundingBox();
  await page.mouse.move(x + 180, y + 30);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 180, y + 115, { steps: 6 });
  await page.mouse.move(x + 60, y + 115, { steps: 6 });
  await checkDrawingColor('#drawPad');
  await page.mouse.up({ button: 'right' });
  assert.equal(await page.locator('#inputKeys').evaluate(node =>
    Array.from(node.children, child => child.className).join(' ')), 'key-D key-L');
  await page.selectOption('#action', 'openUrl');
  await page.fill('#name', '사이트 열기 테스트');
  await page.fill('#url', 'javascript:alert(1)');
  await save();
  await page.waitForSelector('#conflict:not(:empty)');
  assert.match(await page.textContent('#conflict'), /https/);
  await page.fill('#url', 'https://example.org/test');
  await save();
  await page.waitForSelector('#list .item[data-action=openUrl]');
  await page.reload();
  await page.waitForSelector('.item');
  assert.equal(await count(), defaultCount + 1);
  assert.equal(await page.inputValue('#pointerColor'), pointerColor, '새로고침 후 포인터 색상 유지');
  assert(!await page.isChecked('#hintUsePointerColor'));
  assert.equal(await page.inputValue('#hintColor'), hintColor, '새로고침 후 메시지 색상 유지');
  await page.fill('#search', 'example.org');
  assert.equal(await count(), 1);
  await click('.item');
  assert.equal(await page.inputValue('#url'), 'https://example.org/test');
  await page.selectOption('#action', 'duplicateTab');
  await page.fill('#name', '테스트 복제');
  await save();
  await page.waitForSelector('#list .item[data-action=duplicateTab]');
  assert.equal(await page.locator('.label').first().innerText(), '테스트 복제');

  await click('#active');
  await save();
  await page.waitForSelector('#list .item.off');
  await page.reload();
  await page.waitForSelector('#list .item.off');
  await click('.item.off');
  assert(!await page.isChecked('#active'));
  await click('#delete');
  await click('#yes');
  await page.waitForSelector('#list .item.off', { state: 'detached' });
  assert.equal(await count(), defaultCount);
  console.log('통과  미저장 편집 보호, 중복 및 주소 검증, 직접 그리기, 저장, 수정, 검색, 끄기, 삭제');

  await click('#practice');
  const pad = await page.locator('#testPad').boundingBox();
  await page.mouse.move(pad.x + 180, pad.y + 80);
  await page.mouse.down();
  await page.mouse.move(pad.x + 60, pad.y + 80, { steps: 8 });
  await checkDrawingColor('#testPad');
  await page.mouse.up();
  assert.match(await page.textContent('#result'), /뒤로/);
  assert.deepEqual(await colors('#result'), preview, '연습 결과의 글자색과 배경색이 미리보기와 일치');
  for (const selector of ['#result kbd', '#result strong']) {
    assert.equal((await colors(selector))[0], preview[0], '연습 화면의 방향과 동작 이름에 메시지 글자색 적용');
  }
  await page.keyboard.press('Escape');

  await click('#settings');
  await click('#trail');
  await page.waitForFunction(async () => !(await OG.readState()).trail);
  const [backup] = await Promise.all([page.waitForEvent('download'), click('#export')]);
  const json = require('node:fs').readFileSync(await backup.path());
  const exported = JSON.parse(json);
  assert.equal(backup.suggestedFilename(), 'only-gesture.json');
  assert.equal(exported.trail, false);
  assert.equal(exported.pointerColor, pointerColor);
  assert.equal(exported.hintUsePointerColor, false);
  assert.equal(exported.hintColor, hintColor);
  assert.ok(exported.gestures.every(g => !Object.hasOwn(g, 'trigger')));
  await click('#reset');
  await click('#yes');
  await page.waitForSelector('#preferences', { state: 'hidden' });
  assert(await page.isChecked('#trail'));
  assert.equal(await page.inputValue('#pointerColor'), defaultColor, '초기화 후 기본 포인터 색상');
  assert(await page.isChecked('#hintUsePointerColor'), '초기화 후 포인터 색상과 연동');
  await checkDefaultActions();
  assert.equal(await page.locator('#list .item[data-action^=openUrl]').count(), 0);
  await click('#settings');
  await page.setInputFiles('#file', { name: 'backup.json', mimeType: 'application/json', buffer: json });
  await click('#yes');
  await page.waitForSelector('#preferences', { state: 'hidden' });
  assert(!await page.isChecked('#trail'));
  assert.equal(await page.inputValue('#pointerColor'), pointerColor, '백업에서 포인터 색상 복원');
  await click('#settings');
  assert(!await page.isChecked('#hintUsePointerColor'));
  assert.equal(await page.inputValue('#hintColor'), hintColor, '백업에서 메시지 색상 복원');
  assert.deepEqual(await colors('#hintPreview'), preview, '백업 복원 후 미리보기 색상 유지');
  await click('#reset');
  await click('#yes');
  await page.waitForSelector('#preferences', { state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('통과  제스처 연습, 포인터·궤적 색상, 메시지 색상 연동과 미리보기, 설정 내보내기, 초기화, 백업 복원');
};
