// Load the local map renderer only on opening the observation panel.
// OpenFreeMap supplies vector tiles. Streets and place names render above the heat layer.
globalThis.ObservationBasemap = (() => {
  const $ = (id) => document.getElementById(id);
  const host = 'https://tiles.openfreemap.org';
  const coord = (p) => [p.lon, p.lat];
  let loading;
  function library() {
    if (!loading)
      loading = new Promise((resolve, reject) => {
        const base = document.body.dataset.root + 'vendor/maplibre/maplibre-gl.';
        const css = document.createElement('link'),
          script = document.createElement('script');
        css.rel = 'stylesheet';
        css.href = base + 'css';
        script.src = base + 'js';
        script.onload = () => resolve(globalThis.maplibregl);
        script.onerror = () => {
          loading = null;
          reject(Error('Kartenmodul fehlt'));
        };
        document.head.append(css, script);
      });
    return loading;
  }
  function style() {
    const layers = [{ id: 'base', type: 'background', paint: { 'background-color': '#1a2c3b' } }];
    const add = (id, type, source, paint, extra = {}) =>
      layers.push({ id, type, source: 'osm', 'source-layer': source, paint, ...extra });
    const match = (...classes) => ['match', ['get', 'class'], classes, true, false];
    const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
    add(
      'wood',
      'fill',
      'landcover',
      { 'fill-color': '#254a46', 'fill-opacity': 0.78 },
      { filter: match('wood', 'grass') },
    );
    add('parks', 'fill', 'park', { 'fill-color': '#215048', 'fill-opacity': 0.48 });
    add(
      'towns',
      'fill',
      'landuse',
      { 'fill-color': '#354157' },
      { filter: match('residential', 'industrial', 'commercial', 'retail') },
    );
    add('water', 'fill', 'water', { 'fill-color': '#12375a', 'fill-outline-color': '#467395' });
    add('streams', 'line', 'waterway', { 'line-color': '#4575a0', 'line-width': zoom(8, 0.5, 14, 2) });
    add(
      'buildings',
      'fill',
      'building',
      { 'fill-color': '#91a1ac', 'fill-opacity': 0.45 },
      { minzoom: 13 },
    );
    add(
      'border',
      'line',
      'boundary',
      { 'line-color': '#d5bbf0', 'line-width': 1.2, 'line-dasharray': [4, 3], 'line-opacity': 0.8 },
      { filter: ['<=', ['get', 'admin_level'], 4] },
    );
    add(
      'paths',
      'line',
      'transportation',
      { 'line-color': '#c6d6c6', 'line-width': 1.2, 'line-dasharray': [3, 2], 'line-opacity': 0.78 },
      { minzoom: 13, filter: match('path', 'track') },
    );
    add(
      'roads',
      'line',
      'transportation',
      {
        'line-color': '#aabbcf',
        'line-opacity': zoom(9, 0.28, 14, 0.86),
        'line-width': zoom(9, 0.5, 12, 1.15, 17, 5),
      },
      { minzoom: 9, filter: match('minor', 'tertiary', 'service', 'unclassified', 'residential') },
    );
    const main = match('motorway', 'trunk', 'primary', 'secondary');
    add(
      'casing',
      'line',
      'transportation',
      { 'line-color': '#152b46', 'line-width': zoom(6, 1, 11, 3, 17, 10), 'line-opacity': 0.65 },
      { filter: main },
    );
    add(
      'highways',
      'line',
      'transportation',
      {
        'line-color': ['case', match('motorway', 'trunk'), '#f0c894', '#cbd4df'],
        'line-width': zoom(6, 0.5, 11, 1.35, 17, 7),
        'line-opacity': 0.86,
      },
      { filter: main },
    );
    const text = {
      'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name'], ['get', 'name:latin']],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
    };
    const ink = { 'text-color': '#f2f7ff', 'text-halo-color': '#102035', 'text-halo-width': 1.8 };
    add('streets', 'symbol', 'transportation_name', ink, {
      minzoom: 12,
      layout: { ...text, 'symbol-placement': 'line', 'symbol-spacing': 400, 'text-size': 11 },
    });
    add('places', 'symbol', 'place', ink, {
      filter: match('city', 'town', 'village', 'suburb', 'hamlet', 'neighbourhood', 'country', 'state'),
      layout: {
        ...text,
        'text-anchor': 'top',
        'text-offset': ['case', match('city'), ['literal', [0, 1.35]], ['literal', [0, 0]]],
        'text-size': zoom(
          5,
          ['case', match('city', 'country'), 13, 10],
          11,
          ['case', match('city'), 19, match('town'), 14, 12],
          16,
          16,
        ),
        'text-padding': 5,
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 20],
        'text-letter-spacing': 0.02,
      },
    });
    return {
      version: 8,
      glyphs: host + '/fonts/{fontstack}/{range}.pbf',
      sources: { osm: { type: 'vector', url: host + '/planet' } },
      layers,
    };
  }
  function create(onPoint, onChoose) {
    let map,
      engine,
      destroyed = false,
      ready = false,
      markers = [],
      pending,
      canvas,
      cloudLayer,
      cloudStatus,
      area,
      latest,
      focusKey;
    function error(text) {
      $('obsMapError').textContent = text;
      $('obsMapError').hidden = !text;
    }
    function report() {
      if (!map) return;
      // A keyboard pan should reveal the center action at every zoom level.
      const centre = map.project(map.getCenter()),
        origin = map.project(coord(area.center));
      $('obsHere').hidden = centre.dist(origin) < 36;
    }
    function fit() {
      if (!map || !area) return;
      const [[w, n], , [e, s]] = area.corners;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: 10, duration: 0, maxZoom: 14 },
      );
      report();
    }
    function focus(center, radius) {
      const key = SiteProfile.key(center) + '/' + radius;
      if (key === focusKey) return;
      focusKey = key;
      area = { center, radius, ...ObservationHeat.region(center, radius) };
      heat(null);
      fit();
    }
    function heat(data) {
      pending = data;
      if (!ready) return;
      if (!data) {
        if (map.getLayer('heat')) map.setLayoutProperty('heat', 'visibility', 'none');
        return;
      }
      const source = map.getSource('heat');
      canvas ??= document.createElement('canvas');
      canvas.width = canvas.height = data.size;
      canvas.getContext('2d').putImageData(new ImageData(data.pixels, data.size, data.size), 0, 0);
      if (!source) {
        map.addSource('heat', { type: 'canvas', canvas, coordinates: data.corners, animate: false });
        map.addLayer(
          {
            id: 'heat',
            type: 'raster',
            source: 'heat',
            paint: { 'raster-fade-duration': 0, 'raster-opacity': 0.87 },
          },
          'water',
        );
      } else {
        source.setCoordinates(data.corners);
        source.play();
        source.pause();
        map.setLayoutProperty('heat', 'visibility', 'visible');
        map.triggerRepaint();
      }
    }
    function clouds(status) {
      cloudStatus = status;
      if (!status) {
        cloudLayer?.close();
        cloudLayer = null;
      } else if (ready) {
        cloudLayer ??= ObservationClouds.create(map, status, () => latest.entries[latest.selected].c);
        cloudLayer.update();
      }
    }
    function update(entries, selected, q) {
      latest = { entries, selected, q };
      const point = q.s.component || q.point;
      $('obsBearing').textContent = point
        ? 'Blick ' + ObservationView.deg(point.az) + ' ' + ObservationView.dir(point.az)
        : 'Blick rundum';
      if (q.point?.distance)
        $('obsBearing').textContent += ' · ' + ObservationView.num(q.point.distance, 0) + ' km Entfernung';
      if (!map) return;
      while (markers.length > entries.length) markers.pop().remove();
      entries.forEach(({ c }, i) => {
        let marker = markers[i];
        if (!marker) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'obsPin';
          el.innerHTML = '<span>' + (i || 'A') + '</span><i></i>';
          el.onclick = (ev) => {
            ev.stopPropagation();
            onChoose(i);
          };
          marker = new engine.Marker({ element: el, anchor: 'center', subpixelPositioning: true })
            .setLngLat(coord(c.place))
            .addTo(map);
          markers.push(marker);
        }
        const button = marker.getElement();
        button.setAttribute(
          'aria-label',
          (i ? 'Vergleichsort ' + i : 'Ausgangspunkt') + ' · ' + c.place.title,
        );
        button.setAttribute('aria-pressed', String(i === selected));
        button.querySelector('i').hidden = !point || i !== selected || point.alt < 0;
        button.style.setProperty('--az', (point?.az || 0) + 'deg');
        marker.setLngLat(coord(c.place));
      });
    }
    function inspect({ lng, lat }) {
      onPoint({ lon: lng, lat });
    }
    function reset() {
      cloudLayer?.close();
      cloudLayer = null;
      if (map) map.remove();
      map = null;
      ready = false;
      canvas = null;
      markers = [];
    }
    async function start() {
      error('');
      try {
        engine = await library();
        if (destroyed) return;
        const instance = (map = new engine.Map({
          container: 'obsMap',
          style: style(),
          center: coord(area.center),
          zoom: 9,
          minZoom: 3,
          maxZoom: 18,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          maxPitch: 0,
          renderWorldCopies: true,
          canvasContextAttributes: { preserveDrawingBuffer: true },
          locale: {
            'Map.Title': 'Beobachtungskarte',
            'Map.Description': 'Mit Pfeiltasten verschieben. Mit Plus und Minus zoomen.',
          },
        }));
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation();
        map.scrollZoom.disable();
        map
          .getCanvas()
          .setAttribute(
            'aria-label',
            'Umgebungskarte · Mit Pfeiltasten verschieben, mit Plus und Minus zoomen',
          );
        map.addControl(new engine.ScaleControl({ unit: 'metric', maxWidth: 80 }), 'bottom-left');
        map.on('error', (ev) => {
          if (map !== instance) return;
          if (ev.sourceId === 'osm' || !map.isSourceLoaded('osm'))
            error('Grundkarte unvollständig. Verbindung prüfen oder erneut laden.');
        });
        map.on('sourcedata', (ev) => {
          if (map === instance && ev.sourceId === 'osm' && ev.tile?.state === 'loaded' && ev.isSourceLoaded)
            error('');
        });
        map.on('style.load', () => {
          if (map !== instance) return;
          ready = true;
          heat(pending);
          clouds(cloudStatus);
        });
        map.on('moveend', report);
        map.on('click', (ev) => {
          if (!ev.originalEvent.target.closest('.obsPin')) inspect(ev.lngLat.wrap());
        });
        fit();
        if (latest) update(latest.entries, latest.selected, latest.q);
      } catch {
        if (!destroyed)
          error(
            'Grundkarte nicht verfügbar. Prüfe die Verbindung und die WebGL-Unterstützung deines Browsers.',
          );
      }
    }
    $('obsPlus').onclick = () => map?.zoomIn();
    $('obsMinus').onclick = () => map?.zoomOut();
    $('obsCenter').onclick = () => {
      onChoose(0);
      fit();
    };
    $('obsHere').onclick = () => {
      if (map) {
        inspect(map.getCenter().wrap());
        $('obsHere').hidden = true;
      }
    };
    $('obsRetryMap').onclick = () => {
      reset();
      start();
    };
    const observer = new ResizeObserver(() => {
      if (map && $('obsMap').clientWidth) map.resize();
    });
    observer.observe($('obsMap'));
    start();
    return {
      focus,
      update,
      heat,
      clouds,
      fit,
      water(p) {
        if (!ready || !map.getLayer('water')) return false;
        const a = map.project(coord(p));
        return map.queryRenderedFeatures(a, { layers: ['water', 'buildings'] }).length > 0;
      },
      close() {
        destroyed = true;
        observer.disconnect();
        reset();
        for (const id of ['obsPlus', 'obsMinus', 'obsCenter', 'obsHere', 'obsRetryMap'])
          $(id).onclick = null;
      },
    };
  }
  return { create };
})();
