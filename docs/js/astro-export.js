// Multi-format exporter for "Plan the night" astrophotography schedules.
// Supports ICS, Google Calendar, N.I.N.A. target JSON, CSV, full plan JSON, and text checklists.
globalThis.AstroExport = (() => {
  const pad = (n) => String(n).padStart(2, '0');
  const isoUtc = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');

  function targetCoords(target, refTime, e) {
    if (target.kind === 'body' && e) {
      const s = e.bodySample(target.id, refTime);
      return { ra: s.ra, dec: s.dec };
    }
    return { ra: target.ra ?? 0, dec: target.dec ?? 0 };
  }

  function formatRaColon(raHours) {
    const totalSec = Math.round(((raHours % 24 + 24) % 24) * 3600);
    const h = Math.floor(totalSec / 3600) % 24;
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function formatDecColon(decDeg) {
    const sign = decDeg < 0 ? '-' : '+';
    const totalSec = Math.round(Math.abs(decDeg) * 3600);
    const d = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${sign}${pad(d)}:${pad(m)}:${pad(s)}`;
  }

  function csvEscape(val) {
    const s = String(val ?? '');
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(result, zone, e) {
    const T = globalThis.NightTime;
    const header = [
      'Objekt',
      'Katalog-ID',
      'Typ',
      'RA (J2000)',
      'Dec (J2000)',
      'Start (Lokal)',
      'Ende (Lokal)',
      'Start (UTC)',
      'Ende (UTC)',
      'Nettozeit (Min)',
      'Höhe Min (°)',
      'Höhe Max (°)',
      'Meridian-Flip (Lokal)',
      'Mondabstand Min (°)',
      'Wolken Ø (%)',
      'Wind Max (km/h)',
      'Score',
    ].join(';');

    const rows = result.schedule.map((b) => {
      const { ra, dec } = targetCoords(b.target, (b.start + b.end) / 2, e);
      const localStart = T ? T.label(b.start, zone) : new Date(b.start).toISOString();
      const localEnd = T ? T.label(b.end, zone) : new Date(b.end).toISOString();
      const flipLabel = b.meridianFlip
        ? T
          ? T.label(b.meridianFlip.at, zone)
          : new Date(b.meridianFlip.at).toISOString()
        : '';
      return [
        b.target.name,
        b.target.id,
        b.target.type || '',
        formatRaColon(ra),
        formatDecColon(dec),
        localStart,
        localEnd,
        new Date(b.start).toISOString(),
        new Date(b.end).toISOString(),
        b.netMinutes,
        b.minAlt,
        b.maxAlt,
        flipLabel,
        b.minMoonSep,
        b.avgCloud ?? '',
        b.maxWind ?? '',
        b.avgScore,
      ]
        .map(csvEscape)
        .join(';');
    });
    return '\uFEFF' + [header, ...rows].join('\n') + '\n';
  }

  // N.I.N.A. compatible target list JSON (Simple Sequencer / Framing import)
  function toNINA(result, e) {
    return JSON.stringify(
      {
        generator: 'Sternenwetter Plan the night',
        generatedAt: new Date().toISOString(),
        targets: result.schedule.map((b) => {
          const { ra, dec } = targetCoords(b.target, (b.start + b.end) / 2, e);
          const raH = Math.floor(ra);
          const raM = Math.floor((ra - raH) * 60);
          const raS = Math.round(((ra - raH) * 60 - raM) * 60 * 10) / 10;
          const decSign = dec < 0;
          const absDec = Math.abs(dec);
          const decD = Math.floor(absDec);
          const decM = Math.floor((absDec - decD) * 60);
          const decS = Math.round(((absDec - decD) * 60 - decM) * 60 * 10) / 10;
          return {
            Name: `${b.target.id} · ${b.target.name}`,
            Coordinates: {
              RAHours: raH,
              RAMinutes: raM,
              RASeconds: raS,
              NegativeDec: decSign,
              DecDegrees: decD,
              DecMinutes: decM,
              DecSeconds: decS,
              Epoch: 'J2000',
            },
            PlannedStartUTC: new Date(b.start).toISOString(),
            PlannedEndUTC: new Date(b.end).toISOString(),
            NetMinutes: b.netMinutes,
          };
        }),
      },
      null,
      2,
    );
  }

  function toJSON(result, place, zone, e) {
    return JSON.stringify(
      {
        generator: 'Sternenwetter Plan the night',
        place: place ? { title: place.title, lat: place.lat, lon: place.lon, elevation: place.elevation } : null,
        timezone: zone,
        options: result.options,
        darkWindow: result.darkStart
          ? { start: new Date(result.darkStart).toISOString(), end: new Date(result.darkEnd).toISOString(), minutes: result.darkMinutes }
          : null,
        totalNetMinutes: result.totalNetMinutes,
        schedule: result.schedule.map((b) => {
          const { ra, dec } = targetCoords(b.target, (b.start + b.end) / 2, e);
          return {
            id: b.target.id,
            name: b.target.name,
            type: b.target.type,
            raHours: ra,
            decDeg: dec,
            start: new Date(b.start).toISOString(),
            end: new Date(b.end).toISOString(),
            netMinutes: b.netMinutes,
            minAlt: b.minAlt,
            maxAlt: b.maxAlt,
            minMoonSep: b.minMoonSep,
            avgCloud: b.avgCloud,
            maxWind: b.maxWind,
            avgScore: b.avgScore,
            meridianFlip: b.meridianFlip ? { at: new Date(b.meridianFlip.at).toISOString(), pauseMin: b.meridianFlip.pauseMin } : null,
            fieldRotationWarning: b.fieldRotationWarning,
          };
        }),
        unscheduled: result.unscheduled.map((u) => ({
          id: u.target.id,
          name: u.target.name,
          reason: u.reason,
        })),
      },
      null,
      2,
    );
  }

  function toText(result, place, zone) {
    const T = globalThis.NightTime;
    const fmtTime = (t) => (T ? T.label(t, zone) + ' Uhr' : new Date(t).toISOString());
    const lines = [
      `Plan the night · ${place?.title || 'Standort'}`,
      result.darkStart
        ? `Dunkelheit: ${fmtTime(result.darkStart)} – ${fmtTime(result.darkEnd)} (${result.totalNetMinutes} Min. geplante Netto-Belichtung)`
        : 'Keine dunkle Nachtphase',
      `Setup: ${result.options.mount === 'eq' ? 'EQ (Meridian-Flip)' : 'Alt-Az'} · ${result.options.filterType === 'narrowband' ? 'Schmalband' : 'Breitband'} · Höhe ${result.options.minAlt}°–${result.options.maxAlt}° · Wind ≤ ${result.options.maxWind} km/h`,
      '',
    ];
    for (const b of result.schedule) {
      const flip = b.meridianFlip ? ` · Meridian-Flip ${fmtTime(b.meridianFlip.at)}` : '';
      const weather = b.assessed ? ` · Wolken ${b.avgCloud}% · Wind ${b.maxWind ?? '–'} km/h` : ' · nur astronomisch';
      lines.push(
        `• ${fmtTime(b.start)} – ${fmtTime(b.end)}: ${b.target.id} (${b.target.name}) · ${b.netMinutes} Min. · Höhe ${b.minAlt}°–${b.maxAlt}° · Mond ${b.minMoonSep}°${flip}${weather}`,
      );
    }
    if (result.unscheduled.length) {
      lines.push('', 'Nicht eingeplant:');
      for (const u of result.unscheduled) lines.push(`- ${u.target.id} (${u.target.name}): ${u.reason}`);
    }
    return lines.join('\n');
  }

  function icsEscape(text) {
    return String(text || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }

  function toICS(result, place, zone) {
    const T = globalThis.NightTime;
    const fmtTime = (t) => (T ? T.label(t, zone) + ' Uhr' : new Date(t).toISOString());
    const stamp = isoUtc(Date.now());
    const events = result.schedule
      .map((b) => {
        const flip = b.meridianFlip ? `\nMeridian-Flip: ${fmtTime(b.meridianFlip.at)} (${b.meridianFlip.pauseMin} Min.)` : '';
        const desc = `Astrofotografie-Block (${b.netMinutes} Min. netto)\nHöhe: ${b.minAlt}°–${b.maxAlt}° · Mondabstand ≥ ${b.minMoonSep}°${flip}`;
        return [
          'BEGIN:VEVENT',
          `UID:astro-${b.target.id}-${b.start}@sternenwetter.de`,
          `DTSTAMP:${stamp}`,
          `DTSTART:${isoUtc(b.start)}`,
          `DTEND:${isoUtc(b.end)}`,
          `SUMMARY:${icsEscape(`${b.target.id} · ${b.target.name}`)}`,
          `DESCRIPTION:${icsEscape(desc)}`,
          place?.title ? `LOCATION:${icsEscape(place.title)}` : null,
          'BEGIN:VALARM',
          'TRIGGER:-PT15M',
          'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(`Aufnahme ${b.target.id} in 15 Minuten`)}`,
          'END:VALARM',
          'END:VEVENT',
        ]
          .filter(Boolean)
          .join('\r\n');
      })
      .join('\r\n');
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Sternenwetter//Plan the night//DE',
      'CALSCALE:GREGORIAN',
      events,
      'END:VCALENDAR',
    ].join('\r\n') + '\r\n';
  }

  function calendarItems(result, place, zone) {
    const T = globalThis.NightTime;
    const fmtTime = (t) => (T ? T.label(t, zone) + ' Uhr' : new Date(t).toISOString());
    return result.schedule.map((b) => ({
      title: `${b.target.id} · ${b.target.name} (Astrofotografie)`,
      start: b.start,
      end: b.end,
      details: `Netto-Belichtung: ${b.netMinutes} Min., Höhe ${b.minAlt}°–${b.maxAlt}°, Mondabstand ≥ ${b.minMoonSep}°${b.meridianFlip ? `, Meridian-Flip ${fmtTime(b.meridianFlip.at)}` : ''}`,
      location: place?.title || '',
    }));
  }

  return { toCSV, toNINA, toJSON, toText, toICS, calendarItems, formatRaColon, formatDecColon };
})();

if (typeof module !== 'undefined') module.exports = globalThis.AstroExport;
