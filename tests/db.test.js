'use strict';
/* Needs the local database: `npm run db` (see db/start.sh). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { Client } = require('pg');
const C = require('../assets/sync-core.js');
const { blob } = require('./fixtures.js');
const { mintToken, newUserId, testKey } = require('./helpers.js');
const { SignJWT, generateKeyPair } = require('jose');

const REST = `http://127.0.0.1:${process.env.PGTEST_REST_PORT || 3399}`;
const PG = { host: '/tmp', port: Number(process.env.PGTEST_PORT || 54329), user: 'postgres', database: 'sadhana' };

let admin;
test.before(async () => { admin = new Client(PG); await admin.connect(); });
test.after(async () => { await admin.end(); });
test.beforeEach(async () => { await admin.query('truncate public.profiles, public.sadhanas, public.practices, public.logs, public.entries, public.sitting_times, storage.objects cascade'); });

/* Logto ids are plain strings. There is no user table to insert into: identity lives in the token. */
async function makeUser() { return newUserId(); }
const token = (uid, role) => mintToken(uid, { role });
/* The real supabase-js client. Supabase's gateway serves PostgREST under /rest/v1; locally we strip that. */
async function client(uid, role) {
  const jwt = uid ? await token(uid, role) : null;
  return createClient('http://sadhana.test', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init = {}) => {
      const headers = new Headers(init.headers);
      if (jwt) headers.set('Authorization', 'Bearer ' + jwt); else headers.delete('Authorization');
      return fetch(String(url).replace('http://sadhana.test/rest/v1', REST), { ...init, headers });
    } },
  });
}
const memStore = () => { let v = null; return { read: () => v, write: x => { v = JSON.parse(JSON.stringify(x)); } }; };
const engineFor = async uid => {
  const sb = await client(uid);
  return { sb, engine: C.createEngine({ rpc: (n, a) => sb.rpc(n, a), storage: memStore(), debounceMs: 0 }) };
};
const count = async (table, uid) => Number((await admin.query(`select count(*) from public.${table} where user_id = $1`, [uid])).rows[0].count);

test('a new person starts with nothing, and their first save creates their profile', async () => {
  const uid = await makeUser();
  const { engine } = await engineFor(uid);
  const first = await engine.pull();
  assert.deepEqual(first.sadhanas, []); assert.deepEqual(first.profile, {});
  assert.equal(await count('profiles', uid), 0);
  const b = blob(); engine.changed(b); assert.equal(await engine.flush(), true);
  assert.equal((await admin.query('select name from public.profiles where user_id = $1', [uid])).rows[0].name, 'Abhijit');
});

test('a full diary saves and comes back identical', async () => {
  const uid = await makeUser();
  const { engine } = await engineFor(uid);
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  const b = blob();
  engine.changed(b);
  assert.equal(await engine.flush(), true);
  assert.equal(engine.dirty, false);

  const { engine: second } = await engineFor(uid);              // a fresh device
  const back = await second.pull();
  assert.equal(C.stable(C.toRows(back)), C.stable(C.toRows(b)));
  assert.equal(back.sadhanas.find(s => s.kind === 'tithi').futureField.keep, 'me');
  assert.equal(await count('logs', uid), 5);                    // the orphan log was not stored
});

test('only changed rows are written, and edits and deletes reach the database', async () => {
  const uid = await makeUser();
  const { engine } = await engineFor(uid);
  engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true });
  await engine.flush();
  const before = (await admin.query("select updated_at from public.logs where log_date='2026-12-08'")).rows[0].updated_at;

  const b = blob();
  b.logs['2026-12-10'] = { lq1aaaaa100001: { status: 'done', count: 216, time: '06:30' } };
  delete b.logs['2026-12-09'].lq1aaaaa100002;
  b.sadhanas[0].note = 'edited';
  engine.changed(b); await engine.flush();

  const untouched = (await admin.query("select updated_at from public.logs where log_date='2026-12-08'")).rows[0].updated_at;
  assert.equal(String(untouched), String(before));
  assert.equal((await admin.query("select count from public.logs where log_date='2026-12-10'")).rows[0].count, '216');
  assert.equal(await count('logs', uid), 5);                    // +1 added, -1 removed
  assert.equal((await admin.query("select note from public.sadhanas where id='lq1aaaaa000001'")).rows[0].note, 'edited');
});

test('removing a sadhana removes its practices and logs', async () => {
  const uid = await makeUser();
  const { engine } = await engineFor(uid);
  engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true });
  await engine.flush();
  const b = blob(); b.sadhanas = b.sadhanas.filter(s => s.id !== 'lq1aaaaa000001');
  engine.changed(b); await engine.flush();
  assert.equal(await count('sadhanas', uid), 5);
  assert.equal(await count('practices', uid), 6);
  assert.equal((await admin.query("select count(*) from public.logs where practice_id='lq1aaaaa100001'")).rows[0].count, '0');
  assert.equal(engine.dirty, false);
});

