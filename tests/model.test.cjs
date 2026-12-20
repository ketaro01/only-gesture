'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/model.js');
require('../extension/ui.js');

test('확장 프로그램 진입점과 아이콘이 모두 존재한다', () => {
  const manifest = require('../extension/manifest.json');
  const files = [manifest.background.service_worker, manifest.options_page, manifest.action.default_popup,
    ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(s => s.js)];
  for (const file of files) assert.ok(fs.existsSync(path.join(__dirname, '../extension', file)), file);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Only Gesture');
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.deepEqual(manifest.permissions, ['storage', 'sessions']);
  assert.equal(manifest.update_url, undefined);
  assert.equal(Object.keys(OG.actions).length, 28);
});

test('기본 제스처는 사이트 주소 없이 브라우저 동작만 포함하고 직렬화 후에도 유지된다', () => {
  const state = OG.defaults();
  assert.deepEqual(OG.validate(JSON.parse(JSON.stringify(state))), state);
  const actions = Object.fromEntries(state.gestures.map(g => [g.pattern, g.action]));
  assert.deepEqual(actions, {
    L: 'back', R: 'forward', U: 'scrollTop', D: 'scrollBottom', DR: 'closeTab', LU: 'reopenTab',
    UD: 'reload', UDU: 'hardReload', UL: 'prevTab', UR: 'nextTab',
    DRU: 'newWindow', URD: 'closeWindow', RDLU: 'options', RL: 'reloadAll',
  });
  for (const g of state.gestures) {
    assert.equal(OG.needsUrl(g.action), false);
    assert.equal(g.url, '');
    assert.ok(OG.label(g));
    assert.doesNotMatch(OG.diagram(g.pattern), /NaN|Infinity|undefined/);
  }
  state.gestures.length = 0;
  assert.deepEqual(OG.validate(state).gestures, []);
  assert.equal(OG.defaults().gestures.length, 14);
});

test('기본 제스처 전체에서 방향, 동작, ID, 표시명이 각각 고유하다', () => {
  const { gestures } = OG.defaults();
  for (const key of ['pattern', 'action', 'id']) {
    assert.equal(new Set(gestures.map(g => g[key])).size, gestures.length, key);
  }
  assert.equal(new Set(gestures.map(OG.label)).size, gestures.length, '표시명');
});

test('메시지 색상이 없는 이전 백업은 포인터 색상을 따르고 두 색상 모두 여섯 자리 HEX만 허용한다', () => {
  const { pointerColor, hintColor, hintUsePointerColor, ...old } = OG.defaults();
  assert.equal(pointerColor, '#008776');
  assert.equal(OG.defaultPointerColor, pointerColor);
  assert.equal(hintColor, pointerColor);
  assert.equal(hintUsePointerColor, true);
  assert.deepEqual(OG.validate(old), OG.defaults());
  const custom = { ...old, pointerColor: '#a1B2c3' };
  assert.deepEqual(OG.validate(custom), { ...custom, hintUsePointerColor: true, hintColor: custom.pointerColor });
  const independent = { ...custom, hintUsePointerColor: false, hintColor: '#Ff3300' };
  assert.deepEqual(OG.validate(JSON.parse(JSON.stringify(independent))), independent);
  for (const invalid of [null, 123456, ['#123456'], '', '#abc', '123456', '#12345g', '#12345678', 'url(#tip)']) {
    assert.throws(() => OG.validate({ ...old, pointerColor: invalid }), /포인터 색상/);
    assert.throws(() => OG.validate({ ...old, hintColor: invalid }), /메시지 색상/);
  }
  for (const invalid of [null, 0, 'false']) {
    assert.throws(() => OG.validate({ ...old, hintUsePointerColor: invalid }), /색상 연동/);
  }
});

