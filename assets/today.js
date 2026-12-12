/* Today page: fills the Stitch design with the sadhak's own data. */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const { today, addDays, between, fmtDate, clock, day, due, TITHIS } = SD;
  let data = SD.load(), date = today(), selected = date;
  const KIND = { daily: 'Daily', tithi: 'Special tithi', purpose: 'Purpose-specific', sankalpa: 'Sankalpa', festival: 'Festival / season', collective: 'Collective' };
  const SITTINGS = { 'early-morning': 'Brahma muhurta', morning: 'Pratah sandhya', abhijit: 'Midday', evening: 'Sayam sandhya', night: 'Ratri' };

  const hhmm12 = v => { if (!v) return ''; const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  const now = () => new Date().toTimeString().slice(0, 5);
  const malaSize = () => Number(data.profile.malaSize) || 108;
  const fmt = (n, unit, long) => {
    if (unit !== 'mala' || !n) return String(n);
    const m = Math.round(n / malaSize() * 10) / 10;
    return `${m} ${m === 1 ? 'mala' : 'malas'}` + (long && data.profile.display !== 'mala-only' ? ` (${n})` : '');
  };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const commit = () => { SD.save(data); render(); };
  const log = id => (data.logs[date] || {})[id];
  const setLog = (id, value) => { const d = data.logs[date] || (data.logs[date] = {}); value ? d[id] = value : delete d[id]; };
  const items = () => data.sadhanas.filter(s => due(s, date)).flatMap(s => s.practices.map(p => ({ s, p })));

  /* Keep one row of the design as the template, then clear the sample rows. */
  const rowTemplate = $('[data-practice-row]').cloneNode(true);
  const cards = Object.fromEntries($$('[data-sitting]').map(c => {
    const list = $('.sitting-list', c) || c.lastElementChild;
    list.classList.add('sitting-list'); list.textContent = '';
    return [c.dataset.sitting, { card: c, list, sample: c }];
  }));
  const empty = el('p', 'Nothing for today yet. Use New entry to add a sadhana or sankalpa.', 'font-body text-body-md text-on-surface-variant');
  cards.night.card.after(empty);

  function row({ s, p }) {
    const r = rowTemplate.cloneNode(true), l = log(p.id), done = l && l.status === 'done', skipped = l && l.status === 'skipped';
    const count = l ? l.count : p.target, name = $('.practice-name', r), box = $('.practice-check', r);
    r.dataset.practiceRow = p.id;
    name.textContent = p.name;
    if (skipped) name.classList.add('line-through', 'text-on-surface-variant');
    box.checked = !!done;
    box.setAttribute('aria-label', p.name);
    $('.practice-status', r).textContent = skipped ? 'Skipped today'
      : done ? `${count < p.target ? `Done · ${fmt(count, p.unit, 1)} of ${fmt(p.target, p.unit, 1)}` : `Completed · ${fmt(count, p.unit, 1)}`} · ${KIND[s.kind]}`
      : `Target ${fmt(p.target, p.unit, 1)} · ${KIND[s.kind]}`;
    const time = (l && l.time) || p.time;
    $('.practice-time-label', r).textContent = time ? hhmm12(time) : 'Add time';
    $('.practice-count', r).textContent = fmt(skipped ? 0 : count, p.unit);
    box.onchange = () => { setLog(p.id, box.checked ? { status: 'done', count: p.target, time: now() } : null); commit(); };
    $('[data-practice-time-btn]', r).onclick = () => openTime(`${p.name} time`, (l && l.time) || p.time, v => {
      const cur = log(p.id);
      cur ? cur.time = v : p.time = v;
    });
    $('.adjust-btn', r).onclick = () => openAdjust(p);
    return r;
  }

  function renderSittings() {
    const p = day(date, data), next = day(addDays(date, 1), data);
    const mid = (new Date(p.sunset).getTime() + new Date(next.sunrise).getTime()) / 2;
    const when = {
      'early-morning': p.brahma ? `${clock(p.brahma.start)} – ${clock(p.brahma.end)}` : '',
      morning: `Sunrise ${clock(p.sunrise)}`,
      abhijit: p.abhijit ? `${clock(p.abhijit.start)} – ${clock(p.abhijit.end)}` : '',
      evening: `Sunset ${clock(p.sunset)}`,
      night: `Nishita ${clock(mid - 24 * 60000)} – ${clock(mid + 24 * 60000)}`
    };
    const all = items();
    for (const [key, { card, list }] of Object.entries(cards)) {
      const mine = all.filter(i => i.p.sitting === key);
      list.textContent = '';
      mine.forEach(i => list.append(row(i)));
      card.classList.toggle('hidden', !mine.length);
      $('header h3', card).nextElementSibling.textContent = when[key];
      $('header p', card).textContent = `${SITTINGS[key]} · ${mine.length} ${mine.length === 1 ? 'practice' : 'practices'}`;
      const btn = $('[data-complete-sitting]', card), allDone = mine.length && mine.every(i => log(i.p.id)?.status === 'done');
      btn.classList.toggle('bg-primary', !!allDone); btn.classList.toggle('text-on-primary', !!allDone);
      btn.classList.toggle('bg-primary-soft', !allDone); btn.classList.toggle('text-on-primary-soft', !allDone);
      $('[data-design-text-token="label-lg"]', btn).textContent = allDone ? 'Sitting done' : 'Complete sitting';
      const stamp = (data.times[date] || {})[key];
      const timeBtn = $('[data-sitting-time-btn]', card);
      timeBtn.lastElementChild.textContent = stamp ? hhmm12(stamp) : 'Add time';
      btn.onclick = () => {
        mine.forEach(i => {
          if (allDone) setLog(i.p.id, null);
          else if (log(i.p.id)?.status !== 'done' && log(i.p.id)?.status !== 'skipped') setLog(i.p.id, { status: 'done', count: i.p.target, time: stamp || now() });
        });
        commit();
      };
      timeBtn.onclick = () => openTime(`${$('header h3', card).textContent} sitting time`, stamp, v => {
        (data.times[date] || (data.times[date] = {}))[key] = v;
      });
    }
    empty.classList.toggle('hidden', !!all.length);
    const done = all.filter(i => log(i.p.id)?.status === 'done').length;
    $('#daily-summary-text').textContent = `${done} of ${all.length} practices done`;
    const h1 = $('main h1');
    h1.textContent = fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\w+) /, '$1, ');
    h1.nextElementSibling.textContent = `Tithi: ${tithiText(date)} · Sunrise ${clock(p.sunrise)} – Sunset ${clock(p.sunset)}`;
  }

  function tithiText(d) {
    const p = day(d, data), ends = new Date(p.tithiEnds);
    const endDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(ends);
    return `${TITHIS[p.tithi]} (until ${clock(ends)}${endDay === d ? '' : ', ' + fmtDate(endDay, { day: 'numeric', month: 'short' })})`;
  }

  /* ---------- calendar ---------- */
  const grid = $('#calendar-grid');
  const cellTemplate = $('[data-day="1"]', grid).cloneNode(true);
  const MISSED = ['bg-tertiary-container/70', 'text-on-tertiary-container'];
  const missed = d => {
    if (d >= date) return false;
    const strict = data.sadhanas.filter(s => !s.quiet && due(s, d));
    return strict.some(s => s.practices.every(p => !(data.logs[d] || {})[p.id] || data.logs[d][p.id].status !== 'done'));
  };
  function renderCalendar() {
    const month = date.slice(0, 7), first = new Date(month + '-01T00:00:00Z');
    const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    $('#calendar-heading').nextElementSibling.textContent = fmtDate(month + '-01', { month: 'long', year: 'numeric' });
    grid.textContent = '';
    for (let i = 0; i < first.getUTCDay(); i++) grid.append(el('span'));
    for (let n = 1; n <= days; n++) {
      const d = `${month}-${String(n).padStart(2, '0')}`, c = cellTemplate.cloneNode(true), miss = missed(d);
      c.dataset.day = n; c.firstElementChild.textContent = n;
      c.setAttribute('aria-label', fmtDate(d, { day: 'numeric', month: 'long' }) + (miss ? ', missed' : ''));
      c.setAttribute('aria-pressed', d === selected);
      const dot = c.lastElementChild;
      const sankalpa = data.sadhanas.some(s => s.kind === 'sankalpa' && due(s, d));
      const special = data.sadhanas.some(s => ['festival', 'collective', 'tithi'].includes(s.kind) && due(s, d));
      dot.className = 'w-1.5 h-1.5 rounded-full ' + (miss ? 'bg-tertiary' : sankalpa ? 'bg-primary' : special ? 'bg-secondary' : 'bg-transparent');
      if (d === selected) { c.classList.add('bg-primary', 'text-on-primary'); c.classList.remove('text-on-surface'); dot.classList.replace('bg-primary', 'bg-on-primary'); }
      else if (miss) { c.classList.add(...MISSED); c.classList.remove('text-on-surface'); }
      c.onclick = () => { selected = d; renderCalendar(); };
      grid.append(c);
    }
    renderDetail();
  }

  /* ---------- selected date, ongoing and upcoming ---------- */
  const detail = $('#detail-sadhanas');
  const [ongoingBox, upcomingBox] = [...detail.children].map(x => x.cloneNode(true));
  const itemTemplate = $('.py-sm', ongoingBox).cloneNode(true);
  itemTemplate.className = 'py-sm flex items-start justify-between gap-sm';

  function listBox(box, title, entries) {
    const b = box.cloneNode(true), holder = b.lastElementChild;
    b.firstElementChild.textContent = title;
    holder.textContent = ''; holder.className = 'divide-y divide-outline-variant';
    entries.forEach(([name, sub, kind]) => {
      const it = itemTemplate.cloneNode(true), spans = $$('span', it);
      spans[0].textContent = name; spans[1].textContent = sub; spans[2].textContent = kind;
      ['text-primary', 'text-secondary', 'text-on-surface-variant'].forEach(c => spans[2].classList.remove(c));
      spans[2].classList.add(kind === KIND.daily ? 'text-on-surface-variant' : kind === KIND.festival ? 'text-secondary' : 'text-primary');
      holder.append(it);
    });
    if (!entries.length) holder.append(el('p', 'None yet', 'py-sm font-body text-body-sm text-on-surface-variant'));
    return b;
  }
  function renderDetail() {
    const p = day(selected, data);
    $('#selected-date-title').textContent = fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).replace(/^(\w+) /, '$1, ');
    const badge = $('#selected-date-badge');
    badge.textContent = missed(selected) ? 'Sadhana missed' : data.sadhanas.some(s => s.kind === 'sankalpa' && due(s, selected)) ? 'Sankalpa active' : '';
    const info = $('#selected-date-title').parentElement.nextElementSibling.children;
    info[0].lastElementChild.textContent = tithiText(selected);
    info[1].lastElementChild.textContent = `${clock(p.sunrise)} – ${clock(p.sunset)}`;
    info[2].lastElementChild.textContent = p.abhijit ? `${clock(p.abhijit.start)} – ${clock(p.abhijit.end)}` : '–';
    const ongoing = data.sadhanas.filter(s => due(s, selected)).map(s => [s.name,
      s.endDate ? `Day ${between(s.startDate, selected) + 1} of ${between(s.startDate, s.endDate) + 1} · Ends ${fmtDate(s.endDate, { day: 'numeric', month: 'short' })}` : 'Continuous', KIND[s.kind]]);
    const nextOn = s => { for (let i = 1; i <= 45; i++) { const d = addDays(selected, i); if (due(s, d)) return d; } return null; };
    const upcoming = data.sadhanas.filter(s => s.startDate > selected || (s.tithis && s.tithis.length))
      .map(s => ({ s, next: nextOn(s) })).filter(x => x.next).sort((a, b) => a.next.localeCompare(b.next))
      .map(({ s, next }) => [s.name, fmtDate(next, { weekday: 'short', day: 'numeric', month: 'short' }) + (s.group ? ` · With ${s.group}` : ''), KIND[s.kind]]);
    const up = listBox(upcomingBox, 'Upcoming', upcoming);
    up.className = upcomingBox.className;
    detail.replaceChildren(listBox(ongoingBox, 'Ongoing', ongoing), up);
  }

  function render() { renderSittings(); renderCalendar(); }

  /* ---------- dialogs ---------- */
  const timeDialog = $('#sitting-time-dialog'), timeInput = $('#sitting-time-input');
  let applyTime;
  function openTime(title, value, apply) { $('#sitting-time-title').textContent = title; timeInput.value = value || now(); applyTime = apply; timeDialog.showModal(); }
  const finishTime = v => { applyTime(v); timeDialog.close(); commit(); };
  $('#close-sitting-time-btn').onclick = () => timeDialog.close();
  $('#sitting-now-btn').onclick = () => { timeInput.value = now(); };
  $('#clear-sitting-time-btn').onclick = () => finishTime('');
  $('#save-sitting-time-btn').onclick = () => finishTime(timeInput.value);

  const adj = $('#adjust-practice-dialog'), adjIn = $('#adjust-count-input'), adjTime = $('#adjust-time-input');
  let active, unit;
  const toCount = () => Math.max(0, Math.round((+adjIn.value || 0) * (unit === 'mala' ? malaSize() : 1)));
  const show = n => { adjIn.step = 'any'; adjIn.value = unit === 'mala' ? Math.round(n / malaSize() * 100) / 100 : n; };
  function syncUnit() {
    $$('[data-unit-mode]').forEach(b => {
      const on = b.dataset.unitMode === unit;
      ['bg-surface-container-lowest', 'text-on-surface', 'border', 'border-outline-variant'].forEach(c => b.classList.toggle(c, on));
      b.classList.toggle('text-on-surface-variant', !on);
    });
    $('#adjust-mala-preview').textContent = unit === 'mala' ? `${toCount()} counts` : `${Math.round(toCount() / malaSize() * 10) / 10} malas`;
  }
  function openAdjust(p) {
    active = p; unit = p.unit;
    $('#adjust-practice-title').textContent = p.name;
    show(log(p.id) ? log(p.id).count : p.target);
    adjTime.value = log(p.id)?.time || '';
    syncUnit(); adj.showModal();
  }
  const step = d => { adjIn.value = Math.max(0, (+adjIn.value || 0) + d); syncUnit(); };
  $$('[data-unit-mode]').forEach(b => b.onclick = () => { const n = toCount(); unit = b.dataset.unitMode; show(n); syncUnit(); });
  adjIn.oninput = syncUnit;
  $('#decrement-count-btn').onclick = () => step(-1);
  $('#increment-count-btn').onclick = () => step(1);
  $('#use-now-time-btn').onclick = () => { adjTime.value = now(); };
  $('#close-adjust-btn').onclick = () => adj.close();
  const finishAdjust = value => { active.unit = unit; setLog(active.id, value); adj.close(); commit(); };
  $('#mark-skipped-btn').onclick = () => finishAdjust({ status: 'skipped', count: 0 });
  $('#save-adjust-btn').onclick = () => {
    const n = toCount();
    finishAdjust(n ? { status: 'done', count: n, time: adjTime.value || now() } : { status: 'skipped', count: 0 });
  };

  const entry = $('#new-entry-dialog'), choices = $('#entry-choices-step'), form = $('#japa-entry-form');
  const [countIn, mantraIn] = $$('input', form), note = $('textarea', form), dict = $('#dictation-panel');
  const jUnit = document.createElement('select');
  jUnit.setAttribute('aria-label', 'Counts or malas'); jUnit.className = 'w-full rounded border-outline-variant bg-surface text-on-surface mt-xs';
  jUnit.add(new Option('Counts', 'count')); jUnit.add(new Option('Malas', 'mala'));
  countIn.after(jUnit); countIn.step = 'any';
  const step1 = () => {
    choices.classList.remove('hidden'); form.classList.add('hidden');
    $('#new-entry-title').textContent = 'New entry'; $('#new-entry-subtitle').textContent = 'Choose what you want to note.';
  };
  const mic = SD.dictation($('#mic-record-btn'), note, $('p:last-child', dict));
  $('#open-new-entry-btn').onclick = () => { step1(); entry.showModal(); };
  $('#close-new-entry-btn').onclick = () => entry.close();
  entry.addEventListener('close', () => mic.stop());
  $('#back-to-choices-btn').onclick = () => { mic.stop(); step1(); };
  $$('[data-entry-choice]').forEach(b => b.onclick = () => {
    const c = b.dataset.entryChoice;
    if (c !== 'random-japa') { entry.close(); SD.openEntry(`new-entry.html?kind=${c}`); return; }
    choices.classList.add('hidden'); form.classList.remove('hidden');
    $('#new-entry-title').textContent = 'Random japa entry'; $('#new-entry-subtitle').textContent = 'Type or dictate your note.';
  });
  $$('[data-input-mode]').forEach(b => b.onclick = () => {
    $$('[data-input-mode]').forEach(x => {
      ['bg-surface-container-lowest', 'text-on-surface', 'border', 'border-outline-variant'].forEach(c => x.classList.toggle(c, x === b));
      x.classList.toggle('text-on-surface-variant', x !== b);
    });
    dict.classList.toggle('hidden', b.dataset.inputMode !== 'dictate');
    if (b.dataset.inputMode !== 'dictate') mic.stop();
  });
  form.onsubmit = e => {
    e.preventDefault(); mic.stop();
    if (!countIn.value && !mantraIn.value.trim() && !note.value.trim()) return;
    data.entries.push({ id: SD.newId(), date, count: Math.round(Number(countIn.value) * (jUnit.value === 'mala' ? malaSize() : 1)) || undefined, mantra: mantraIn.value.trim(), note: note.value.trim() });
    form.reset(); entry.close(); commit();
  };

  const prof = $('#profile-dialog'), fields = ['name', 'tradition', 'location', 'malaSize'];
  const ids = ['#profile-name', '#profile-tradition', '#profile-location', '#profile-mala-size'];
  $('#open-profile-btn').onclick = () => {
    /* A profile that is already filled in opens the full page; the popup is only for first-time setup. */
    if (data.profile.name) { location.href = 'profile.html'; return; }
    ids.forEach((id, i) => { $(id).value = data.profile[fields[i]] || (i === 3 ? 108 : ''); });
    prof.showModal();
  };
  $('#close-profile-btn').onclick = $('#cancel-profile-btn').onclick = () => prof.close();
  $('#profile-form').onsubmit = e => {
    e.preventDefault();
    if (!SD.knows($('#profile-location').value)) {
      SD.lookup($('#profile-location').value).then(p => { if (p) { $('#profile-location').value = p; $('#profile-form').requestSubmit(); } else { alert('Could not find that place. Check the spelling or try the nearest town.'); } });
      return;
    }
    ids.forEach((id, i) => { data.profile[fields[i]] = $(id).value.trim(); });
    prof.close(); commit();
  };

  render();
  const refresh = () => { data = SD.load(); if (date !== today()) { date = selected = today(); } render(); };
  window.addEventListener('pageshow', refresh);
  setInterval(() => { if (date !== today()) refresh(); }, 60000);
})();
