// Progressive enhancement. The dates and sources remain readable without browser scripts.
(() => {
  const R = EventRuntime, V = EventView;
  const $ = (selector) => document.querySelector(selector);
  const { event, root, period } = $('main').dataset;
  const content = $('.content'), eyebrow = $('.eyebrow');
  function entries(now) {
    return R.pages().map((record) => ({
      record, name: V.esc(record.name), key: record.key, at: record.at, data: record,
      status: R.status(record, now), event: record,
    })).sort((a, b) => a.at - b.at);
  }
  function retire(title, lead) {
    $('.intro p').textContent = lead;
    document.title = title + ' · Sternenwetter';
    const meta = $('meta[name=robots]') || document.head.appendChild(document.createElement('meta'));
    meta.name = 'robots';
    meta.content = 'noindex';
    $('meta[name=description]').content = title + '. ' + lead;
    if ($('meta[property="og:title"]')) {
      $('meta[property="og:title"]').content = title;
      $('meta[property="og:description"]').content = title + '. ' + lead;
    }
  }

  const guide = $('a[data-series]');
  if (guide) {
    R.watch((now) => {
      const target = V.guideTarget(guide.dataset.series, entries(now), root);
      guide.setAttribute('href', target.href);
      guide.querySelector('span').innerHTML = target.label;
    });
    return;
  }
  if (!event) {
    // Keep the build's membership, including nights that span two months.
    const ids = new Set([...document.querySelectorAll('[data-entry]')].map((a) => a.dataset.entry));
    let previous;
    R.watch((now) => {
      const items = entries(now).filter((item) => ids.has(item.record.id));
      // An entire night can elapse while the tab is hidden. The shower may
      // still be upcoming, but only its second night is left.
      const signature = items.map(({ status }) => status.state + '/' + status.nextChangeAt).join();
      if (previous === signature) return;
      previous = signature;
      const view = V.overview(items, root, period);
      const focused = document.activeElement?.dataset.entry;
      if (content.innerHTML !== view.content) content.innerHTML = view.content;
      if (focused) content.querySelector('[data-entry="' + focused + '"]')?.focus({ preventScroll: true });
      if ($('.intro p').textContent !== view.lead) $('.intro p').textContent = view.lead;
      $('meta[name=description]').content = view.description;
      if (document.body.dataset.state !== view.state) {
        document.body.dataset.state = view.state;
        eyebrow.innerHTML = icon('calendar', 17) + ' ' + V.labels[view.state];
        retire(view.title, view.lead);
      }
    });
    return;
  }

  const page = R.byId(event);
  if (!page) return;
  const source = $('#eventSource');
  const data = source && JSON.parse(source.textContent);
  const cities = [...document.querySelectorAll('tr[data-station]')].map((tr) =>
    Catalog.find((p) => Places.id(p) === tr.dataset.station));
  const buttons = $('.eventShare'), dialog = $('#dialog');
  const query = new URLSearchParams(location.search);
  const point = Places.coordinates(query, location.hash);
  const requested = point?.id || query.get('ort');
  let station = point || PlaceSearch.known(requested);
  buttons.hidden = false;
  buttons.onclick = (event) => {
    const button = event.target.closest('[data-share-event]');
    if (!button) return;
    check();
    German.shareEvent({ path: '', title: $('meta[property="og:title"]').content }, button.dataset.shareEvent, station);
  };
  $('#close').onclick = () => dialog.close();
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
      dialog.close();
  };

  function showStation(selected) {
    if (!selected) return;
    station = selected;
    const id = Places.id(station);
    for (const link of document.querySelectorAll('a[href$="#special"]')) {
      const [path, query] = link.getAttribute('href').split('#')[0].split('?');
      const params = new URLSearchParams(query);
      Places.writePlace(params, station, '#special');
      link.href = path + '?' + params + '#special';
    }
    const caption = $('.comparison caption');
    if (!caption) return;
    caption.textContent = 'Ortszeit · auf Minuten gerundet · Station ' + station.title;
    for (const row of document.querySelectorAll('tr[data-station]'))
      row.classList.toggle('sharedStation', row.dataset.station === id);
  }

  let plan, comparisonKey, follow;
  const check = R.watch((now) => {
    const list = entries(now);
    const item = list.find((e) => e.record.id === event);
    const { status } = item;
    const changed = document.body.dataset.state !== status.state;
    if (changed) {
      document.body.dataset.state = status.state;
      $('.eyebrow span').textContent = V.labels[status.state];
      if (!status.canPlan) {
        dialog.close();
        retire(V.labels[status.state] + ' · ' + page.name + ' am ' + V.date(page.at), V.notice(status));
      }
    }
    if (!status.canPlan) {
      plan?.destroy();
      plan = null;
      const { successor, fallback } = V.actions(item, list, root);
      if (follow !== (successor || fallback)) {
        follow = successor || fallback;
        const sources = $('.sources');
        content.replaceChildren(sources);
        sources.insertAdjacentHTML('beforebegin', follow);
        $('aside').replaceChildren();
        showStation(station);
      }
      return;
    }
    if (!data || R.publication(data) !== page) return;
    // The local table and regional windows also have to lose elapsed nights.
    const key = status.nextChangeAt + '/' + (status.state === 'ongoing' ? Math.floor(now / 60000) : '');
    if (key !== comparisonKey) {
      if (changed || status.state === 'ongoing' || status.remaining.length < page.windows.length) {
        const table = $('.comparison');
        if (table) table.outerHTML = V.comparison({ ...item, event: data }, cities, root);
        const times = $('.times');
        if (times) times.closest('section').outerHTML = V.observingTimes(status);
      }
      comparisonKey = key;
      showStation(station);
    }
    if (!plan) plan = EventPlan.create(data, root, station, requested, showStation, () => check());
    return plan.render(now, status);
  });
})();