test('users cannot see or change each other\'s diary', async () => {
  const a = await makeUser(), b = await makeUser();
  const ea = await engineFor(a), eb = await engineFor(b);
  ea.engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true });
  await ea.engine.flush();

  // B's view of the world is empty
  const pulled = await eb.engine.pull();
  assert.equal(pulled.sadhanas.length, 0); assert.equal(pulled.entries.length, 0);
  for (const t of ['sadhanas', 'practices', 'logs', 'entries', 'sitting_times', 'profiles']) {
    const r = await eb.sb.from(t).select('*');
    assert.deepEqual(r.data?.filter(x => x.user_id === a) || [], [], `B can read A's ${t}`);
  }
  // B cannot write rows that belong to A, or take A's rows over
  const forged = await eb.sb.from('sadhanas').insert({ user_id: a, id: 'forged', start_date: '2026-12-01' });
  assert.ok(forged.error, 'insert as another user must be refused');
  const upd = await eb.sb.from('sadhanas').update({ name: 'hacked' }).eq('id', 'lq1aaaaa000001');
  assert.equal((await admin.query("select name from public.sadhanas where id='lq1aaaaa000001'")).rows[0].name, '40-Day Gayatri Sankalpa');
  const del = await eb.sb.from('logs').delete().eq('practice_id', 'lq1aaaaa100001');
  assert.equal(await count('logs', a), 5);

  // B reusing A's ids through the sync function creates B's own rows and leaves A's alone
  const eb2 = C.createEngine({ rpc: (n, x) => eb.sb.rpc(n, x), storage: memStore(), debounceMs: 0 });
  eb2.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true });
  assert.equal(await eb2.flush(), true);
  assert.equal(await count('sadhanas', a), 6); assert.equal(await count('sadhanas', b), 6);
  assert.equal((await admin.query("select count(*) from public.sadhanas where id='lq1aaaaa000001'")).rows[0].count, '2');
  // B deleting its copy does not touch A's
  const empty = { sadhanas: [], logs: {}, entries: [], times: {}, profile: {} };
  eb2.changed(empty); await eb2.flush();
  assert.equal(await count('sadhanas', b), 0); assert.equal(await count('sadhanas', a), 6);
});

test('signed-out visitors can do nothing', async () => {
  const a = await makeUser();
  const anon = await client(null);
  assert.ok((await anon.rpc('sync_pull')).error);
  assert.ok((await anon.rpc('sync_apply', { p: {} })).error);
  assert.ok((await anon.rpc('delete_my_account')).error);
  const t = await anon.from('sadhanas').select('*');
  assert.ok(t.error || (t.data || []).length === 0);
  assert.ok((await anon.from('profiles').select('*')).error);
});

test('reads are not cut off by the 1000 row API limit', async () => {
  const uid = await makeUser();
  const { engine, sb } = await engineFor(uid);
  const b = blob();
  for (let i = 0; i < 3000; i++) {
    const d = new Date(Date.UTC(2018, 0, 1) + i * 86400000).toISOString().slice(0, 10);
    (b.logs[d] = b.logs[d] || {}).lq1aaaaa100001 = { status: 'done', count: 108, time: '' };
  }
  engine.restore({ data: b, snapshot: C.emptyRows(), dirty: true });
  assert.equal(await engine.flush(), true);                       // sent in several requests
  const expected = await count('logs', uid);
  assert.ok(expected > 3000);
  const direct = await sb.from('logs').select('*');
  assert.equal(direct.data.length, 1000);                         // what a plain table read would have lost
  const full = await (await engineFor(uid)).engine.pull();
  assert.equal(Object.values(full.logs).reduce((n, d) => n + Object.keys(d).length, 0), expected);
});

test('the database refuses nonsense even if a client sends it', async () => {
  const uid = await makeUser();
  const sb = await client(uid);
  const bad = [
    { up: { sadhanas: [{ id: 'x', start_date: '2026-12-02', end_date: '2026-12-01' }] } },
    { up: { sadhanas: [{ id: 'x'.repeat(100), start_date: '2026-12-01' }] } },
    { up: { sadhanas: [{ id: 'x', start_date: '2026-12-01', note: 'n'.repeat(20001) }] } },
    { profile: { age: 500 } },
    { up: { logs: [{ log_date: '2026-12-01', practice_id: 'nope', count: 1 }] } },       // no such practice
  ];
  for (const p of bad) assert.ok((await sb.rpc('sync_apply', { p })).error, JSON.stringify(p).slice(0, 60));
  assert.ok((await sb.rpc('sync_apply', { p: 'text' })).error);
  assert.equal(await count('sadhanas', uid), 0);
});

