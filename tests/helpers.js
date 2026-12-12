'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { SignJWT, importPKCS8, generateKeyPair, exportJWK } = require('jose');

const API_RESOURCE = 'https://api.sadhana.test';
const TEST_ISSUER = 'https://logto.test/oidc';

/* Logto user ids are short random strings, not UUIDs. */
const newUserId = () => 'u' + crypto.randomBytes(8).toString('hex').slice(0, 11);

let _key;
async function testKey() {
  _key = _key || await importPKCS8(fs.readFileSync(path.join(__dirname, 'db', 'test-private-key.pem'), 'utf8'), 'RS256');
  return _key;
}

/* A token shaped like the access token Logto issues for an API resource, with the `role` claim added by a
   Logto custom-claims script. Signed with the test key that PostgREST trusts. */
async function mintToken(sub, o = {}) {
  const claims = { ...(o.role === null ? {} : { role: o.role || 'authenticated' }), ...(o.claims || {}) };
  let jwt = new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: o.kid || 'test-logto-key' })
    .setIssuer(o.iss || TEST_ISSUER).setAudience(o.aud || API_RESOURCE).setIssuedAt();
  if (sub !== null) jwt = jwt.setSubject(sub);
  jwt = jwt.setExpirationTime(o.exp || '1h');
  return jwt.sign(o.key || await testKey());
}

/* A stand-in Logto server: JWKS, management token endpoint, user deletion. Signs with ES384 like Logto. */
async function startFakeLogto() {
  const { publicKey, privateKey } = await generateKeyPair('ES384', { extractable: true });
  const jwk = await exportJWK(publicKey); jwk.kid = 'fake-es384'; jwk.alg = 'ES384'; jwk.use = 'sig';
  const state = { deleted: [], tokenRequests: [], failTokens: false, failDelete: 0, missingUsers: new Set(), refreshFails: false, codeGrants: [] };
  /* The same public keys also include the test key that PostgREST trusts, so one token can satisfy both. */
  const testJwks = JSON.parse(fs.readFileSync(path.join(__dirname, 'db', 'test-jwks.json'), 'utf8')).keys;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const json = (code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
    let body = ''; req.on('data', c => { body += c; });
    req.on('end', () => {
      if (url.pathname === '/oidc/jwks') return json(200, { keys: [jwk, ...testJwks] });
      if (url.pathname === '/oidc/.well-known/openid-configuration') {
        const o = 'http://' + req.headers.host;
        return json(200, { issuer: o + '/oidc', authorization_endpoint: o + '/oidc/auth', token_endpoint: o + '/oidc/token',
          userinfo_endpoint: o + '/oidc/me', end_session_endpoint: o + '/oidc/session/end', revocation_endpoint: o + '/oidc/token/revocation',
          jwks_uri: o + '/oidc/jwks' });
      }
      if (url.pathname === '/oidc/token/revocation') { res.statusCode = 200; return res.end(); }
      if (url.pathname === '/oidc/token' && req.method === 'POST') {
        const form = Object.fromEntries(new URLSearchParams(body));
        state.tokenRequests.push(form);
        if (form.grant_type === 'refresh_token' && state.refreshFails) return json(400, { error: 'invalid_grant', error_description: 'refresh token revoked' });
        if (state.failTokens || form.client_secret !== 'right-secret' || form.grant_type !== 'client_credentials') return json(400, { error: 'invalid_client' });
        return json(200, { access_token: 'admin-token', token_type: 'Bearer', expires_in: 3600, scope: 'all' });
      }
      const m = /^\/api\/users\/([^/]+)$/.exec(url.pathname);
      if (m && req.method === 'DELETE') {
        if (req.headers.authorization !== 'Bearer admin-token') return json(401, { code: 'auth.unauthorized' });
        if (state.failDelete) { state.failDelete--; return json(500, {}); }
        const id = decodeURIComponent(m[1]);
        if (state.missingUsers.has(id)) return json(404, { code: 'entity.not_exists' });
        state.deleted.push(id); res.statusCode = 204; return res.end();
      }
      json(404, {});
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const endpoint = 'http://127.0.0.1:' + server.address().port;
  return {
    endpoint, state,
    mint: (sub, o = {}) => new SignJWT({}).setProtectedHeader({ alg: 'ES384', kid: 'fake-es384' })
      .setIssuer(o.iss || endpoint + '/oidc').setAudience(o.aud || API_RESOURCE).setSubject(sub).setIssuedAt()
      .setExpirationTime(o.exp || '1h').sign(o.key || privateKey),
    privateKey, close: () => new Promise(r => server.close(r)),
  };
}

module.exports = { API_RESOURCE, TEST_ISSUER, newUserId, mintToken, testKey, startFakeLogto };
