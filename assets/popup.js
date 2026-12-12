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
    const d = make('<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 20px"><h2 class="font-headline" style="margin:0;font-size:22px">' + (url.includes('edit=') ? 'Edit' : 'New entry') + '</h2><button type="button" aria-label="Close" style="font-size:26px;line-height:1">×</button></div><iframe title="New entry" style="width:100%;height:calc(100% - 60px);border:0"></iframe>');
    d.style.cssText = 'width:min(760px,96vw);height:90vh;max-height:90vh;padding:0;overflow:hidden';
    d.querySelector('button').onclick = () => d.close();
    d.querySelector('iframe').src = url + (url.includes('?') ? '&' : '?') + 'popup=1';
  };
  if (inPopup) {
    const s = document.createElement('style'); s.textContent = 'header.sticky, nav, body > div > div[aria-hidden="true"], main > section:first-child { display: none !important; }' +
      'body > div { min-height: 0 !important; } main { padding: 0 20px 20px !important; }' +
      'main > article { border: 0 !important; padding: 0 !important; background: none !important; }';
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
    if (!document.getElementById('sd-city-css')) {
      const css = document.createElement('style'); css.id = 'sd-city-css';
      css.textContent = `
.sd-city{width:min(400px,calc(100vw - 32px));box-sizing:border-box;padding:28px;border:0;border-radius:20px;background:#fff;color:#1f1f1c;box-shadow:0 24px 60px rgba(0,0,0,.22)}
.sd-city::backdrop{background:rgba(20,24,20,.45);backdrop-filter:blur(3px)}
.sd-city h2{margin:0 0 4px;font-size:24px;line-height:1.3}
.sd-city p{margin:0;font-size:14px;line-height:1.5;color:#5c5f58}
.sd-city button,.sd-city input{box-sizing:border-box;width:100%;height:48px;border-radius:12px;font:inherit;font-size:15px}
.sd-city button{cursor:pointer;font-weight:600;border:1px solid #22442f}
.sd-city .geo{margin-top:20px;background:#fff;color:#22442f}
.sd-city .or{display:flex;align-items:center;gap:12px;margin:16px 0;font-size:13px;color:#8a8d86}
.sd-city .or::before,.sd-city .or::after{content:"";flex:1;height:1px;background:#e3e4de}
.sd-city input{padding:0 14px;border:1px solid #cfd1ca;background:#fafaf7;color:inherit}
.sd-city [role=status]:not(:empty){margin-top:10px}
.sd-city .save{margin-top:16px;background:#22442f;color:#fff}
.sd-city .later{margin-top:6px;height:40px;border:0;background:none;color:#5c5f58;font-weight:500}`;
      document.head.appendChild(css);
    }
    const d = make('<h2 class="font-headline">Where are you?</h2><p>For accurate sunrise, sunset and tithi.</p><button type="button" class="geo" data-a="geo">Use my current location</button><div class="or">or</div><input data-a="city" list="sd-cities" autocomplete="off" aria-label="Town or city" placeholder="Type your town or city"><datalist id="sd-cities"></datalist><p data-a="msg" role="status"></p><button type="button" class="save" data-a="save">Save</button><button type="button" class="later" data-a="later">Not now</button>');
    d.className = 'sd-city';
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
