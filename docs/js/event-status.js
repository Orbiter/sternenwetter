// One publication clock for the offline build and a previously opened page.
// Times in stored data are UTC strings. The caller supplies the current Unix time in ms.
globalThis.EventStatus = (() => {
  function utc(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value))
      return NaN;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value.slice(0, 10)
      ? time
      : NaN;
  }

  function validWindows(windows) {
    if (!Array.isArray(windows) || !windows.length) return false;
    let previousEnd = -Infinity;
    for (const window of windows) {
      const start = utc(window?.startsAt);
      const end = utc(window?.endsAt);
      if (!(previousEnd <= start && start < end)) return false;
      previousEnd = end;
    }
    return true;
  }

  function evaluate(snapshot, now) {
    if (!Number.isFinite(now)) throw TypeError('Expected an explicit time in Unix milliseconds');
    const { windows, checkedAt, reviewAt, verified, issue } = snapshot;
    const blocked = (state, reason, nextChangeAt = null) => ({
      state, reason, canPlan: false, canExport: false, remaining: [], nextChangeAt,
    });
    if (!validWindows(windows)) return blocked('unconfirmed', 'invalid windows');

    // Archive before checking the live catalog. The importer can drop old records.
    const end = utc(windows.at(-1).endsAt);
    if (now >= end) return blocked('archived', 'ended');
    if (verified !== true) return blocked('unconfirmed', issue || 'unverified', end);
    const checked = utc(checkedAt);
    if (!(checked <= now)) return blocked('unconfirmed', 'invalid source check', end);
    const review = reviewAt == null ? Infinity : utc(reviewAt);
    if (!(review > now)) return blocked('unconfirmed', 'review due', end);

    // A gap between nights is upcoming again. Never offer an elapsed interval.
    const remaining = windows
      .filter((w) => utc(w.endsAt) > now)
      .map((w) => ({ startsAt: Math.max(now, utc(w.startsAt)), endsAt: utc(w.endsAt) }));
    const first = remaining[0];
    const ongoing = first.startsAt === now;
    return {
      state: ongoing ? 'ongoing' : 'upcoming',
      reason: null,
      canPlan: true,
      canExport: true,
      remaining,
      nextChangeAt: Math.min(review, ongoing ? first.endsAt : first.startsAt),
    };
  }

  return { utc, validWindows, evaluate };
})();

if (typeof module !== 'undefined') module.exports = globalThis.EventStatus;
