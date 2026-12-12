/* New entry page: saves the Stitch form into the diary. */
(function () {
  const $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)];
  let kind = 'random-japa', cat = 'personal', unit = 'mala';
  const size = () => Number(SD.load().profile.malaSize) || 108;
  /* The box holds malas or counts, whichever is chosen; the diary always stores counts. */
  const toCount = () => Math.max(0, Math.round((parseFloat($('entry-target').value) || 0) * (unit === 'mala' ? size() : 1)));
  const show = count => { $('entry-target').value = count ? (unit === 'mala' ? Math.round(count / size() * 100) / 100 : count) : ''; };
  const toggle = (b, on, onC, offC) => { onC.forEach(c => b.classList.toggle(c, on)); offC.forEach(c => b.classList.toggle(c, !on)); };
  const segment = (sel, on) => $$(sel).forEach(b => toggle(b, on(b), ['bg-surface-container-lowest', 'text-on-surface', 'border', 'border-outline-variant'], ['text-on-surface-variant']));
  const preview = () => {
    const n = toCount(), label = document.querySelector('label[for="entry-target"]');
    if (label) label.textContent = unit === 'mala' ? 'How many malas?' : 'How many counts?';
    $('entry-target-preview').textContent = unit === 'mala' ? `= ${n} counts (1 mala = ${size()})` : `= ${Math.round(n / size() * 10) / 10} malas`;
  };
  function pickKind(k) {
    kind = k;
    $$('.entry-kind-btn').forEach(b => toggle(b, b.dataset.kind === k, ['bg-primary-soft', 'border-primary', 'text-on-primary-soft'], ['bg-surface-container-low', 'border-outline-variant', 'text-on-surface']));
    $('sankalpa-fields').classList.toggle('hidden', k !== 'sankalpa');
    purposeBox.classList.toggle('hidden', k === 'random-japa');
  }
  function pickCat(c) {
    cat = c;
    $$('.sankalpa-cat-btn').forEach(b => toggle(b, b.dataset.sankalpaCat === c, ['bg-surface-container-lowest', 'border-primary'], ['bg-surface', 'border-outline-variant']));
    $('festival-name-wrap').classList.toggle('hidden', c !== 'festival');
    $('collective-name-wrap').classList.toggle('hidden', c !== 'collective');
    tithiBox.classList.toggle('hidden', c !== 'tithi');
    if (!endTouched) $('entry-end-date').value = c === 'tithi' ? '' : SD.addDays($('entry-start-date').value, 39);
  }

  /* Muhurta names with today's real timings. */
  const data = SD.load(), p = SD.day(SD.today(), data), c = SD.clock;
  const opt = $('entry-sitting').options;
  opt[0].text = `Early morning (Brahma muhurta · ${c(p.brahma.start)} – ${c(p.brahma.end)})`;
  opt[1].text = `Morning (Sunrise ${c(p.sunrise)})`;
  opt[2].text = `Abhijit Muhurta (${c(p.abhijit.start)} – ${c(p.abhijit.end)})`;
  opt[3].text = `Evening (Sunset ${c(p.sunset)})`;
  opt[4].text = 'Night (Nishita)';
  $('entry-start-date').value = SD.today();
  $('entry-end-date').value = SD.addDays(SD.today(), 39);

  /* Fields the design did not have, built from copies of its own blocks. */
  const field = (like, id, label, type, hint) => {
    const box = $(like).parentElement.cloneNode(true), input = box.querySelector('input');
    box.querySelector('label').htmlFor = id; box.querySelector('label').textContent = label;
    input.id = id; input.type = type; input.value = ''; input.placeholder = hint;
    return box;
  };
  const totalBox = field('entry-end-date', 'entry-total', 'Total japa target (optional)', 'number', 'e.g. 100000');
  $('sankalpa-fields').insertBefore(totalBox, $('entry-quiet-skip').parentElement);
  const purposeBox = field('entry-name', 'entry-purpose', 'Purpose (optional)', 'text', 'Why you are doing this');
  $('entry-name').parentElement.parentElement.before(purposeBox);
  const catBtn = document.querySelector('[data-sankalpa-cat="collective"]').cloneNode(true);
  catBtn.dataset.sankalpaCat = 'tithi';
  catBtn.children[0].textContent = 'Special tithi'; catBtn.children[1].textContent = 'Repeats on chosen tithis';
  document.querySelector('[data-sankalpa-cat="collective"]').after(catBtn);
  const tithiBox = document.createElement('fieldset');
  tithiBox.className = 'hidden';
  tithiBox.innerHTML = '<legend class="font-label text-label-lg text-on-surface mb-xs">Tithis</legend><div class="grid grid-cols-2 sm:grid-cols-3 gap-xs max-h-48 overflow-y-auto p-sm rounded border border-outline-variant bg-surface-container-lowest"></div>';
  SD.TITHIS.forEach((n, i) => {
    const l = document.createElement('label'), box = document.createElement('input');
    l.className = 'flex items-center gap-xs font-body text-body-sm';
    box.type = 'checkbox'; box.value = i; box.className = 'tithi-box rounded border-outline text-primary';
    l.append(box, n); tithiBox.lastElementChild.append(l);
  });
  $('collective-name-wrap').after(tithiBox);
  let endTouched = false;
  $('entry-end-date').addEventListener('input', () => { endTouched = true; });
  $('entry-total').addEventListener('input', () => { if (!endTouched) $('entry-end-date').value = $('entry-total').value ? '' : SD.addDays($('entry-start-date').value, 39); });

  const mic = SD.dictation(null, $('entry-notes'), $('dictate-banner').lastElementChild);
  $$('.entry-kind-btn').forEach(b => b.onclick = () => pickKind(b.dataset.kind));
  $$('.sankalpa-cat-btn').forEach(b => b.onclick = () => pickCat(b.dataset.sankalpaCat));
  $$('.entry-unit-btn').forEach(b => b.onclick = () => { const n = toCount(); unit = b.dataset.entryUnit; segment('.entry-unit-btn', x => x === b); show(n); preview(); });
  $$('.note-mode-btn').forEach(b => b.onclick = () => {
    segment('.note-mode-btn', x => x === b);
    const on = b.dataset.noteMode === 'dictate';
    $('dictate-banner').classList.toggle('hidden', !on);
    on ? mic.start() : mic.stop();
  });
  $('entry-target').oninput = preview;
  const usual = { 'early-morning': '05:00', morning: '06:00', abhijit: '12:00', evening: '18:30', night: '21:00' };
  $('entry-sitting').onchange = e => { $('entry-time').value = usual[e.target.value]; };

  $('entry-target').step = 'any'; $('entry-target').min = '0';
  show(size()); preview();
  const q = new URLSearchParams(location.search);
  pickCat(q.get('cat') || 'personal');
  pickKind(q.get('kind') || 'random-japa');

  const editing = data.sadhanas.find(x => x.id === q.get('edit'));
  if (editing) {
    const pr = editing.practices[0];
    const cats = { sankalpa: 'personal', festival: 'festival', collective: 'collective', tithi: 'tithi' };
    pickKind(cats[editing.kind] ? 'sankalpa' : 'sadhana');
    if (cats[editing.kind]) pickCat(cats[editing.kind]);
    $('entry-name').value = pr.name; $('entry-time').value = pr.time || '';
    $('entry-sitting').value = pr.sitting; unit = pr.unit;
    segment('.entry-unit-btn', b => b.dataset.entryUnit === unit); show(pr.target); preview();
    $('entry-notes').value = editing.note || ''; $('entry-purpose').value = editing.purpose || '';
    $('entry-start-date').value = editing.startDate; $('entry-end-date').value = editing.endDate || ''; endTouched = true;
    $('entry-total').value = editing.totalTarget || ''; $('entry-quiet-skip').checked = !!editing.quiet;
    $('entry-festival').value = editing.kind === 'festival' ? editing.name : '';
    $('entry-sangha').value = editing.group || '';
    $$('.tithi-box').forEach(b => { b.checked = (editing.tithis || []).includes(Number(b.value)); });
  }

  $('new-entry-page-form').onsubmit = e => {
    e.preventDefault(); mic.stop();
    const d = SD.load(), name = $('entry-name').value.trim(), note = $('entry-notes').value.trim();
    const count = toCount();
    const msg = $('entry-saved-msg');
    const fail = t => { msg.textContent = t; msg.classList.remove('hidden'); };
    if (kind === 'random-japa') {
      if (!name && !count && !note) return fail('Add a mantra, count or note.');
      d.entries.push({ id: SD.newId(), date: SD.today(), mantra: name, count, note });
    } else {
      if (!name || count < 1) return fail('Add the practice and its target.');
      const s = { id: SD.newId(), name, note, kind: 'daily', startDate: SD.today(),
        practices: [{ id: SD.newId(), name, target: count, unit, sitting: $('entry-sitting').value, time: $('entry-time').value }] };
      if (kind === 'sankalpa') {
        s.kind = cat === 'personal' ? 'sankalpa' : cat;
        s.startDate = $('entry-start-date').value; s.endDate = $('entry-end-date').value || undefined;
        s.quiet = $('entry-quiet-skip').checked;
        if (!s.startDate || (s.endDate && s.endDate < s.startDate)) return fail('Check the start and end dates.');
        if (cat === 'tithi') {
          s.tithis = $$('.tithi-box').filter(b => b.checked).map(b => Number(b.value));
          if (!s.tithis.length) return fail('Choose at least one tithi.');
        }
        s.totalTarget = parseInt($('entry-total').value, 10) || undefined;
        if (cat === 'festival') s.name = $('entry-festival').value.trim() || name;
        if (cat === 'collective') s.group = $('entry-sangha').value.trim();
      } else s.quiet = false;
      s.purpose = $('entry-purpose').value.trim() || undefined;
      if (s.kind === 'daily' && s.purpose) s.kind = 'purpose';
      const old = d.sadhanas.find(x => x.id === q.get('edit'));
      if (old) {
        s.id = old.id; s.practices[0].id = old.practices[0].id;
        s.practices.push(...old.practices.slice(1));
        if (kind !== 'sankalpa') Object.assign(s, { startDate: old.startDate, endDate: old.endDate, kind: old.kind, quiet: old.quiet, tithis: old.tithis, totalTarget: old.totalTarget, group: old.group });
        if (old.completedOn && !old.autoDone) s.completedOn = old.completedOn;
        d.sadhanas[d.sadhanas.indexOf(old)] = s;
      } else d.sadhanas.push(s);
    }
    SD.save(d);
    msg.textContent = 'Saved to your diary.'; msg.classList.remove('hidden');
    setTimeout(() => { if (q.get('popup')) parent.postMessage('sd-entry-saved', location.origin); else location.href = 'index.html'; }, 600);
  };
})();
