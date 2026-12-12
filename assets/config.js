/* Public settings. Fill these in (see SETUP.md). None of these values are secret.
 *
 * Sign-in is handled by Logto. Your data lives in Supabase, which trusts Logto's tokens.
 * What each person can read or change is decided by row level security in the database,
 * not by hiding these values. Never put a Supabase service_role key or a Logto app secret here.
 *
 * Leave any of the first five empty to run in local mode (data stays in this browser, no accounts). */
window.SD_CONFIG = {
  logtoEndpoint: '',        // e.g. https://your-tenant.logto.app
  logtoAppId: '',           // Logto > Applications > your Single Page App > App ID
  logtoApiResource: '',     // Logto > API resources > the indicator you created, e.g. https://api.sadhanadiary.app
  supabaseUrl: '',          // e.g. https://abcdefgh.supabase.co
  supabaseAnonKey: '',      // Supabase > Project Settings > API Keys > publishable / anon key
  siteUrl: '',              // optional: https://your-domain.com (defaults to the current address)
};
