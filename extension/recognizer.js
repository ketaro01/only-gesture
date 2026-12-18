(() => {
  const OG = globalThis.OG ??= {};

  // 편집기와 웹페이지에서 같은 거리 기준과 방향 전환 규칙을 쓴다.
  OG.createRecognizer = (threshold = 20) => {
    const step = Number.isFinite(threshold) && threshold > 0 ? threshold : 20;
    let originX, originY, extreme;
    let pattern = "";

    function start(x, y) {
      originX = x;
      originY = y;
      pattern = "";
    }

    function move(x, y) {
      // 초과한 궤적을 앞 8개 방향에 해당하는 동작으로 실행하지 않는다.
      if (pattern.length > 8) return pattern;
      if (originX === undefined) start(x, y);
      let dx = x - originX;
      let dy = y - originY;
      const last = pattern.at(-1);
      const horizontal = last === "L" || last === "R";
      if (last) {
        // 방향을 반대로 꺾을 때는 마지막 샘플 대신 실제 반환점부터 거리를 잰다.
        const position = horizontal ? x : y;
        const sign = last === "R" || last === "D" ? 1 : -1;
        if ((position - extreme) * sign >= 0) extreme = position;
        else if (horizontal) dx = position - extreme;
        else dy = position - extreme;
      }

      // 비스듬한 직선에서 작은 흔들림이 방향 전환으로 기록되지 않게 한다.
      const alongX = Math.abs(dx) * (horizontal ? 1.25 : 1) >=
        Math.abs(dy) * (last && !horizontal ? 1.25 : 1);
      if (Math.abs(alongX ? dx : dy) < step) return pattern;
      const direction = alongX ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U");
      if (last !== direction) pattern += direction;
      originX = x;
      originY = y;
      extreme = alongX ? x : y;
      return pattern;
    }

    return {
      start, move,
      get pattern() { return pattern; },
      get overflow() { return pattern.length > 8; },
    };
  };
})();
