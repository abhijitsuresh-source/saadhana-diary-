/* New entry as a pop-up, and asking for the city the first time. */
(function () {
  'use strict';
  const inPopup = new URLSearchParams(location.search).get('popup') && window.parent !== window;
  const make = html => {
    const d = document.createElement('dialog');
    d.className = 'rounded-md bg-surface text-on-surface border border-outline-variant';
    d.innerHTML = html; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal(); return d;
  };
  SD.openEntry = url => {
    const d = make('<div style="text-align:right;padding:6px 12px"><button type="button" aria-label="Close" style="font-size:24px">×</button></div><iframe title="New entry" style="width:100%;height:calc(100% - 48px);border:0"></iframe>');
    d.style.cssText = 'width:min(760px,96vw);height:90vh;max-height:90vh;padding:0;overflow:hidden';
    d.querySelector('button').onclick = () => d.close();
    d.querySelector('iframe').src = url + (url.includes('?') ? '&' : '?') + 'popup=1';
  };
  if (inPopup) {
    const s = document.createElement('style'); s.textContent = 'body > div header.sticky, header.sticky, nav { display: none !important; }';
    document.head.appendChild(s);
    return;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="new-entry.html"]');
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); SD.openEntry(a.getAttribute('href'));
  });
  addEventListener('message', e => { if (e.origin === location.origin && e.data === 'sd-entry-saved') location.reload(); });

  const ASKED = 'sadhana-diaries:asked-city';
  function askCity() {
    if (!document.documentElement.classList.contains('sd-ready') || SD.load().profile.location || sessionStorage.getItem(ASKED)) return;
    sessionStorage.setItem(ASKED, '1');
    const names = Object.keys(SD.CITIES).filter(c => c !== 'delhi' && c !== 'trivandrum').sort();
    const title = c => c.replace(/\b\w/g, x => x.toUpperCase());
    const d = make('<h2 class="font-headline text-headline-md">Where are you?</h2><p>Used for sunrise, sunset and tithi.</p><button type="button" data-a="geo" class="px-md py-sm rounded bg-primary text-on-primary">Use my location</button><p data-a="msg" role="status"></p><label>Or type your town or city<input data-a="city" list="sd-cities" autocomplete="off" class="w-full rounded bg-surface text-on-surface"></label><datalist id="sd-cities"></datalist><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-a="later" class="px-md py-sm">Later</button><button type="button" data-a="save" class="px-md py-sm rounded bg-primary text-on-primary">Save</button></div>');
    d.style.cssText = 'width:min(420px,94vw);padding:20px;line-height:2';
    const q = n => d.querySelector('[data-a="' + n + '"]'), pick = q('city');
    names.forEach(c => d.querySelector('datalist').append(new Option(title(c))));
    q('later').onclick = () => d.close();
    q('save').onclick = async () => {
      const msg = q('msg'), typed = pick.value.trim();
      if (!typed) { msg.textContent = 'Type your town or city.'; return; }
      msg.textContent = 'Checking…';
      const place = SD.knows(typed) ? typed : await SD.lookup(typed);
      if (!place) { msg.textContent = 'Could not find that place. Check the spelling or try the nearest town.'; return; }
      const data = SD.load(); data.profile.location = place; SD.save(data); d.close(); setTimeout(() => location.reload(), 600);
    };
    q('geo').onclick = () => {
      const msg = q('msg'); msg.textContent = 'Finding you…';
      if (!navigator.geolocation) { msg.textContent = 'Please choose your city below.'; return; }
      navigator.geolocation.getCurrentPosition(p => {
        const lat = p.coords.latitude, lng = p.coords.longitude;
        if (lat < 6 || lat > 37 || lng < 68 || lng > 98) { msg.textContent = 'Timings work only for places in India for now. Choose a city below.'; return; }
        pick.value = `My location (${lat.toFixed(2)}, ${lng.toFixed(2)})`;
        msg.textContent = 'Location found. Press Save.';
      }, () => { msg.textContent = 'Location was not shared. Please choose your city below.'; }, { timeout: 10000 });
    };
  }
  if (SD.ready) SD.ready.then(askCity);
})();
