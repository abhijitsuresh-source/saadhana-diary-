/* Sadhana Diaries: boot and sync runtime.
 *
 * Loaded at the end of every app page with data-page="assets/<page>.js". It:
 *   1. checks the visitor is signed in (otherwise sends them to login.html),
 *   2. loads their diary from the database (or from this device's copy if offline),
 *   3. only then runs the page's own script, so the pages see the data as before,
 *   4. saves every later change to the database in the background.
 * With no Supabase settings in config.js it falls back to local mode (this browser only).
 */
(function () {
  'use strict';
  const C = window.SDCore, CFG = window.SD_CONFIG || {}, sb = window.SD_client;
  const me = document.currentScript, pageScript = me && me.dataset.page;
  const file = (location.pathname.split('/').pop() || 'index.html');
  const LEGACY = 'sadhana-diaries:v1', LAST = 'sadhana-diaries:last-user';
  const PAGES = ['index.html', 'dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html'];

  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const hasContent = d => !!d && !C.isEmpty(d);

  /* ------------------------------------------------------------ status chip */
  let chip = null, hideTimer = null;
  function say(text, opts) {
    opts = opts || {};
    if (!chip) {
      chip = document.createElement('button');
      chip.type = 'button'; chip.setAttribute('role', 'status'); chip.setAttribute('aria-live', 'polite');
      chip.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:60;max-width:calc(100vw - 24px);padding:6px 12px;' +
        'border-radius:999px;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.94);color:#3b2f2f;' +
        'font:500 12px/1.3 system-ui,sans-serif;box-shadow:0 1px 6px rgba(0,0,0,.12);cursor:default;display:none';
      document.body.appendChild(chip);
    }
    clearTimeout(hideTimer);
    chip.textContent = text; chip.style.display = 'block';
    chip.style.color = opts.bad ? '#b3261e' : '#3b2f2f';
    chip.style.cursor = opts.onClick ? 'pointer' : 'default';
    chip.onclick = opts.onClick || null;
    if (opts.hideAfter) hideTimer = setTimeout(() => { chip.style.display = 'none'; }, opts.hideAfter);
  }
  const onStatus = (state, err) => {
    if (state === 'saving') say('Saving…');
    else if (state === 'saved') say('Saved', { hideAfter: 1500 });
    else if (state === 'offline') say('Offline. Saved on this device, will sync when you are back online.', { bad: true });
    else if (state === 'signedout') say('Session expired. Tap to sign in again.', { bad: true, onClick: toLogin });
    else if (state === 'error') say('Could not save to your account. Tap to retry.', { bad: true, onClick: () => engine && engine.retryNow() });
    if (err && window.console) console.warn('[sync]', state, err.message || err);
  };

  function toLogin() {
    const next = PAGES.includes(file) ? '?next=' + encodeURIComponent(file) : '';
    location.replace('login.html' + next);
  }
  const loadScript = src => new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Could not load ' + src));
    document.body.appendChild(s);
  });
  function fatal(message, retry) {
    document.documentElement.classList.add('sd-ready');
    const box = document.createElement('div');
    box.style.cssText = 'max-width:420px;margin:20vh auto;padding:24px;text-align:center;font:16px/1.5 system-ui,sans-serif;color:#3b2f2f';
    box.innerHTML = '<p style="margin:0 0 12px"></p><button type="button" style="padding:8px 16px;border-radius:6px;border:1px solid #888;background:#fff;cursor:pointer">Try again</button>';
    box.firstChild.textContent = message;
    box.lastChild.onclick = retry || (() => location.reload());
    document.body.replaceChildren(box);
  }

  let engine = null, uid = null, cacheKey = null, uploadedImg = null;

  /* ------------------------------------------------------------ background artwork */
  const BUCKET = 'backgrounds';
  async function signBackground(data) {
    const path = data.profile && data.profile.bgPath;
    if (!path || !sb) return;
    try {
      const r = await sb.storage.from(BUCKET).createSignedUrl(path, 86400);
      if (r.data && r.data.signedUrl) data.profile.bgImage = r.data.signedUrl;
    } catch (e) { /* artwork is cosmetic; the diary still loads */ }
  }
  function handleBackground(d) {
    const img = d.profile.bgImage || '';
    if (img.startsWith('data:') && img !== uploadedImg) {
      uploadedImg = img;
      (async () => {
        try {
          const blob = await (await fetch(img)).blob();
          const path = uid + '/bg-' + Math.random().toString(36).slice(2, 10) + '.jpg';
          const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg' });
          if (up.error) throw up.error;
          const old = d.profile.bgPath;
          d.profile.bgPath = path;
          engine.changed(d);
          engine.flush().then(ok => { if (ok && old && old !== path) sb.storage.from(BUCKET).remove([old]); });
        } catch (e) { uploadedImg = null; say('Background could not be uploaded.', { bad: true, hideAfter: 5000 }); }
      })();
    } else if (!img && d.profile.bgPath) {
      const old = d.profile.bgPath;
      delete d.profile.bgPath; uploadedImg = null;
      engine.changed(d);
      engine.flush().then(ok => { if (ok) sb.storage.from(BUCKET).remove([old]); });
    }
  }

  /* ------------------------------------------------------------ boot */
  async function bootLocal() {
    SD.attach(read(LEGACY) || {});
    SD.persist = d => { try { write(LEGACY, d); } catch (e) { alert('This browser could not save your entry.'); } };
    setTimeout(() => say('Local mode: your diary stays in this browser.', { hideAfter: 4000 }), 400);
  }

  async function bootRemote() {
    const { data: { session } } = await sb.auth.getSession();
    uid = session && session.user && session.user.id;
    if (!uid) {
      const last = read(LAST);                       /* offline with an expired session: keep using this device's copy */
      if (!navigator.onLine && last && last.uid) uid = last.uid;
      else return toLogin();
    }
    cacheKey = 'sadhana-diaries:v2:' + uid;
    write(LAST, { uid });

    const refreshAuth = async () => { try { const r = await sb.auth.refreshSession(); return !r.error && !!r.data.session; } catch (e) { return false; } };
    engine = C.createEngine({
      rpc: (n, a) => sb.rpc(n, a), refreshAuth, status: onStatus,
      storage: { read: () => read(cacheKey), write: v => write(cacheKey, v) },
    });

    const cached = read(cacheKey);
    let data;
    if (cached && cached.dirty) {                    /* unsynced changes from last time: send them first */
      engine.restore(cached);
      const ok = await engine.flush();
      data = ok ? await engine.pull().catch(() => cached.data) : cached.data;
    } else {
      try { data = await engine.pull(); }
      catch (e) {
        if (e.kind === 'auth') return toLogin();
        if (!cached) throw e;
        engine.restore(cached); data = cached.data; onStatus('offline', e);
      }
    }
    await signBackground(data);
    SD.attach(data);
    SD.persist = d => { handleBackground(d); engine.changed(d); };

    /* A diary saved in this browser before accounts existed: offer to bring it in, once. */
    const legacy = read(LEGACY), flag = 'sadhana-diaries:imported:' + uid;
    if (hasContent(legacy) && !localStorage.getItem(flag) && navigator.onLine) {
      const q = C.isEmpty(data)
        ? 'This browser has a diary saved from before accounts. Add it to your account now?'
        : 'This browser has older diary entries. Merge them into your account? Nothing in your account is overwritten.';
      if (window.confirm(q)) {
        const m = C.mergeLegacy(data, legacy);
        data = SD.attach(m.data);
        engine.changed(data);
        await engine.flush();
      }
      localStorage.setItem(flag, '1');
    }

    sb.auth.onAuthStateChange(evt => { if (evt === 'SIGNED_OUT' && !signingOut) toLogin(); });
    watchForOtherDevices();
  }

  /* ------------------------------------------------------------ other devices and connectivity */
  let lastCheck = Date.now(), signingOut = false;
  function watchForOtherDevices() {
    const check = async () => {
      if (!engine || engine.dirty || Date.now() - lastCheck < 15000 || !navigator.onLine) return;
      lastCheck = Date.now();
      try {
        const fresh = await engine.peek();
        if (engine.dirty || C.stable(C.toRows(fresh)) === C.stable(engine.snapshot)) return;
        await signBackground(fresh);
        engine.adopt(fresh);
        if (file === 'new-entry.html') SD.attach(fresh); else location.reload();
      } catch (e) { /* offline or signed out: nothing to do */ }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') engine && engine.flush(); else check();
    });
    window.addEventListener('online', () => engine && engine.retryNow());
    window.addEventListener('pagehide', () => engine && engine.dirty && engine.flush());
  }

  /* ------------------------------------------------------------ account card on the profile page */
  function accountCard() {
    const cards = document.querySelectorAll('main article');
    const last = cards[cards.length - 1];
    if (!last || !sb) return;
    const card = last.cloneNode(false);
    const btn = 'inline-flex items-center gap-xs px-md py-sm rounded bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container cursor-pointer w-fit transition-colors duration-state-change font-label text-label-lg';
    card.innerHTML =
      '<div class="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">' +
      '<h2 class="font-title text-title-md text-on-surface">Account</h2>' +
      '<span id="acct-email" class="font-mono text-mono-md text-on-surface-variant"></span></div>' +
      '<p class="font-body text-body-sm text-on-surface-variant">Your diary is saved to your account and works on any device you sign in on.</p>' +
      '<div class="flex flex-wrap gap-sm">' +
      '<button type="button" id="acct-export" class="' + btn + '">Download my data</button>' +
      '<button type="button" id="acct-signout" class="' + btn + '">Sign out</button>' +
      '<button type="button" id="acct-delete" class="' + btn + '" style="color:#b3261e">Delete account</button></div>' +
      '<p id="acct-msg" class="font-body text-body-sm text-on-surface-variant hidden"></p>';
    last.after(card);
    const $ = id => card.querySelector('#' + id), msg = t => { const m = $('acct-msg'); m.textContent = t; m.classList.remove('hidden'); };
    sb.auth.getUser().then(r => { $('acct-email').textContent = (r.data.user && r.data.user.email) || ''; });

    $('acct-export').onclick = () => {
      const d = JSON.parse(JSON.stringify(SD.load()));
      delete d.profile.bgImage;
      const out = { exportedAt: new Date().toISOString(), app: 'Sadhana Diaries', diary: d };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      a.download = 'sadhana-diary-' + SD.today() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    };
    $('acct-signout').onclick = async () => {
      await engine.flush();
      if (engine.dirty && !confirm('Some changes have not reached your account yet. Sign out anyway? They stay on this device and sync when you sign back in.')) return;
      signingOut = true;
      if (!engine.dirty) { localStorage.removeItem(cacheKey); localStorage.removeItem(LAST); }
      await sb.auth.signOut();
      location.replace('login.html');
    };
    $('acct-delete').onclick = async () => {
      if (!confirm('Delete your account and every sadhana, log and entry in it? This cannot be undone.')) return;
      const typed = prompt('Type DELETE to confirm.');
      if (typed !== 'DELETE') return;
      try {
        const files = await sb.storage.from(BUCKET).list(uid);
        if (files.data && files.data.length) await sb.storage.from(BUCKET).remove(files.data.map(f => uid + '/' + f.name));
        const r = await sb.rpc('delete_my_account');
        if (r.error) throw r.error;
        signingOut = true; engine.stop();
        [cacheKey, LAST, 'sadhana-diaries:imported:' + uid].forEach(k => localStorage.removeItem(k));
        await sb.auth.signOut();
        location.replace('login.html?deleted=1');
      } catch (e) { msg('Could not delete the account: ' + (e.message || 'please try again.')); }
    };
  }

  /* ------------------------------------------------------------ go */
  async function start() {
    if (sb) await bootRemote(); else await bootLocal();
    if (!sb || uid) {
      SD.applyBackground();
      if (pageScript) await loadScript(pageScript);
      if (file === 'profile.html') accountCard();
      document.documentElement.classList.add('sd-ready');
    }
  }
  SD.ready = start().catch(e => {
    console.error(e);
    fatal(navigator.onLine ? 'Could not load your diary. ' + (e.message || '') : 'You are offline and this device has no saved copy of your diary yet.');
  });
})();
