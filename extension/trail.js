(() => {
  const OG = globalThis.OG ??= {};
  const ns = 'http://www.w3.org/2000/svg';

  // 선택한 색의 상대 휘도로 검정과 흰색 중 대비가 더 큰 쪽을 찾는다.
  function contrastColor(color) {
    const [r, g, b] = color.slice(1).match(/../g).map(hex => {
      const channel = parseInt(hex, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const blackContrast = (luminance + 0.05) / 0.05;
    const whiteContrast = 1.05 / (luminance + 0.05);
    return blackContrast > whiteContrast ? '#000' : '#fff';
  }

  OG.styleHint = (element, color) => {
    element.style.color = contrastColor(color);
    element.style.backgroundColor = color;
    element.style.borderColor = color;
  };

  OG.createTrail = color => {
    const svg = document.createElementNS(ns, 'svg');
    const group = document.createElementNS(ns, 'g');
    const line = document.createElementNS(ns, 'polyline');
    const tip = document.createElementNS(ns, 'circle');
    line.setAttribute('stroke', color);
    line.style.cssText = 'fill: none; stroke-width: 5; stroke-linejoin: round; stroke-linecap: round';
    tip.setAttribute('fill', color);
    tip.setAttribute('r', '6');
    tip.style.cssText = 'stroke: white; stroke-width: 2';
    // 배경과 비슷한 색을 골라도 궤적의 경계가 보이도록 한다.
    group.style.filter = 'drop-shadow(0 0 1px #0009) drop-shadow(0 0 1px #fffc)';
    group.append(line, tip);
    svg.append(group);

    let last;
    function addPoint(x, y) {
      tip.setAttribute('cx', x);
      tip.setAttribute('cy', y);
      if (last && Math.abs(last.x - x) + Math.abs(last.y - y) < 2) return;
      const point = svg.createSVGPoint();
      point.x = x;
      point.y = y;
      line.points.appendItem(point);
      last = point;
    }
    return { svg, addPoint };
  };
})();
