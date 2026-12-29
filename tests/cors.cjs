const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    page.on('console', (m) => console.log(m.text()));
    await page.goto(process.argv[2] || 'http://localhost:8473/');
    console.log(
      await page.evaluate(async () => {
        const base = 'https://laufwetter.de/api/';
        const result = { origin: location.origin, now: new Date().toISOString() };
        // Reviewed index entry also allows an independent station probe if the index fails.
        let file = 'Hamburg.json';
        for (const key of ['index', 'station']) {
          const url = new URL(key === 'index' ? 'location-index.json' : file, base);
          try {
            const r = await fetch(url, { credentials: 'omit', redirect: 'error' });
            const data = await r.json();
            if (key === 'index') file = data.find((e) => e.title === 'Hamburg').url;
            const { timeseries, ...metadata } = data;
            result[key] = {
              url: r.url,
              status: r.status,
              type: r.type,
              ...(timeseries
                ? {
                    metadata,
                    samples: timeseries.length,
                    first: timeseries[0],
                    last: timeseries.at(-1).time,
                  }
                : { entries: data.length, file }),
            };
          } catch (e) {
            result[key] = url + ' ' + e.message;
          }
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
