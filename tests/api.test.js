'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SignJWT, generateKeyPair } = require('jose');
const { startFakeLogto, API_RESOURCE, newUserId } = require('./helpers.js');
const handler = require('../api/delete-account.js');

let logto;
const ENV_KEYS = ['LOGTO_ENDPOINT', 'LOGTO_API_RESOURCE', 'LOGTO_M2M_APP_ID', 'LOGTO_M2M_APP_SECRET', 'LOGTO_MANAGEMENT_RESOURCE'];
test.before(async () => { logto = await startFakeLogto(); });
test.after(async () => { await logto.close(); });
test.beforeEach(() => {
  Object.assign(process.env, { LOGTO_ENDPOINT: logto.endpoint, LOGTO_API_RESOURCE: API_RESOURCE,
    LOGTO_M2M_APP_ID: 'm2m-app', LOGTO_M2M_APP_SECRET: 'right-secret', LOGTO_MANAGEMENT_RESOURCE: 'https://default.logto.app/api' });
  Object.assign(logto.state, { deleted: [], tokenRequests: [], failTokens: false, failDelete: 0 }); logto.state.missingUsers.clear();
});
test.after(() => ENV_KEYS.forEach(k => delete process.env[k]));

const call = async (headers = {}, method = 'POST', body) => {
  const res = { code: 0, body: null, headers: {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, setHeader(k, v) { this.headers[k] = v; } };
  await handler({ method, headers, body }, res);
  return res;
};
const bearer = t => ({ authorization: 'Bearer ' + t });

test('a signed-in person is deleted from Logto, using the management API', async () => {
  const uid = newUserId();
  const r = await call(bearer(await logto.mint(uid)));
  assert.equal(r.code, 200); assert.deepEqual(r.body, { ok: true });
  assert.deepEqual(logto.state.deleted, [uid]);
  const t = logto.state.tokenRequests[0];
  assert.equal(t.grant_type, 'client_credentials'); assert.equal(t.client_id, 'm2m-app');
  assert.equal(t.resource, 'https://default.logto.app/api'); assert.equal(t.scope, 'all');
});

test('only the person in the verified token can be deleted, whatever else the request says', async () => {
  const me = newUserId(), someoneElse = newUserId();
  const r = await call({ ...bearer(await logto.mint(me)), 'x-user-id': someoneElse }, 'POST', { userId: someoneElse, sub: someoneElse });
  assert.equal(r.code, 200);
  assert.deepEqual(logto.state.deleted, [me]);
});

test('only POST is accepted', async () => {
  for (const m of ['GET', 'DELETE', 'PUT']) { const r = await call(bearer(await logto.mint('u1')), m); assert.equal(r.code, 405); assert.equal(r.headers.Allow, 'POST'); }
  assert.equal(logto.state.deleted.length, 0);
});

test('requests without valid proof of who they are get nothing done', async () => {
  const other = await generateKeyPair('ES384');
  const unsigned = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' +
    Buffer.from(JSON.stringify({ sub: 'victim', iss: logto.endpoint + '/oidc', aud: API_RESOURCE, exp: 4102444800 })).toString('base64url') + '.';
  const cases = {
    'no header': {},
    'not a bearer header': { authorization: 'Basic abc' },
    'garbage token': bearer('not.a.jwt'),
    'alg none': bearer(unsigned),
    'signed by another key': bearer(await logto.mint('victim', { key: other.privateKey })),
    'expired': bearer(await logto.mint('victim', { exp: Math.floor(Date.now() / 1000) - 60 })),
    'wrong audience': bearer(await logto.mint('victim', { aud: 'https://someone-elses-api' })),
    'wrong issuer': bearer(await logto.mint('victim', { iss: 'https://evil.example/oidc' })),
    'HS256 with a guessed secret': bearer(await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('victim')
      .setIssuer(logto.endpoint + '/oidc').setAudience(API_RESOURCE).setExpirationTime('1h').sign(new TextEncoder().encode('guess-guess-guess-guess-guess-123'))),
  };
  for (const [name, h] of Object.entries(cases)) {
    const r = await call(h);
    assert.equal(r.code, 401, name);
  }
  assert.equal(logto.state.deleted.length, 0);
  assert.equal(logto.state.tokenRequests.length, 0, 'the management secret was never even used');
});

test('without server settings it says so and does nothing', async () => {
  for (const k of ['LOGTO_M2M_APP_SECRET', 'LOGTO_ENDPOINT', 'LOGTO_API_RESOURCE']) {
    const keep = process.env[k]; delete process.env[k];
    const r = await call(bearer(await logto.mint('u1')));
    assert.equal(r.code, 501, k); process.env[k] = keep;
  }
  assert.equal(logto.state.deleted.length, 0);
});

test('Logto problems are reported without leaking secrets', async () => {
  logto.state.failTokens = true;
  let r = await call(bearer(await logto.mint('u1')));
  assert.equal(r.code, 502); assert.doesNotMatch(JSON.stringify(r.body), /right-secret|admin-token/);
  logto.state.failTokens = false; logto.state.failDelete = 1;
  r = await call(bearer(await logto.mint('u1')));
  assert.equal(r.code, 502);
  process.env.LOGTO_M2M_APP_SECRET = 'wrong';
  r = await call(bearer(await logto.mint('u1'))); assert.equal(r.code, 502);
  assert.doesNotMatch(JSON.stringify(r.body), /wrong|right-secret/);
});

test('a login that is already gone counts as deleted', async () => {
  logto.state.missingUsers.add('ghost');
  const r = await call(bearer(await logto.mint('ghost')));
  assert.equal(r.code, 200);
});

test('ids are escaped in the Logto URL', async () => {
  const odd = 'a/b?c d';
  const r = await call(bearer(await logto.mint(odd)));
  assert.equal(r.code, 200); assert.deepEqual(logto.state.deleted, [odd]);
});

test('management resource: env override, Logto Cloud default, else not configured', () => {
  assert.equal(handler.managementResource('https://acme.logto.app', {}), 'https://acme.logto.app/api');
  assert.equal(handler.managementResource('https://login.example.com', {}), '');
  assert.equal(handler.managementResource('https://login.example.com', { LOGTO_MANAGEMENT_RESOURCE: 'https://default.logto.app/api' }), 'https://default.logto.app/api');
});