test('a failed request changes nothing (one transaction)', async () => {
  const uid = await makeUser();
  const sb = await client(uid);
  const p = { up: { sadhanas: [{ id: 'good', start_date: '2026-12-01' }, { id: 'bad', start_date: '2026-12-02', end_date: '2026-12-01' }] } };
  assert.ok((await sb.rpc('sync_apply', { p })).error);
  assert.equal(await count('sadhanas', uid), 0);
});

test('deleting an account removes every row of that person only', async () => {
  const uid = await makeUser(); const other = await makeUser();
  const { engine, sb } = await engineFor(uid);
  engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true }); await engine.flush();
  const o = await engineFor(other); o.engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true }); await o.engine.flush();
  assert.ok(!(await sb.rpc('delete_my_account')).error);
  for (const t of ['profiles', 'sadhanas', 'practices', 'logs', 'entries', 'sitting_times']) assert.equal(await count(t, uid), 0, t);
  assert.equal(await count('logs', other), 5);                    // the other user is untouched
});

test('background storage: each user is confined to their own folder', async () => {
  const a = await makeUser(), b = await makeUser();
  const insert = (uid, name) => admin.query('select 1');          // objects are written through the storage API on Supabase
  // Policy behaviour checked at the SQL level, the same predicate Supabase evaluates:
  const asUser = async (uid, sql, args) => {
    const c = new Client(PG); await c.connect();
    try {
      await c.query('begin'); await c.query('set local role authenticated');
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: 'authenticated' })]);
      return await c.query(sql, args);
    } finally { await c.query('rollback'); await c.end(); }
  };
  const mine = await asUser(a, "insert into storage.objects (bucket_id, name) values ('backgrounds', $1) returning name", [`${a}/bg.jpg`]);
  assert.equal(mine.rows.length, 1);
  await assert.rejects(asUser(a, "insert into storage.objects (bucket_id, name) values ('backgrounds', $1)", [`${b}/bg.jpg`]));
  await assert.rejects(asUser(a, "insert into storage.objects (bucket_id, name) values ('other', $1)", [`${a}/bg.jpg`]));
  await admin.query("insert into storage.objects (bucket_id, name) values ('backgrounds', $1)", [`${b}/bg.jpg`]);
  const seen = await asUser(a, "select name from storage.objects where bucket_id='backgrounds'");
  assert.equal(seen.rows.length, 0, 'A must not see B\'s file');
});

test('engine: network failure keeps the change and retries; success clears it', async () => {
  const uid = await makeUser();
  const sb = await client(uid);
  let down = true; const states = []; const timers = [];
  const engine = C.createEngine({
    rpc: async (n, a) => (down ? { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 } : sb.rpc(n, a)),
    storage: memStore(), debounceMs: 0, status: s => states.push(s),
    setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
  });
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  engine.changed(blob());
  assert.equal(await engine.flush(), false);
  assert.equal(engine.dirty, true);
  assert.ok(states.includes('offline') && timers.length >= 1);
  assert.equal(await count('sadhanas', uid), 0);
  down = false;
  assert.equal(await engine.retryNow(), true);
  assert.equal(engine.dirty, false); assert.equal(await count('sadhanas', uid), 6);
});

test('engine: an expired session is refreshed once, then the save goes through', async () => {
  const uid = await makeUser();
  const sb = await client(uid);
  let expired = true, refreshed = 0;
  const engine = C.createEngine({
    rpc: async (n, a) => (expired ? { data: null, error: { message: 'JWT expired', code: 'PGRST301' }, status: 401 } : sb.rpc(n, a)),
    refreshAuth: async () => { refreshed++; expired = false; return true; },
    storage: memStore(), debounceMs: 0,
  });
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  engine.changed(blob());
  assert.equal(await engine.flush(), true);
  assert.equal(refreshed, 1); assert.equal(await count('sadhanas', uid), 6);
});

test('engine: a request the database rejects stops retrying and keeps the data', async () => {
  const states = [], timers = [];
  const engine = C.createEngine({
    rpc: async () => ({ data: null, error: { message: 'violates check constraint', code: '23514' }, status: 400 }),
    storage: memStore(), debounceMs: 0, status: s => states.push(s),
    setTimeout: fn => { timers.push(fn); return 1; }, clearTimeout: () => {},
  });
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  engine.changed(blob());
  assert.equal(await engine.flush(), false);
  assert.ok(states.includes('error')); assert.equal(engine.dirty, true);
  assert.equal(timers.length, 1 /* only the debounce, no retry loop */);
});

