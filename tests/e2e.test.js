'use strict';
/* Real pages + real scripts + real supabase-js + real Logto SDK + real Postgres. Needs `npm run db` first.
 * Logto itself is a local stand-in; the SDK in the page is the real one. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Client } = require('pg');
const { createClient } = require('@supabase/supabase-js');
const C = require('../assets/sync-core.js');
const { blob } = require('./fixtures.js');
const { mintToken, newUserId, startFakeLogto, API_RESOURCE } = require('./helpers.js');
const deleteHandler = require('../api/delete-account.js');

const ROOT = path.resolve(__dirname, '..');
const REST = 'http://127.0.0.1:3399';
const PG = { host: '/tmp', port: 54329, user: 'postgres', database: 'sadhana' };
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const APP_ID = 'test-app';

let admin, server, base, logto, configText, FULL_CONFIG;
const LOCAL_CONFIG = `window.SD_CONFIG={logtoEndpoint:'',logtoAppId:'',logtoApiResource:'',supabaseUrl:'',supabaseAnonKey:''};`;

test.before(async () => {
  admin = new Client(PG); await admin.connect();
  logto = await startFakeLogto();
  FULL_CONFIG = `window.SD_CONFIG={logtoEndpoint:'${logto.endpoint}',logtoAppId:'${APP_ID}',logtoApiResource:'${API_RESOURCE}',supabaseUrl:'http://sadhana.test',supabaseAnonKey:'anon'};`;
  Object.assign(process.env, { LOGTO_ENDPOINT: logto.endpoint, LOGTO_API_RESOURCE: API_RESOURCE, LOGTO_M2M_APP_ID: 'm2m-app',
    LOGTO_M2M_APP_SECRET: 'right-secret', LOGTO_MANAGEMENT_RESOURCE: 'https://default.logto.app/api' });
  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); const p = u.pathname === '/' ? '/index.html' : u.pathname;
    if (p === '/assets/config.js') { res.setHeader('content-type', 'text/javascript'); return res.end(configText); }
    if (p === '/api/delete-account') {           /* the real Vercel function, behind a tiny adapter */
      const out = { status(c) { res.statusCode = c; return this; }, json(b) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); }, setHeader: (k, v) => res.setHeader(k, v) };
      return deleteHandler({ method: req.method, headers: req.headers }, out);
    }
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
});
test.after(async () => { await admin.end(); server.close(); await logto.close(); });
test.beforeEach(async () => {
  await admin.query('truncate public.profiles, public.sadhanas, public.practices, public.logs, public.entries, public.sitting_times cascade');
  configText = FULL_CONFIG;
  Object.assign(logto.state, { deleted: [], tokenRequests: [], failTokens: false, refreshFails: false });
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 15000, what = 'condition') {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(60); }
}

/* What the Logto SDK keeps in the browser once someone has signed in. */
async function signedIn(uid, { email = uid + '@example.com', name = 'Abhijit', role = 'authenticated', expired = false } = {}) {
  const iss = logto.endpoint + '/oidc';
  const idToken = await mintToken(uid, { iss, aud: APP_ID, claims: { email, name } });
  const access = await mintToken(uid, { iss, role: role === null ? null : role });
  const exp = Math.floor(Date.now() / 1000) + (expired ? -600 : 3000);
  return {
    [`logto:${APP_ID}:idToken`]: idToken,
    [`logto:${APP_ID}:refreshToken`]: 'refresh-' + uid,
    [`logto:${APP_ID}:accessToken`]: JSON.stringify({ ['@' + API_RESOURCE]: { token: access, scope: '', expiresAt: exp } }),
  };
}
async function seed(uid, data) {   /* write a diary straight to the database through the real functions */
  const jwt = await mintToken(uid);
  const sb = createClient('http://sadhana.test', 'anon', { accessToken: async () => jwt,
    global: { fetch: (u, i) => fetch(String(u).replace('http://sadhana.test/rest/v1', REST), i) } });
  let why = '';
  const e = C.createEngine({ rpc: (n, a) => sb.rpc(n, a), storage: { read() {}, write() {} }, debounceMs: 0, status: (s, err) => { if (err) why = err.message; } });
  e.restore({ data, snapshot: C.emptyRows(), dirty: true });
  assert.equal(await e.flush(), true, why);
}

