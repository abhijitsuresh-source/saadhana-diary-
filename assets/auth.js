/* Sign-in with Google through Supabase. Everything else in the app talks to this small interface. */
(function () {
  'use strict';
  const CFG = window.SD_CONFIG || {};
  const PAGES = ['index.html', 'dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html'];
  const NEXT = 'sadhana-diaries:next', ME = 'sadhana-diaries:me';
  const ok = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
  const origin = (CFG.siteUrl || location.origin).replace(/\/$/, '');
  const client = ok ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
  }) : null;
  const safeNext = n => (PAGES.includes(n) ? n : 'index.html');   /* only our own pages: no open redirect */

  window.SDAuth = {
    configured: ok,
    client,
    pages: PAGES,
    /* Who is signed in on this device. Falls back to the last known person when offline. */
    async user() {
      if (!client) return null;
      const { data, error } = await client.auth.getSession();
      const u = data && data.session && data.session.user;
      if (u) {
        const me = { id: u.id, email: u.email || '', name: (u.user_metadata && u.user_metadata.full_name) || '' };
        localStorage.setItem(ME, JSON.stringify(me));
        return me;
      }
      if (error && !navigator.onLine) return JSON.parse(localStorage.getItem(ME) || 'null');
      return null;
    },
    async token() {
      const { data } = await client.auth.getSession();
      if (data && data.session) return data.session.access_token;
      const code = navigator.onLine ? 'SD_NO_TOKEN' : 'SD_NETWORK';
      const err = new Error(code + ': could not get a login token');
      err.code = code;
      throw err;
    },
    async signIn(next) {
      sessionStorage.setItem(NEXT, safeNext(next));
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/callback.html' } });
      if (error) throw error;
    },
    async isCallback() { return !!client && new URLSearchParams(location.search).has('code'); },
    async finishSignIn() {
      const { error } = await client.auth.exchangeCodeForSession(new URLSearchParams(location.search).get('code'));
      if (error) throw error;
      const n = sessionStorage.getItem(NEXT); sessionStorage.removeItem(NEXT);
      return safeNext(n);
    },
    async signOut() {
      localStorage.removeItem(ME);
      await client.auth.signOut({ scope: 'local' });
      location.replace(origin + '/login.html');
    },
  };
})();
