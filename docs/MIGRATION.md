# Moving from the original multi-page site

Same database, same accounts, same data: nothing to migrate. Existing devices keep their saved copies.

## What stays the same
Look and feel (same design tokens), every screen and flow, the sync rules, the sign-in return address
(`/callback.html`), and old page addresses (`/dates.html`, `/history.html`...) which redirect to the new ones.

## Behaviour changes (all deliberate)
- Screens switch without reloading; the background artwork stays put and fades in.
- A newer copy from another device is applied in place when you tap the status chip (no page reload).
- The status chip, confirmations and prompts are proper dialogs instead of the browser's `confirm()` / `prompt()`.
- Saving a sadhana keeps fields the form does not touch (older code rewrote the whole record).
- New entry saves and closes at once (older code showed "Saved to your diary." for a moment first).
- Background pictures load after the page is shown, so they never delay it; links are reused for 20 hours
  so the browser can keep the picture.
- Removed: the unused Logto delete function (`api/`). Accounts are deleted through Supabase.

## Things the original did that look unintended (kept as they were, worth a product decision)
1. The Today calendar marks a day *missed* only if nothing at all was done for a due sadhana; Dates and History mark it
   missed if any practice was left undone.
2. Until the profile has been saved once, counts show as "1 mala (108)"; saving the profile used to flip that to
   "1 mala". The Profile screen now shows the real default (malas & count) so saving does not change anything.
3. The default painting is hosted on a Google address the project does not control (`DEFAULT_BACKGROUND` in
   `src/ui/Background.tsx`). Hosting a resized copy in `public/` would make it faster and safe from link expiry.

## Not carried over
The original's Postgres tests (`tests/db.test.js`, `e2e.test.js`) exercised the SQL functions and the old page scripts.
The SQL is unchanged, so those tests still describe it; they need porting to run against this code base.
