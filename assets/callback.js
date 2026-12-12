/* Google sends the browser back here after sign-in. Trade the code for tokens, then open the diary. */
(function () {
  'use strict';
  const A = window.SDAuth, msg = document.getElementById('cb-msg'), retry = document.getElementById('cb-retry');
  const fail = text => { msg.textContent = text; retry.classList.remove('hidden'); };
  if (!A || !A.configured) return location.replace('login.html');
  (async () => {
    try {
      if (!(await A.isCallback())) return location.replace('login.html');
      location.replace(await A.finishSignIn());
    } catch (e) {
      console.error(e);
      fail('Sign-in could not be completed. ' + (navigator.onLine ? 'Please try again.' : 'You appear to be offline.'));
    }
  })();
})();
