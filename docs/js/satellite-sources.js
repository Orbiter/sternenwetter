// Public, observer-independent elements. Never forward a free-form search string.
globalThis.SatelliteSources = (() => {
  const H = 3600000,
    gp = 'https://celestrak.org/NORAD/elements/gp.php?';
  const groups = {
    visual: 'Helle Ziele',
    active: 'Aktive Satelliten',
    stations: 'Raumstationen',
    amateur: 'Amateurfunk',
    weather: 'Wetter',
    resource: 'Erdbeobachtung',
    science: 'Wissenschaft',
    gnss: 'Navigation',
    cubesat: 'CubeSats',
    starlink: 'Starlink',
    oneweb: 'OneWeb',
    geo: 'Geostationär',
  };
  const providers = {
    satcat: ['CelesTrak · Gesamtkatalog', 'https://celestrak.org/pub/satcat.csv'],
    tle: ['AMSAT · nasabare.txt', 'https://www.amsat.org/amsat/ftp/keps/current/nasabare.txt'],
    amsat: ['AMSAT · GP-JSON', 'https://orbdata.amsat.org/gpdata/AMSAT-GeneralPerturbations.json'],
  };
  function id(value) {
    const s = String(value ?? '').trim();
    return /^\d{1,9}$/.test(s) && +s > 0 ? String(+s) : null;
  }
  function lookup(input) {
    const q = input
      .trim()
      .toUpperCase()
      .replace(/^NORAD\s*/, '');
    if (id(q)) return 'CATNR=' + id(q);
    if (/^\d{4}-\d{3}[A-Z]{0,3}$/.test(q)) return 'INTDES=' + q.slice(0, 8);
  }
  function source(key) {
    if (Object.hasOwn(providers, key))
      return {
        key,
        name: providers[key][0],
        url: providers[key][1],
        ttl: key === 'satcat' ? 24 * H : 12 * H,
      };
    if (key.startsWith('file-')) return { key, name: 'Lokaler Import · ' + key.slice(5).toUpperCase() };
    const group = Object.hasOwn(groups, key);
    if (!group && !/^(CATNR=[1-9]\d{0,8}|INTDES=\d{4}-\d{3})$/.test(key))
      throw Error('Ungültige Katalogabfrage.');
    return {
      key,
      name: 'CelesTrak · ' + (groups[key] || key),
      url: gp + (group ? 'GROUP=' + key : key) + '&FORMAT=csv',
      ttl: 2 * H,
    };
  }
  // RFC 4180, including quoted names, doubled quotes and embedded newlines.
  function* csv(text) {
    let row = [],
      value = '',
      quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') {
          value += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
        row.push(value.trim());
        value = '';
        if (c !== ',') {
          if (row.length > 1) yield row;
          row = [];
          if (c === '\r' && text[i + 1] === '\n') i++;
        }
      } else value += c;
    }
    if (quoted) throw Error('Unvollständige CSV-Datei.');
    if (row.length) yield [...row, value.trim()];
  }
  function number(value) {
    if (typeof value === 'number') return value;
    return typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?$/i.test(value.trim())
      ? Number(value)
      : NaN;
  }
  const fields = [
    'MEAN_MOTION',
    'INCLINATION',
    'ECCENTRICITY',
    'RA_OF_ASC_NODE',
    'ARG_OF_PERICENTER',
    'MEAN_ANOMALY',
    'MEAN_MOTION_DOT',
    'MEAN_MOTION_DDOT',
    'BSTAR',
  ];
  const label = (s) =>
    typeof s === 'string'
      ? s
          .replace(/[\x00-\x1f]+/g, ' ')
          .trim()
          .slice(0, 128)
      : '';
  function record(o, meta = false) {
    const key = id(o?.NORAD_CAT_ID);
    if (!key) return;
    const name = label(o.OBJECT_NAME),
      intl = label(o.OBJECT_ID).toUpperCase();
    const obj = { id: key, raw: String(o.NORAD_CAT_ID), name: name || 'NORAD ' + key, intl };
    if (meta) {
      if (!name || !['PAY', 'R/B', 'DEB', 'UNK'].includes(o.OBJECT_TYPE)) return;
      return {
        ...obj,
        type: o.OBJECT_TYPE,
        launch: o.LAUNCH_DATE,
        decay: o.DECAY_DATE,
        status: o.OPS_STATUS_CODE,
        center: o.ORBIT_CENTER,
        path: o.ORBIT_TYPE,
        data: o.DATA_STATUS_CODE,
      };
    }
    const date = label(o.EPOCH).replace(/Z$/, '');
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(date)) return;
    const epoch = Date.parse(date + 'Z');
    if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 19) !== date.slice(0, 19)) return;
    const orbit = { EPOCH: date, NORAD_CAT_ID: +key, OBJECT_NAME: name, OBJECT_ID: intl };
    for (const k of fields) {
      orbit[k] = number(o[k]);
      if (!Number.isFinite(orbit[k])) return;
    }
    if (
      orbit.MEAN_MOTION <= 0 ||
      orbit.MEAN_MOTION > 18 ||
      orbit.INCLINATION < 0 ||
      orbit.INCLINATION > 180 ||
      orbit.ECCENTRICITY < 0 ||
      orbit.ECCENTRICITY >= 1 ||
      ['RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY'].some((k) => orbit[k] < 0 || orbit[k] > 360)
    )
      return;
    if (
      key === '25544' &&
      (orbit.MEAN_MOTION < 14 ||
        orbit.MEAN_MOTION > 17 ||
        Math.abs(orbit.INCLINATION - 51.6) > 1 ||
        orbit.ECCENTRICITY >= 0.1)
    )
      return;
    return { ...obj, alias: label(o.AMSAT_NAME), orbit, epoch };
  }
  function checksum(line) {
    if (line?.length !== 69 || !/\d$/.test(line)) return false;
    let sum = 0;
    for (const c of line.slice(0, 68)) sum += c === '-' ? 1 : Number(c) || 0;
    return sum % 10 === +line[68];
  }
  const fullYear = (s) => (+s < 57 ? 2000 + +s : 1900 + +s);
  function tle(name, a, b) {
    if (
      !checksum(a) ||
      !checksum(b) ||
      !b.startsWith('2 ') ||
      !id(a.slice(2, 7)) ||
      a.slice(2, 7) !== b.slice(2, 7) ||
      !/^\d{5}\.\d{8}$/.test(a.slice(18, 32)) ||
      !/^\d{7}$/.test(b.slice(26, 33))
    )
      return;
    const year = fullYear(a.slice(18, 20)),
      day = +a.slice(20, 32);
    const date = new Date(Date.UTC(year, 0, 1) + Math.round((day - 1) * 86400000));
    if (day < 1 || date.getUTCFullYear() !== year) return;
    const exp = (s) => s.replace(/ (\d)$/, '+$1').replace(/^([ +-])(\d{5})([+-]\d)$/, '$1.$2E$3');
    const entry = record({
      OBJECT_NAME: name,
      NORAD_CAT_ID: a.slice(2, 7),
      OBJECT_ID: /^\d{5}/.test(a.slice(9, 17))
        ? fullYear(a.slice(9, 11)) + '-' + a.slice(11, 17).trim()
        : '',
      EPOCH: date.toISOString(),
      MEAN_MOTION: b.slice(52, 63),
      INCLINATION: b.slice(8, 16),
      ECCENTRICITY: '.' + b.slice(26, 33),
      RA_OF_ASC_NODE: b.slice(17, 25),
      ARG_OF_PERICENTER: b.slice(34, 42),
      MEAN_ANOMALY: b.slice(43, 51),
      MEAN_MOTION_DOT: a.slice(33, 43),
      MEAN_MOTION_DDOT: exp(a.slice(44, 52)),
      BSTAR: exp(a.slice(53, 61)),
    });
    if (entry) entry.orbit.tle = [a, b];
    return entry;
  }
  function* records(text, format) {
    if (format === 'json') {
      const rows = JSON.parse(text);
      if (!Array.isArray(rows)) throw Error('GP-JSON erwartet eine Liste.');
      for (const row of rows) yield record(row);
    } else if (format === 'tle') {
      const lines = text.split(/\r?\n/);
      let name = '';
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].trimEnd();
        if (!l) continue;
        if (l.startsWith('1 ')) {
          const second = lines[i + 1]?.trimEnd();
          yield tle(name, l, second);
          if (second?.startsWith('2 ')) i++;
          name = '';
        } else if (l.startsWith('2 ')) yield undefined;
        else name = l.replace(/^0 /, '');
      }
    } else {
      const data = csv(text),
        columns = data.next().value;
      if (
        !columns?.includes('NORAD_CAT_ID') ||
        !columns.includes(format === 'satcat' ? 'OBJECT_TYPE' : 'EPOCH')
      )
        throw Error('Unbekannte Katalogspalten.');
      for (const row of data) {
        if (row.length !== columns.length) {
          yield undefined;
          continue;
        }
        const values = Object.create(null);
        for (let i = 0; i < columns.length; i++) values[columns[i]] = row[i];
        yield record(values, format === 'satcat');
      }
    }
  }
  const satrec = (o) => (o.tle ? satellite.twoline2satrec(...o.tle) : satellite.json2satrec(o));
  function check(entry) {
    try {
      const rec = satrec(entry.orbit);
      const v = satellite.sgp4(rec, 0)?.position;
      return v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
    } catch {
      return false;
    }
  }
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  async function parse(raw, key = 'file', signal) {
    const text = raw.trim();
    if (!text || text.startsWith('<') || text.length > 24 * 1024 * 1024)
      throw Error('Keine verwendbaren Satellitendaten oder Datei über 24 MB.');
    const format = text.startsWith('[')
      ? 'json'
      : /^1 .{60}/m.test(text)
        ? 'tle'
        : text.split(/\r?\n/, 1)[0].includes('ORBIT_TYPE')
          ? 'satcat'
          : 'csv';
    if (key !== 'file' && ['satcat', 'file-satcat'].includes(key) !== (format === 'satcat'))
      throw Error('Unerwartetes Datenformat.');
    const rows = [];
    let invalid = 0,
      broken = 0,
      tick = performance.now();
    for (const entry of records(text, format)) {
      if (!entry) invalid++;
      else if (entry.orbit && !check(entry)) broken++;
      else rows.push(entry);
      if (performance.now() - tick > 15) {
        await pause();
        signal?.throwIfAborted();
        tick = performance.now();
      }
    }
    if (!rows.length || invalid + broken > rows.length)
      throw Error(
        'Keine verlässliche Lieferung. Nummern, Prüfziffern und Bahnfelder prüfen oder GP-JSON verwenden.',
      );
    if (
      (key.startsWith('CATNR=') && rows.some((r) => r.id !== key.slice(6))) ||
      (key.startsWith('INTDES=') && rows.some((r) => !r.intl.startsWith(key.slice(7))))
    )
      throw Error('Die Kennungen passen nicht zur Abfrage.');
    return { rows, format, invalid, broken };
  }
  return { id, lookup, groups, source, parse, record, satrec, pause };
})();
