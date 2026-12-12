/* One Supabase client shared by every page, or null in local mode.
 * It carries Logto's access token. Supabase checks that token against Logto's public keys
 * (Authentication > Third-Party Auth) and uses its `sub` claim to decide which rows are yours. */
window.SD_client = (function () {
  const c = window.SD_CONFIG || {};
  if (!window.SDAuth || !window.SDAuth.configured || !window.supabase) return null;
  return window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey, {
    accessToken: () => window.SDAuth.token(),
  });
})();
