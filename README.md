# Sadhana Diaries website

## Open it, then put it online
1. Unzip into a new folder and double-click `index.html`.
2. To use accounts and sync across devices, follow `SETUP.md`. With no Logto or Supabase settings in `assets/config.js` the site runs in local mode (this browser only).
3. To put it online, import the repo into Vercel as a static site. No build step is needed.

## Working
Today, New entry (add and edit), Sankalpas (edit, complete, remove), Dates, History and Profile, on desktop and phone.

## Not built yet
Hindi screens and Hindi dictation, reminders, shared group counts for collective sadhana.

## Accounts and storage
Sign-in is handled by Logto (email, Google and more, as set up in Logto). The diary is saved to your account in Supabase and works on any device. It is also kept on the device so it works offline and syncs when you are back. You can download your data or delete your account from Profile.

## Rules to confirm
- A tithi is taken from sunrise. Ekadashi, Pradosha and Ashtami observances can follow other rules, so check the dates.
- A past day is marked Missed when a practice due that day was not marked done (unless "do not highlight as missed" is on).
- A count-based sankalpa closes when its total is reached.
- "Sadhanas by deity" is guessed from words in the name.
- Timings are available for a fixed list of Indian cities.
