importScripts(
  '../vendor/astronomy.js',
  '../vendor/satellite.js',
  'sky-events.js',
  'satellite-sources.js',
  'satellite-passes.js',
);
onmessage = ({ data }) =>
  SatellitePasses.calculate(data, (msg) => {
    const buffers = msg.batch.flatMap((r) => r.passes.map((p) => p.values.buffer));
    postMessage(msg, buffers);
  });