test('engine: edits made while a save is in flight are not lost', async () => {
  const uid = await makeUser();
  const sb = await client(uid);
  let release; const gate = new Promise(r => { release = r; });
  let first = true;
  const engine = C.createEngine({
    rpc: async (n, a) => { if (first && n === 'sync_apply') { first = false; await gate; } return sb.rpc(n, a); },
    storage: memStore(), debounceMs: 0,
  });
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  const b = blob(); engine.changed(b);
  const running = engine.flush();
  b.entries.push({ id: 'lq1bbbbb000003', date: '2026-12-10', mantra: 'late', count: 5, note: '' });
  engine.changed(b); release();
  assert.equal(await running, true);
  assert.equal(await count('entries', uid), 3);
  assert.equal(engine.dirty, false);
});

/* ------------------------------------------------------------------ Logto token handling */
const rawClient = jwt => createClient('http://sadhana.test', 'anon-key', {
  accessToken: async () => jwt,
  global: { fetch: (url, init = {}) => fetch(String(url).replace('http://sadhana.test/rest/v1', REST), init) },
});

test('a token signed with any other key is refused', async () => {
  const { privateKey } = await generateKeyPair('RS256');
  const forged = await mintToken(await makeUser(), { key: privateKey });
  const r = await rawClient(forged).rpc('sync_pull');
  assert.equal(r.status, 401); assert.ok(r.error);
});

test('an expired token is refused', async () => {
  const old = await mintToken(await makeUser(), { exp: Math.floor(Date.now() / 1000) - 3600 });
  const r = await rawClient(old).rpc('sync_pull');
  assert.equal(r.status, 401); assert.ok(r.error);
});

test('a valid token without the role claim gets no access (the most likely setup mistake)', async () => {
  const uid = await makeUser();
  const noRole = await mintToken(uid, { role: null });
  const r = await rawClient(noRole).rpc('sync_pull');
  assert.ok(r.error, 'must be refused');
  assert.ok([401, 403].includes(r.status), 'status ' + r.status);
});

test('a token with no subject cannot read or write', async () => {
  const t = await mintToken(null);
  const sb = rawClient(t);
  assert.ok((await sb.rpc('sync_pull')).error);
  assert.ok((await sb.rpc('sync_apply', { p: { up: { sadhanas: [{ id: 'x', start_date: '2026-12-01' }] } } })).error);
});

test('unusual user ids are treated as plain text, never as code', async () => {
  for (const uid of [`o'brien"; drop table public.logs; --`, 'user with spaces', 'ünï-çødé-id', 'a'.repeat(128)]) {
    const { engine } = await engineFor(uid);
    engine.restore({ data: blob(), snapshot: C.emptyRows(), dirty: true });
    assert.equal(await engine.flush(), true, uid);
    assert.equal((await (await engineFor(uid)).engine.pull()).sadhanas.length, 6);
  }
  assert.ok((await admin.query("select to_regclass('public.logs') as t")).rows[0].t, 'logs table still exists');
});

test('an id longer than the limit is refused by the database', async () => {
  const sb = await client('x'.repeat(129));
  assert.ok((await sb.rpc('sync_apply', { p: { profile: { name: 'a' } } })).error);
});

test('a failed token fetch is told apart from being offline (the marker survives supabase-js)', async () => {
  const sb = createClient('http://sadhana.test', 'anon-key', {
    accessToken: async () => { const e = new Error('SD_NO_TOKEN: refresh failed'); e.code = 'SD_NO_TOKEN'; throw e; },
    global: { fetch: (u, i) => fetch(String(u).replace('http://sadhana.test/rest/v1', REST), i) },
  });
  const r = await sb.rpc('sync_pull');
  assert.ok(r.error);
  assert.match(r.error.message, /SD_NO_TOKEN/);
  assert.equal(C.classify(r), 'auth');                            /* a revoked session is re-authenticated, not shown as offline */
  const offline = { error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 };
  assert.equal(C.classify(offline), 'network');
});

test('engine: a token the database keeps rejecting is retried once, never in a loop', async () => {
  let calls = 0, refreshes = 0;
  const engine = C.createEngine({
    rpc: async () => { calls++; return { data: null, error: { message: 'permission denied', code: '42501' }, status: 401 }; },
    refreshAuth: async () => { refreshes++; return true; },       // a token exists, the database just refuses it
    storage: memStore(), debounceMs: 0,
  });
  await assert.rejects(engine.pull(), e => e.kind === 'auth');
  assert.equal(calls, 2); assert.equal(refreshes, 1);
  engine.restore({ data: C.fromPull({}), snapshot: C.emptyRows(), dirty: false });
  engine.changed(blob()); calls = 0; refreshes = 0;
  assert.equal(await engine.flush(), false);
  assert.ok(calls <= 2 && refreshes <= 1, `calls=${calls} refreshes=${refreshes}`);
});
