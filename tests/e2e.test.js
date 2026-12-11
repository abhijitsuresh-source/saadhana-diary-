'use strict';
/* Real pages + real scripts + real supabase-js + real Postgres. Needs `npm run db` first. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { SignJWT } = require('jose');
const { Client } = require('pg');
const C = require('../assets/sync-core.js');
const { blob } = require('./fixtures.js');

const ROOT = path.resolve(__dirname, '..');
const SECRET = new TextEncoder().encode('test-secret-test-secret-test-secret-123');
const REST = 'http://127.0.0.1:3399';
const PG = { host: '/tmp', port: 54329, user: 'postgres', database: 'sadhana' };
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

let admin, server, base, configText;
const TEST_CONFIG = `window.SD_CONFIG={supabaseUrl:'http://sadhana.test',supabaseAnonKey:'anon',googleLogin:true,siteUrl:''};`;
const LOCAL_CONFIG = `window.SD_CONFIG={supabaseUrl:'',supabaseAnonKey:''};`;

test.before(async () => {
  admin = new Client(PG); await admin.connect();
  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); let p = u.pathname === '/' ? '/index.html' : u.pathname;
    if (p === '/assets/config.js') { res.setHeader('content-type', 'text/javascript'); return res.end(configText); }
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
});
test.after(async () => { await admin.end(); server.close(); });
test.beforeEach(async () => { await admin.query('truncate auth.users cascade'); configText = TEST_CONFIG; });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 15000, what = 'condition') {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(60); }
}
async function makeUser(email) {
  return (await admin.query('insert into auth.users (email) values ($1) returning id', [email])).rows[0].id;
}
async function session(uid, email) {
  const jwt = await new SignJWT({ sub: uid, role: 'authenticated', aud: 'authenticated', email })
    .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(SECRET);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r-' + uid,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
}
async function seed(uid, data) {   /* write a diary straight to the database through the real functions */
  const { createClient } = require('@supabase/supabase-js');
  const jwt = (await session(uid, 'x@x.com')).access_token;
  const sb = createClient('http://sadhana.test', 'anon', { auth: { persistSession: false },
    global: { fetch: (u, i = {}) => { const h = new Headers(i.headers); h.set('Authorization', 'Bearer ' + jwt); return fetch(String(u).replace('http://sadhana.test/rest/v1', REST), { ...i, headers: h }); } } });
  let why = '';
  const e = C.createEngine({ rpc: (n, a) => sb.rpc(n, a), storage: { read() {}, write() {} }, debounceMs: 0, status: (s, err) => { if (err) why = s + ': ' + err.message; } });
  e.restore({ data, snapshot: C.emptyRows(), dirty: true });
  assert.equal(await e.flush(), true, why);
}

/* A browser tab: real page, real scripts, a network that talks to the local database. */
async function openPage(pageName, { sess, store = {}, online = () => true, auth = {}, confirmAnswer = true } = {}) {
  const errors = [], nav = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (/navigation/i.test(e.message)) nav.push(e.message); else errors.push(e.message); });
  vc.on('error', m => errors.push(String(m)));
  const dom = await JSDOM.fromURL(`${base}/${pageName}`, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      if (sess) w.localStorage.setItem('sadhana-diaries:auth', JSON.stringify(sess));
      w.Headers = Headers; w.Response = Response; w.Request = Request;
      w.confirm = () => confirmAnswer; w.alert = () => {}; w.prompt = () => 'DELETE';
      Object.defineProperty(w.navigator, 'onLine', { get: () => online() });
      w.__rest = [];
      w.fetch = async (url, init = {}) => {
        url = String(url);
        if (!online()) throw new TypeError('Failed to fetch');
        if (url.includes('/rest/v1/')) {
          w.__rest.push(url.split('/rest/v1/')[1]);
          return fetch(url.replace('http://sadhana.test/rest/v1', REST), init);
        }
        if (url.includes('/auth/v1/token')) return auth.token ? auth.token(url, init) : new Response('{}', { status: 400 });
        if (url.includes('/auth/v1/user')) return new Response(JSON.stringify(sess ? sess.user : {}), { status: 200, headers: { 'content-type': 'application/json' } });
        if (url.includes('/storage/v1/')) return new Response(JSON.stringify({ signedURL: '/x', Key: 'k' }), { status: 200, headers: { 'content-type': 'application/json' } });
        throw new TypeError('blocked in test: ' + url);
      };
    },
  });
  const w = dom.window;
  return { dom, w, doc: w.document, errors, nav, ready: () => w.document.documentElement.classList.contains('sd-ready'), close: () => w.close() };
}
const rowNames = doc => [...doc.querySelectorAll('[data-practice-row]')].map(r => r.textContent.replace(/\s+/g, ' '));

