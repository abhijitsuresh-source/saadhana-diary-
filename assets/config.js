/* Public settings for the Supabase project. Fill these in (see SETUP.md).
 *
 * The anon key is meant to be public: it only identifies the project. What each person can
 * read or change is decided by row level security in the database, not by hiding this key.
 * Never put the service_role key here.
 *
 * Leave supabaseUrl empty to run in local mode (data stays in this browser, no accounts). */
window.SD_CONFIG = {
  supabaseUrl: '',          // e.g. https://abcdefgh.supabase.co
  supabaseAnonKey: '',      // Project Settings > API > anon / public key
  googleLogin: false,       // set true after enabling Google in Supabase > Authentication > Providers
  siteUrl: '',              // optional: https://your-domain.com (defaults to the current origin)
};
