# Setup: Supabase (Google sign-in + database) + Vercel (hosting)

The database and sign-in are the same as the original site, so an existing project works as it is.

## 1. Database (once)
Run both files in `supabase/migrations`, in order, in Supabase → SQL Editor. They create the tables, the
sync functions, the private `backgrounds` storage bucket, and the account-deletion functions.

## 2. Sign-in (once)
- Supabase → Authentication → URL Configuration: Site URL = your site, and add the Redirect URL
  `https://YOUR-SITE/callback.html` (the app still uses this address, so nothing changes for an existing project).
- Google Cloud: create a Web OAuth client using Supabase's callback URL, then paste its ID and secret into
  Supabase → Authentication → Sign In / Providers → Google. Keep "Allow new users to sign up" on.

## 3. Tell the app where Supabase is
Copy `.env.example` to `.env` and fill in the two public values (Supabase → Project Settings → API):

    VITE_SUPABASE_URL=https://xxxx.supabase.co
    VITE_SUPABASE_ANON_KEY=sb_publishable_...

Both are public by design. Never put a secret or `service_role` key in this project.
Leave them empty to run in local mode (no accounts; the diary stays in the browser).

## 4. Deploy on Vercel
Import the repository. Framework preset: Vite (`vercel.json` already sets the build). Add the same two
variables under Settings → Environment Variables, then deploy. Every push to the main branch deploys again.

## Updating the app
Built files get a new name whenever their content changes and are cached for a year; only `index.html` is
re-checked on every visit. So a deploy reaches everyone on their next visit, and nobody has to clear anything.

## Logo
The lotus logo lives in `docs/brand/lotus-logo-original.png`. `python scripts/make-icons.py` regenerates every
size from it (in-app logo, favicon, home-screen icons). Two places need the picture uploaded by hand:
- Google Cloud → APIs & Services → OAuth consent screen → App logo: upload `docs/brand/google-consent-logo-120.png`.
- Supabase → Authentication → Emails (only if you customise the emails).

## Privacy lock
Profile → Privacy lock sets a passcode that must be entered before the diary is shown, on every device. Only a salted hash is saved.
If it is forgotten, reset it in Supabase → SQL Editor (use your own user id):

    update public.profiles set extra = extra - 'lock' where user_id = 'YOUR-USER-ID';

To stop strangers making their own accounts, switch off "Allow new users to sign up" in Supabase → Authentication → Sign In / Providers
once your own account exists. Every account already only sees its own rows.
