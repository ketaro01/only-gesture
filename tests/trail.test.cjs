'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../extension/trail.js');

test('메시지는 선택한 색으로 채우고 상대 휘도에 따라 글자색을 정한다', () => {
  const hint = { style: {} };
  for (const [background, text] of [
    ['#000000', '#fff'], ['#ffffff', '#000'],
    ['#ff0000', '#000'], ['#0000ff', '#fff'],
    // 회색에서는 이 두 단계 사이에서 검정과 흰색의 대비 순서가 바뀐다.
    ['#757575', '#fff'], ['#767676', '#000'],
  ]) {
    OG.styleHint(hint, background);
    assert.equal(hint.style.backgroundColor, background);
    assert.equal(hint.style.color, text, background);
  }
});
