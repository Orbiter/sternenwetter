// Static observing guides use a fixed comparison year. The browser computes
// the selected night, chart hour and weather independently of the build date.
const year = 2026;
function placeGuide(city, twilight, parksGuideURL) {
  const { title, timezone: zone } = city;
  const sky = Ephemeris.create(city);
  const T = NightTime;
  const day = (t) => T.fmt(t, zone, { day: 'numeric', month: 'long' });
  const clock = (t) => t ? T.clock(t, zone) : '–';
  const dusk = (start) => sky.crossings('Sun', start, T.noon(start, zone, 1), -1, -18)[0];
  const nights = [2, 5, 8, 11].map((month) => {
    const start = T.noon(Date.UTC(year, month, 21, 12), zone);
    const down = dusk(start);
    const [up] = sky.crossings('Sun', start, T.noon(start, zone, 1), 1, -18);
    const minutes = down && up ? Math.round((up - down) / 60000) : 0;
    const duration = minutes ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : 'Keine';
    return { start, down, up, duration };
  });
  const june = nights[1];
  const rows = nights.map(({ start, down, up, duration }) =>
    `<tr><td>${day(start)}</td><td>${clock(down)}</td><td>${clock(up)}</td><td>${duration}</td></tr>`).join('');
  const table = `<table><caption>Astronomische Dunkelheit · Vergleichsjahr ${year}</caption><thead><tr><th>Abend</th><th>Beginn</th><th>Ende</th><th>Dauer</th></tr></thead><tbody>${rows}</tbody></table>
    <p>Die Sonne steht in diesen Zeiten mehr als 18° unter dem Horizont. Ein Strich bedeutet, dass sie diese Grenze in der Nacht nicht erreicht.</p>`;
  const degrees = (value) => value.toLocaleString('de-DE') + '°';
  if (city.park) {
    const station = Sternenparks.stationFor(city, Catalog);
    const km = Places.distance(city, station).toFixed(1).replace('.', ',');
    const status = city.certified
      ? `${city.category} · von DarkSky International seit ${city.certified} zertifiziert`
      : `${city.category} · ohne DarkSky-International-Zertifikat`;
    return `<h2>${title}</h2>
    <p class="parkTag">${icon('meteor', 18)}<span>${status}</span></p>
    <p>${city.note}</p>
    <p>Wir berechnen Himmelspositionen, Dämmerung und Beobachtungskarte direkt für ${degrees(city.lat)} Nord, ${degrees(city.lon)} Ost und ${city.elevation} m Höhe (${zone}). Für die Wetterprognose gewichten wir bis zu drei nahe MOSMIX-Punkte. Bei fehlenden Punktdaten ist <strong>${station.title}</strong> die nächste regionale Ersatzstation (${km} km entfernt).</p>
    ${table}
    <p><a href="../${parksGuideURL}#guide">Was ist ein Sternenpark?</a> · <a href="${city.source}" rel="noreferrer" target="_blank">Offizielle Informationen ↗</a></p>`;
  }
  let heading, summer;
  if (june.down) {
    heading = `Wann wird es im Juni in ${title} richtig dunkel?`;
    summer = `In der Nacht vom 21. auf den 22. Juni ${year} wird es in ${title} erst nach Mitternacht astronomisch dunkel. Von ${clock(june.down)} bis ${clock(june.up)} Uhr steht die Sonne mehr als 18° unter dem Horizont. Für lichtschwache Sterne lohnt es sich, in dieser kurzen Zeit auch auf das Mondlicht zu achten.`;
  } else {
    // Label each night by its local evening, including crossings after midnight.
    function edge(step) {
      let start = june.start;
      for (let i = 0; i < 183; i++) {
        const next = T.noon(start, zone, step);
        if (dusk(next)) return day(start);
        start = next;
      }
      throw Error('No astronomical dusk near June for ' + title);
    }
    heading = `Warum bleibt es im Juni in ${title} so hell?`;
    summer = `Rund um die Sommersonnenwende sinkt die Sonne in ${title} nachts keine 18° unter den Horizont. Vom ${edge(-1)} bis zum ${edge(1)} ${year} geht die Abenddämmerung direkt in die Morgendämmerung über. Helle Planeten können trotzdem sichtbar sein. Lichtschwache Sterne sind am aufgehellten Himmel schwerer zu erkennen.`;
  }
  return `<h2>${heading}</h2>
    <p>${summer}</p>
    <p>Zum Vergleich beginnt die astronomische Dunkelheit am 21. Dezember um ${clock(nights[3].down)} Uhr. Die Tabelle zeigt vier Beispielnächte in Ortszeit. Das Ende liegt jeweils am nächsten Morgen. <a href="${twilight}">Wie die astronomische Dämmerung bestimmt wird</a></p>
    ${table}
    <p>Für ${title} rechnen wir mit ${degrees(city.lat)} Nord, ${degrees(city.lon)} Ost und ${city.elevation} m Höhe bei freiem Horizont. Die Zeitzone ist ${zone}.</p>`;
}

