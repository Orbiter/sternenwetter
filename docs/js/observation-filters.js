// Civil minutes after local noon. Clock time, not elapsed time, follows the
// observer's timezone through both occurrences of a repeated hour.
globalThis.ObservationFilters = (() => {
  const names = ['Norden', 'Nordost', 'Osten', 'Südost', 'Süden', 'Südwest', 'Westen', 'Nordwest'];
  const labels = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const defaults = () => ({ time: [0, 1440], alt: [0, 90], directions: [] });
  const $ = (id) => document.getElementById(id);
  const sector = (az) => Math.floor((((az % 360) + 360 + 22.5) % 360) / 45);
  const hasTime = (f) => f.time[0] !== 0 || f.time[1] !== 1440;
  function clock(offset) {
    const t = (offset + 720) % 1440;
    return (
      String(Math.floor(t / 60)).padStart(2, '0') +
      ':' +
      String(t % 60).padStart(2, '0') +
      (offset >= 720 ? '⁺¹' : '')
    );
  }
  function timeText(f) {
    return f.time.map(clock).join(' – ');
  }
  function altText(f) {
    return f.alt.join('° – ') + '°';
  }
  function azText(f) {
    if (!f.directions.length) return 'Alle Richtungen';
    if (f.directions.length > 4) return f.directions.length + ' Richtungen';
    const list = f.directions.map((i) => labels[i]).join(' · ');
    return f.directions.length === 1 ? 45 * f.directions[0] + '° ' + list : list;
  }
  // The ISS calculation already excludes points below 10°, even with an unrestricted slider.
  function issLimits(f) {
    const { time, alt, directions } = f || defaults();
    const hours = !f || !hasTime(f) ? 'Alle Uhrzeiten'
      : time.map((v) => clock(v).replace('⁺¹', '')).join('–') + ' Uhr';
    const low = Math.max(10, alt[0]);
    const height = alt[1] < 10 ? 'Bis ' + alt[1] + '° (ISS erst ab 10°)'
      : alt[1] === 90 ? 'Ab ' + low + '° Höhe' : low + '–' + alt[1] + '° Höhe';
    const az = directions.length ? directions.map((i) => names[i]).join(', ') : 'Alle Richtungen';
    return [hours, height, az].join(' · ');
  }
  function matches(point, f, zone) {
    if (!point || !(point.alt >= f.alt[0] && point.alt <= f.alt[1])) return false;
    if (f.directions.length && !f.directions.includes(sector(point.az))) return false;
    if (!hasTime(f)) return true;
    return inTime(point.at, f, zone);
  }
  function inTime(t, f, zone) {
    const { h, m } = NightTime.parts(t, zone);
    const minute = (h * 60 + m + 720) % 1440;
    return minute >= f.time[0] && minute < f.time[1];
  }

  // Point reminders last at most thirty minutes. Stop at the first
  // excluded local minute even on nights when clocks change.
  function cutoff(at, f, zone) {
    const start = Math.floor(at / 60000) * 60000;
    for (let t = start + 60000; t <= at + 1800000; t += 60000) {
      if (!inTime(t, f, zone)) return t;
    }
  }

  // Both the arc and the timeline accept taps, dragging and keyboard input.
  // Use the nearest thumb on an empty part of the track.
  function control(id, kind, max, step, get, draw, commit) {
    const root = $(id),
      handles = [...root.querySelectorAll('button')];
    const arc = kind === 'alt';
    function valueAt(event) {
      const rect = root.getBoundingClientRect();
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      if (!arc) return ((x - 22) / (rect.width - 44)) * max;
      const dx = Math.max(0, x - rect.width * 0.15),
        dy = Math.max(0, rect.height * 0.85 - y);
      return (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    function bounds(i) {
      const pair = get()[kind];
      return i === 0 ? [0, pair[1] - step] : [pair[0] + step, max];
    }
    function set(i, v) {
      const [min, limit] = bounds(i);
      get()[kind][i] = Math.max(min, Math.min(limit, Math.round(v / step) * step));
      draw();
    }
    let drag;
    root.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      const value = valueAt(e),
        pair = get()[kind];
      const thumb = handles.indexOf(e.target.closest('button'));
      if (arc && thumb < 0) {
        const r = root.getBoundingClientRect();
        const radius = Math.hypot(e.clientX - r.left - 0.15 * r.width, e.clientY - r.top - 0.85 * r.height);
        if (Math.abs(radius - r.width * 0.7) > 25) return;
      }
      // A narrow selection can make the two 44 px hit areas overlap.
      const i = value < (pair[0] + pair[1]) / 2 ? 0 : 1;
      drag = { id: e.pointerId, i, start: pair[i], offset: thumb < 0 ? 0 : pair[i] - value };
      root.setPointerCapture(e.pointerId);
      handles[i].focus({ preventScroll: true });
      if (thumb < 0) set(i, value);
    });
    root.addEventListener('pointermove', (e) => {
      if (drag?.id === e.pointerId) set(drag.i, valueAt(e) + drag.offset);
    });
    // Keep dragging smooth. Only recalculate the calendar when a gesture ends.
    root.addEventListener('lostpointercapture', (e) => {
      if (drag?.id !== e.pointerId) return;
      const { i, start } = drag;
      drag = undefined;
      if (get()[kind][i] !== start) commit();
    });
    handles.forEach((handle, i) => {
      handle.addEventListener('keydown', (e) => {
        const current = get()[kind][i];
        const page = arc ? 10 : 60;
        const values = {
          ArrowRight: current + step,
          ArrowUp: current + step,
          ArrowLeft: current - step,
          ArrowDown: current - step,
          Home: 0,
          End: max,
          PageUp: current + page,
          PageDown: current - page,
        };
        if (!Object.hasOwn(values, e.key)) return;
        e.preventDefault();
        set(i, values[e.key]);
        if (get()[kind][i] !== current) commit();
      });
    });
    return (f) => {
      const pair = f[kind];
      handles.forEach((handle, i) => {
        const v = pair[i],
          [min, limit] = bounds(i);
        handle.setAttribute('aria-valuemin', min);
        handle.setAttribute('aria-valuemax', limit);
        handle.setAttribute('aria-valuenow', v);
        handle.setAttribute(
          'aria-valuetext',
          arc ? v + ' Grad' : clock(v).replace('⁺¹', ' Uhr am Folgetag'),
        );
        if (arc) {
          const angle = (v * Math.PI) / 180;
          handle.style.left = 15 + 70 * Math.cos(angle) + '%';
          handle.style.top = 85 - 70 * Math.sin(angle) + '%';
        } else handle.style.left = 'calc(' + (v / max) * 100 + '% + ' + (22 - (44 * v) / max) + 'px)';
      });
      if (arc) {
        const [low, high] = pair;
        root
          .querySelector('.rangeFill')
          .setAttribute('stroke-dasharray', [0, 90 - high, high - low, low + 1].join(' '));
      } else {
        const fill = root.querySelector('.timeFill');
        fill.style.left = (pair[0] / max) * 100 + '%';
        fill.style.right = (1 - pair[1] / max) * 100 + '%';
      }
    };
  }
  function init(change, initial) {
    let selection = initial ? structuredClone(initial) : defaults();
    const time = control('timeRange', 'time', 1440, 15, () => selection, draw, commit);
    const altitude = control('altRange', 'alt', 90, 1, () => selection, draw, commit);
    const ring = $('azSectors');
    ring.innerHTML = labels
      .map((label, i) => {
        const a = i * 45;
        return `<g role="button" aria-label="${names[i]}" tabindex="0" transform="rotate(${a} 110 110)">
        <path d="M71.73 17.61 A100 100 0 0 1 148.27 17.61 L130.66 60.11 A54 54 0 0 0 89.34 60.11 Z"/>
        <text transform="rotate(${-a} 110 33)" x="110" y="33" dy=".35em">${label}</text>
      </g>`;
      })
      .join('');
    const sectors = [...ring.children];
    sectors.forEach((item, i) => {
      const toggle = () => {
        const chosen = selection.directions;
        if (chosen.includes(i)) chosen.splice(chosen.indexOf(i), 1);
        else chosen.push(i);
        if (chosen.length === 8) chosen.length = 0;
        draw();
        commit();
      };
      item.onclick = toggle;
      item.onkeydown = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle();
        }
      };
    });
    function draw() {
      time(selection);
      altitude(selection);
      $('timeReadout').textContent = timeText(selection);
      $('altReadout').textContent = altText(selection);
      $('azReadout').textContent = azText(selection);
      sectors.forEach((item, i) => item.setAttribute('aria-pressed', selection.directions.includes(i)));
      const last = selection.directions.at(-1);
      $('allDirections').setAttribute('aria-pressed', last == null);
      $('allDirections').querySelector('i').style.transform = 'rotate(' + (last ?? 0) * 45 + 'deg)';
    }
    function commit() {
      const active =
        hasTime(selection) ||
        selection.alt[0] !== 0 ||
        selection.alt[1] !== 90 ||
        selection.directions.length > 0;
      $('clearObservation').hidden = !active;
      // The batched calculation must keep a stable set of limits during the next drag.
      change(active ? structuredClone(selection) : null);
    }
    $('allDirections').onclick = () => {
      if (!selection.directions.length) return;
      selection.directions = [];
      draw();
      commit();
    };
    $('clearObservation').onclick = () => {
      selection = defaults();
      draw();
      commit();
    };
    $('clearObservation').hidden = !initial || (!hasTime(selection) && selection.alt.join() === '0,90' &&
      !selection.directions.length);
    draw();
  }
  return { init, defaults, matches, sector, hasTime, cutoff, issLimits };
})();
