// Reviewed German dark-sky parks, islands, communities and regional initiatives.
// The nearest named station provides a regional fallback for the point forecast.
globalThis.Sternenparks = (() => {
  const list = [
    {
      id: 'sternenpark_westhavelland',
      title: 'Sternenpark Westhavelland',
      category: 'Sternenreservat (Dark Sky Reserve)',
      shortCategory: 'Sternenreservat',
      region: 'Brandenburg / Sachsen-Anhalt',
      certified: 2014,
      lat: 52.733,
      lon: 12.222,
      elevation: 26,
      timezone: 'Europe/Berlin',
      note: 'Deutschlands erstes International Dark Sky Reserve rund um Gülpe, bekannt für außergewöhnlich dunkle Nächte und eine klar strukturierte Milchstraße.',
      source: 'https://darksky.org/places/westhavelland-dark-sky-reserve/',
      keywords: 'Sternenpark Sternenreservat Gülpe Havelland Brandenburg DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_rhoen',
      title: 'Sternenpark Rhön',
      category: 'Sternenreservat (Dark Sky Reserve)',
      shortCategory: 'Sternenreservat',
      region: 'Bayern / Hessen / Thüringen',
      certified: 2014,
      lat: 50.498,
      lon: 9.936,
      elevation: 950,
      timezone: 'Europe/Berlin',
      note: 'Das UNESCO-Biosphärenreservat im Dreiländereck bietet freie Mittelgebirgshorizonte und ausgewiesene Himmelsschauplätze rund um die Wasserkuppe.',
      source: 'https://darksky.org/places/rhoen-dark-sky-reserve/',
      keywords: 'Sternenpark Sternenreservat Rhön Wasserkuppe Hessen Bayern Thüringen DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_eifel',
      title: 'Sternenpark Nationalpark Eifel',
      category: 'Sternenpark (Dark Sky Park)',
      shortCategory: 'Sternenpark',
      region: 'Nordrhein-Westfalen',
      certified: 2014,
      lat: 50.585,
      lon: 6.447,
      elevation: 460,
      timezone: 'Europe/Berlin',
      note: 'Deutschlands erster International Dark Sky Park rund um Vogelsang IP, mit klaren Nachthimmeln trotz der Nähe zum Rheinland.',
      source: 'https://darksky.org/places/eifel-dark-sky-park/',
      keywords: 'Sternenpark Nationalpark Eifel Vogelsang NRW Nordrhein-Westfalen DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_winklmoosalm',
      title: 'Sternenpark Winklmoos-Alm',
      category: 'Sternenpark (Dark Sky Park)',
      shortCategory: 'Sternenpark',
      region: 'Bayern (Chiemgauer Alpen)',
      certified: 2018,
      lat: 47.661,
      lon: 12.583,
      elevation: 1160,
      timezone: 'Europe/Berlin',
      note: 'Deutschlands erster alpiner Sternenpark oberhalb von Reit im Winkl auf rund 1.160 m Höhe mit transparenter Bergluft.',
      source: 'https://darksky.org/places/winklmoos-alm-dark-sky-park/',
      keywords: 'Sternenpark Winklmoosalm Winklmoos-Alm Reit im Winkl Alpen Chiemgau Bayern DarkSky',
      park: true,
    },
    {
      id: 'sterneninsel_pellworm',
      title: 'Sterneninsel Pellworm',
      category: 'Sternengemeinde (Dark Sky Community)',
      shortCategory: 'Sterneninsel',
      region: 'Schleswig-Holstein (Nordsee)',
      certified: 2021,
      lat: 54.517,
      lon: 8.633,
      elevation: 2,
      timezone: 'Europe/Berlin',
      note: 'Nordfriesische Wattenmeer-Insel mit konsequentem Lichtschutz, freiem Meerhorizont und sehr geringer Aufhellung über der Nordsee.',
      source: 'https://darksky.org/places/pellworm-dark-sky-community/',
      keywords: 'Sterneninsel Sternenpark Pellworm Nordsee Wattenmeer Schleswig-Holstein DarkSky',
      park: true,
    },
    {
      id: 'sterneninsel_spiekeroog',
      title: 'Sterneninsel Spiekeroog',
      category: 'Sternengemeinde (Dark Sky Community)',
      shortCategory: 'Sterneninsel',
      region: 'Niedersachsen (Nordsee)',
      certified: 2021,
      lat: 53.77,
      lon: 7.7,
      elevation: 5,
      timezone: 'Europe/Berlin',
      note: 'Autofreie ostfriesische Insel mit verbindlicher Lichtleitlinie für einen natürlichen Nachthimmel über Dünen und Wattenmeer.',
      source: 'https://darksky.org/places/spiekeroog-dark-sky-community/',
      keywords: 'Sterneninsel Sternenpark Spiekeroog Nordsee Ostfriesland Niedersachsen DarkSky',
      park: true,
    },
    {
      id: 'sternendorf_eiweiler',
      title: 'Sternendorf Eiweiler',
      category: 'Sternengemeinde (Dark Sky Community)',
      shortCategory: 'Sternendorf',
      region: 'Saarland (Nohfelden)',
      certified: 2024,
      lat: 49.588,
      lon: 7.058,
      elevation: 390,
      timezone: 'Europe/Berlin',
      note: 'Zertifiziertes Sternendorf in der Gemeinde Nohfelden nahe der Sternwarte Peterberg mit umgerüsteter, sternenfreundlicher Straßenbeleuchtung.',
      source: 'https://darksky.org/places/eiweiler-dark-sky-community/',
      keywords: 'Sternendorf Sternenpark Eiweiler Nohfelden Peterberg Saarland DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_bayerischer_wald',
      title: 'Sternenpark Bayerischer Wald',
      category: 'Sternenpark (Dark Sky Park)',
      shortCategory: 'Sternenpark',
      region: 'Bayern',
      certified: 2025,
      lat: 48.958,
      lon: 13.4,
      elevation: 780,
      timezone: 'Europe/Berlin',
      note: 'Weitläufiges Nachtschutzgebiet aus Nationalpark und Naturpark Bayerischer Wald entlang der Grenze zu Tschechien.',
      source: 'https://darksky.org/places/bavarian-forest-dark-sky-park/',
      keywords: 'Sternenpark Bayerischer Wald Nationalpark Bayern Arber DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_nossentiner_schwinzer_heide',
      title: 'Sternenpark Nossentiner/Schwinzer Heide',
      category: 'Sternenpark (Dark Sky Park)',
      shortCategory: 'Sternenpark',
      region: 'Mecklenburg-Vorpommern',
      certified: 2026,
      lat: 53.596,
      lon: 12.238,
      elevation: 62,
      timezone: 'Europe/Berlin',
      note: 'Norddeutschlands erster zertifizierter Sternenpark mit dünn besiedelten Wäldern, Seen und dunklem Nachthimmel in Mecklenburg-Vorpommern.',
      source: 'https://darksky.org/places/nossentiner-schwinzer-heide-dark-sky-park/',
      keywords: 'Sternenpark Nossentiner Schwinzer Heide Mecklenburg-Vorpommern Seenplatte DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_kyritz_ruppiner_heide',
      title: 'Sternenpark Kyritz-Ruppiner Heide',
      category: 'Sternenpark (Dark Sky Park)',
      shortCategory: 'Sternenpark',
      region: 'Brandenburg',
      certified: 2026,
      lat: 53.095,
      lon: 12.548,
      elevation: 58,
      timezone: 'Europe/Berlin',
      note: 'Weite, unzerschnittene Heidelandschaft im Norden Brandenburgs mit besonders offenem Horizont und sehr geringer Lichtverschmutzung.',
      source: 'https://darksky.org/places/kyritz-ruppiner-heide-dark-sky-park/',
      keywords: 'Sternenpark Kyritz Ruppiner Heide Brandenburg Ostprignitz DarkSky',
      park: true,
    },
    {
      id: 'sternenpark_schwaebische_alb',
      title: 'Sternenpark Schwäbische Alb',
      category: 'Regionale Initiative',
      shortCategory: 'Regionale Initiative',
      region: 'Baden-Württemberg (Römerstein)',
      certified: null,
      initiative: true,
      lat: 48.476,
      lon: 9.566,
      elevation: 785,
      timezone: 'Europe/Berlin',
      note: 'Regionale Lichtschutz-Initiative mit ausgewiesenen Sternguckerplätzen auf der Albhochfläche (z. B. Römerstein-Zainingen), noch ohne DarkSky-International-Zertifikat.',
      source: 'https://www.sternenpark-schwaebische-alb.de/',
      keywords: 'Sternenpark Schwäbische Alb Römerstein Zainingen Baden-Württemberg Initiative',
      park: true,
    },
    {
      id: 'bismarckturm_grimma',
      title: 'Bismarckturm Grimma (Jutta-Turm)',
      category: 'Sternenguckerturm (Lokale Initiative)',
      shortCategory: 'Sternenguckerturm',
      region: 'Sachsen (Landkreis Leipzig)',
      certified: null,
      initiative: true,
      lat: 51.217,
      lon: 12.753,
      elevation: 185,
      timezone: 'Europe/Berlin',
      note: 'Historischer Aussichtsturm (Jutta-Turm) im Jutta-Park bei Grimma-Kaditzsch (ca. 169 m ü. NHN, Plattform in 15,75 m Höhe) – vorgesehener Beobachtungsplatz für eine lokale Sternengucker-Initiative im Muldental.',
      source: 'https://de.wikipedia.org/wiki/Bismarckturm_(Grimma)',
      keywords: 'Sternenguckerturm Sternenpark Bismarckturm Jutta-Turm Juttaturm Jutta-Park Grimma Kaditzsch Höfgen Muldental Leipzig Sachsen Initiative',
      park: true,
    },
  ];

  // Existing Laufwetter stations that are themselves certified Dark Sky Communities.
  const stationBadges = {
    fulda: {
      id: 'fulda',
      title: 'Sternenstadt Fulda',
      category: 'Sternengemeinde (Dark Sky Community)',
      shortCategory: 'Sternenstadt',
      region: 'Hessen',
      certified: 2019,
      note: 'Zertifizierte Sternenstadt am Rand der Rhön mit kommunaler Lichtschutzsatzung gegen störendes Streulicht.',
      source: 'https://darksky.org/places/fulda-dark-sky-community/',
      keywords: 'Sternenstadt Sternenpark Fulda Hessen Rhön DarkSky',
    },
  };

  const byIdMap = new Map(list.map((p) => [p.id, p]));
  const all = () => list;
  const byId = (id) => (id ? byIdMap.get(String(id).toLowerCase()) || null : null);
  function badge(place) {
    if (!place) return null;
    if (place.park) return place;
    if (place.geo && place.title === 'Fulda') return stationBadges.fulda;
    if (!place.id && !place.url) return null;
    const key = globalThis.Places ? Places.id(place) : place.id || place.url?.slice(0, -5).toLowerCase();
    return Object.hasOwn(stationBadges, key) ? stationBadges[key] : null;
  }
  const searchText = (place) => {
    const info = badge(place);
    return info ? `${info.region} ${info.category} ${info.keywords || ''}` : '';
  };
  const resolve = (id, stations = globalThis.Catalog || []) =>
    stations.find((p) => Places.id(p) === id) || byId(id);
  const stationFor = (place, stations = globalThis.Catalog || []) =>
    place?.park || place?.geo ? Places.nearest(place, stations) : place;

  return { all, byId, badge, searchText, resolve, stationFor, stationBadges };
})();

if (typeof module !== 'undefined') module.exports = globalThis.Sternenparks;