const objects = {
  Stars: {
    title: 'Wann sehe ich heute Nacht Sterne?',
    description: 'Prüfe für deinen Ort, wann es dunkel wird und wie Mondlicht und Wolken die Sicht auf den Sternenhimmel beeinflussen.',
    intro: 'Wähle eine möglichst wolkenfreie Stunde mit wenig Mondlicht. Die Himmelskarte zeigt die Sterne zu dieser Zeit.',
    heading: 'Sterne auf der Himmelskarte finden',
    guide: 'Suche den Zenit direkt über dir. Er liegt in der Mitte der Karte. Die feinen Linien verbinden helle Sterne zu bekannten Figuren.',
    link: 'Sterne finden',
    related: '<a href="../wissen/perseiden.html">Perseiden beobachten</a>',
  },
  Moon: {
    title: 'Wo steht der Mond heute?',
    description: 'Prüfe die Mondphase und die Blickrichtung für deinen Ort. Vergleiche Mondhöhe und Bewölkung im Lauf der Nacht.',
    intro: 'Die Mondphase zeigt dir, welcher Teil der Mondscheibe beleuchtet ist. Ob du den Mond siehst, hängt auch von seiner Höhe und den Wolken ab.',
    heading: 'Den Mond am Himmel finden',
    guide: 'Vergleiche die Höhe des Mondes zu verschiedenen Stunden. Steht er noch unter dem Horizont, findest du seinen nächsten Aufgang unter der Himmelskarte.',
    link: 'Mond beobachten',
    related: '<a href="../wissen/mondfinsternis.html">Wie entsteht eine Mondfinsternis?</a>',
  },
  Mercury: {
    title: 'Wann ist Merkur sichtbar?',
    description: 'Prüfe für deinen Ort, ob Merkur am Abend oder am Morgen hoch genug steht. Finde Uhrzeit, Richtung und Höhe auf der Himmelskarte.',
    intro: 'Merkur steht oft tief in der Dämmerung. Prüfe, ob du in der angegebenen Richtung freie Sicht bis zum Horizont hast.',
    heading: 'Merkur in der Dämmerung finden',
    guide: 'Vergleiche die Stunden nach Sonnenuntergang und vor Sonnenaufgang. Wenn es dunkel genug ist, kann Merkur schon zu tief für eine Empfehlung stehen.',
    link: 'Merkur finden',
  },
  Venus: {
    title: 'Wo steht die Venus heute?',
    description: 'Finde Venus als Morgenstern oder Abendstern. Die Himmelskarte zeigt Richtung und Höhe zur passenden Ortszeit für deinen Standort.',
    intro: 'Als Abendstern steht Venus nach Sonnenuntergang im Westen, als Morgenstern vor Sonnenaufgang im Osten.',
    heading: 'Venus als Morgenstern oder Abendstern erkennen',
    guide: 'Achte auf das Datum über der Uhrzeit. Liegt die beste Sicht erst am folgenden Morgen, gehört diese Stunde noch zur selben Beobachtungsnacht.',
    link: 'Venus erkennen',
  },
  Mars: {
    title: 'Wo steht Mars heute Nacht?',
    description: 'Finde den roten Planeten an deinem Ort. Vergleiche die Richtung, die Höhe über dem Horizont und die Wolkenprognose für Mars.',
    intro: 'Suche in der angegebenen Richtung nach einem rötlichen Lichtpunkt. Die Höhe wird vom Horizont aus gemessen.',
    heading: 'Mars zwischen den Sternen erkennen',
    guide: 'Vergleiche die Anordnung der hellen Sterne um Mars mit der Himmelskarte. So kannst du prüfen, ob du den richtigen Lichtpunkt gefunden hast.',
    link: 'Mars erkennen',
  },
  Jupiter: {
    title: 'Wo steht Jupiter heute Abend?',
    description: 'Finde seine Richtung und Höhe für deinen Ort. Vergleiche die Beobachtungszeiten auf der Himmelskarte mit der Wolkenprognose.',
    intro: 'Miss die Höhe vom Horizont aus. Eine Faust am ausgestreckten Arm entspricht etwa 10°.',
    heading: 'Jupiter am Himmel finden',
    guide: 'Schau zur angegebenen Ortszeit in die angezeigte Himmelsrichtung. Suche nach einem hellen Lichtpunkt. Auf der Himmelskarte liegt der Horizont am Rand und der Punkt direkt über dir in der Mitte.',
    link: 'Jupiter finden',
    related: '<a id="jupiterMoons" href="../index.html?kategorie=mutual#special">Jupitermonde beobachten</a>',
  },
  Saturn: {
    title: 'Wo steht Saturn heute Nacht?',
    description: 'Finde Uhrzeit, Richtung und Höhe für deinen Ort. Prüfe die Wolkenprognose und erfahre, wie du Saturns Ringe sehen kannst.',
    intro: 'Mit bloßem Auge siehst du Saturn als gelblichen Lichtpunkt. Die Karte hilft dir, ihn zwischen den Sternen zu finden.',
    heading: 'Saturn und seine Ringe beobachten',
    guide: 'Suche Saturn zuerst mit bloßem Auge in der angegebenen Richtung. Vergleiche die Höhe im Lauf der Nacht, wenn Häuser oder Bäume den Blick zum Horizont verdecken.',
    link: 'Saturn beobachten',
  },
};

