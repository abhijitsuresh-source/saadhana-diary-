# Setup: Logto (sign-in) + Supabase (database) + Vercel (hosting)

How the pieces fit:
- **Logto** handles sign-in, sign-up, Google and password reset. It issues a signed token for each person.
- **Supabase** stores the diary. It trusts Logto's tokens and uses the token's `sub` (the person's Logto id)
  so each person can only reach their own rows. Supabase's own login is not used.
- **Vercel** hosts the static site plus one small function, `api/delete-account.js`, used only when someone
  deletes their account (it removes their login from Logto, which needs a secret that cannot live in the browser).

Use your real address wherever you see `https://YOUR-SITE`. For testing on your own computer you can also add
`http://localhost:3000` next to it.

## 1. Logto: the app
1. **Applications > Create application > Single page application.** Name it Sadhana Diary.
2. **Redirect URIs:** `https://YOUR-SITE/callback.html`
3. **Post sign-out redirect URIs:** `https://YOUR-SITE/login.html`
4. **CORS allowed origins:** `https://YOUR-SITE`
5. Copy the **App ID** and your tenant **endpoint** (for example `https://abc123.logto.app`).

## 2. Logto: the API resource
Supabase needs a token it can verify, which Logto issues for an *API resource*.
1. **API resources > Create API resource.** Name: Sadhana Diary API. **API identifier:** any URL-shaped name you
   own, for example `https://api.sadhanadiary.app`. It does not need to exist as a real website.
2. Keep this exact string. It goes into `config.js` and Vercel as the API resource.

## 3. Logto: add the `role` claim (required)
Supabase only accepts a token that says `role: authenticated`. Logto adds it for you:
1. **Console > Custom JWT > User access token > Add custom claims.**
2. Use this script:
   ```js
   const getCustomJwtClaims = async ({ token, context, environmentVariables }) => {
     return { role: 'authenticated' };
   };
   ```
3. Save. (Use **Run test** to see the claim appear.)

Check your Logto plan: custom token claims are available on Logto Open Source and on Logto Cloud plans that
include the Custom JWT feature. If your plan does not include it, tell me and we will use a different route.

Optional: **Sign-in experience** to choose email and password, Google, and other methods. Logto sends the emails
for sign-up and password reset, so set up its email connector there.

## 4. Supabase: database
1. Create a project (pick the region closest to your users, for example Mumbai).
2. **SQL Editor:** paste all of `supabase/migrations/20261211000000_init.sql` and run it. It is safe to run again.
3. **Authentication > Sign In / Providers:** turn **off** "Allow new users to sign up" and email sign-in.
   Logto owns identity, so nobody should be able to create a separate Supabase login against your database.

## 5. Connect Logto to Supabase
1. **Authentication > Sign In / Providers > Third-Party Auth > Add provider > Custom OIDC.**
2. **Issuer URL:** your Logto endpoint plus `/oidc`, for example `https://abc123.logto.app/oidc`. It must be HTTPS.
3. Save. Supabase reads Logto's public keys from that address.

## 6. Point the site at them
Edit `assets/config.js` and fill in:
```js
window.SD_CONFIG = {
  logtoEndpoint: 'https://abc123.logto.app',
  logtoAppId: 'YOUR-APP-ID',
  logtoApiResource: 'https://api.sadhanadiary.app',
  supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
  supabaseAnonKey: 'YOUR-PUBLISHABLE-OR-ANON-KEY',   // Supabase > Project Settings > API Keys
};
```
None of these are secret. Never put a Supabase `service_role` key or a Logto app secret in this file.

## 7. Deleting accounts (Logto machine-to-machine app)
1. In Logto: **Applications > Create application > Machine-to-machine.** Name it Sadhana Diary server.
2. Assign it the **Logto Management API access** role (**Roles** tab).
3. Copy its App ID and App Secret.
4. In Vercel: **Project > Settings > Environment Variables**, add:

| Name | Value |
|---|---|
| `LOGTO_ENDPOINT` | `https://abc123.logto.app` |
| `LOGTO_API_RESOURCE` | the same API identifier as step 2 |
| `LOGTO_M2M_APP_ID` | the M2M App ID |
| `LOGTO_M2M_APP_SECRET` | the M2M App Secret |
| `LOGTO_MANAGEMENT_RESOURCE` | only if your endpoint is a custom domain or self-hosted: your Management API identifier. On `*.logto.app` it is worked out automatically. |

5. Redeploy. If these are missing, deleting an account still removes the diary but tells the person their login
   could not be removed automatically.

## 8. Deploy
Push to GitHub. In Vercel: **Add New > Project**, import the repo, Framework Preset **Other**, no build command.
Every push redeploys.

## 9. Check it works (about 3 minutes)
1. Open the site. You should be sent to the sign-in page. Click **Create account**, finish sign-up in Logto.
2. You land on the diary. Mark a practice done. The corner shows Saving, then Saved.
3. In Supabase **Table Editor**, `logs` has a row. Its `user_id` is your Logto id.
4. Sign in on another device: the same state appears.
5. Profile > **Delete account** on a throwaway account: the data goes and the login is removed in Logto.

### If something goes wrong
| What you see | Likely cause |
|---|---|
| "You are signed in, but the database did not accept your login" | Step 3 (the `role` claim) or step 5 (Issuer URL). Run the test in Logto's Custom JWT page and confirm the issuer matches exactly. |
| "Sign-in keeps failing" | `logtoApiResource` in `config.js` differs from the identifier in Logto (step 2). |
| Redirect error from Logto | The redirect URI in step 1 does not match your address exactly. |
| "Could not reach the sign-in service" | `logtoEndpoint` is wrong or CORS origin (step 1) is missing. |

## How saving works
Every change is saved on the device first, then sent to the database in the background as one transaction. If you
are offline the change waits and is sent when you are back. A small indicator at the bottom right shows Saving,
Saved or Offline. Two devices editing different items never clash; if both edit the same item, the later save wins.

## Running the tests
```
cd tests && npm install
npm run db      # starts a throwaway Postgres + PostgREST (needs postgresql and the postgrest binary)
npm test
```
The tests run the real pages and the real Logto and Supabase client code against a local Postgres. Logto itself is
a local stand-in, so the setup steps above (especially the `role` claim and the issuer URL) are the part to
confirm once on your real accounts.
