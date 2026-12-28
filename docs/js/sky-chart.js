// Polar equidistant projection, as seen looking up. Input positions are horizontal degrees.
globalThis.SkyChart = (() => {
  const rad = Math.PI / 180,
    R = 194;
  function point({ az, alt }, radius = R) {
    const r = (radius * (90 - alt)) / 90;
    return [-r * Math.sin(az * rad), -r * Math.cos(az * rad)];
  }
  const lines = [
    [67301, 65378, 62956, 59774, 54061, 53910, 58001, 59774], // Big Dipper
    [746, 3179, 4427, 6686, 8886], // Cassiopeia
    [24436, 26727, 27989, 25336, 25930, 27366, 24436],
    [26727, 26311, 25930], // Orion
    [11767, 85822, 82080, 77055, 79822, 75097, 72607, 77055],
    [102098, 100453, 98110, 95947],
    [97165, 100453, 102488],
    [91262, 91971, 92420, 93194, 92791, 91971],
    [113963, 113881, 677, 1067, 113963],
    [677, 3092, 5447, 9640],
    [36850, 35550, 34088, 31681],
    [37826, 37740, 36046, 34693, 30343],
    [49669, 50583, 53954, 57632, 54879, 49583, 49669],
    [50583, 50335, 48455, 47908],
    [21421, 20889, 20205, 20455, 25428],
    [21421, 26451],
    [24608, 23453, 23015, 25428, 28360, 28380, 24608],
    [65474, 61941, 60129, 57757],
    [61941, 63090, 63608],
    [69673, 72105, 74666, 73555, 71075, 67927, 69673],
    [60718, 61084],
    [62434, 59747],
    [80763, 78401, 78265],
    [80763, 82396, 82514, 85927],
  ];
  function draw(canvas, { stars, tracks, objects, labels }) {
    const c = canvas.getContext('2d');
    const compact = canvas.clientWidth < 350;
    const scale = Math.min(4, Math.max(2, (canvas.clientWidth * devicePixelRatio) / 450));
    canvas.width = canvas.height = 450 * scale;
    c.scale(scale, scale);
    c.translate(225, 225);
    function circle(x, y, r, fill, stroke, width = 1) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke();
      }
    }
    function line(points, color, width = 1) {
      c.beginPath();
      for (const p of points) c.lineTo(...p);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    function glow(x, y, r, color) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      circle(x, y, r, g);
    }
    const bg = c.createRadialGradient(0, -25, 0, 0, 0, R);
    bg.addColorStop(0, '#152c50');
    bg.addColorStop(0.8, '#0c1c38');
    bg.addColorStop(1, '#152740');
    circle(0, 0, R, bg, '#71849d');
    for (let i = 0; i < 180; i++) {
      const p = (r) => point({ alt: 0, az: i * 2 }, r);
      line([p(R), p(R - (i % 15 === 0 ? 10 : i % 5 === 0 ? 6 : 3))], i % 5 ? '#5c728f' : '#9eacbf', 0.85);
      if (i % 15 === 0) line([[0, 0], p(R - 10)], '#344967', 0.6);
    }
    c.setLineDash([3, 4]);
    for (const r of [R / 3, (R * 2) / 3]) circle(0, 0, r, null, '#496080', 0.8);
    c.setLineDash([]);
    const lookup = new Map(stars.map((s) => [s.id, point(s)]));
    for (const ids of lines)
      for (let i = 1; i < ids.length; i++) {
        const pair = [lookup.get(ids[i - 1]), lookup.get(ids[i])];
        if (pair.every(Boolean)) line(pair, '#607fa9', 0.95);
      }
    for (const s of stars) {
      const [x, y] = lookup.get(s.id);
      const color = s.color > 1.1 ? '#ffdab1' : s.color < 0.2 ? '#dceaff' : '#ffffff';
      if (s.mag < 2.1) glow(x, y, 8, color + '70');
      c.globalAlpha = Math.min(1, 1.65 - s.mag * 0.22);
      circle(x, y, Math.max(0.5, 2.1 - s.mag * 0.36), color);
    }
    c.globalAlpha = 1;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    labels.forEach((s, i) => {
      const [x, y] = point({ alt: 0, az: i * 45 }, 212);
      c.fillStyle = i % 2 ? '#93a4bd' : '#e6edf9';
      c.font =
        i % 2
          ? '500 ' + (compact ? 16 : 12) + 'px DM Sans, sans-serif'
          : '700 ' + (compact ? 19 : 16) + 'px DM Sans, sans-serif';
      c.fillText(s, x, y);
    });
    for (const { path, color, flight, zone } of tracks) {
      let offset = 0;
      c.setLineDash([4, 4]);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i];
        const excluded = flight && (a.excluded || b.excluded);
        if (flight) {
          c.setLineDash(excluded ? [4, 4] : []);
          const [x, y] = point(a),
            [u, v] = point(b);
          c.lineDashOffset = offset;
          offset += Math.hypot(u - x, v - y);
        }
        if (a.alt >= 0 && b.alt >= 0)
          line([point(a), point(b)], excluded ? '#94a9c5' : color, flight ? 2.3 : 1.55);
      }
      c.setLineDash([]);
      c.lineDashOffset = 0;
      if (flight) {
        const visible = path.filter((p) => p.alt >= 0 && !p.excluded);
        if (!visible.length) continue;
        const last = visible.at(-1),
          first = visible[0],
          peak = visible.reduce((a, b) => (a.alt > b.alt ? a : b));
        const used = [];
        for (const p of new Set([first, peak, last])) {
          const [x, y] = point(p);
          circle(x, y, 4, color, '#091625');
          if (used.some(([a, b]) => Math.abs(a - x) < 80 && Math.abs(b - y) < 28)) continue;
          used.push([x, y]);
          const text = NightTime.fmt(p.at, zone, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
          });
          c.font = '600 14px DM Sans, sans-serif';
          c.strokeStyle = '#091625';
          c.lineWidth = 4;
          c.fillStyle = color;
          const yy = y + (y < 0 ? 15 : -15),
            xx = Math.max(-181, Math.min(181, x));
          c.strokeText(text, xx, yy);
          c.fillText(text, xx, yy);
        }
        const [x, y] = point(last),
          tail = visible.findLast((p) => Math.hypot(point(p)[0] - x, point(p)[1] - y) > 10);
        if (tail) {
          const [a, b] = point(tail),
            angle = Math.atan2(y - b, x - a);
          const tip = (d) => [x - 12 * Math.cos(angle + d), y - 12 * Math.sin(angle + d)];
          line([tip(-0.48), [x, y], tip(0.48)], color, 3);
        }
        continue;
      }
      path.forEach((p, i) => {
        if (p.alt >= 0 && i % 4 === 0) circle(...point(p), 2, color);
      });
    }
    const shown = objects.filter((o) => o.alt >= 0);
    const used = shown.map((o) => [...point(o), 15]);
    for (const o of shown) {
      const [x, y] = point(o),
        color = o.color;
      glow(x, y, 28, color + 'aa');
      if (o.phase != null) {
        circle(x, y, 9, '#516079', '#c1ccdc');
        c.beginPath();
        const side = o.phase < 180 ? 1 : -1;
        for (let i = -9; i <= 9; i += 0.25) c.lineTo(x + side * Math.sqrt(81 - i * i), y + i);
        for (let i = 9; i >= -9; i -= 0.25)
          c.lineTo(x + side * (1 - 2 * o.fraction) * Math.sqrt(81 - i * i), y + i);
        c.fillStyle = color;
        c.fill();
      } else {
        circle(x, y, 10, null, color, 1.5);
        circle(x, y, 5, color);
      }
      c.font = compact ? '700 19px DM Sans, sans-serif' : '700 15px DM Sans, sans-serif';
      const w = c.measureText(o.name).width / 2;
      const choices = [
        [0, -23],
        [0, 24],
        [w + 17, 0],
        [-w - 17, 0],
        [0, -43],
        [0, 44],
      ];
      const [dx, dy] = choices.find(
        ([a, b]) =>
          Math.hypot(Math.abs(x + a) + w, y + b) < R - 3 &&
          used.every(([u, v, r]) => Math.abs(u - x - a) > r + w || Math.abs(v - y - b) > 19),
      ) || [0, y > 0 ? -23 : 23];
      used.push([x + dx, y + dy, w]);
      c.lineWidth = 4;
      c.strokeStyle = '#0c172d';
      c.strokeText(o.name, x + dx, y + dy);
      c.fillStyle = color;
      c.fillText(o.name, x + dx, y + dy);
    }
  }
  return { draw, point };
})();
