/* Sankalpas, Dates, History and Profile: the Stitch design filled with the sadhak's own diary. */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const { today, addDays, between, fmtDate, clock, day, due, total, finished, TITHIS } = SD;
  let data = SD.load();
  const date = today();
  const KIND = { daily: 'Daily (Nitya)', purpose: 'Purpose-specific', tithi: 'Special tithi', sankalpa: 'Sankalpa-based', festival: 'Festival / season', collective: 'Collective' };
  const SITTING = { 'early-morning': 'Early morning', morning: 'Morning', abhijit: 'Abhijit Muhurta', evening: 'Evening', night: 'Night' };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const num = n => n.toLocaleString('en-IN');
  const long = d => fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\w+) /, '$1, ');
  const short = d => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
  const dm = d => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
  const hhmm12 = v => { if (!v) return ''; const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  const logOf = (d, id) => (data.logs[d] || {})[id];
  const doneOn = (s, d) => s.practices.every(p => logOf(d, p.id)?.status === 'done');
  const commit = render => { SD.save(data); render(); };

  /* ---------- shared month calendar with previous / next ---------- */
  function calendar(grid, label, statusOf, onPick) {
    const sample = grid.querySelector('[data-day="1"]').cloneNode(true);
    let month = date.slice(0, 7), selected = date;
    const nav = (text, step, name) => {
      const b = el('button', text, 'px-sm rounded border border-outline-variant text-on-surface-variant');
      b.type = 'button'; b.setAttribute('aria-label', name);
      b.onclick = () => {
        const d = new Date(month + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + step);
        month = d.toISOString().slice(0, 7); selected = month === date.slice(0, 7) ? date : month + '-01'; draw();
      };
      return b;
    };
    const title = el('span'), wrap = el('span', null, 'flex items-center gap-sm');
    wrap.append(nav('‹', -1, 'Previous month'), title, nav('›', 1, 'Next month'));
    wrap.className += ' ' + label.className; label.replaceWith(wrap);
    function draw() {
      const first = new Date(month + '-01T00:00:00Z');
      const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      title.textContent = fmtDate(month + '-01', { month: 'long', year: 'numeric' });
      grid.textContent = '';
      for (let i = 0; i < first.getUTCDay(); i++) grid.append(el('span'));
      for (let n = 1; n <= days; n++) {
        const d = `${month}-${String(n).padStart(2, '0')}`, c = sample.cloneNode(true), st = statusOf(d);
        c.dataset.day = n; c.dataset.date = d; c.firstElementChild.textContent = n;
        c.setAttribute('aria-label', long(d) + (st.name ? ', ' + st.name : ''));
        c.setAttribute('aria-pressed', d === selected);
        c.classList.remove('bg-primary', 'text-on-primary', 'bg-tertiary-container/70', 'text-on-tertiary-container', 'text-on-surface-variant', 'text-on-surface', 'border', 'border-primary', 'opacity-30');
        let dot = c.children[1];
        if (!dot) c.append(dot = el('span'));
        dot.className = 'w-1.5 h-1.5 rounded-full ' + (st.dot || 'bg-transparent');
        if (d === selected) { c.classList.add('bg-primary', 'text-on-primary'); if (st.dot) dot.className = 'w-1.5 h-1.5 rounded-full bg-on-primary'; }
        else if (st.name === 'missed') c.classList.add('bg-tertiary-container/70', 'text-on-tertiary-container');
        else { c.classList.add(d > date ? 'text-on-surface-variant' : 'text-on-surface'); if (d === date) c.classList.add('border', 'border-primary'); }
        if (st.dim) c.classList.add('opacity-30');
        c.onclick = () => { selected = d; draw(); };
        grid.append(c);
      }
      onPick(selected);
    }
    draw();
    return draw;
  }
  const strictMiss = d => d < date && data.sadhanas.some(s => !s.quiet && due(s, d) && !doneOn(s, d));

  /* ---------- Sankalpas ---------- */
  function sankalpas() {
    const sections = Object.fromEntries($$('section[data-section]').map(s => [s.dataset.section, s]));
    const template = $('article', sections.ongoing).cloneNode(true);
    const actionClass = $('.skip-sankalpa-btn').className.replace('skip-sankalpa-btn', '');
    const holder = {};
    for (const [key, sec] of Object.entries(sections)) {
      const first = $('article', sec), box = first.parentElement === sec ? el('div', null, 'flex flex-col gap-md') : first.parentElement;
      $$('article', sec).forEach(a => a.remove());
      if (!box.parentElement) sec.append(box);
      holder[key] = box;
    }
    const countLabel = $('a', sections.ongoing).previousElementSibling;
    let filter = 'all';

    function card(s, state) {
      const a = template.cloneNode(true);
      a.classList.remove('skippable-sankalpa');
      const [top, bar, foot] = a.children, [text, status] = top.children, [kind, name, meta] = text.children;
      const p = s.practices[0], sum = total(s, data);
      kind.textContent = state === 'completed' ? `Completed · ${KIND[s.kind]}` : KIND[s.kind];
      name.textContent = s.name;
      meta.textContent = [SITTING[p.sitting], hhmm12(p.time), `Target ${p.target} · ${p.name}`, s.purpose, s.group && `With ${s.group}`,
        s.tithis && s.tithis.length && s.tithis.map(i => TITHIS[i]).join(', ')].filter(Boolean).join(' · ');
      const dueDays = [], end = [s.endDate, s.completedOn, date].filter(Boolean).sort()[0];
      for (let d = s.startDate; d <= end && dueDays.length < 1000; d = addDays(d, 1)) if (due(s, d)) dueDays.push(d);
      const kept = dueDays.filter(d => doneOn(s, d)).length;
      let pct = null, right;
      if (s.totalTarget) { pct = sum / s.totalTarget; right = `${Math.floor(Math.min(1, pct) * 100)}% done`; }
      else if (s.endDate && !(s.tithis && s.tithis.length)) {
        const len = between(s.startDate, s.endDate) + 1, at = Math.max(0, Math.min(len, between(s.startDate, date) + 1));
        pct = at / len; right = `Day ${at} / ${len}`;
      } else right = KIND[s.kind].split(' ')[0];
      if (state === 'upcoming') { right = `In ${between(date, s.startDate)} days`; pct = null; }
      status.textContent = right;
      bar.classList.toggle('hidden', pct === null);
      if (pct !== null) bar.firstElementChild.style.width = `${Math.min(100, Math.round(pct * 100))}%`;
      const [info, side] = foot.children;
      info.textContent = state === 'upcoming' ? `Starts ${short(s.startDate)}`
        : s.totalTarget ? `${num(sum)} / ${num(s.totalTarget)} japa · ${num(Math.max(0, s.totalTarget - sum))} remaining`
        : `${kept} of ${dueDays.length} days completed · ${num(sum)} japa${s.endDate ? ' · Ends ' + dm(s.endDate) : ''}`;
      if (s.closing) info.textContent += ` · ${s.closing}`;
      const actions = el('span', null, 'flex flex-wrap gap-xs');
      const act = (label, fn) => { const b = el('button', label, actionClass); b.type = 'button'; b.onclick = fn; actions.append(b); };
      if (state !== 'completed') {
        const edit = el('a', 'Edit', actionClass); edit.href = `new-entry.html?edit=${s.id}`; actions.append(edit);
        if (state === 'ongoing') act('Complete', () => {
          const note = prompt('Mark this complete. Add a closing note if you like (purnahuti, reflection):', '');
          if (note === null) return;
          s.completedOn = date; s.closing = note.trim(); delete s.autoDone; commit(draw);
        });
        if (s.kind === 'festival' || s.kind === 'collective') act(s.quiet ? 'Skipped quietly' : 'Skip quietly', () => { s.quiet = !s.quiet; commit(draw); });
      }
      act('Remove', () => {
        if (!confirm(`Remove "${s.name}" and its progress?`)) return;
        s.practices.forEach(pr => Object.values(data.logs).forEach(d => delete d[pr.id]));
        data.sadhanas = data.sadhanas.filter(x => x !== s); commit(draw);
      });
      side.replaceWith(actions);
      return a;
    }

    function draw() {
      const groups = {
        ongoing: data.sadhanas.filter(s => !finished(s) && s.startDate <= date),
        upcoming: data.sadhanas.filter(s => !finished(s) && s.startDate > date),
        completed: data.sadhanas.filter(finished)
      };
      for (const [key, list] of Object.entries(groups)) {
        holder[key].replaceChildren(...list.map(s => card(s, key)));
        if (!list.length) holder[key].append(el('p', `No ${key} sankalpas yet.`, 'font-body text-body-md text-on-surface-variant'));
        sections[key].classList.toggle('hidden', filter !== 'all' && filter !== key);
      }
      countLabel.textContent = `${groups.ongoing.length} active commitment${groups.ongoing.length === 1 ? '' : 's'}`;
      $$('.sankalpa-tab').forEach(t => {
        const k = t.dataset.filter, n = k === 'all' ? data.sadhanas.length : groups[k].length, on = k === filter;
        t.firstElementChild.textContent = `${k[0].toUpperCase() + k.slice(1)} (${n})`;
        t.setAttribute('aria-selected', on);
        ['bg-surface-container-lowest', 'text-on-surface', 'border', 'border-outline-variant'].forEach(c => t.classList.toggle(c, on));
        t.classList.toggle('text-on-surface-variant', !on);
        t.onclick = () => { filter = k; draw(); };
      });
    }
    draw();
  }

  /* ---------- Dates ---------- */
  function dates() {
    const grid = $('.cal-day').parentElement, article = grid.closest('article');
    const label = grid.previousElementSibling.previousElementSibling.lastElementChild;
    const muhurta = $('#selected-muhurta-date'), rows = [...muhurta.closest('article').lastElementChild.children];
    const header = $('main > section > span');
    const specialRow = $('.skippable-date').cloneNode(true);
    const list = $('.skippable-date').parentElement;

    calendar(grid, label, d => {
      if (strictMiss(d)) return { name: 'missed', dot: 'bg-tertiary' };
      const mine = data.sadhanas.filter(s => due(s, d));
      if (mine.some(s => s.kind === 'sankalpa')) return { dot: 'bg-primary' };
      return mine.some(s => ['festival', 'collective', 'tithi'].includes(s.kind)) ? { dot: 'bg-secondary' } : {};
    }, d => {
      const p = day(d, data), next = day(addDays(d, 1), data);
      const mid = (new Date(p.sunset).getTime() + new Date(next.sunrise).getTime()) / 2;
      muhurta.textContent = `${long(d)} · ${TITHIS[p.tithi]}`;
      const values = [`${clock(p.brahma.start)} – ${clock(p.brahma.end)}`, `Sunrise ${clock(p.sunrise)}`,
        `${clock(p.abhijit.start)} – ${clock(p.abhijit.end)}`, `Sunset ${clock(p.sunset)}`,
        `${clock(mid - 24 * 60000)} – ${clock(mid + 24 * 60000)}`];
      rows.forEach((r, i) => { r.lastElementChild.textContent = values[i]; });
      /* The lunar month is named purnimanta; amanta shifts the dark fortnight back by one. */
      const months = ['Chaitra','Vaishakha','Jyeshtha','Ashadha','Shravana','Bhadrapada','Ashwina','Kartika','Margashirsha','Pausha','Magha','Phalguna'];
      let masa = p.masa;
      const i = months.indexOf(masa);
      if (data.profile.system === 'amanta' && p.tithi >= 15 && i >= 0) masa = months[(i + 11) % 12];
      header.textContent = `${fmtDate(d, { month: 'long', year: 'numeric' })} · ${masa}`;
    });

    const observances = { 7: 'Ashtami', 10: 'Ekadashi', 12: 'Trayodashi (Pradosha)', 14: 'Purnima', 22: 'Krishna Ashtami', 25: 'Ekadashi', 27: 'Trayodashi (Pradosha)', 29: 'Amavasya' };
    function upcoming() {
      const items = [];
      for (let i = 1; i <= 30; i++) {
        const d = addDays(date, i), t = day(d, data).tithi, n = day(addDays(d, 1), data).tithi;
        const hit = [t, ...((n - t + 30) % 30 === 2 ? [(t + 1) % 30] : [])].find(x => observances[x]);
        if (hit !== undefined && day(addDays(d, -1), data).tithi !== hit)
          items.push({ d, title: observances[hit], sub: TITHIS[hit], type: 'Special tithi' });
      }
      data.sadhanas.filter(s => !finished(s)).forEach(s => {
        if (s.tithis && s.tithis.length) {
          for (let i = 1; i <= 45; i++) { const d = addDays(date, i); if (due(s, d)) { items.push({ d, title: s.name, sub: 'Your tithi sadhana', type: 'Special tithi', s }); break; } }
        } else if (s.startDate > date) items.push({ d: s.startDate, title: s.name, sub: 'Starts', type: KIND[s.kind], s });
        else if (s.endDate && s.endDate > date) items.push({ d: s.endDate, title: s.name, sub: 'Completes', type: KIND[s.kind], s });
      });
      items.sort((a, b) => a.d.localeCompare(b.d));
      list.replaceChildren(...items.map(it => {
        const r = specialRow.cloneNode(true), [text, side] = r.children, [title, sub] = text.children, [type, btn] = side.children;
        r.classList.remove('skippable-date');
        title.textContent = it.title; sub.textContent = `${short(it.d)} · ${it.sub}`; type.textContent = it.type;
        if (it.s && (it.s.kind === 'festival' || it.s.kind === 'collective')) {
          btn.textContent = it.s.quiet ? 'Skipped' : 'Skip';
          r.classList.toggle('opacity-60', !!it.s.quiet);
          btn.onclick = () => { it.s.quiet = !it.s.quiet; commit(upcoming); };
        } else btn.remove();
        return r;
      }));
    }
    upcoming();
  }

  /* ---------- History ---------- */
  function history() {
    const grid = $('#history-calendar-grid');
    const label = grid.previousElementSibling.previousElementSibling.lastElementChild;
    const list = $('#hist-detail-list'), item = list.firstElementChild.cloneNode(true);
    let filter = 'all', redraw;
    const templates = new Map();
    const stateOf = d => {
      const mine = data.sadhanas.filter(s => due(s, d));
      const extra = data.entries.some(e => e.date === d);
      if (d > date) return mine.length ? 'upcoming' : '';
      if (!mine.length) return extra ? 'completed' : '';
      if (mine.every(s => doneOn(s, d))) return 'completed';
      if (d === date) return 'today';
      return mine.some(s => !s.quiet && !doneOn(s, d)) ? 'missed' : '';
    };
    function row(name, sub, value, action) {
      const r = item.cloneNode(true), [text, count] = r.children;
      text.children[0].textContent = name; text.children[1].textContent = sub; count.textContent = value;
      if (action) {
        const b = el('button', action.label, 'px-sm py-xs rounded border border-outline-variant font-body text-body-sm');
        b.type = 'button'; b.onclick = action.fn; count.replaceWith(b);
      }
      return r;
    }
    function detail(d) {
      const due_ = data.sadhanas.filter(s => due(s, d)).flatMap(s => s.practices.map(p => ({ s, p })));
      const notes = data.entries.filter(e => e.date === d);
      const done = due_.filter(x => logOf(d, x.p.id)?.status === 'done').length;
      $('#hist-detail-date').textContent = long(d);
      $('#hist-detail-summary').textContent = d > date ? `${due_.length} practices planned` : `${done} of ${due_.length} practices completed`;
      const state = stateOf(d), badge = $('#hist-detail-badge');
      badge.textContent = { completed: 'Completed', missed: 'Missed', today: 'Today', upcoming: 'Upcoming' }[state] || '';
      badge.classList.toggle('hidden', !state);
      ['bg-tertiary-container', 'text-on-tertiary-container'].forEach(c => badge.classList.toggle(c, state === 'missed'));
      ['bg-primary-soft', 'text-on-primary-soft'].forEach(c => badge.classList.toggle(c, state !== 'missed'));
      const rows = due_.map(({ s, p }) => {
        const l = logOf(d, p.id);
        const sub = l ? (l.status === 'done' ? `${SITTING[p.sitting]} · ${l.time ? 'Logged ' + hhmm12(l.time) : 'Logged'}` : `${SITTING[p.sitting]} · Skipped`) : `${SITTING[p.sitting]} · Not logged`;
        const fill = d <= date && l?.status !== 'done' ? { label: 'Mark done', fn: () => {
          (data.logs[d] || (data.logs[d] = {}))[p.id] = { status: 'done', count: p.target, time: '' }; commit(redraw);
        } } : null;
        return row(p.name, sub, l?.status === 'done' ? String(l.count) : '', fill);
      });
      notes.forEach(e => rows.push(row(e.mantra || 'Note', e.note || 'Random japa entry', e.count ? String(e.count) : '')));
      list.replaceChildren(...rows);
      if (!rows.length) list.append(el('p', 'Nothing recorded for this date.', 'font-body text-body-sm text-on-surface-variant py-sm'));
    }
    redraw = calendar(grid, label, d => {
      const st = stateOf(d);
      return { name: st === 'missed' ? 'missed' : st, dim: filter !== 'all' && st !== filter,
        dot: { completed: 'bg-primary', missed: 'bg-tertiary', upcoming: 'bg-outline', today: 'bg-primary' }[st] };
    }, d => { detail(d); analysis(); });

    $$('[data-history-filter]').forEach(t => t.onclick = () => {
      filter = t.dataset.historyFilter;
      $$('[data-history-filter]').forEach(x => {
        const on = x === t;
        ['bg-surface-container-lowest', 'text-on-surface', 'border', 'border-outline-variant'].forEach(c => x.classList.toggle(c, on));
        x.classList.toggle('text-on-surface-variant', !on); x.setAttribute('aria-selected', on);
      });
      redraw();
    });

    function analysis() {
      const section = $('#practice-analysis-heading').closest('section');
      const cards = $$('article', section), stats = cards.slice(0, 5), [byMantra, byDeity] = cards.slice(5);
      const logs = Object.values(data.logs).flatMap(d => Object.values(d));
      const closed = data.sadhanas.filter(finished);
      const full = closed.filter(s => {
        if (s.totalTarget) return total(s, data) >= s.totalTarget;
        for (let d = s.startDate; d <= (s.completedOn || s.endDate); d = addDays(d, 1)) if (due(s, d) && !doneOn(s, d)) return false;
        return true;
      }).length;
      const values = [
        [data.sadhanas.filter(s => total(s, data) > 0).length, `${logs.filter(l => l.status === 'done').length} practices logged`],
        [data.sadhanas.filter(s => ['festival', 'tithi'].includes(s.kind)).length, 'Seasonal & tithi'],
        [full, 'Fulfilled in full'], [closed.length - full, 'Ended before target'],
        [logs.filter(l => l.status === 'skipped').length, 'Marked skipped']
      ];
      stats.forEach((c, i) => { c.children[1].textContent = values[i][0]; c.children[2].textContent = values[i][1]; });

      const japa = {};
      const add = (name, n) => { if (name && n) japa[name] = (japa[name] || 0) + n; };
      data.sadhanas.forEach(s => s.practices.forEach(p => Object.values(data.logs).forEach(d => d[p.id]?.status === 'done' && add(p.name, d[p.id].count))));
      data.entries.forEach(e => add(e.mantra || 'Unnamed japa', e.count));
      const size = Number(data.profile.malaSize) || 108, malas = n => n >= size ? ` (${Math.round(n / size * 10) / 10} malas)` : '';
      fill(byMantra, `${num(Object.values(japa).reduce((a, b) => a + b, 0))} total`,
        Object.entries(japa).sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, 'Japa and recitations', num(v) + malas(v)]));

      /* Deity is guessed from words in the name. */
      const deities = [['Shiva', /shiv|mrityun|bhairav|rudra|panchakshar/i], ['Devi', /devi|durga|lalit|tara|kali|navarn|chandi/i],
        ['Gayatri / Savitri', /gayatri|savitr/i], ['Vishnu & Hanuman', /vishnu|hanuman|rama|krishna|narayan/i], ['Ganesha', /ganesh|ganapat/i], ['Skanda', /skanda|murug|vel\b|subrahm/i]];
      const groups = {};
      data.sadhanas.forEach(s => {
        const text = `${s.name} ${s.practices.map(p => p.name).join(' ')}`;
        const hit = (deities.find(([, r]) => r.test(text)) || ['Other'])[0];
        (groups[hit] || (groups[hit] = [])).push(s.name);
      });
      fill(byDeity, `${data.sadhanas.length} saadhanas`, Object.entries(groups).map(([n, v]) => [n, v.join(', '), `${v.length} saadhana${v.length === 1 ? '' : 's'}`]));
    }
    function fill(card, totalText, rows) {
      const [head, body] = card.children;
      if (!templates.has(card)) templates.set(card, body.firstElementChild.cloneNode(true));
      head.lastElementChild.textContent = totalText;
      body.replaceChildren(...rows.map(([a, b, c]) => {
        const r = templates.get(card).cloneNode(true), [text, v] = r.children;
        text.children[0].textContent = a; text.children[1].textContent = b; v.textContent = c; return r;
      }));
      if (!rows.length) body.append(el('p', 'Nothing logged yet.', 'font-body text-body-sm text-on-surface-variant py-sm'));
    }
    analysis();
  }

  /* ---------- Profile ---------- */
  function profile() {
    const map = { 'prof-name': 'name', 'prof-age': 'age', 'prof-ishta': 'tradition', 'prof-city': 'location', 'prof-sampradaya': 'system', 'prof-mala': 'malaSize', 'prof-display': 'display', 'prof-bg-transparency': 'bgTransparency' };
    const $id = id => document.getElementById(id);
    for (const [id, key] of Object.entries(map)) if (data.profile[key]) $id(id).value = data.profile[key];
    const days = $id('prof-name').closest('article').lastElementChild.lastElementChild;
    const since = data.since || date;
    days.textContent = `${between(since, date) + 1} days · Since ${dm(since)}`;
    const timings = $id('prof-city').closest('article').lastElementChild.lastElementChild;
    const showTimings = () => { const p = day(date, data); timings.textContent = `Sunrise ${clock(p.sunrise)} · Abhijit ${clock(p.abhijit.start)} – ${clock(p.abhijit.end)} · Sunset ${clock(p.sunset)}`; };
    showTimings();

    let image = data.profile.bgImage || '';
    const preview = $id('prof-bg-preview'), page = $id('page-bg-img'), original = preview.getAttribute('src');
    const slider = $id('prof-bg-transparency'), shown = $id('prof-bg-transparency-val'), name = $id('prof-bg-filename');
    const apply = () => {
      const o = Math.max(0.1, Math.min(0.65, (100 - slider.value) / 100));
      [preview, page].forEach(i => { i.classList.remove('opacity-45'); i.style.opacity = o; i.src = image || original; });
      shown.textContent = `${slider.value}% transparent`;
    };
    apply();
    slider.oninput = apply;
    $id('prof-bg-upload').onchange = e => {
      const file = e.target.files[0];
      if (!file) return;
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1400 / img.width), c = el('canvas');
        c.width = img.width * k; c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        image = c.toDataURL('image/jpeg', 0.75);
        slider.value = Math.max(60, Number(slider.value)); apply();
        name.textContent = `Selected: ${file.name}. Save profile to keep it.`;
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => { name.textContent = 'This picture type cannot be read. Please choose a JPG or PNG.'; };
      img.src = URL.createObjectURL(file);
    };
    $id('reset-bg-btn').onclick = () => { image = ''; slider.value = 55; apply(); name.textContent = 'Default artwork. Save profile to keep it.'; };
    $id('profile-page-form').onsubmit = e => {
      e.preventDefault();
      const msg = $id('profile-saved-msg');
      msg.classList.remove('hidden');
      if (!SD.knows($id('prof-city').value)) {
        SD.lookup($id('prof-city').value).then(p => { if (p) { $id('prof-city').value = p; $id('profile-page-form').requestSubmit(); } else { msg.textContent = 'Could not find that place. Check the spelling or try the nearest town.'; } });
        return;
      }
      for (const [id, key] of Object.entries(map)) data.profile[key] = $id(id).value.trim();
      data.profile.bgImage = image;
      SD.save(data); msg.textContent = 'Profile preferences saved.'; showTimings();
    };
  }

  const page = $('.sankalpa-tab') ? sankalpas : $('#selected-muhurta-date') ? dates : $('#history-calendar-grid') ? history : profile;
  page();
})();
