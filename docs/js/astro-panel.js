// UI controller for the "Plan the night" astrophotography view (#astroPanel).
globalThis.AstroPanel = (() => {
  const STORAGE_KEY = 'stern.astro';
  const $ = (id) => document.getElementById(id);

  let model = null;
  let onPreviewTime = null;
  let lastResult = null;
  let searchMatches = [];
  let activeMatch = -1;

  const state = {
    targets: [],
    options: { ...AstroPlanner.defaults },
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.targets)) {
        state.targets = parsed.targets.filter((t) => t?.id && t?.name);
      }
      if (parsed?.options && typeof parsed.options === 'object') {
        state.options = AstroPlanner.normalizeOptions(parsed.options);
      }
    } catch {
      // Ignore storage errors (private browsing or restricted file:// origins)
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTime(t) {
    if (!model?.zone || !globalThis.NightTime) return new Date(t).toISOString().slice(11, 16);
    return NightTime.label(t, model.zone);
  }

  function fmtDur(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h ? `${h} h ${m ? m + ' Min.' : ''}`.trim() : `${m} Min.`;
  }

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function activeSite() {
    return model?.site || null;
  }

  function selectedNight() {
    if (!model?.nights?.length) return null;
    const sel = $('astroNight');
    const idx = sel ? Number(sel.value) : model.night;
    return model.nights[idx] || model.nights[model.night] || model.nights[0];
  }

  function populateNights() {
    const sel = $('astroNight');
    if (!sel || !model?.nights?.length) return;
    const prev = sel.value;
    sel.innerHTML = model.nights
      .map((n, i) => {
        const label = NightTime.fmt(n.start, model.zone, { weekday: 'short', day: 'numeric', month: 'short' });
        return `<option value="${i}">${esc(label)}</option>`;
      })
      .join('');
    if (prev !== '' && Number(prev) < model.nights.length) sel.value = prev;
    else sel.value = String(model.night || 0);
  }

  function syncControlsFromState() {
    const o = state.options;
    if ($('astroMinAlt')) $('astroMinAlt').value = String(o.minAlt);
    if ($('astroMaxAlt')) $('astroMaxAlt').value = String(o.maxAlt);
    if ($('astroTwilight')) $('astroTwilight').value = String(o.twilight);
    if ($('astroFilter')) $('astroFilter').value = o.filterType;
    if ($('astroMaxWind')) $('astroMaxWind').value = String(o.maxWind);
    if ($('astroMount')) $('astroMount').value = o.mount;
    if ($('astroFlipPause')) $('astroFlipPause').value = String(o.flipPauseMin);
    if ($('astroMinBlock')) $('astroMinBlock').value = String(o.minBlockMin);
    if ($('astroFlipWrap')) $('astroFlipWrap').hidden = o.mount !== 'eq';
  }

  function readOptionsFromControls() {
    state.options = AstroPlanner.normalizeOptions({
      minAlt: $('astroMinAlt')?.value,
      maxAlt: $('astroMaxAlt')?.value,
      twilight: Number($('astroTwilight')?.value),
      filterType: $('astroFilter')?.value,
      maxWind: $('astroMaxWind')?.value,
      mount: $('astroMount')?.value,
      flipPauseMin: $('astroFlipPause')?.value,
      minBlockMin: $('astroMinBlock')?.value,
    });
    if ($('astroFlipWrap')) $('astroFlipWrap').hidden = state.options.mount !== 'eq';
    saveState();
  }

  function renderQuickPicks() {
    const host = $('astroQuickPicks');
    if (!host) return;
    const chosen = new Set(state.targets.map((t) => t.id.toLowerCase()));
    host.innerHTML = AstroCatalog.popular()
      .slice(0, 10)
      .map(
        (item) =>
          `<button type="button" data-astro-add="${esc(item.id)}" ${chosen.has(item.id.toLowerCase()) ? 'disabled' : ''}>+ ${esc(item.id)} <small>${esc(item.name)}</small></button>`,
      )
      .join('');
  }

  function renderTargets() {
    const host = $('astroTargets');
    if (!host) return;
    if (!state.targets.length) {
      host.innerHTML = '<p class="astroEmpty">Noch keine Objekte gewählt. Nutze die Suche oder die Schnellauswahl oben.</p>';
      return;
    }
    host.innerHTML = state.targets
      .map(
        (t, idx) => `
      <div class="astroTargetItem" data-idx="${idx}">
        <div class="astroTargetInfo">
          <strong>${esc(t.id)} · ${esc(t.name)}</strong>
          <small>${esc(t.type || 'Objekt')}${t.kind === 'dso' ? ` · RA ${AstroCatalog.formatRa(t.ra)} · Dec ${AstroCatalog.formatDec(t.dec)}` : ''}</small>
        </div>
        <div class="astroTargetActions">
          <label>Priorität
            <select data-field="priority" data-idx="${idx}" aria-label="Priorität für ${esc(t.name)}">
              <option value="1" ${Number(t.priority) === 1 ? 'selected' : ''}>Normal</option>
              <option value="2" ${Number(t.priority) === 2 ? 'selected' : ''}>Hoch</option>
              <option value="3" ${Number(t.priority) === 3 ? 'selected' : ''}>Top</option>
            </select>
          </label>
          <label>Zielzeit
            <select data-field="desiredMin" data-idx="${idx}" aria-label="Gewünschte Belichtungszeit für ${esc(t.name)}">
              <option value="0" ${!t.desiredMin ? 'selected' : ''}>Auto</option>
              <option value="30" ${t.desiredMin === 30 ? 'selected' : ''}>30 Min.</option>
              <option value="60" ${t.desiredMin === 60 ? 'selected' : ''}>1 Std.</option>
              <option value="90" ${t.desiredMin === 90 ? 'selected' : ''}>1,5 Std.</option>
              <option value="120" ${t.desiredMin === 120 ? 'selected' : ''}>2 Std.</option>
              <option value="180" ${t.desiredMin === 180 ? 'selected' : ''}>3 Std.</option>
              <option value="240" ${t.desiredMin === 240 ? 'selected' : ''}>4 Std.</option>
            </select>
          </label>
          <button type="button" class="square" data-remove="${idx}" aria-label="${esc(t.name)} entfernen" title="Entfernen">${icon('close', 16)}</button>
        </div>
      </div>`,
      )
      .join('');
  }

  function renderPlan() {
    const summaryEl = $('astroSummary');
    const timelineEl = $('astroTimeline');
    const scheduleEl = $('astroSchedule');
    const unschedEl = $('astroUnscheduled');
    const exportBar = $('astroExportBar');
    if (!summaryEl || !model?.e) return;

    const night = selectedNight();
    if (!night) return;
    const result = AstroPlanner.plan(
      state.targets,
      {
        place: model.place,
        e: model.e,
        forecast: model.forecast,
        status: model.status,
        now: model.now || Date.now(),
        zone: model.zone,
        night,
        site: activeSite(),
      },
      state.options,
    );
    lastResult = result;

    if (!result.darkStart) {
      summaryEl.innerHTML = `<strong>${esc(model.place?.title || '')}</strong> · Keine ausreichend dunkle Phase unter ${result.options.twilight}° Sonnenhöhe in dieser Nacht.`;
    } else {
      const weatherNote =
        model.status === 'fresh'
          ? 'inkl. aktueller Laufwetter-Prognose (Wolken, Niederschlag, Wind)'
          : 'nur astronomische Berechnung (ohne frische Wetterprognose)';
      summaryEl.innerHTML = `<strong>${esc(model.place?.title || '')}</strong> · Dunkelheit <strong>${fmtTime(result.darkStart)}–${fmtTime(result.darkEnd)} Uhr</strong> (${fmtDur(result.darkMinutes)}) · Geplante Netto-Belichtung: <strong>${fmtDur(result.totalNetMinutes)}</strong> · <small>${weatherNote}</small>`;
    }

    if (exportBar) {
      exportBar.querySelectorAll('button[data-export]').forEach((btn) => {
        btn.disabled = result.schedule.length === 0;
      });
    }

    // Visual timeline
    if (timelineEl) {
      if (!result.darkStart || !result.schedule.length) {
        timelineEl.innerHTML = '';
        timelineEl.hidden = true;
      } else {
        timelineEl.hidden = false;
        const span = Math.max(1, result.darkEnd - result.darkStart);
        timelineEl.innerHTML = result.schedule
          .map((b, i) => {
            const left = (((b.start - result.darkStart) / span) * 100).toFixed(2);
            const width = (((b.end - b.start) / span) * 100).toFixed(2);
            const flipPin = b.meridianFlip
              ? `<span class="astroFlipPin" style="left:${(((b.meridianFlip.at - b.start) / (b.end - b.start)) * 100).toFixed(1)}%" title="Meridian-Flip ${fmtTime(b.meridianFlip.at)} Uhr"></span>`
              : '';
            const cls = b.assessed ? (b.avgScore >= 55 ? 'good' : 'marginal') : 'astro';
            return `<button type="button" class="astroBar ${cls}" style="left:${left}%;width:${width}%" data-block="${i}" title="${esc(b.target.id)} (${fmtTime(b.start)}–${fmtTime(b.end)})"><span>${esc(b.target.id)}</span>${flipPin}</button>`;
          })
          .join('');
      }
    }

    if (scheduleEl) {
      if (!state.targets.length) {
        scheduleEl.innerHTML = '';
      } else if (!result.schedule.length) {
        scheduleEl.innerHTML = '<p class="astroEmpty">Für die aktuelle Auswahl konnte kein gültiger Aufnahme-Block gefunden werden. Prüfe die Gründe unten oder lockere die Filter.</p>';
      } else {
        scheduleEl.innerHTML = result.schedule
          .map((b, i) => {
            const flipHtml = b.meridianFlip
              ? `<span class="astroBadge flip">${icon('reset', 14)} Meridian-Flip ${fmtTime(b.meridianFlip.at)} Uhr (−${b.meridianFlip.pauseMin} Min.)</span>`
              : '';
            const rotHtml = b.fieldRotationWarning
              ? `<span class="astroBadge warn">Hohe Bildfelddrehung nahe Zenit (${b.maxAlt}°)</span>`
              : '';
            const weatherHtml = b.assessed
              ? `<span>Wolken Ø <b>${b.avgCloud} %</b> · Wind max. <b>${b.maxWind ?? '–'} km/h</b>${b.minTemp != null ? ` · Temp min. <b>${b.minTemp} °C</b>` : ''}</span>`
              : '<span>Ohne Wetterbewertung (außerhalb Prognose)</span>';
            return `
            <article class="astroCard" data-block-card="${i}">
              <div class="astroCardHead">
                <div>
                  <span class="astroTime">${fmtTime(b.start)} – ${fmtTime(b.end)} Uhr</span>
                  <h3>${esc(b.target.id)} · ${esc(b.target.name)}</h3>
                </div>
                <span class="astroScore ${b.assessed ? (b.avgScore >= 55 ? 'good' : 'marginal') : 'astro'}">${b.avgScore} Pkt · ${fmtDur(b.netMinutes)} netto</span>
              </div>
              <div class="astroMeta">
                <span>Höhe <b>${b.minAlt}°–${b.maxAlt}°</b> (Az ${b.startAz}°→${b.endAz}°)</span>
                <span>Mondabstand ≥ <b>${b.minMoonSep}°</b></span>
                ${weatherHtml}
              </div>
              <div class="astroCardFoot">
                <div class="astroBadges">${flipHtml}${rotHtml}</div>
                <button type="button" class="link" data-preview="${i}">${icon('sky', 15)} Auf Himmelskarte zeigen</button>
              </div>
            </article>`;
          })
          .join('');
      }
    }

    if (unschedEl) {
      if (!result.unscheduled.length) {
        unschedEl.innerHTML = '';
        unschedEl.hidden = true;
      } else {
        unschedEl.hidden = false;
        unschedEl.innerHTML = `<h4>Nicht eingeplant</h4><ul>${result.unscheduled
          .map(
            (u) =>
              `<li><strong>${esc(u.target.id)} · ${esc(u.target.name)}</strong>${u.peakAlt != null ? ` (max. ${u.peakAlt}°)` : ''} — ${esc(u.reason)}</li>`,
          )
          .join('')}</ul>`;
      }
    }
  }

  function addTarget(item) {
    if (!item?.id) return;
    if (state.targets.some((t) => t.id.toLowerCase() === item.id.toLowerCase())) return;
    state.targets.push({
      id: item.id,
      name: item.name,
      type: item.type || 'Objekt',
      kind: item.kind || 'dso',
      ra: item.ra,
      dec: item.dec,
      priority: 1,
      desiredMin: 0,
    });
    saveState();
    renderQuickPicks();
    renderTargets();
    renderPlan();
  }

  function closeSuggestions() {
    const box = $('astroSuggestions');
    const input = $('astroSearch');
    if (box) {
      box.hidden = true;
      box.innerHTML = '';
    }
    if (input) input.setAttribute('aria-expanded', 'false');
    activeMatch = -1;
  }

  async function updateSuggestions(query) {
    const box = $('astroSuggestions');
    const input = $('astroSearch');
    if (!box || !input) return;
    searchMatches = await AstroCatalog.search(query, { limit: 10 });
    activeMatch = -1;
    if (!searchMatches.length) {
      box.innerHTML = '<div class="astroNoMatch">Keine passenden Objekte gefunden. Du kannst unten eigene RA/Dec-Koordinaten eingeben.</div>';
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    const existing = new Set(state.targets.map((t) => t.id.toLowerCase()));
    box.innerHTML = searchMatches
      .map((item, idx) => {
        const added = existing.has(item.id.toLowerCase());
        return `<button type="button" role="option" data-pick-idx="${idx}" ${added ? 'disabled' : ''}>
          <span><strong>${esc(item.id)}</strong> · ${esc(item.name)}</span>
          <small>${esc(item.type)}${item.mag != null ? ` · ${item.mag} mag` : ''}${added ? ' · bereits in Liste' : ''}</small>
        </button>`;
      })
      .join('');
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function wireEvents() {
    const panel = $('astroPanel');
    if (!panel || panel.dataset.wired) return;
    panel.dataset.wired = '1';

    $('astroClose')?.addEventListener('click', () => close());

    const searchInput = $('astroSearch');
    if (searchInput) {
      searchInput.addEventListener('input', () => updateSuggestions(searchInput.value));
      searchInput.addEventListener('focus', () => updateSuggestions(searchInput.value));
      searchInput.addEventListener('keydown', (ev) => {
        const box = $('astroSuggestions');
        const buttons = box ? [...box.querySelectorAll('button[data-pick-idx]:not(:disabled)')] : [];
        if (ev.key === 'ArrowDown' && buttons.length) {
          ev.preventDefault();
          activeMatch = (activeMatch + 1) % buttons.length;
          buttons.forEach((b, i) => b.classList.toggle('active', i === activeMatch));
        } else if (ev.key === 'ArrowUp' && buttons.length) {
          ev.preventDefault();
          activeMatch = (activeMatch - 1 + buttons.length) % buttons.length;
          buttons.forEach((b, i) => b.classList.toggle('active', i === activeMatch));
        } else if (ev.key === 'Enter' && !box?.hidden) {
          const targetBtn = buttons[activeMatch >= 0 ? activeMatch : 0];
          if (targetBtn) {
            ev.preventDefault();
            addTarget(searchMatches[Number(targetBtn.dataset.pickIdx)]);
            searchInput.value = '';
            closeSuggestions();
          }
        } else if (ev.key === 'Escape') {
          closeSuggestions();
        }
      });
    }

    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('#astroSearchWrap')) closeSuggestions();
    });

    $('astroSuggestions')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-pick-idx]');
      if (!btn || btn.disabled) return;
      addTarget(searchMatches[Number(btn.dataset.pickIdx)]);
      if ($('astroSearch')) $('astroSearch').value = '';
      closeSuggestions();
    });

    $('astroQuickPicks')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-astro-add]');
      if (!btn || btn.disabled) return;
      addTarget(AstroCatalog.byId(btn.dataset.astroAdd));
    });

    $('astroCustomForm')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const name = $('astroCustomName')?.value.trim() || 'Eigenes Ziel';
      const raRaw = $('astroCustomRa')?.value.trim();
      const decRaw = $('astroCustomDec')?.value.trim();
      const errEl = $('astroCustomError');
      const coords = AstroCatalog.parseCoordinates(raRaw, decRaw);
      if (!coords) {
        if (errEl) errEl.textContent = 'Ungültige Koordinaten. Beispiel: RA 05:35:17, Dec -05:23:28';
        return;
      }
      if (errEl) errEl.textContent = '';
      const id = 'CUSTOM-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      addTarget({ id, name, type: 'Benutzerdefiniert', kind: 'dso', ra: coords.ra, dec: coords.dec });
      ev.target.reset();
    });

    $('astroTargets')?.addEventListener('change', (ev) => {
      const sel = ev.target.closest('select[data-field]');
      if (!sel) return;
      const idx = Number(sel.dataset.idx);
      const t = state.targets[idx];
      if (!t) return;
      t[sel.dataset.field] = Number(sel.value);
      saveState();
      renderPlan();
    });

    $('astroTargets')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-remove]');
      if (!btn) return;
      state.targets.splice(Number(btn.dataset.remove), 1);
      saveState();
      renderQuickPicks();
      renderTargets();
      renderPlan();
    });

    $('astroSettings')?.addEventListener('change', () => {
      readOptionsFromControls();
      renderPlan();
    });

    panel.addEventListener('click', (ev) => {
      const previewBtn = ev.target.closest('[data-preview],[data-block]');
      if (previewBtn && lastResult && onPreviewTime) {
        const idx = Number(previewBtn.dataset.preview ?? previewBtn.dataset.block);
        const block = lastResult.schedule[idx];
        if (block) {
          onPreviewTime(Math.floor((block.start + block.end) / 2 / NightTime.H) * NightTime.H);
        }
      }
    });

    $('astroExportBar')?.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('button[data-export]');
      if (!btn || btn.disabled || !lastResult) return;
      const kind = btn.dataset.export;
      const statusEl = $('astroExportStatus');
      if (kind === 'ics') {
        download('plan-the-night.ics', AstroExport.toICS(lastResult, model.place, model.zone), 'text/calendar;charset=utf-8');
        if (statusEl) statusEl.textContent = 'ICS-Kalenderdatei heruntergeladen.';
      } else if (kind === 'google') {
        const items = AstroExport.calendarItems(lastResult, model.place, model.zone);
        if (globalThis.German?.calendarDialog) {
          German.calendarDialog({
            heading: 'Plan the night speichern',
            items,
            zone: model.zone,
            onDownload: () => download('plan-the-night.ics', AstroExport.toICS(lastResult, model.place, model.zone), 'text/calendar;charset=utf-8'),
          });
        } else if (items[0] && globalThis.CalendarExport) {
          window.open(CalendarExport.googleUrl(items[0]), '_blank', 'noopener');
        }
      } else if (kind === 'nina') {
        download('plan-the-night-nina.json', AstroExport.toNINA(lastResult, model.e), 'application/json;charset=utf-8');
        if (statusEl) statusEl.textContent = 'N.I.N.A. Ziel-JSON heruntergeladen.';
      } else if (kind === 'csv') {
        download('plan-the-night.csv', AstroExport.toCSV(lastResult, model.zone, model.e), 'text/csv;charset=utf-8');
        if (statusEl) statusEl.textContent = 'CSV-Plan heruntergeladen.';
      } else if (kind === 'json') {
        download('plan-the-night.json', AstroExport.toJSON(lastResult, model.place, model.zone, model.e), 'application/json;charset=utf-8');
        if (statusEl) statusEl.textContent = 'Plan-JSON heruntergeladen.';
      } else if (kind === 'copy') {
        const text = AstroExport.toText(lastResult, model.place, model.zone);
        try {
          await navigator.clipboard.writeText(text);
          if (statusEl) statusEl.textContent = 'Ablaufplan in die Zwischenablage kopiert.';
        } catch {
          if (statusEl) statusEl.textContent = 'Kopieren nicht erlaubt – nutze Drucken oder einen Datei-Export.';
        }
      } else if (kind === 'print') {
        window.print();
      }
    });
  }

  function open() {
    const panel = $('astroPanel');
    if (!panel) return;
    panel.hidden = false;
    $('astroLink')?.setAttribute('aria-expanded', 'true');
    populateNights();
    syncControlsFromState();
    renderQuickPicks();
    renderTargets();
    renderPlan();
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('astroSearch')?.focus({ preventScroll: true });
  }

  function close() {
    const panel = $('astroPanel');
    if (!panel) return;
    panel.hidden = true;
    $('astroLink')?.setAttribute('aria-expanded', 'false');
  }

  function sync() {
    const panel = $('astroPanel');
    if (!panel || panel.hidden) return;
    populateNights();
    renderPlan();
  }

  function addAndOpen(target) {
    addTarget(target);
    open();
  }

  function init(m, previewCallback) {
    model = m;
    onPreviewTime = previewCallback;
    loadState();
    wireEvents();
  }

  return { init, open, close, sync, addAndOpen };
})();
