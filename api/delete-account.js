/* Deletes the signed-in person's login from Logto.
 *
 * The browser cannot do this itself: it needs the Logto Management API, whose secret must never
 * leave the server. The caller proves who they are with their Logto access token; the person to delete
 * is read from that verified token, never from the request, so nobody can delete anyone else.
 * The diary rows are removed by the database function delete_my_account() before this is called.
 *
 * Environment variables (Vercel > Settings > Environment Variables), see SETUP.md:
 *   LOGTO_ENDPOINT            https://your-tenant.logto.app
 *   LOGTO_API_RESOURCE        the API resource identifier users' tokens are issued for
 *   LOGTO_M2M_APP_ID          machine-to-machine app with Management API access
 *   LOGTO_M2M_APP_SECRET
 *   LOGTO_MANAGEMENT_RESOURCE optional; defaults to https://<tenant>.logto.app/api on Logto Cloud
 */
'use strict';
const { createRemoteJWKSet, jwtVerify } = require('jose');

const ALGS = ['ES256', 'ES384', 'ES512', 'RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'EdDSA'];
const keySets = new Map();
const jwksFor = endpoint => {
  if (!keySets.has(endpoint)) keySets.set(endpoint, createRemoteJWKSet(new URL(endpoint + '/oidc/jwks')));
  return keySets.get(endpoint);
};

function managementResource(endpoint, env) {
  if (env.LOGTO_MANAGEMENT_RESOURCE) return env.LOGTO_MANAGEMENT_RESOURCE;
  const host = new URL(endpoint).hostname;
  return host.endsWith('.logto.app') ? `https://${host.split('.')[0]}.logto.app/api` : '';
}

async function handler(req, res) {
  const send = (code, body) => res.status(code).json(body);
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(405, { error: 'method_not_allowed' }); }

  const env = process.env;
  const endpoint = (env.LOGTO_ENDPOINT || '').replace(/\/$/, '');
  const apiResource = env.LOGTO_API_RESOURCE, appId = env.LOGTO_M2M_APP_ID, secret = env.LOGTO_M2M_APP_SECRET;
  const mgmt = endpoint && managementResource(endpoint, env);
  if (!endpoint || !apiResource || !appId || !secret || !mgmt) return send(501, { error: 'not_configured' });

  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!m) return send(401, { error: 'missing_token' });

  let sub;
  try {
    const { payload } = await jwtVerify(m[1], jwksFor(endpoint), { issuer: endpoint + '/oidc', audience: apiResource, algorithms: ALGS });
    sub = payload.sub;
    if (!sub || typeof sub !== 'string') throw new Error('no subject');
  } catch (e) {
    return send(401, { error: 'invalid_token' });
  }

  try {
    const tokenRes = await fetch(endpoint + '/oidc/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: appId, client_secret: secret, resource: mgmt, scope: 'all' }),
    });
    if (!tokenRes.ok) return send(502, { error: 'logto_auth_failed' });
    const { access_token: adminToken } = await tokenRes.json();

    const del = await fetch(`${endpoint}/api/users/${encodeURIComponent(sub)}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + adminToken } });
    if (del.ok || del.status === 404) return send(200, { ok: true });   /* already gone counts as deleted */
    return send(502, { error: 'logto_delete_failed' });
  } catch (e) {
    return send(502, { error: 'logto_unreachable' });
  }
}

module.exports = handler;
module.exports.managementResource = managementResource;
