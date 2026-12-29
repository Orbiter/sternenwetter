// Small, deterministic examples of the Laufwetter autocomplete response.
const rows = {
  ber: [['Berlin', 52.52, 13.41, 3426, 'Berlin'], ['Bern', 46.95, 7.45, 121]],
  ham: [['Hamburg', 53.55, 9.99, 1973]],
  mun: [['Munich', 48.14, 11.58, 1505], ['Münster', 51.96, 7.63, 308]],
  pot: [['Potsdam', 52.4, 13.07, 184]],
  pin: [['Pinneberg', 53.66, 9.8, 40], ['Pinkafeld', 47.37, 16.12, 5]],
  spi: [['Spiekeroog', 53.77, 7.69, 0]],
  wie: [['Wien', 48.21, 16.37, 1691], ['Wiesbaden', 50.09, 8.24, 288]],
  zur: [['Zürich', 47.37, 8.55, 415]],
};
module.exports = async function mockSearch(page, intercept) {
  await page.route('https://laufwetter.de/js/autocomplete/**', async (route) => {
    const url = new URL(route.request().url());
    const key = /^\/js\/autocomplete\/([a-z]{3})\.json$/.exec(url.pathname)?.[1];
    if (!key || url.search || route.request().headers().referer) throw Error('Unexpected search request');
    if (await intercept?.(key, route)) return;
    await route.fulfill({ json: rows[key] || [], headers: { 'Access-Control-Allow-Origin': '*' } });
  });
};
