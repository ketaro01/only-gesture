const test = require("node:test");
const assert = require("node:assert/strict");
require("../extension/recognizer.js");

test("짧은 우클릭과 손 떨림은 무시하고 한 방향은 한 번만 기록한다", () => {
  const pen = OG.createRecognizer(20);
  pen.start(100, 100);
  assert.equal(pen.move(110, 95), "");
  assert.equal(pen.move(81, 102), "");
  assert.equal(pen.move(80, 100), "L");
  assert.equal(pen.move(18, 107), "L");
  assert.equal(pen.move(16, 87), "LU");
});

test("목표 거리를 넘긴 뒤의 반환점에서 반대 방향을 인식한다", () => {
  const pen = OG.createRecognizer(20);
  pen.start(0, 100);
  pen.move(1, 80);
  pen.move(3, 62);
  assert.equal(pen.move(2, 81), "U");
  assert.equal(pen.move(2, 82), "UD");
  assert.equal(pen.move(5, 62), "UDU");
});

test("대각선 근처의 경미한 각도 변화는 직선으로 유지한다", () => {
  const pen = OG.createRecognizer(15);
  pen.start(0, 0);
  pen.move(21, 20);
  pen.move(40, 41);
  assert.equal(pen.move(61, 60), "R");
  assert.equal(pen.move(61, 85), "RD");
});

test("여러 번 꺾거나 시작점으로 돌아와도 입력 순서를 보존한다", () => {
  const pen = OG.createRecognizer(15);
  for (const pattern of ["DR", "URD", "RDLU", "LRUD", "DLURDL"]) {
    let x = 0, y = 0;
    pen.start(x, y);
    for (const dir of pattern) {
      const [dx, dy] = { L: [-1, 0], R: [1, 0], D: [0, 1], U: [0, -1] }[dir];
      for (let i = 0; i < 50; i++) pen.move(x += dx, y += dy);
    }
    assert.equal(pen.pattern, pattern);
  }
});

test("8방향을 넘긴 입력은 무효로 남고 새 입력에서 초기화된다", () => {
  const pen = OG.createRecognizer(10);
  pen.start(0, 0);
  for (let i = 1; i <= 8; i++) pen.move((i % 2) * 30, 0);
  assert.equal(pen.pattern, "RLRLRLRL");
  assert.equal(pen.overflow, false);
  assert.equal(pen.move(30, 0).length, 9);
  assert.equal(pen.overflow, true);
  assert.equal(pen.move(0, 0).length, 9);
  pen.start(0, 0);
  assert.equal(pen.overflow, false);
  assert.equal(pen.move(0, -20), "U");
});
