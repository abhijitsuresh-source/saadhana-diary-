# Setup: Supabase (Google sign-in + database) + Vercel (hosting)
1. Run both files in supabase/migrations, in order, in Supabase > SQL Editor.
2. Put your Project URL and publishable key in assets/config.js.
3. Supabase > Authentication > URL Configuration: Site URL = your site; Redirect URL = https://YOUR-SITE/callback.html
4. Google Cloud: create a Web OAuth client with Supabase's callback URL, then paste its ID and secret into
   Supabase > Authentication > Sign In / Providers > Google. Keep "Allow new users to sign up" ON.
