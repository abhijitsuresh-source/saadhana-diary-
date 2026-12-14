# Saadhana Diary

A private diary for spiritual practice: sankalpas, daily practices, japa counts, notes, tithis and muhurtas.

React 19 · TypeScript · Vite · Tailwind CSS 4 · Supabase (sign-in, database, storage) · Vercel

## Develop

    npm install
    npm run dev           # local app (see SETUP.md for the .env values)
    npm test              # unit and component tests
    npm run typecheck && npm run lint && npm run build

## How it is organised

    src/domain     What the diary is and how it behaves: types, dates, places, panchang (tithi, sunrise...),
                   scheduling rules, counts and malas, analysis. No React in here.
    src/sync       Turns the diary into database rows, works out what changed, and saves only that.
    src/store      The runtime: shows this device's copy at once, checks the account in the background,
                   saves every change, offers newer data from other devices. Plus background artwork and account actions.
    src/auth       Google sign-in through Supabase.
    src/entry      The New entry dialog: sadhana, sankalpa and random japa forms.
    src/shell      The parts that stay put between screens: header, artwork, first-time prompts.
    src/pages      Today, Sankalpas, Dates, History, Profile, Login, Legal.
    src/ui         Shared building blocks: dialogs, calendar, switches, count field, sync status.
    src/styles     Design tokens (colours, type scale, spacing) and fonts.
    supabase/      Database schema, migrations and functions.

Rules of thumb: put behaviour in `src/domain` (easy to test), keep screens thin, and use the tokens in
`src/styles/index.css` instead of ad-hoc colours or sizes.

## Why it is fast
- The app loads once and switches screens without reloading; the artwork never reloads.
- Built files have content-based names and are cached for a year (`vercel.json`).
- The diary is shown from the copy saved on the device and checked against the account in the background.
- Heavy code (astronomy, Supabase) is split into its own files and loaded in parallel; the other screens load while idle.
- Tithi and sunrise results are remembered on the device.

## Icons
`public/fonts/material-symbols-outlined.woff2` contains only the icons in use (19 KB instead of 4 MB).
To add an icon, regenerate that font with the new icon name included (see `docs/ICONS.md`).