/* A browser tab: real page, real scripts, a network that talks to the local database. */
async function openPage(pageName, { session, store = {}, sessionStore = {}, online = () => true, confirmAnswer = true, query = '' } = {}) {
  const errors = [], nav = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (/navigation/i.test(e.message)) nav.push(e.message); else errors.push(e.message); });
  vc.on('error', m => errors.push(String(m)));
  const dom = await JSDOM.fromURL(`${base}/${pageName}${query}`, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries({ ...store, ...(session || {}) })) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      for (const [k, v] of Object.entries(sessionStore)) w.sessionStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      w.Headers = Headers; w.Response = Response; w.Request = Request;
      w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;          /* every real browser has these; jsdom does not */
      Object.defineProperty(w.crypto, 'subtle', { value: webcrypto.subtle });
      w.confirm = () => confirmAnswer; w.alert = () => {}; w.prompt = () => 'DELETE';
      Object.defineProperty(w.navigator, 'onLine', { get: () => online() });
      w.__rest = [];
      w.fetch = async (url, init = {}) => {
        url = new URL(String(url), w.location.href).href;      /* browsers resolve relative addresses */
        if (!online()) throw new TypeError('Failed to fetch');
        if (url.includes('/rest/v1/')) { w.__rest.push(url.split('/rest/v1/')[1]); return fetch(url.replace('http://sadhana.test/rest/v1', REST), init); }
        if (url.includes('/storage/v1/')) return new Response(JSON.stringify({ signedURL: '/x', Key: 'k' }), { status: 200, headers: { 'content-type': 'application/json' } });
        if (url.startsWith(logto.endpoint) || url.startsWith(base)) return fetch(url, init);
        throw new TypeError('blocked in test: ' + url);
      };
    },
  });
  const w = dom.window;
  return { dom, w, doc: w.document, errors, nav, ready: () => w.document.documentElement.classList.contains('sd-ready'), close: () => w.close() };
}
const rowNames = doc => [...doc.querySelectorAll('[data-practice-row]')].map(r => r.textContent.replace(/\s+/g, ' '));
const tick = (t, name) => {
  const row = [...t.doc.querySelectorAll('[data-practice-row]')].find(r => new RegExp(name).test(r.textContent));
  const box = row.querySelector('input[type="checkbox"]'); box.checked = true; box.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  return box;
};

