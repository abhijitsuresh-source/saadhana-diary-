/* Shared data and panchang helpers. Diary data stays in this browser for now. */
(function () {
  const KEY = 'sadhana-diaries:v1';
  const CITIES = { 'new delhi': [28.6139, 77.209], delhi: [28.6139, 77.209], dehradun: [30.3165, 78.0322],
    haridwar: [29.9457, 78.1642], varanasi: [25.3176, 82.9739], mumbai: [19.076, 72.8777], pune: [18.5204, 73.8567],
    bengaluru: [12.9716, 77.5946], chennai: [13.0827, 80.2707], hyderabad: [17.385, 78.4867],
    kolkata: [22.5726, 88.3639], thiruvananthapuram: [8.5241, 76.9366], trivandrum: [8.5241, 76.9366], kochi: [9.9312, 76.2673] };
  const SHUKLA = ['Pratipada','Dwitiya','Tritiya','Chaturthi','Panchami','Shashthi','Saptami','Ashtami','Navami','Dashami','Ekadashi','Dwadashi','Trayodashi','Chaturdashi'];
  const TITHIS = [...SHUKLA.map(n => 'Shukla ' + n), 'Purnima', ...SHUKLA.map(n => 'Krishna ' + n), 'Amavasya'];

  let memory = null;
  let current = null;
  const load = () => (current = read());
  const read = () => {
    const empty = { sadhanas: [], logs: {}, entries: [], times: {}, profile: {} };
    try { return Object.assign(empty, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return memory || empty; }
  };
  const total = (s, data) => {
    const ids = new Set(s.practices.map(p => p.id));
    let n = 0;
    for (const d of Object.values(data.logs))
      for (const [id, l] of Object.entries(d)) if (ids.has(id) && l.status === 'done') n += l.count;
    return n;
  };
  const save = data => {
    data.since = data.since || today();
    /* A count-based sankalpa closes on the day its total is reached, and reopens if a count is reduced. */
    data.sadhanas.forEach(s => {
      if (!s.totalTarget) return;
      if (total(s, data) >= s.totalTarget) { if (!s.completedOn) { s.completedOn = today(); s.autoDone = true; } }
      else if (s.autoDone) { delete s.completedOn; delete s.autoDone; }
    });
    current = data;
    memory = data;
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { alert('This browser could not save your entry.'); }
  };

  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const fmtDate = (d, opts) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-GB', Object.assign({ timeZone: 'Asia/Kolkata' }, opts));
  const clock = d => d ? new Date(d).toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }) : '';
  const cityKey = data => { const c = (data.profile.location || '').split(',')[0].trim().toLowerCase(); return CITIES[c] ? c : 'new delhi'; };
  const cache = {};
  const day = (date, data) => {
    const c = cityKey(data), k = c + date;
    return cache[k] || (cache[k] = window.getDay(date, ...CITIES[c]));
  };
  const tithiHit = (s, date) => {
    const data = current || load(), now = day(date, data).tithi;
    if (s.tithis.includes(now)) return true;
    /* A short tithi that touches no sunrise counts on the day it begins. */
    const next = day(addDays(date, 1), data).tithi;
    return (next - now + 30) % 30 === 2 && s.tithis.includes((now + 1) % 30);
  };
  const due = (s, date) => date >= s.startDate && (!s.endDate || date <= s.endDate) &&
    (!s.completedOn || date <= s.completedOn) && (!s.tithis || !s.tithis.length || tithiHit(s, date));
  const finished = s => !!s.completedOn || (!!s.endDate && s.endDate < today());

  window.SD = { load, save, today, addDays, between, fmtDate, clock, cityKey, day, due, total, finished, CITIES, TITHIS,
    newId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
})();

/* Speech to text in English, using the browser's own service. */
SD.dictation = function (button, textarea, hint) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const say = t => { if (hint) hint.textContent = t; };
  const stop = () => { if (rec) rec.stop(); };
  const start = () => {
    if (!Rec) return say('Dictation is not available in this browser. Please type.');
    rec = new Rec(); rec.lang = 'en-IN'; rec.continuous = true;
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (e.results[i].isFinal) textarea.value = (textarea.value + ' ' + e.results[i][0].transcript.trim()).trim();
    };
    rec.onerror = e => { if (e.error !== 'aborted') say('Could not hear you. Check microphone permission, or type.'); };
    rec.onend = () => { rec = null; button && button.classList.remove('animate-pulse'); };
    say('Listening. Your browser may send audio to its speech service.');
    button && button.classList.add('animate-pulse');
    try { rec.start(); } catch (e) { say('Could not start dictation. Please type.'); }
  };
  if (button) button.onclick = () => rec ? stop() : start();
  return { start, stop };
};

/* The sadhak's own background artwork, on every page. */
(function () {
  const p = SD.load().profile, img = document.querySelector('div[aria-hidden="true"] > img');
  if (!img || document.getElementById('prof-bg-preview')) return;
  if (p.bgImage) img.src = p.bgImage;
  if (p.bgTransparency) { img.classList.remove('opacity-45'); img.style.opacity = Math.max(0.1, Math.min(0.65, (100 - p.bgTransparency) / 100)); }
})();
