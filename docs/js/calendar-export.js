// Shared helpers for Google Calendar links and human-readable export ranges.
globalThis.CalendarExport = (() => {
  const iso = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');

  function trimDetails(text, max = 1600) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= max) return clean;
    return clean.slice(0, max - 1).trimEnd() + '…';
  }

  function googleUrl({ title, start, end, details = '', location = '' }) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw TypeError('Invalid calendar time range');
    const finish = Math.max(start + 1000, end);
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: String(title || 'Sternenwetter').trim(),
      dates: iso(start) + '/' + iso(finish),
    });
    const cleanDetails = trimDetails(details);
    if (cleanDetails) params.set('details', cleanDetails);
    const cleanLocation = String(location || '').trim();
    if (cleanLocation) params.set('location', cleanLocation);
    return 'https://calendar.google.com/calendar/render?' + params.toString();
  }

  function rangeLabel(start, end, zone) {
    const T = globalThis.NightTime;
    if (!T) return iso(start) + '–' + iso(end);
    const day = T.fmt(start, zone, { day: 'numeric', month: 'long', year: 'numeric' });
    const a = T.label(start, zone);
    const b = T.label(Math.max(start + 1000, end), zone);
    return `${day} · ${a}–${b} Uhr`;
  }

  return { iso, googleUrl, rangeLabel };
})();

if (typeof module !== 'undefined') module.exports = globalThis.CalendarExport;
