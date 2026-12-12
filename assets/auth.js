/* Sign-in through Logto. Everything else in the app talks to this small interface. */
(function () {
  'use strict';
  const CFG = window.SD_CONFIG || {};
  const PAGES = ['index.html', 'dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html'];
  const NEXT = 'sadhana-diaries:next';
  const ok = !!(CFG.logtoEndpoint && CFG.logtoAppId && CFG.logtoApiResource && CFG.supabaseUrl && CFG.supabaseAnonKey && window.LogtoBrowser);
  const origin = (CFG.siteUrl || location.origin).replace(/\/$/, '');
  const client = ok ? new window.LogtoBrowser.default({
    endpoint: CFG.logtoEndpoint, appId: CFG.logtoAppId, resources: [CFG.logtoApiResource], scopes: ['email', 'profile'],
  }) : null;
  const isNetwork = e => !navigator.onLine || e instanceof TypeError || /failed to fetch|network|load failed/i.test(String(e && e.message));
  const safeNext = n => (PAGES.includes(n) ? n : 'index.html');   /* only our own pages: no open redirect */

  window.SDAuth = {
    configured: ok,
    pages: PAGES,
    /* Who is signed in on this device, from the stored ID token. No network needed. */
    async user() {
      if (!client || !(await client.isAuthenticated())) return null;
      const c = await client.getIdTokenClaims();
      return { id: c.sub, email: c.email || '', name: c.name || c.username || '' };
    },
    /* A current access token for the database. The SDK renews it quietly when it expires. */
    async token() {
      try { return await client.getAccessToken(CFG.logtoApiResource); }
      catch (e) {
        /* supabase-js keeps an error's message but not its code, so the marker travels in the message */
        const err = new Error((isNetwork(e) ? 'SD_NETWORK: ' : 'SD_NO_TOKEN: ') + ((e && e.message) || 'could not get a login token'));
        err.code = isNetwork(e) ? 'SD_NETWORK' : 'SD_NO_TOKEN';
        throw err;
      }
    },
    async signIn(next, mode) {
      sessionStorage.setItem(NEXT, safeNext(next));
      await client.signIn({ redirectUri: origin + '/callback.html', interactionMode: mode === 'signUp' ? 'signUp' : 'signIn' });
    },
    isCallback() { return client ? client.isSignInRedirected(location.href) : Promise.resolve(false); },
    async finishSignIn() {
      await client.handleSignInCallback(location.href);
      const n = sessionStorage.getItem(NEXT); sessionStorage.removeItem(NEXT);
      return safeNext(n);
    },
    async signOut() { await client.signOut(origin + '/login.html'); },
  };
})();
