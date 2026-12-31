const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    page.on('console', (m) => console.log(m.text()));
    await page.goto(process.argv[2] || 'http://localhost:8473/');
    console.log(
      await page.evaluate(async () => {
        const result = { origin: location.origin, now: new Date().toISOString() };
        try {
          const hamburg = Catalog.find((p) => p.title === 'Hamburg');
          const f = await Laufwetter.forecastFor(hamburg, AbortSignal.timeout(12000), null, false);
          result.station = { id: f.stationId, name: f.name, issue: new Date(f.issue).toISOString(), samples: f.rows.size };
        } catch (e) {
          result.station = e.message;
        }
        try {
          const pinneberg = { lat: 53.66, lon: 9.8 };
          const forecasts = await Laufwetter.pointForecasts((list) => {
            result.pointCount = list.length;
            return Laufwetter.nearest(pinneberg, list).map((s) => s.point);
          }, AbortSignal.timeout(12000));
          result.points = forecasts.map((f) => ({
            id: f.stationId, name: f.name, issue: new Date(f.issue).toISOString(), samples: f.rows.size,
          }));
        } catch (e) {
          result.points = e.message;
        }
        return result;
      }),
    );
  } finally {
    await browser.close();
  }
})();
