globalThis.icon = (name, size = 20) => {
  const paths = {
    orbit:
      'M17 7a7 7 0 1 1-10 10M5 13a7 7 0 0 1 8-8M2 19C0 16 16 1 20 3s-13 20-18 16ZM20 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    iss: 'm7 11 6-6 6 6-6 6zM9 9 5 5m10 10 4 4M2 7l5-5 3 3-5 5zM14 19l5-5 3 3-5 5zM9 15l-4 4m-2-4a6 6 0 0 0 6 6M16 8l5-5',
    comet: 'M12 12a5.6 5.6 0 1 1-8 8 5.6 5.6 0 0 1 8-8Zm-8 .3L16 2m-4.3 18L22 8M14 10l6-6M6.5 16.8l.8.8',
    meteor: 'M2 14 14 2m-4 12L21 3m-6 12 4-4M7 14l1.2 3.8L12 19l-3.8 1.2L7 24l-1.2-3.8L2 19l3.8-1.2z',
    eclipse: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15 3.5a9.5 9.5 0 0 0 0 17',
    telescope: 'M2 12l3 5 5-3-3-5-5 3ZM7 9l11-6 4 7-12 5M12 14v3m-4 5 4-5 4 5',
    filters:
      'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h11m4 0h3M7 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0m7 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0m-1 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
    reset: 'M3 4v6h6M3.5 10a9 9 0 1 1 1.5 7',
    pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    down: 'm6 9 6 6 6-6',
    prev: 'm15 6-6 6 6 6',
    next: 'm9 6 6 6-6 6',
    play: 'M6 4l13 8-13 8z',
    pause: 'M8 5v14M16 5v14',
    latest: 'M5 5l10 7-10 7zM19 5v14',
    link: 'M9.5 14a5 5 0 0 0 7 0l3.5-3.5a5 5 0 0 0-7-7l-2 2M14.5 10a5 5 0 0 0-7 0L4 13.5a5 5 0 0 0 7 7l2-2',
    moon: 'M21 13A9 9 0 0 1 11 3a9.3 9.3 0 1 0 10 10Z',
    share:
      'M8 11l8-5m-8 7 8 5m5-13a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    menu: 'M3 5h18M3 12h18M3 19h18',
    close: 'M5 5l14 14M19 5 5 19',
    calendar: 'M5 5h14q2 0 2 2v13q0 1-2 1H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    map: 'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3zM9 2v17M15 5v17',
    locate:
      'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16.5 7.5l-3 6-6 3 3-6z',
    angle: 'M2 19h20M3 19 18 4M14 19a11 11 0 0 0-3.2-7.8',
    cloud: 'M6 19a5 5 0 0 1-1-10 7 7 0 0 1 13.5 1.5A4.3 4.3 0 0 1 18 19Z',
    expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    table: 'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11',
    star: 'm12 2 3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5.5 5.5',
    location: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2',
    print: 'M6 8V3h12v5M6 18H2V8h20v10h-4M6 14h12v8H6zM17 11h1',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.5',
    sky: 'M2 18a10 10 0 0 1 20 0H2zm10-6v4m-2-2h4M5 3v4M3 5h4M18 2v4m-2-2h4',
    arrow: 'm12 2 8 19-8-4-8 4z',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    drop: 'M12 2c2 4 7 9 7 13a7 7 0 0 1-14 0c0-4 5-9 7-13Z',
    camera: 'M4 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  };
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
};

// A separate symbol layer leaves the upper part of each hour for the sky track.
globalThis.weatherIcon = (() => {
  const stars =
    '<path fill="#ffe2a1" d="M8 3Q8.7 9 14 10Q8.7 11 8 17Q7.3 11 2 10Q7.3 9 8 3Z M17 1Q17.5 4 20.5 5Q17.5 5.5 17 9Q16.5 5.5 13.5 5Q16.5 4 17 1Z"/><circle fill="#fff5d5" cx="18" cy="14" r="1.25"/>';
  const sun =
    '<g stroke="#ffda87" stroke-width="1.7" stroke-linecap="round"><circle fill="#ffda87" cx="12" cy="10" r="4"/><path d="M12 1v1.5M12 17.5V19M3 10h1.5M19.5 10H21M5.6 3.6l1 1m10.8 10.8 1 1M5.6 16.4l1-1m10.8-10.8 1-1"/></g>';
  const cloud = '<path d="M6 17a4.5 4.5 0 0 1-.4-9A6.5 6.5 0 0 1 18 9a4 4 0 1 1 .5 8Z"/>';
  const layers =
    '<g transform="translate(-.6 -1.7) scale(.93)" fill="#8da6c8">' +
    cloud +
    '</g><g transform="translate(2 4.2) scale(.91)" fill="#d3dded" stroke="#435878" stroke-width="1.1">' +
    cloud +
    '</g>';
  const shapes = {
    unknown: '<path d="M9 10h6" stroke="#8193ae" stroke-width="1.8" stroke-linecap="round"/>',
    cloudy: '<g fill="#c6d6ef">' + cloud + '</g>',
    overcast: layers,
  };
  return (kind, rain = 0, day = false) => {
    const sky = day ? sun : stars;
    const shape =
      kind === 'clear'
        ? sky
        : kind === 'partial'
          ? '<g transform="translate(-.5 0) scale(.84)">' +
            sky +
            '</g><g transform="translate(6.5 5) scale(.73)" fill="#dce8f9" stroke="#405878" stroke-width="1.1">' +
            cloud +
            '</g>'
          : shapes[kind];
    const drops =
      rain > 0
        ? '<path class="precip" fill="none" stroke="#65d1ff" stroke-width="2.2" stroke-linecap="round" d="' +
          (rain >= 0.1 ? 'M7 18.5l-1.6 3M12.5 18.5l-1.6 3M18 18.5l-1.6 3' : 'M12.5 18.5l-1.6 3') +
          '"/>'
        : '';
    return (
      '<svg class="weatherIcon ' +
      kind +
      '" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><g transform="' +
      (rain > 0 ? 'translate(1.2 -1.2) scale(.9)' : 'translate(0 2)') +
      '">' +
      shape +
      '</g>' +
      drops +
      '</svg>'
    );
  };
})();
