/* Sign-in landing page. Logto shows the actual sign-in and sign-up screens. */
(function () {
  'use strict';
  const A = window.SDAuth, $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const next = A && A.pages.includes(q.get('next')) ? q.get('next') : 'index.html';
  const show = (el, on) => el.classList.toggle('hidden-field', !on);
  function msg(text, bad) { const m = $('auth-msg'); m.textContent = text || ''; m.style.color = bad ? '#b3261e' : ''; show(m, !!text); }

  if (!A || !A.configured) {
    show($('signin-btn'), false); show($('signup-btn'), false); show($('local-link'), true);
    $('login-lead').textContent = 'Accounts are not set up yet. You can still use the diary in this browser.';
    msg('Without an account your diary is saved in this browser only.');
    return;
  }
  if (q.get('deleted')) msg('Your account and diary have been deleted.');

  A.user().then(u => { if (u && !q.get('deleted')) location.replace(next); });
  const go = mode => async () => {
    msg(''); $('signin-btn').disabled = $('signup-btn').disabled = true;
    try { await A.signIn(next, mode); }
    catch (e) { msg('Could not reach the sign-in service. Check your connection and try again.', true); $('signin-btn').disabled = $('signup-btn').disabled = false; }
  };
  $('signin-btn').onclick = go('signIn');
  $('signup-btn').onclick = go('signUp');
})();
