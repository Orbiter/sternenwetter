// Optional release step. Publish the exact hourly fields used by the browser,
// separately per station. The client never downloads another town's forecast.
const fs = require('node:fs');
const path = require('node:path');
for (const name of ['catalog', 'time', 'places', 'laufwetter']) require('../docs/js/' + name);
const dir = path.resolve(__dirname, '../docs/weather');
const fields = ['N', 'Neff', 'RR1c', 'TTT', 'FF'];
async function update(names) {
  const index = await Laufwetter.index(AbortSignal.timeout(20000));
  const places = names.includes('--catalog')
    ? Catalog
    : names.map((id) => {
        const p = Catalog.find((c) => Places.id(c) === id);
        if (!p) throw Error('Unknown city ' + id);
        return p;
      });
  fs.mkdirSync(dir, { recursive: true });
  let count = 0;
  for (const p of places) {
    try {
      const entry = index.find((e) => e.url === p.url);
      if (!entry || !p.stationId.match(/^[a-zA-Z0-9]+$/)) throw Error('Station outside reviewed index');
      const f = await Laufwetter.station(entry, AbortSignal.timeout(15000), false);
      if (
        !Laufwetter.fresh(f, Date.now()) ||
        f.end <= Date.now() ||
        f.stationId !== p.stationId ||
        f.title !== p.title
      )
        throw Error('Stale or mismatched forecast');
      const { stationId, title, name, lat, lon, elevation, timezone, issue, retrieved } = f;
      const meta = {
        stationId,
        title,
        name,
        lat,
        lon,
        elevation,
        timezone,
        issueTime: issue == null ? undefined : new Date(issue).toISOString(),
      };
      const values = Array.from(f.rows, ([t, row]) => [t, ...fields.map((k) => row[k] ?? null)]);
      const out = path.join(dir, p.stationId + '.js');
      const previous = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
      const source =
        '// Deutscher Wetterdienst MOSMIX via laufwetter.de\nLaufwetter.receive(' +
        JSON.stringify({ meta, retrieved, values }) +
        ');\n';
      if (
        previous.replace(/"retrieved":\d+/, '') !== source.replace(/"retrieved":\d+/, '') ||
        issue == null
      ) {
        fs.writeFileSync(out + '.tmp', source);
        fs.renameSync(out + '.tmp', out);
      }
      count++;
      if (count % 20 === 0 || count === 1) console.log(p.title, meta.issueTime, values.length);
    } catch (err) {
      process.exitCode = 1;
      console.warn(p.url, err.message);
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  console.log(count + '/' + places.length + ' station snapshots verified');
}
const names = process.argv.slice(2);
update(names.length ? names : ['hamburg']).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
