// Runtime checks use the same release snapshot and exclusive end as the static build.
globalThis.EventRuntime = (() => {
  const pages = () => Object.values(EventPages);
  const byId = (id) => pages().find((p) => p.id === id);
  const publication = (event) => Object.hasOwn(EventPages, event.id) ? EventPages[event.id] : null;
  // A slow device clock must not reopen an interval already closed by the release.
  const status = (page, now) => EventStatus.evaluate(page, Math.max(page.floor, now));
  const signature = (now) => pages().map((page) => status(page, now).nextChangeAt).join();
  const contains = (window, at) => window.startsAt <= at && at < window.endsAt;
  function eligible(event, now, at) {
    const page = publication(event);
    if (!page) return true;
    const current = status(page, now);
    return current.canPlan && !event.unverified && !event.archived && !event.withdrawn &&
      (at == null || current.remaining.some((window) => contains(window, at)));
  }

  // Clip before weather ranking. Otherwise a strong sample from another night can win.
  function constrain(choice, current) {
    const candidates = [];
    let peak;
    for (const point of choice.candidates || []) {
      const w = current.remaining.find((window) => contains(window, point.at));
      if (!w) continue;
      const sample = point.start == null ? point : {
        ...point, start: Math.max(point.start, w.startsAt), end: Math.min(point.end, w.endsAt),
      };
      candidates.push(sample);
      if (!peak || peak.weight < sample.weight) peak = sample;
    }
    return { ...choice, candidates, peak };
  }

  // A target or an open tab can outlive the recommended minute, even within a valid night.
  function exportWindow(row, now) {
    const page = publication(row.e);
    if (!page) return row;
    const current = status(page, now);
    if (!current.canExport || !row.peak || row.blocked || row.e.unverified || row.e.withdrawn || row.e.archived)
      return null;
    const w = current.remaining.find((window) => contains(window, row.peak.at));
    if (!w) return null;
    const cutoff = Math.min(row.cutoff ?? Infinity, w.endsAt);
    const clip = (span) => span && span.start != null
      ? { ...span, start: Math.max(w.startsAt, span.start), end: Math.min(cutoff, span.end) }
      : span;
    return { ...row, cutoff, uid: page.id, peak: clip(row.peak), weatherWindow: clip(row.weatherWindow) };
  }

  // Timers can be throttled while hidden. Re-read the clock on resume and history restoration.
  function watch(refresh) {
    let timer;
    function check() {
      clearTimeout(timer);
      const now = Date.now();
      const changes = pages().map((page) => status(page, now).nextChangeAt).filter(Number.isFinite);
      const extra = refresh(now);
      if (Number.isFinite(extra) && extra > now) changes.push(extra);
      if (changes.length) {
        const delay = Math.min(...changes) - Date.now();
        timer = setTimeout(check, Math.max(1, Math.min(delay, 2147483647)));
      }
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) check(); });
    check();
    return check;
  }
  return { pages, byId, publication, status, signature, eligible, constrain, exportWindow, watch };
})();