test('signed-in visitor: page loads their diary from the database, then saves a change', async () => {
  const uid = newUserId(); await seed(uid, blob());
  const t = await openPage('index.html', { session: await signedIn(uid) });
  await until(t.ready, 20000, 'page ready');
  const rows = rowNames(t.doc).join(' | ');
  assert.match(rows, /Hanuman Chalisa/); assert.match(rows, /Om Namah Shivaya japa/); assert.match(rows, /Gayatri japa/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  tick(t, 'Hanuman Chalisa');
  const saved = await until(async () => (await admin.query("select status, count from public.logs where log_date=$1 and practice_id='lq1aaaaa100004' and user_id=$2", [TODAY, uid])).rows[0], 8000, 'save to database');
  assert.equal(saved.status, 'done'); assert.equal(saved.count, '1');
  assert.ok(t.w.__rest.some(r => r.startsWith('rpc/sync_apply')));

  const t2 = await openPage('index.html', { session: await signedIn(uid) });     // a second device
  await until(t2.ready, 20000, 'second device ready');
  const row2 = [...t2.doc.querySelectorAll('[data-practice-row]')].find(r => /Hanuman Chalisa/.test(r.textContent));
  assert.equal(row2.querySelector('input[type="checkbox"]').checked, true);
  t.close(); t2.close();
});

test('another account sees none of it', async () => {
  const a = newUserId(), b = newUserId(); await seed(a, blob());
  const t = await openPage('index.html', { session: await signedIn(b) });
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

test('the login token is accepted by the database but the diary is empty on a first visit; the sign-up name is used', async () => {
  const uid = newUserId();
  const t = await openPage('profile.html', { session: await signedIn(uid, { name: 'New Sadhak' }) });
  await until(t.ready, 20000);
  assert.equal(t.doc.getElementById('prof-name').value, 'New Sadhak');
  await until(async () => (await admin.query('select name from public.profiles where user_id=$1', [uid])).rows[0]?.name === 'New Sadhak', 8000, 'name saved');
  t.close();
});

test('offline: the change is kept on the device, then syncs when the connection returns', async () => {
  const uid = newUserId(); await seed(uid, blob());
  let up = true;
  const t = await openPage('index.html', { session: await signedIn(uid), online: () => up });
  await until(t.ready, 20000);
  up = false; tick(t, 'Hanuman Chalisa');
  await until(() => /Offline/.test(t.doc.body.textContent), 8000, 'offline notice');
  const cache = JSON.parse(t.w.localStorage.getItem('sadhana-diaries:v2:' + uid));
  assert.equal(cache.dirty, true); assert.equal(cache.data.logs[TODAY].lq1aaaaa100004.status, 'done');
  assert.equal((await admin.query('select count(*) from public.logs where log_date=$1 and user_id=$2', [TODAY, uid])).rows[0].count, '0');
  up = true; t.w.dispatchEvent(new t.w.Event('online'));
  await until(async () => (await admin.query("select 1 from public.logs where log_date=$1 and practice_id='lq1aaaaa100004' and user_id=$2", [TODAY, uid])).rowCount, 8000, 'sync after reconnect');
  t.close();
});

test('unsynced changes left on a device are sent on the next visit', async () => {
  const uid = newUserId(); await seed(uid, blob());
  const d = blob(); d.entries.push({ id: 'lq1bbbbb000009', date: TODAY, mantra: 'Saved offline', count: 21, note: '' });
  const stale = { data: d, snapshot: C.toRows(blob()), dirty: true, at: Date.now() };
  const t = await openPage('index.html', { session: await signedIn(uid), store: { ['sadhana-diaries:v2:' + uid]: stale } });
  await until(t.ready, 20000);
  assert.equal((await admin.query("select mantra from public.entries where id='lq1bbbbb000009' and user_id=$1", [uid])).rows[0].mantra, 'Saved offline');
  t.close();
});

test('a diary from the old browser-only version is offered and imported once', async () => {
  const uid = newUserId();
  const t = await openPage('index.html', { session: await signedIn(uid), store: { 'sadhana-diaries:v1': blob() }, confirmAnswer: true });
  await until(t.ready, 20000);
  await until(async () => (await admin.query('select count(*) from public.sadhanas where user_id=$1', [uid])).rows[0].count === '6', 8000, 'import');
  assert.match(rowNames(t.doc).join(' '), /Hanuman Chalisa/);
  assert.equal(t.w.localStorage.getItem('sadhana-diaries:imported:' + uid), '1');
  assert.ok(t.w.localStorage.getItem('sadhana-diaries:v1'), 'the old copy is left as a backup');
  t.close();
  const b = newUserId();
  const t2 = await openPage('index.html', { session: await signedIn(b), store: { 'sadhana-diaries:v1': blob() }, confirmAnswer: false });
  await until(t2.ready, 20000);
  assert.equal((await admin.query('select count(*) from public.sadhanas where user_id=$1', [b])).rows[0].count, '0');
  assert.equal(t2.w.localStorage.getItem('sadhana-diaries:imported:' + b), '1');
  t2.close();
});

test('every app page boots and renders for a signed-in user', async () => {
  const uid = newUserId(); await seed(uid, blob());
  for (const p of ['dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html']) {
    const t = await openPage(p, { session: await signedIn(uid, { email: 'a@example.com' }) });
    await until(t.ready, 20000, p);
    assert.equal(t.errors.length, 0, p + ': ' + t.errors.join('\n'));
    if (p === 'sankalpas.html') assert.match(t.doc.body.textContent, /Gayatri/);
    if (p === 'profile.html') {
      assert.equal(t.doc.getElementById('prof-name').value, 'Abhijit');
      assert.ok(t.doc.getElementById('acct-signout'));
      await until(() => t.doc.getElementById('acct-email').textContent === 'a@example.com', 3000, 'email shown');
    }
    t.close();
  }
});

test('profile edits are saved to the account', async () => {
  const uid = newUserId(); await seed(uid, blob());
  const t = await openPage('profile.html', { session: await signedIn(uid) });
  await until(t.ready, 20000);
  t.doc.getElementById('prof-name').value = 'Abhijit S'; t.doc.getElementById('prof-city').value = 'Pune';
  t.doc.getElementById('profile-page-form').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true }));
  const row = await until(async () => { const r = (await admin.query('select name, location from public.profiles where user_id=$1', [uid])).rows[0]; return r.name === 'Abhijit S' && r; }, 8000, 'profile save');
  assert.equal(row.location, 'Pune');
  t.close();
});

