# Rebuilding the vendored libraries

The site has no build step, so two libraries are committed as single files in `assets/`:

- `assets/supabase.js`: the Supabase client (from `@supabase/supabase-js`, `dist/umd/supabase.js`).
- `assets/logto.js`: the Logto browser SDK, bundled with esbuild from `tools/logto-entry.js`.

To update the Logto SDK:
```
mkdir /tmp/lb && cd /tmp/lb && npm init -y && npm i @logto/browser esbuild
cp <repo>/tools/logto-entry.js entry.js
npx esbuild entry.js --bundle --minify --format=iife --global-name=LogtoBrowser --target=es2020 --outfile=<repo>/assets/logto.js --legal-comments=none
```
Then run the tests (`tests/`) before deploying.