test('signed-in visitor: page loads their diary from the database, then saves a change', async () => {
  const uid = await makeUser('a@x.com');
  await seed(uid, blob());
  const t = await openPage('index.html', { sess: await session(uid, 'a@x.com') });
  await until(t.ready, 20000, 'page ready');
  const rows = rowNames(t.doc).join(' | ');
  assert.match(rows, /Hanuman Chalisa/); assert.match(rows, /Om Namah Shivaya japa/); assert.match(rows, /Gayatri japa/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));

  const row = [...t.doc.querySelectorAll('[data-practice-row]')].find(r => /Hanuman Chalisa/.test(r.textContent));
  const box = row.querySelector('input[type="checkbox"]');
  assert.ok(box, 'row has a checkbox');
  box.checked = true; box.dispatchEvent(new t.w.Event('change', { bubbles: true }));

  const saved = await until(async () => (await admin.query(
    "select status, count from public.logs where log_date=$1 and practice_id='lq1aaaaa100004'", [TODAY])).rows[0], 8000, 'save to database');
  assert.equal(saved.status, 'done'); assert.equal(saved.count, '1');
  assert.ok(t.w.__rest.some(r => r.startsWith('rpc/sync_apply')), 'used the sync function');

  // a second device (empty browser, same account) sees it
  const t2 = await openPage('index.html', { sess: await session(uid, 'a@x.com') });
  await until(t2.ready, 20000, 'second device ready');
  const row2 = [...t2.doc.querySelectorAll('[data-practice-row]')].find(r => /Hanuman Chalisa/.test(r.textContent));
  assert.equal(row2.querySelector('input[type="checkbox"]').checked, true);
  t.close(); t2.close();
});

test('another account sees none of it', async () => {
  const a = await makeUser('a@x.com'), b = await makeUser('b@x.com');
  await seed(a, blob());
  const t = await openPage('index.html', { sess: await session(b, 'b@x.com') });
  await until(t.ready, 20000);
  assert.equal(rowNames(t.doc).length, 0);
  assert.doesNotMatch(t.doc.body.textContent, /Hanuman Chalisa/);
  t.close();
});

test('not signed in: nothing loads and the visitor is sent to the login page', async () => {
  const t = await openPage('index.html', {});
  await sleep(2500);
  assert.equal(t.ready(), false);
  assert.ok(t.nav.length >= 1, 'tried to navigate to login.html');
  t.close();
});

test('offline: the change is kept on the device, then syncs when the connection returns', async () => {
  const uid = await makeUser('a@x.com');
  await seed(uid, blob());
  let up = true;
  const t = await openPage('index.html', { sess: await session(uid, 'a@x.com'), online: () => up });
  await until(t.ready, 20000);
  up = false;
  const box = [...t.doc.querySelectorAll('[data-practice-row]')].find(r => /Hanuman Chalisa/.test(r.textContent)).querySelector('input[type="checkbox"]');
  box.checked = true; box.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  await until(() => /Offline/.test(t.doc.body.textContent), 8000, 'offline notice');
  const cache = JSON.parse(t.w.localStorage.getItem('sadhana-diaries:v2:' + uid));
  assert.equal(cache.dirty, true);
  assert.equal(cache.data.logs[TODAY].lq1aaaaa100004.status, 'done');
  assert.equal((await admin.query("select count(*) from public.logs where log_date=$1", [TODAY])).rows[0].count, '0');

  up = true; t.w.dispatchEvent(new t.w.Event('online'));
  await until(async () => (await admin.query("select 1 from public.logs where log_date=$1 and practice_id='lq1aaaaa100004'", [TODAY])).rowCount, 8000, 'sync after reconnect');
  t.close();
});

test('unsynced changes left on a device are sent on the next visit', async () => {
  const uid = await makeUser('a@x.com');
  await seed(uid, blob());
  const d = blob(); d.entries.push({ id: 'lq1bbbbb000009', date: TODAY, mantra: 'Saved offline', count: 21, note: '' });
  const stale = { data: d, snapshot: C.toRows(blob()), dirty: true, at: Date.now() };
  const t = await openPage('index.html', { sess: await session(uid, 'a@x.com'), store: { ['sadhana-diaries:v2:' + uid]: stale } });
  await until(t.ready, 20000);
  assert.equal((await admin.query("select mantra from public.entries where id='lq1bbbbb000009'")).rows[0].mantra, 'Saved offline');
  t.close();
});

test('a diary from the old browser-only version is offered and imported once', async () => {
  const uid = await makeUser('a@x.com');
  const t = await openPage('index.html', { sess: await session(uid, 'a@x.com'), store: { 'sadhana-diaries:v1': blob() }, confirmAnswer: true });
  await until(t.ready, 20000);
  await until(async () => (await admin.query('select count(*) from public.sadhanas where user_id=$1', [uid])).rows[0].count === '6', 8000, 'import');
  assert.match(rowNames(t.doc).join(' '), /Hanuman Chalisa/);
  assert.equal(t.w.localStorage.getItem('sadhana-diaries:imported:' + uid), '1');
  assert.ok(t.w.localStorage.getItem('sadhana-diaries:v1'), 'the old copy is left in place as a backup');
  t.close();

  // declining leaves the account untouched and is not asked again
  const b = await makeUser('b@x.com');
  const t2 = await openPage('index.html', { sess: await session(b, 'b@x.com'), store: { 'sadhana-diaries:v1': blob() }, confirmAnswer: false });
  await until(t2.ready, 20000);
  assert.equal((await admin.query('select count(*) from public.sadhanas where user_id=$1', [b])).rows[0].count, '0');
  assert.equal(t2.w.localStorage.getItem('sadhana-diaries:imported:' + b), '1');
  t2.close();
});