test('delete account: diary rows and the Logto login are both removed, device copy cleared', async () => {
  const uid = newUserId(), other = newUserId(); await seed(uid, blob()); await seed(other, blob());
  const t = await openPage('profile.html', { session: await signedIn(uid) });
  await until(t.ready, 20000);
  t.doc.getElementById('acct-delete').click();
  await until(() => logto.state.deleted.includes(uid), 10000, 'Logto user deleted');
  assert.equal((await admin.query('select count(*) from public.logs where user_id=$1', [uid])).rows[0].count, '0');
  assert.equal((await admin.query('select count(*) from public.profiles where user_id=$1', [uid])).rows[0].count, '0');
  assert.equal((await admin.query('select count(*) from public.logs where user_id=$1', [other])).rows[0].count, '5');
  assert.deepEqual(logto.state.deleted, [uid]);
  assert.equal(t.w.localStorage.getItem('sadhana-diaries:v2:' + uid), null);
  t.close();
});

test('local mode (no settings): works exactly like before, in this browser', async () => {
  configText = LOCAL_CONFIG;
  const t = await openPage('index.html', { store: { 'sadhana-diaries:v1': blob() } });
  await until(t.ready, 20000);
  assert.match(rowNames(t.doc).join(' '), /Hanuman Chalisa/);
  tick(t, 'Hanuman Chalisa');
  assert.equal(JSON.parse(t.w.localStorage.getItem('sadhana-diaries:v1')).logs[TODAY].lq1aaaaa100004.status, 'done');
  assert.equal(t.w.__rest.length, 0, 'made no network calls');
  t.close();
});

/* ---------------------------------------------------------------- setup mistakes must be explained, never loop */
test('setup mistake: login works but the token has no role claim, so a clear message is shown and there is no redirect loop', async () => {
  const uid = newUserId();
  const t = await openPage('index.html', { session: await signedIn(uid, { role: null }) });
  await until(() => /did not accept your login/.test(t.doc.body.textContent), 20000, 'setup message');
  assert.match(t.doc.body.textContent, /SETUP\.md/);
  assert.equal(t.nav.length, 0, 'did not bounce back to sign-in');
  t.close();
});

test('revoked Logto session: goes back through sign-in once, then stops with an explanation instead of looping', async () => {
  const uid = newUserId();
  logto.state.refreshFails = true;
  const expired = await signedIn(uid, { expired: true });
  const t = await openPage('index.html', { session: expired });
  await until(() => t.nav.length >= 1, 15000, 'redirect to sign-in');
  assert.ok(t.w.sessionStorage.getItem('sadhana-diaries:reauth'), 'remembered that it just tried');
  t.close();
  const again = await openPage('index.html', { session: expired, sessionStore: { 'sadhana-diaries:reauth': String(Date.now()) } });
  await until(() => /Sign-in keeps failing/.test(again.doc.body.textContent), 15000, 'loop guard message');
  assert.equal(again.nav.length, 0);
  again.close();
});

/* ---------------------------------------------------------------- sign-in pages */
test('login page: Sign in starts the Logto flow and only remembers our own pages', async () => {
  const t = await openPage('login.html', { query: '?next=https://evil.example/steal' });
  await until(() => t.w.SDAuth && t.w.SDAuth.configured, 8000, 'auth ready');
  t.doc.getElementById('signin-btn').click();
  await until(() => t.nav.length >= 1, 8000, 'redirect to Logto');
  assert.equal(t.w.sessionStorage.getItem('sadhana-diaries:next'), 'index.html');     // evil next ignored
  const sess = JSON.parse(t.w.sessionStorage.getItem(`logto:${APP_ID}:signInSession`));
  assert.equal(sess.redirectUri, base + '/callback.html');
  t.close();
  const t2 = await openPage('login.html', { query: '?next=profile.html' });
  await until(() => t2.w.SDAuth && t2.w.SDAuth.configured, 8000);
  t2.doc.getElementById('signup-btn').click();
  await until(() => t2.nav.length >= 1, 8000);
  assert.equal(t2.w.sessionStorage.getItem('sadhana-diaries:next'), 'profile.html');
  t2.close();
});

test('login page: someone already signed in is sent straight to the app', async () => {
  const t = await openPage('login.html', { session: await signedIn(newUserId()), query: '?next=history.html' });
  await until(() => t.nav.length >= 1, 8000, 'redirect into the app');
  t.close();
});

test('login page without settings points to local mode', async () => {
  configText = LOCAL_CONFIG;
  const t = await openPage('login.html', {});
  await until(() => /not set up/i.test(t.doc.getElementById('login-lead').textContent), 5000);
  assert.ok(!t.doc.getElementById('local-link').classList.contains('hidden-field'));
  t.close();
});

test('callback page with no sign-in in progress goes back to the login page', async () => {
  const t = await openPage('callback.html', { query: '?code=abc&state=zzz' });
  await until(() => t.nav.length >= 1, 8000, 'redirect to login');
  t.close();
});
