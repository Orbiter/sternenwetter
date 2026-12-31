// Mirror the production byte offsets, including non-ASCII station names.
function archiveFor(stations, issueTime, rows) {
  const index = [], ranges = new Map(), chunks = [];
  let offset = 0;
  for (const { stationId, name, lat, lon, elevation, timezone, title } of stations) {
    const timeseries = typeof rows === 'function' ? rows(title) : rows;
    const bytes = Buffer.from(JSON.stringify({ stationId, name, lat, lon, elevation, timezone, issueTime, timeseries }));
    index.push({ id: stationId, lat, lon, elevation, issueTime, offset, length: bytes.length });
    ranges.set(`bytes=${offset}-${offset + bytes.length - 1}`, { bytes, title });
    chunks.push(bytes);
    offset += bytes.length;
  }
  return {
    files: () => [
      { name: 'index.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(index)) },
      { name: 'points.bin', mimeType: 'application/octet-stream', buffer: Buffer.concat(chunks) },
    ],
    async serve(route, delay) {
      const url = route.request().url();
      const headers = { 'Access-Control-Allow-Origin': '*' };
      if (url === 'https://laufwetter.de/api/points/index.json') return route.fulfill({ json: index, headers });
      if (url !== 'https://laufwetter.de/api/points/points.bin') return route.abort();
      const range = route.request().headers().range;
      const { bytes, title } = ranges.get(range);
      if (delay) await delay(title);
      headers['Content-Range'] = 'bytes ' + range.slice(6) + '/' + offset;
      return route.fulfill({ status: 206, headers, body: bytes });
    },
  };
}
module.exports = archiveFor;
