/* One Supabase client shared by every page, or null in local mode. */
window.SD_client = (function () {
  const c = window.SD_CONFIG || {};
  if (!c.supabaseUrl || !c.supabaseAnonKey || !window.supabase) return null;
  return window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce',
      storageKey: 'sadhana-diaries:auth' },
  });
})();
