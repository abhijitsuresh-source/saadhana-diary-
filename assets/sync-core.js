/* Sadhana Diaries: sync core.
 *
 * The pages keep working with one plain object (sadhanas, logs, entries, times, profile).
 * This file turns that object into database rows, works out which rows changed since the
 * last successful save, and sends only those, in one transaction per request. It has no
 * browser dependencies so it can be tested in Node against a real database.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SDCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const TABLES = ['sadhanas', 'practices', 'logs', 'entries', 'times'];
  const KNOWN = {
    sadhana: ['id', 'name', 'note', 'kind', 'startDate', 'endDate', 'quiet', 'tithis', 'totalTarget', 'group',
      'purpose', 'completedOn', 'autoDone', 'closing', 'practices'],
    practice: ['id', 'name', 'target', 'unit', 'sitting', 'time'],
    log: ['status', 'count', 'time'],
    entry: ['id', 'date', 'mantra', 'count', 'note'],
    profile: ['name', 'age', 'tradition', 'location', 'system', 'malaSize', 'display', 'bgImage', 'bgPath',
      'bgTransparency'],
  };

  /* ------------------------------------------------------------ small coercions */
  const isDate = v => typeof v === 'string' && DATE.test(v);
  const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
  const optStr = (v, n) => (v === undefined || v === null ? null : clip(v, n));
  const num = v => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
  const intIn = (v, lo, hi) => { const n = num(v); if (n === null) return null; const r = Math.round(n); return r < lo || r > hi ? null : r; };
  const nonNeg = v => { const n = num(v); return n === null ? null : Math.max(0, Math.round(n)); };
  const extras = (obj, known) => {
    const out = {};
    for (const k of Object.keys(obj || {})) {
      if (known.includes(k) || obj[k] === undefined || typeof obj[k] === 'function') continue;
      out[k] = obj[k];
    }
    return out;
  };
  const stable = v => {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  };
  const emptyRows = () => ({ profile: null, sadhanas: {}, practices: {}, logs: {}, entries: {}, times: {} });
  const clone = v => JSON.parse(JSON.stringify(v));

  /* ------------------------------------------------------------ blob -> rows */
  function toRows(data) {
    const rows = emptyRows();
    Object.defineProperty(rows, 'skipped', { value: 0, writable: true, enumerable: false });
    data = data || {};
    const pr = data.profile || {};
    rows.profile = {
      name: clip(pr.name, 200), age: intIn(pr.age, 1, 120), tradition: clip(pr.tradition, 300),
      location: clip(pr.location, 200), system: clip(pr.system, 40), mala_size: intIn(pr.malaSize, 1, 100000),
      display: clip(pr.display, 40), bg_path: pr.bgImage && pr.bgPath ? clip(pr.bgPath, 300) : null,
      bg_transparency: intIn(pr.bgTransparency, 0, 100), since: isDate(data.since) ? data.since : null,
      extra: extras(pr, KNOWN.profile),
    };

    for (const s of data.sadhanas || []) {
      if (!s || s.id == null || !isDate(s.startDate)) { rows.skipped++; continue; }
      const id = clip(s.id, 64);
      rows.sadhanas[id] = {
        id, name: clip(s.name, 500), kind: clip(s.kind || 'daily', 40), note: clip(s.note, 20000),
        purpose: optStr(s.purpose, 2000), grp: optStr(s.group, 300), start_date: s.startDate,
        end_date: isDate(s.endDate) && s.endDate >= s.startDate ? s.endDate : null, quiet: !!s.quiet,
        tithis: Array.isArray(s.tithis) ? s.tithis.map(num).filter(n => n !== null && n >= 0 && n < 30).slice(0, 30) : null,
        total_target: nonNeg(s.totalTarget), completed_on: isDate(s.completedOn) ? s.completedOn : null,
        auto_done: !!s.autoDone, closing: optStr(s.closing, 20000), extra: extras(s, KNOWN.sadhana),
      };
      (s.practices || []).forEach((p, i) => {
        if (!p || p.id == null) { rows.skipped++; return; }
        const pid = clip(p.id, 64);
        rows.practices[pid] = {
          id: pid, sadhana_id: id, position: i, name: clip(p.name, 500), target: nonNeg(p.target) || 0,
          unit: clip(p.unit || 'count', 20), sitting: clip(p.sitting, 40), time: clip(p.time, 8),
          extra: extras(p, KNOWN.practice),
        };
      });
    }

    for (const [date, day] of Object.entries(data.logs || {})) {
      if (!isDate(date) || !day) continue;
      for (const [pid, l] of Object.entries(day)) {
        if (!l || !rows.practices[pid]) { if (l) rows.skipped++; continue; }   /* orphan log: its practice is gone */
        rows.logs[date + '|' + pid] = {
          log_date: date, practice_id: pid, status: clip(l.status || 'done', 20), count: nonNeg(l.count) || 0,
          time: clip(l.time, 8), extra: extras(l, KNOWN.log),
        };
      }
    }

    for (const e of data.entries || []) {
      if (!e || e.id == null || !isDate(e.date)) { rows.skipped++; continue; }
      const id = clip(e.id, 64);
      rows.entries[id] = {
        id, entry_date: e.date, mantra: clip(e.mantra, 500), count: nonNeg(e.count), note: clip(e.note, 20000),
        extra: extras(e, KNOWN.entry),
      };
    }

    for (const [date, day] of Object.entries(data.times || {})) {
      if (!isDate(date) || !day) continue;
      for (const [sitting, v] of Object.entries(day)) {
        if (!v || typeof v !== 'string') continue;
        rows.times[date + '|' + sitting] = { log_date: date, sitting: clip(sitting, 40), time: clip(v, 8) };
      }
    }
    return rows;
  }

  /* ------------------------------------------------------------ server pull -> blob */
  function fromPull(pull) {
    pull = pull || {};
    const data = { sadhanas: [], logs: {}, entries: [], times: {}, profile: {} };
    const p = pull.profile;
    if (p) {
      const set = (k, v) => { if (v !== null && v !== undefined && v !== '') data.profile[k] = v; };
      set('name', p.name); set('age', p.age); set('tradition', p.tradition); set('location', p.location);
      set('system', p.system); set('malaSize', p.mala_size); set('display', p.display);
      set('bgTransparency', p.bg_transparency); set('bgPath', p.bg_path);
      Object.assign(data.profile, p.extra || {});
      if (p.since) data.since = p.since;
    }
    const byS = {};
    for (const r of pull.practices || []) (byS[r.sadhana_id] = byS[r.sadhana_id] || []).push(r);
    const sorted = (pull.sadhanas || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const r of sorted) {
      const s = Object.assign({}, r.extra || {}, { id: r.id, name: r.name, kind: r.kind, startDate: r.start_date });
      if (r.note) s.note = r.note;
      if (r.purpose !== null) s.purpose = r.purpose;
      if (r.grp !== null) s.group = r.grp;
      if (r.end_date) s.endDate = r.end_date;
      if (r.quiet) s.quiet = true;
      if (r.tithis !== null) s.tithis = r.tithis;
      if (r.total_target !== null) s.totalTarget = r.total_target;
      if (r.completed_on) s.completedOn = r.completed_on;
      if (r.auto_done) s.autoDone = true;
      if (r.closing !== null) s.closing = r.closing;
      s.practices = (byS[r.id] || []).sort((a, b) => a.position - b.position).map(x =>
        Object.assign({}, x.extra || {}, { id: x.id, name: x.name, target: x.target, unit: x.unit, sitting: x.sitting, time: x.time }));
      data.sadhanas.push(s);
    }
    for (const l of pull.logs || []) {
      (data.logs[l.log_date] = data.logs[l.log_date] || {})[l.practice_id] =
        Object.assign({}, l.extra || {}, { status: l.status, count: l.count, time: l.time });
    }
    for (const e of (pull.entries || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
      const o = Object.assign({}, e.extra || {}, { id: e.id, date: e.entry_date, mantra: e.mantra, note: e.note });
      if (e.count !== null) o.count = e.count;
      data.entries.push(o);
    }
    for (const t of pull.times || []) (data.times[t.log_date] = data.times[t.log_date] || {})[t.sitting] = t.time;
    return data;
  }

  /* ------------------------------------------------------------ diff */
  const KEYS = {
    sadhanas: r => ({ id: r.id }), practices: r => ({ id: r.id }), entries: r => ({ id: r.id }),
    logs: r => ({ log_date: r.log_date, practice_id: r.practice_id }),
    times: r => ({ log_date: r.log_date, sitting: r.sitting }),
  };

  function diff(prev, next) {
    const up = {}, del = {};
    let count = 0;
    for (const t of TABLES) {
      up[t] = []; del[t] = [];
      for (const [k, row] of Object.entries(next[t])) {
        if (!prev[t][k] || stable(prev[t][k]) !== stable(row)) { up[t].push(row); count++; }
      }
      for (const [k, row] of Object.entries(prev[t])) if (!next[t][k]) { del[t].push(KEYS[t](row)); count++; }
    }
    const payload = { up, del };
    if (stable(prev.profile) !== stable(next.profile)) { payload.profile = next.profile; count++; }
    return { payload, empty: count === 0, count };
  }

  /* Split a big payload so each request stays small. Parents go in the first request. */
  function chunk(payload, size) {
    size = size || 1500;
    const out = [];
    const head = { up: { sadhanas: payload.up.sadhanas, practices: payload.up.practices, logs: [], entries: [], times: payload.up.times },
      del: payload.del };
    if (payload.profile) head.profile = payload.profile;
    out.push(head);
    for (const t of ['logs', 'entries']) {
      for (let i = 0; i < payload.up[t].length; i += size) {
        out.push({ up: { sadhanas: [], practices: [], logs: [], entries: [], times: [], [t]: payload.up[t].slice(i, i + size) },
          del: { sadhanas: [], practices: [], logs: [], entries: [], times: [] } });
      }
    }
    return out;
  }

  /* Record in the snapshot exactly what a successful request contained. */
  function applyChunk(snapshot, c) {
    const s = clone(snapshot);
    if (c.profile) s.profile = clone(c.profile);
    const key = (t, r) => (t === 'logs' ? r.log_date + '|' + r.practice_id : t === 'times' ? r.log_date + '|' + r.sitting : r.id);
    for (const t of TABLES) {
      for (const r of (c.del && c.del[t]) || []) delete s[t][key(t, r)];
      for (const r of (c.up && c.up[t]) || []) s[t][key(t, r)] = clone(r);
    }
    /* deleting a sadhana or practice cascades to its children on the server */
    for (const r of (c.del && c.del.sadhanas) || []) {
      for (const [k, p] of Object.entries(s.practices)) if (p.sadhana_id === r.id) delete s.practices[k];
    }
    for (const k of Object.keys(s.logs)) if (!s.practices[s.logs[k].practice_id]) delete s.logs[k];
    return s;
  }

  /* ------------------------------------------------------------ merge of an older local diary */
  function mergeLegacy(server, legacy) {
    const out = clone(server);
    legacy = legacy || {};
    const sIds = new Set(out.sadhanas.map(s => s.id)), pIds = new Set(out.sadhanas.flatMap(s => s.practices.map(p => p.id)));
    let added = 0;
    for (const s of legacy.sadhanas || []) {
      if (!s || sIds.has(s.id) || (s.practices || []).some(p => pIds.has(p.id))) continue;
      out.sadhanas.push(clone(s)); sIds.add(s.id); (s.practices || []).forEach(p => pIds.add(p.id)); added++;
    }
    const known = new Set(out.sadhanas.flatMap(s => s.practices.map(p => p.id)));
    for (const [date, day] of Object.entries(legacy.logs || {})) {
      for (const [pid, l] of Object.entries(day || {})) {
        if (!known.has(pid)) continue;
        const d = out.logs[date] || (out.logs[date] = {});
        if (!d[pid]) { d[pid] = clone(l); added++; }
      }
    }
    const eIds = new Set(out.entries.map(e => e.id));
    for (const e of legacy.entries || []) if (e && !eIds.has(e.id)) { out.entries.push(clone(e)); added++; }
    for (const [date, day] of Object.entries(legacy.times || {})) {
      const d = out.times[date] || (out.times[date] = {});
      for (const [k, v] of Object.entries(day || {})) if (v && !d[k]) d[k] = v;
    }
    for (const [k, v] of Object.entries(legacy.profile || {})) {
      if (k === 'bgImage' || k === 'bgPath') continue;
      if (v && !out.profile[k]) out.profile[k] = v;
    }
    if (legacy.since && (!out.since || legacy.since < out.since)) out.since = legacy.since;
    return { data: out, added };
  }

  const isEmpty = d => !d || (!(d.sadhanas || []).length && !(d.entries || []).length && !Object.keys(d.logs || {}).length);

  /* ------------------------------------------------------------ the engine */
  /* supabase-js returns { data, error, status }: the HTTP status is on the response, not the error. */
  function classify(res) {
    const err = res && res.error;
    if (!err) return null;
    const status = res.status || err.status || 0, msg = String(err.message || '');
    if (err.code === 'SD_NO_TOKEN' || /SD_NO_TOKEN/.test(msg)) return 'auth';   /* Logto would not give us a token */
    if (!status || /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) return 'network';
    if (status === 401 || err.code === 'PGRST301' || err.code === '28000' || /jwt/i.test(msg)) return 'auth';
    if (status >= 500 || status === 429 || status === 408) return 'transient';
    return 'rejected';
  }

  function createEngine(opts) {
    const { rpc, storage } = opts;
    const status = opts.status || (() => {});
    const setT = opts.setTimeout || setTimeout, clearT = opts.clearTimeout || clearTimeout;
    const debounce = opts.debounceMs == null ? 500 : opts.debounceMs;
    const refreshAuth = opts.refreshAuth || (async () => false);
    let data = null, snapshot = emptyRows(), dirty = false, inflight = null, timer = null, retry = null,
      failures = 0, stopped = false, lastError = null;

    const persist = () => { try { storage.write({ data, snapshot, dirty, at: Date.now() }); } catch (e) { /* storage full or disabled */ } };

    async function flushOnce() {
      for (;;) {
        const d = diff(snapshot, toRows(data));
        if (d.empty) { dirty = false; failures = 0; lastError = null; persist(); status('saved'); return true; }
        status('saving');
        for (const c of chunk(d.payload)) {
          let res = await rpc('sync_apply', { p: c });
          let kind = classify(res);
          if (kind === 'auth' && await refreshAuth()) { res = await rpc('sync_apply', { p: c }); kind = classify(res); }
          if (kind) {
            failures++; lastError = res.error;
            if (kind === 'auth') { status('signedout', res.error); return false; }
            if (kind === 'rejected') { status('error', res.error); return false; }
            status('offline', res.error);
            const wait = Math.min(60000, 1000 * Math.pow(2, Math.min(failures, 6)));
            clearT(retry); retry = setT(() => { retry = null; flush(); }, wait);
            return false;
          }
          snapshot = applyChunk(snapshot, c);
          persist();
        }
      }
    }

    function flush() {
      if (stopped || !data) return Promise.resolve(false);
      if (inflight) return inflight;
      clearT(timer); timer = null; clearT(retry); retry = null;
      inflight = flushOnce().finally(() => { inflight = null; });
      return inflight;
    }

    return {
      /* Start from state restored from this device's cache. */
      restore(saved) {
        data = saved.data; snapshot = saved.snapshot || emptyRows(); dirty = !!saved.dirty; persist();
        return dirty;
      },
      /* Replace everything with what the server has. */
      async pull() {
        const blob = await this.fetch();
        data = blob; snapshot = toRows(blob); dirty = false; persist();
        return blob;
      },
      /* Read the server's copy and hand it back, with the same error details as pull(), without changing anything here. */
      async fetch(retried) {
        const res = await rpc('sync_pull', {});
        const kind = classify(res);
        if (kind === 'auth' && !retried && await refreshAuth()) return this.fetch(true);   /* once only */
        if (res.error) { const e = new Error(res.error.message || 'Could not load your diary'); e.kind = kind; e.code = res.error.code; e.noToken = /SD_NO_TOKEN/.test(String(res.error.message)); throw e; }
        return fromPull(res.data);
      },
      /* Look at the server without changing anything here. */
      async peek() {
        const res = await rpc('sync_pull', {});
        if (res.error) throw new Error(res.error.message || 'Could not reach the server');
        return fromPull(res.data);
      },
      /* Make a freshly read server copy the current state. */
      adopt(blob) { data = blob; snapshot = toRows(blob); dirty = false; persist(); return blob; },
      /* Called after every SD.save(). */
      changed(blob) {
        data = blob; dirty = true; persist(); status('saving');
        clearT(timer); timer = setT(flush, debounce);
      },
      flush, retryNow() { failures = 0; return flush(); },
      get data() { return data; }, get dirty() { return dirty; }, get snapshot() { return snapshot; },
      get lastError() { return lastError; }, stop() { stopped = true; clearT(timer); clearT(retry); },
    };
  }

  return { toRows, fromPull, diff, chunk, applyChunk, mergeLegacy, isEmpty, createEngine, classify, emptyRows, stable, isDate };
});