function objectGuide(b, info, twilight) {
  const limits = b === 'Stars'
    ? `Für Sterne prüfen wir Stunden, in denen die Sonne mindestens 12° unter dem Horizont steht. <a href="${twilight}">Astronomisch dunkel</a> wird es ab 18°. Ein heller Mond hoch am Himmel erschwert die Suche nach schwachen Sternen.`
    : `Für eine Empfehlung muss ${b === 'Moon' ? 'der Mond' : German.name[b]} mindestens 10° hoch stehen und die Sonne mindestens 6° unter dem Horizont. Dann ist die <a href="${twilight}">bürgerliche Dämmerung</a> vorbei.${b === 'Moon' ? ' Zusätzlich müssen mindestens 2 % der Mondscheibe beleuchtet sein.' : ''} Wolken oder Niederschlag können die Sicht trotzdem verhindern.`;
  return `<h2>${info.heading}</h2>
      <p>${info.guide}</p>
      <p>${German.tips[b]}</p>
      <h3>Wann lohnt sich der Blick?</h3>
      <p>${limits}</p>`;
}

module.exports = function buildObserving({ cities, parks, bodies, guideURL, parksGuideURL, page }) {
  const twilight = `../${guideURL}#guide`;
  for (const city of [...cities, ...parks]) {
    const id = Places.id(city);
    const heading = (city.park ? 'Sternenhimmel · ' : 'Sternenhimmel über ') + city.title;
    const question = `Wann wird es ${city.park ? 'hier' : 'in ' + city.title} dunkel genug für Sterne?`;
    const description = city.park
      ? `${city.title} (${city.region}) · Prüfe Dunkelheit, Mondlicht und Bewölkung für deine Beobachtungsnacht auf der Himmelskarte.`
      : question + ' Vergleiche die astronomische Dunkelheit, das Mondlicht und die Bewölkung für deine Beobachtungszeit.';
    page(`orte/${id}.html`, heading, description, placeGuide(city, twilight, parksGuideURL), id, German.slug('Stars'), city.title, {
      heading: heading.replaceAll('/', '/<wbr>'),
      intro: `<p id="nightIntro"><a href="${twilight}">${question}</a> Achte auch auf Mondlicht und Wolken.</p>`,
      actions: '<nav id="nightLinks" aria-label="Beobachtungsnacht"><a href="#nights">Nachtübersicht</a><a href="#map">Himmelskarte</a><a href="#guide">Jahresvergleich</a><a href="../ereignisse/index.html">Nächste Himmelsereignisse</a></nav>',
    });
  }
  for (const b of bodies) {
    const info = objects[b];
    const slug = German.slug(b);
    const description = info.title + ' ' + info.description;
    const related = info.related || `<a href="${twilight}">Dämmerung verstehen</a>`;
    page(`objekte/${slug}.html`, info.title, description, objectGuide(b, info, twilight), '', slug, 'Hamburg', {
      heading: info.title,
      intro: `<p id="nightIntro">${info.intro}</p>`,
      actions: `<nav id="nightLinks" aria-label="${German.name[b]} beobachten"><a href="#map">Auf der Karte zeigen</a><a href="#nights">Nachtübersicht</a><a href="#guide">${info.link}</a>${related}</nav>`,
    });
  }
};
