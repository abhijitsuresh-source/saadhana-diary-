/* Sign in, create account, reset password, Google. */
(function () {
  'use strict';
  const sb = window.SD_client, CFG = window.SD_CONFIG || {};
  const $ = id => document.getElementById(id);
  const PAGES = ['index.html', 'dates.html', 'history.html', 'sankalpas.html', 'new-entry.html', 'profile.html'];
  const q = new URLSearchParams(location.search);
  const next = PAGES.includes(q.get('next')) ? q.get('next') : 'index.html';   /* only our own pages: no open redirect */
  const home = () => location.replace(next);
  const origin = (CFG.siteUrl || location.origin).replace(/\/$/, '');
  let mode = 'signin', recovering = false;

  const show = (el, on) => el.classList.toggle('hidden-field', !on);
  function msg(text, bad) {
    const m = $('auth-msg'); m.textContent = text || '';
    m.style.color = bad ? '#b3261e' : '';
    show(m, !!text);
  }
  const friendly = e => {
    const t = String((e && e.message) || e || '');
    if (/invalid login/i.test(t)) return 'Email or password is incorrect.';
    if (/not confirmed/i.test(t)) return 'Please confirm your email first. Check your inbox for the link.';
    if (/already registered|already been registered/i.test(t)) return 'An account with this email already exists. Try signing in.';
    if (/rate limit|too many/i.test(t)) return 'Too many attempts. Please wait a few minutes and try again.';
    if (/password/i.test(t) && /(short|least|weak|characters)/i.test(t)) return 'Choose a stronger password (at least 8 characters).';
    if (/fetch|network/i.test(t)) return 'Could not reach the server. Check your connection.';
    return t || 'Something went wrong. Please try again.';
  };
  const busy = on => { $('auth-submit').disabled = on; $('auth-submit').style.opacity = on ? '.6' : ''; };

  function setMode(m) {
    mode = m; msg('');
    const up = m === 'signup';
    show($('name-wrap'), up);
    $('auth-submit').textContent = up ? 'Create account' : 'Sign in';
    $('auth-password').autocomplete = up ? 'new-password' : 'current-password';
    show($('forgot-btn'), !up);
    [['tab-signin', !up], ['tab-signup', up]].forEach(([id, on]) => {
      const b = $(id); b.setAttribute('aria-selected', String(on));
      b.className = 'px-md py-sm rounded font-label text-label-lg ' +
        (on ? 'bg-surface-container-lowest text-on-surface border border-outline-variant' : 'text-on-surface-variant');
    });
  }

  if (!sb) {
    show($('auth-form'), false); show($('mode-tabs'), false);
    $('login-lead').textContent = 'Accounts are not set up yet. You can still use the diary in this browser.';
    msg('Open the diary: it will save to this browser only.', false);
    const a = document.createElement('a'); a.href = 'index.html'; a.textContent = 'Open Sadhana Diary';
    a.className = 'px-lg py-sm rounded bg-primary text-on-primary font-label text-label-lg text-center';
    $('auth-msg').after(a);
    return;
  }

  if (CFG.googleLogin) show($('google-wrap'), true);
  if (q.get('deleted')) msg('Your account and diary have been deleted.');
  $('tab-signin').onclick = () => setMode('signin');
  $('tab-signup').onclick = () => setMode('signup');
  setMode(q.get('mode') === 'signup' ? 'signup' : 'signin');

  sb.auth.onAuthStateChange((evt, session) => {
    if (evt === 'PASSWORD_RECOVERY') {
      recovering = true; show($('auth-form'), false); show($('mode-tabs'), false); show($('google-wrap'), false);
      show($('reset-form'), true); msg('');
    } else if (evt === 'SIGNED_IN' && session && !recovering) home();
  });
  sb.auth.getSession().then(r => { if (r.data.session && !recovering && !/type=recovery/.test(location.href)) home(); });

  $('auth-form').onsubmit = async e => {
    e.preventDefault(); msg('');
    const email = $('auth-email').value.trim(), password = $('auth-password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter a valid email address.', true);
    if (password.length < 8) return msg('Password must be at least 8 characters.', true);
    busy(true);
    try {
      if (mode === 'signin') {
        const r = await sb.auth.signInWithPassword({ email, password });
        if (r.error) throw r.error;
        home();
      } else {
        const name = $('auth-name').value.trim();
        const r = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: origin + '/login.html' } });
        if (r.error) throw r.error;
        if (r.data.session) home();
        else msg('Almost there. We sent a confirmation link to ' + email + '. Open it, then sign in.');
      }
    } catch (err) { msg(friendly(err), true); }
    busy(false);
  };

  $('forgot-btn').onclick = async () => {
    const email = $('auth-email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter your email above, then tap Forgot password.', true);
    try {
      const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: origin + '/login.html' });
      if (r.error) throw r.error;
      msg('If an account exists for ' + email + ', a reset link is on its way.');   /* same answer either way */
    } catch (err) { msg(friendly(err), true); }
  };

  $('reset-form').onsubmit = async e => {
    e.preventDefault();
    const pw = $('new-password').value;
    if (pw.length < 8) return msg('Password must be at least 8 characters.', true);
    const r = await sb.auth.updateUser({ password: pw });
    if (r.error) return msg(friendly(r.error), true);
    msg('Password updated. Taking you to your diary…'); setTimeout(home, 800);
  };

  $('google-btn').onclick = async () => {
    const r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/login.html?next=' + encodeURIComponent(next) } });
    if (r.error) msg(friendly(r.error), true);
  };
})();
