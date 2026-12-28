globalThis.ObservationView = (() => {
  const $ = (id) => document.getElementById(id);
  const rad = Math.PI / 180;
  const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const dir = (a) => dirs[ObservationFilters.sector(a)];
  const num = (v, d = 1) =>
    Number.isFinite(v) ? v.toLocaleString('de-DE', { maximumFractionDigits: d }) : '–';
  const deg = (v) => (Number.isFinite(v) ? num(v) + '°' : '–');
  function project(p, q) {
    const dl = (q.lon - p.lon) * rad;
    const az = Math.atan2(
      Math.sin(dl) * Math.cos(q.lat * rad),
      Math.cos(p.lat * rad) * Math.sin(q.lat * rad) -
        Math.sin(p.lat * rad) * Math.cos(q.lat * rad) * Math.cos(dl),
    );
    return { distance: Places.distance(p, q), az };
  }
  function route(p, q) {
    const { distance, az } = project(p, q);
    return distance < 0.001 ? 'Ausgangspunkt' : num(distance) + ' km ' + dir(az / rad);
  }
  let lastWeather;
  function chart(series, index, z, stars) {
    const svg = $('obsGraph'),
      width = Math.max(210, svg.clientWidth);
    const altitude = (p) => (stars ? -p.sun : (p.s.component || p.point)?.alt);
    const x = (i) => 30 + (width - 60) * (series.length > 1 ? i / (series.length - 1) : 0.5);
    svg.setAttribute('viewBox', '0 0 ' + width + ' 192');
    const top = Math.max(
      20,
      Math.ceil(Math.max(...series.map((p) => Math.max(altitude(p) || 0, p.s.angle || 0))) / 10) * 10,
    );
    const y = (a) => 139 - (118 * Math.max(0, a)) / top;
    let grid = '',
      path = '',
      area = '',
      ticks = '',
      dots = '',
      previous;
    for (let h = 0; h <= top; h += top <= 40 ? 10 : 20) {
      grid +=
        '<path d="M29 ' +
        y(h) +
        ' H' +
        (width - 20) +
        '" stroke="#30455f"/><text x="23" text-anchor="end" y="' +
        (y(h) + 4) +
        '">' +
        h +
        '°</text>';
    }
    const every = Math.max(1, Math.round((series.length - 1) / (width < 330 ? 3 : width < 450 ? 4 : 6)));
    const weather = $('obsConditions');
    const symbols = [];
    const showWeather = series.some((p) => Number.isFinite(p.weather.cloud));
    weather.hidden = !showWeather;
    const precise = series.length > 1 && series.at(-1).at - series[0].at < 600000;
    const clock = (t) =>
      precise
        ? NightTime.fmt(t, z, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : NightTime.clock(t, z);
    for (const [i, p] of series.entries()) {
      const xx = x(i),
        a = altitude(p);
      const w = Math.min(10, (width - 60) / Math.max(1, series.length - 1));
      if (p.s.angle != null)
        area +=
          '<path stroke="#647d9f" stroke-opacity=".72" stroke-width="' +
          Math.max(1, Math.min(width, (width - 60) / Math.max(1, series.length - 1))) +
          '" d="M' +
          xx +
          ' 139 V' +
          y(p.s.angle) +
          '"/>';
      if (a >= 0) {
        path += (previous ? 'L' : 'M') + xx + ' ' + y(a) + ' ';
        if (!previous || i === index)
          dots +=
            '<circle cx="' + xx + '" cy="' + y(a) + '" r="' + (i === index ? 5 : 2) + '" fill="#ffcf86"/>';
      }
      previous = a >= 0;
      const color = p.good ? '#75e0bd' : p.usable ? '#c3cfea' : '#354961';
      ticks +=
        '<rect x="' +
        (xx - w / 2) +
        '" y="152" width="' +
        Math.max(w, 0.8) +
        '" height="' +
        (p.good ? 10 : p.usable ? 6 : 3) +
        '" fill="' +
        color +
        '"/>';
      if (i % every === 0 && (i === series.length - 1 || series.length - 1 - i > every / 2)) {
        ticks += '<text x="' + xx + '" y="184" text-anchor="middle">' + clock(p.at) + '</text>';
        if (showWeather) {
          const name =
            clock(p.at) +
            ' Uhr · ' +
            (p.weather.rain >= 0.1 ? 'Niederschlag' : German.weatherName(p.weather));
          const symbol = German.weatherSymbol({ ...p.weather, sun: p.sun });
          symbols.push(
            '<button style="left:' +
              (100 * xx) / width +
              '%" data-sample="' +
              i +
              '" title="' +
              name +
              '" aria-label="' +
              name +
              '">' +
              symbol +
              '</button>',
          );
        }
      }
    }
    const markup = symbols.join('');
    if (lastWeather !== markup) {
      weather.innerHTML = markup;
      lastWeather = markup;
    }
    svg.innerHTML =
      '<g font-size="12" fill="#c5d2e7">' +
      grid +
      area +
      ticks +
      '<path d="' +
      path +
      '" stroke="#ffcf86" fill="none" stroke-width="2.5"/><path stroke="#fff" stroke-dasharray="4 4" d="M' +
      x(index) +
      ' 9 V167"/>' +
      dots +
      '</g>';
    svg.setAttribute(
      'aria-label',
      'Höhenverlauf · ' + clock(series[index].at) + ' Uhr · ' + describePoint(series[index]),
    );
  }
  const describePoint = (p) => (p.point ? deg(p.point.alt) + ' · ' : '') + Observation.describe(p.s);
  function dial(ctx, series, p, name) {
    if ($('obsDial').hidden) return;
    const objects = p.point
      ? [
          { ...p.point, name: name.length > 16 ? 'Ziel' : name, color: '#ffcf86' },
          ...(p.point.companions || []).map((q) => ({ ...q, name: '', color: '#94e6ce' })),
        ]
      : [];
    SkyChart.draw($('obsSkyCanvas'), {
      objects,
      tracks: [
        {
          path: series.map((q) =>
            q.point
              ? {
                  ...q.point,
                  excluded: ['shadow', 'low', 'hidden', 'phase', 'light', 'filter', 'past'].includes(
                    q.reason,
                  ),
                  at: q.at,
                }
              : { alt: -1 },
          ),
          color: '#ffcf86',
          flight: series.some((q) => q.point?.distance),
          zone: ctx.zone,
        },
      ],
      stars: ctx.e.stars(p.at),
      labels: dirs,
    });
  }
  return { route, chart, deg, num, dir, dial };
})();