test('기존 저장소의 제스처를 유지하고 포인터 색상 연동 중에도 별도 메시지 색상을 기억한다', async () => {
  const { pointerColor, hintColor, hintUsePointerColor, ...old } = OG.defaults();
  old.gestures[0].name = '이전 페이지';
  let stored = JSON.stringify({ ...old, storageVersion: 3 });
  const context = {
    localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } },
    navigator: { locks: { request: (_, update) => update() } },
  };
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../extension/model.js'), 'utf8'), context);
  const initial = await context.OG.readState();
  assert.equal(initial.pointerColor, pointerColor);
  assert.equal(initial.hintColor, hintColor);
  assert.equal(initial.hintUsePointerColor, hintUsePointerColor);
  stored = JSON.stringify({ ...old, pointerColor: '#234567', storageVersion: 3 });
  const migrated = await context.OG.readState();
  assert.equal(migrated.hintColor, '#234567');
  assert.equal(migrated.hintUsePointerColor, true);
  await context.OG.update(state => ({ ...state, hintUsePointerColor: false, hintColor: '#ff0000' }));
  assert.equal(OG.getHintColor(await context.OG.readState()), '#ff0000');
  await context.OG.update(state => ({ ...state, hintUsePointerColor: true }));
  await context.OG.update(state => ({ ...state, pointerColor: '#ef407a' }));
  const changed = await context.OG.readState();
  assert.equal(changed.pointerColor, '#ef407a');
  assert.equal(OG.getHintColor(changed), '#ef407a');
  assert.equal(changed.hintColor, '#ff0000');
  assert.equal(changed.gestures[0].name, '이전 페이지');
  await context.OG.update(state => ({ ...state, hintUsePointerColor: false }));
  assert.equal(OG.getHintColor(await context.OG.readState()), '#ff0000');
  stored = JSON.stringify({ ...old, pointerColor: 'red', hintColor: '#abc', hintUsePointerColor: 'false' });
  const recovered = await context.OG.readState();
  assert.equal(recovered.pointerColor, pointerColor);
  assert.equal(recovered.hintColor, pointerColor);
  assert.equal(recovered.hintUsePointerColor, true);
});

test('방향 충돌, 잘못된 패턴과 동작을 거부한다', () => {
  const standard = OG.defaults();
  const base = standard.gestures[0];
  assert.throws(() => OG.checkGesture({ ...base, enabled: false }, standard.gestures), /등록된 방향/);
  for (const invalid of [
    { pattern: 'RR' }, { pattern: '' }, { pattern: 'LRLRLRLRL' }, { pattern: 'X' },
    { action: 'saveImage' }, { action: 'search' }, { action: 'constructor' }, { action: ['reload'] },
  ]) assert.throws(() => OG.checkGesture({ ...base, ...invalid }, []));
  const changed = { ...base, action: 'duplicateTab', pattern: 'DL' };
  assert.doesNotThrow(() => OG.checkGesture(changed, standard.gestures));
  assert.throws(() => OG.validate({ ...standard, gestures: [base, changed] }), /ID/);
});

test('백업과 편집기에서 같은 웹 주소 규칙을 사용한다', () => {
  const g = { ...OG.defaults().gestures[0], action: 'openUrl' };
  for (const url of ['file:///tmp', 'data:text/html,x', 'javascript:void(0)', 'chrome://version',
    'https://user:secret@example.com/', 'https://', ' ']) {
    assert.throws(() => OG.checkGesture({ ...g, url }, []));
  }
  assert.doesNotThrow(() => OG.checkGesture({ ...g, url: 'https://foo.test/' }, []));
});

test('구버전 설정 및 백업에서 사용자 지정 우클릭만 보존하고 다른 입력을 승격하지 않는다', () => {
  const previous = OG.defaults();
  const custom = { id: 'test', pattern: 'DL', action: 'newTab', enabled: false, name: '내 탭', url: '' };
  previous.gestures = [
    { ...custom, trigger: 'mouse' },
    { ...custom, id: 'other', trigger: 'wheelLeft', pattern: 'D' },
    { ...custom, id: 'text', trigger: 'text', action: 'search', pattern: 'L' },
  ];
  assert.deepEqual(OG.validate(previous).gestures, [custom]);
});

test('구버전의 중복 기본값만 정리하고 편집한 조합과 유일한 동작은 유지한다', async () => {
  const state = OG.defaults();
  const context = { localStorage: { getItem: () => JSON.stringify(state) } };
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../extension/model.js'), 'utf8'), context);
  for (const [pattern, keep, removedIn] of [
    ['RU', 'U', 2], ['RD', 'D', 2], ['DUD', 'DR', 3], ['URU', 'DRU', 3], ['DRD', 'URD', 3],
  ]) {
    const primary = OG.defaults().gestures.find(g => g.pattern === keep);
    const extra = { ...primary, id: 'mouse-' + pattern, pattern };
    const hasExtra = async () => (await context.OG.readState()).gestures.some(g => g.pattern === pattern);
    state.storageVersion = removedIn - 1;
    state.gestures = [primary, extra];
    assert.equal(await hasExtra(), false, pattern);
    for (const edit of [{ name: '직접 설정' }, { id: 'custom' }, { action: 'newTab' }, { enabled: false }]) {
      state.gestures = [primary, { ...extra, ...edit }];
      assert.equal(await hasExtra(), true, pattern);
    }
    state.gestures = [extra];
    assert.equal(await hasExtra(), true, pattern);
    state.gestures = [{ ...primary, enabled: false }, extra];
    assert.equal(await hasExtra(), true, pattern);
    state.gestures = [primary, extra];
    state.storageVersion = removedIn;
    assert.equal(await hasExtra(), true, pattern);
  }
});