test('every app page boots and renders for a signed-in user', async () => {
  const uid = await makeUser('a@x.com'); await seed(uid, blob());
  for (const p of ['dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html']) {
    const t = await openPage(p, { sess: await session(uid, 'a@x.com') });
    await until(t.ready, 20000, p);
    assert.equal(t.errors.length, 0, p + ': ' + t.errors.join('\n'));
    if (p === 'sankalpas.html') assert.match(t.doc.body.textContent, /Gayatri/);
    if (p === 'profile.html') {
      assert.equal(t.doc.getElementById('prof-name').value, 'Abhijit');
      assert.ok(t.doc.getElementById('acct-signout'), 'account card present');
      assert.equal(t.doc.getElementById('acct-email').textContent, 'a@x.com');
    }
    t.close();
  }
});

test('profile edits are saved to the account', async () => {
  const uid = await makeUser('a@x.com'); await seed(uid, blob());
  const t = await openPage('profile.html', { sess: await session(uid, 'a@x.com') });
  await until(t.ready, 20000);
  t.doc.getElementById('prof-name').value = 'Abhijit S';
  t.doc.getElementById('prof-city').value = 'Pune';
  t.doc.getElementById('profile-page-form').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true }));
  const row = await until(async () => { const r = (await admin.query('select name, location from public.profiles where user_id=$1', [uid])).rows[0]; return r.name === 'Abhijit S' && r; }, 8000, 'profile save');
  assert.equal(row.location, 'Pune');
  t.close();
});

test('delete account removes everything and signs out', async () => {
  const uid = await makeUser('a@x.com'); await seed(uid, blob());
  const t = await openPage('profile.html', { sess: await session(uid, 'a@x.com') });
  await until(t.ready, 20000);
  t.doc.getElementById('acct-delete').click();
  await until(async () => (await admin.query('select count(*) from auth.users where id=$1', [uid])).rows[0].count === '0', 8000, 'deletion');
  assert.equal((await admin.query('select count(*) from public.logs where user_id=$1', [uid])).rows[0].count, '0');
  assert.equal(t.w.localStorage.getItem('sadhana-diaries:v2:' + uid), null);
  t.close();
});

test('local mode (no Supabase settings): works exactly like before, in this browser', async () => {
  configText = LOCAL_CONFIG;
  const t = await openPage('index.html', { store: { 'sadhana-diaries:v1': blob() } });
  await until(t.ready, 20000);
  assert.match(rowNames(t.doc).join(' '), /Hanuman Chalisa/);
  const box = [...t.doc.querySelectorAll('[data-practice-row]')].find(r => /Hanuman Chalisa/.test(r.textContent)).querySelector('input[type="checkbox"]');
  box.checked = true; box.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  const saved = JSON.parse(t.w.localStorage.getItem('sadhana-diaries:v1'));
  assert.equal(saved.logs[TODAY].lq1aaaaa100004.status, 'done');
  assert.equal(t.w.__rest.length, 0, 'made no network calls');
  t.close();
});

test('login page: wrong password is explained, right password signs in, short password is refused', async () => {
  const ok = s => new Response(JSON.stringify(s), { status: 200, headers: { 'content-type': 'application/json' } });
  const uid = await makeUser('a@x.com'); const sess = await session(uid, 'a@x.com');
  let attempt = 0;
  const auth = { token: () => (++attempt === 1
    ? new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials' }), { status: 400, headers: { 'content-type': 'application/json' } })
    : ok(sess)) };
  const t = await openPage('login.html', { auth });
  await until(() => t.doc.getElementById('auth-form') && t.w.SD_client, 8000, 'login page');
  const submit = () => t.doc.getElementById('auth-form').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true }));
  t.doc.getElementById('auth-email').value = 'a@x.com'; t.doc.getElementById('auth-password').value = 'wrong-password';
  submit();
  await until(() => /incorrect/i.test(t.doc.getElementById('auth-msg').textContent), 5000, 'error message');
  t.doc.getElementById('auth-password').value = 'right-password'; submit();
  await until(() => t.w.localStorage.getItem('sadhana-diaries:auth'), 5000, 'session stored');
  assert.equal(JSON.parse(t.w.localStorage.getItem('sadhana-diaries:auth')).user.email, 'a@x.com');
  assert.ok(!t.doc.getElementById('google-wrap').classList.contains('hidden-field'), 'google button shown when enabled');
  // short password is refused before any network call
  t.doc.getElementById('auth-password').value = 'short'; submit();
  await until(() => /at least 8/.test(t.doc.getElementById('auth-msg').textContent), 3000);
  t.close();
});

test('login page without Supabase settings points to local mode', async () => {
  configText = LOCAL_CONFIG;
  const t = await openPage('login.html', {});
  await until(() => /not set up/i.test(t.doc.getElementById('login-lead').textContent), 5000);
  t.close();
});
