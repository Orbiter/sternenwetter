// Match a local forecast to the scan being shown, independently of the planned event.
globalThis.CloudComparison = (() => {
  const radiusKm = 10;
  const H = NightTime.H;

  // MOSMIX N and Neff describe instants. Never bridge missing hours, mix
  // fields or use a forecast issued after the satellite observation.
  function forecast({ forecast: f, status, place, station }, at, now) {
    const distance = f?.sources?.[0].distance ?? Places.distance(place, f || station);
    if (status === 'far' || distance > Laufwetter.config.radiusKm)
      return { error: 'Station zu weit entfernt' };
    if (!f) return { error: status === 'loading' ? 'Wird geladen …' : 'Nicht verfügbar' };
    if ((f.issue ?? f.retrieved) > at)
      return { error: f.issue == null ? 'Ausgabezeit unbekannt' : 'Ausgabe nach dem Scan' };
    if (!Laufwetter.fresh(f, now)) return { error: 'Prognose veraltet' };
    const t = Math.floor(at / H) * H;
    const a = f.rows.get(t);
    const b = at === t ? a : f.rows.get(t + H);
    const field = ['N', 'Neff'].find((key) => a?.[key] != null && b?.[key] != null);
    if (!field) return { error: 'Kein Wert zur Aufnahmezeit' };
    const cloud = a[field] + (b[field] - a[field]) * ((at - t) / H);
    return { cloud, field, distance, interpolated: t !== at };
  }

  // The rendered PNG carries a smoothed mask with decorative texture.
  // Count transparent areas and cloud interiors separately. Neither the
  // mean opacity nor the fraction of marked pixels is sky cover in percent.
  function sample(area, image, place) {
    const p = area.project(place);
    const scale = image.width / area.width;
    const x = p.x * scale,
      y = p.y * scale;
    const r = (radiusKm * 1000 * scale) / p.metres;
    const left = Math.floor(x - r),
      top = Math.floor(y - r);
    const right = Math.ceil(x + r),
      bottom = Math.ceil(y + r);
    if (!(r > 0) || left < 0 || top < 0 || right > image.width || bottom > image.height) return 'outside';
    const width = right - left;
    const { data } = image.getContext('2d').getImageData(left, top, width, bottom - top);
    let clear = 0,
      cloudy = 0,
      total = 0;
    for (let j = top; j < bottom; j++) {
      for (let i = left; i < right; i++) {
        if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > r * r) continue;
        const alpha = data[4 * ((j - top) * width + i - left) + 3];
        total++;
        if (alpha === 0) clear++;
        // Even the darkest cloud interiors in Laufwetter have alpha >= 0.365.
        else if (alpha >= 80) cloudy++;
      }
    }
    if (!total) return 'unknown';
    if (clear >= 0.8 * total) return 'clear';
    if (cloudy >= 0.8 * total) return 'cloudy';
    return clear >= 0.1 * total && cloudy >= 0.1 * total ? 'mixed' : 'unknown';
  }
  const labels = {
    clear: 'Weitgehend frei',
    mixed: 'Wolken und Lücken',
    cloudy: 'Viele Wolken',
    unknown: 'Uneindeutig',
    outside: 'Umkreis unvollständig',
    offscreen: 'Ort außerhalb der Karte',
  };
  function verdict(observed, { cloud, field, distance }) {
    if (cloud == null || ['outside', 'unknown', 'offscreen'].includes(observed))
      return 'Kein Vergleich möglich';
    if (distance > radiusKm) return 'Station außerhalb des Umkreises';
    if (field !== 'N') return 'Nur effektive Bewölkung verfügbar';
    if (observed === 'cloudy' && cloud < 50) return 'Mehr Wolken als erwartet';
    if (observed === 'clear' && cloud > 50) return 'Weniger Wolken als erwartet';
    const expected = cloud <= 20 ? 'clear' : cloud >= 80 ? 'cloudy' : 'mixed';
    return observed === expected ? 'Ähnliche Bewölkung' : 'Kein eindeutiger Vergleich';
  }

  function render(context, area, frame, visible) {
    const { place, station } = context;
    const { at, image } = frame;
    const prediction = forecast(context, at, Date.now());
    let observed = 'offscreen';
    if (visible) {
      // Reuse the reading on subsequent loops. Changing the pin invalidates it.
      if (frame.reading?.place !== place) {
        try {
          frame.reading = { place, value: sample(area, image, place) };
        } catch {
          // A browser can restrict canvas readback while still displaying the film.
          frame.reading = { place, value: 'unknown' };
        }
      }
      observed = frame.reading.value;
    }
    const set = (id, value) => (document.getElementById(id).textContent = value);
    set('obsCloudPlace', place.title + ' · Aufnahme ' + NightTime.zonedClock(at, context.zone));
    set('obsCloudVerdict', verdict(observed, prediction));
    const sources = context.forecast?.sources;
    set('obsCloudStation', 'Prognose · ' + (sources?.length > 1
      ? sources.length + ' Stationen' : sources?.[0].name || station.title));
    set(
      'obsCloudForecast',
      prediction.error ||
        (prediction.interpolated ? '≈ ' : '') +
          Math.round(prediction.cloud) +
          ' % · ' +
          German.weatherName(prediction),
    );
    set('obsCloudObserved', labels[observed]);
  }
  return { radiusKm, forecast, sample, verdict, render };
})();
