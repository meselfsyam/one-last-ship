// @ts-nocheck
import '@fontsource/playfair-display/500.css';
import '@fontsource/playfair-display/500-italic.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './style.css';

type Entry = { id: string; ship: string; alias: string; need: string; offer: string; visible: boolean; createdAt?: number; kind?: string; quote?: string; photo?: boolean; fake?: boolean };
const app = document.querySelector<HTMLDivElement>('#app')!;

const quotes: string[] = ["The basil and I are no longer on speaking terms.", "Autocorrect and I have been in court since 2019.", "I own one drill. I have lent it to nine people.", "LGTM is not a personality. I checked.", "The bus is four minutes away. It has always been four minutes away.", "I came for the lake. I stayed for the free gloves.", "My commit messages are a cry for help.", "I have bought 40 books this year and finished the bookmark.", "I have 214 tabs open and every one is load-bearing.", "My grandmother tells better cliffhangers than Netflix.", "I measured the air. The air had feedback.", "Day 1 of my new habit. Again.", "It is not grey. It is Tuesday Slate.", "Hydration, but make it geospatial.", "The robot waters my plants. Who waters the robot?", "I have never once been on time to my own event.", "Found the photo. It was my thumb. In 4K.", "I animate things that were perfectly happy standing still.", "Offline-first, mostly because of my Wi-Fi.", "Voice note, 11 minutes. She was just saying hello.", "We are seventh out of six teams.", "70% chance of rain. 100% chance of laundry outside.", "It compiles. It does not rhyme.", "Silk Board is not a place. It is a state of mind.", "404: my weekend not found."];

const demo: Entry[] = [
  ['Maya','A tiny app that helps my mum track her plants','feedback','product design'],['Ravi','An open source Kannada keyboard','contributors','language tech'],['Ananya','A neighbourhood tool library map','a civic partner','community'],['Dev','A one-page guide to better pull requests','first users','developer tools'],
  ['Ishaan','A tiny game about waiting for the bus','illustration help','creative coding'],['Nisha','A volunteer signup flow for a lake cleanup','more volunteers','community'],['Arjun','A CLI that turns notes into release drafts','design eyes','developer tools'],['Kavya','A site for independent bookstores','bookshops to join','community'],
  ['Neel','A browser extension for calmer tabs','people to try it','creative coding'],['Sara','A Kannada story archive','oral histories','language tech'],['Vikram','A tiny API for local air quality','data partners','civic tech'],['Aditi','A playful habit tracker for teams','a co-builder','creative coding'],
  ['Kabir','A tool to make accessible color palettes','feedback','developer tools'],['Meera','A map of free public water points','municipal data','civic tech'],['Sanjay','A little robot that waters balcony plants','electronics advice','creative coding'],['Tara','A community calendar for Koramangala','events to add','community'],
  ['Rohan','A fast search tool for old family photos','testers','developer tools'],['Diya','A set of tiny motion studies in SVG','a motion designer','creative coding'],['Pranav','A local-first reading list','early readers','developer tools'],['Leela','A voice note archive for grandparents','Kannada speakers','language tech'],
  ['Aarav','A dashboard for our weekend football league','another league','community'],['Mira','A rain alert bot for apartment groups','a weather nerd','civic tech'],['Yash','A tiny compiler for silly poems','more silly poems','creative coding'],['Zoya','A guide to getting around Bengaluru by bus','route stories','community'],
  ['Om','A script that checks broken links in docs','open source maintainers','developer tools'],
].map(([alias,ship,need,kind],i)=>({id:`demo-${i}`,alias,ship,need,offer:['feedback','a co-builder','design eyes','an intro to my team'][i%4],visible:true,kind,quote:quotes[i],fake:true}));

const PUBLIC = import.meta.env.VITE_PUBLIC === '1';
const MAX_ORIGINAL = 15 * 1024 * 1024, MAX_STORED = 40_000;

if (location.pathname === '/join' && !PUBLIC) renderJoin();
else renderSky();

function formMarkup() {
  const optional = '<span>optional</span>';
  const extras = `<div class="form-row"><div><label class="field-label" for="need">I could use ${optional}</label><input id="need" name="need" maxlength="80" placeholder="feedback, a co-builder…"></div><div><label class="field-label" for="offer">I can offer ${optional}</label><input id="offer" name="offer" maxlength="80" placeholder="design eyes, an intro…"></div></div>`;
  return `<form id="join-form">
    <label class="field-label" for="ship">I shipped</label><textarea id="ship" name="ship" maxlength="120" minlength="3" placeholder="A small thing I made this year…" required></textarea>
    <label class="field-label" for="alias">Name or alias ${optional}</label><input id="alias" name="alias" maxlength="24" autocomplete="nickname" placeholder="What should we call your star?">
    <div class="label-row"><label class="field-label" for="quote">A funny line ${optional}</label><button type="button" class="dice" id="dice">Suggest one</button></div><input id="quote" name="quote" maxlength="90" placeholder="It works on my machine. So I shipped my machine.">
    <label class="photo-pick"><input type="file" id="photo" accept="image/*"><span class="photo-preview" id="photo-preview">☺</span><span><b id="photo-title">Add a photo</b><small id="photo-note">Optional. We draw you a portrait if you skip it.</small></span></label>
    ${PUBLIC ? `<details class="more"><summary>Looking for something, or offering help?</summary>${extras}</details><input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">` : `${extras}<label class="consent"><input type="checkbox" name="visible"><span class="check-ui"></span><span>Show my star, and photo if added, on the big screen</span></label>`}
    <button class="submit" type="submit">Send my star <span>↗</span></button><p id="join-note" class="join-note" role="status">${PUBLIC ? 'Everyone on the internet can see your star. You can remove it any time from this browser.' : 'Your entry joins the live sky. Please keep it kind.'}</p>
  </form>`;
}

// Crop to a square and shrink on the device, so a 10 MB camera photo leaves as roughly 20–40 KB.
async function shrink(file: File) {
  if (file.size > MAX_ORIGINAL) throw new Error('That photo is over 15 MB. Please pick a smaller one.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url;
    try { await image.decode(); } catch { throw new Error('That photo could not be read. Try another, or send without one.'); }
    const side = Math.min(image.naturalWidth, image.naturalHeight), canvas = document.createElement('canvas');
    for (const [size, quality] of [[360, .82], [360, .7], [320, .6], [256, .55]]) {
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d')!; context.fillStyle = '#11152f'; context.fillRect(0, 0, size, size);
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length * .75 <= MAX_STORED || size === 256) return data;
    }
    return '';
  } finally { URL.revokeObjectURL(url); }
}

function wireForm(form: HTMLFormElement, onSent: (star: any, visible: boolean) => void, pair = '') {
  const $ = <T extends HTMLElement>(id: string) => form.querySelector<T>(id)!;
  const note = $('#join-note'), preview = $('#photo-preview'), picker = $<HTMLInputElement>('#photo'), quote = $<HTMLInputElement>('#quote');
  let photo = '', reading: Promise<void> = Promise.resolve(), pick = 0, last = -1;
  const lines = ['It works on my machine. So I shipped my machine.', 'Version 1.0. Please lower your expectations.', 'I fixed one bug and met its whole family.', 'Done is better than whatever this was.', 'My side project has side projects.', 'Shipped on a Friday. Pray for me.', 'I read the docs. They were about someone else.', 'It was a weekend project. It was a long weekend.', 'Tested in production, like a grown-up.', 'My code is self-documenting. It says help.'];
  $('#dice').addEventListener('click', () => { let next = last; while (next === last) next = Math.floor(Math.random() * lines.length); last = next; quote.value = lines[next]; });
  picker.addEventListener('change', () => {
    const file = picker.files?.[0], turn = ++pick;
    photo = ''; preview.style.backgroundImage = ''; preview.textContent = file ? '…' : '☺';
    $('#photo-title').textContent = 'Add a photo';
    reading = (async () => {
      if (!file) return;
      try { const data = await shrink(file); if (turn !== pick) return; photo = data; preview.style.backgroundImage = `url(${photo})`; preview.textContent = ''; $('#photo-title').textContent = 'Looking good'; $('#photo-note').textContent = 'Tap to change it.'; }
      catch (error) { if (turn !== pick) return; picker.value = ''; preview.textContent = '☺'; $('#photo-note').textContent = error.message; }
    })();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $<HTMLButtonElement>('.submit'), data = new FormData(form), visible = PUBLIC || data.has('visible');
    button.disabled = true; button.textContent = 'Sending…';
    try {
      await reading;
      const body = Object.fromEntries(['ship', 'alias', 'need', 'offer', 'quote', 'website'].map(name => [name, data.get(name) ?? '']));
      const response = await fetch('/api/entries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, photo, visible, pair }) }).catch(() => { throw new Error('No connection. Your words are still here, so just try again.'); });
      const result = await response.json().catch(() => ({ error: 'Could not send. Try again in a moment.' }));
      if (!response.ok) throw new Error(result.error);
      onSent(result, visible);
    } catch (error) { note.textContent = error.message || 'Could not send. Try again in a moment.'; note.classList.add('bad'); button.disabled = false; button.innerHTML = 'Try again <span>↗</span>'; }
  });
}

function renderJoin() {
  app.innerHTML = `<main class="join-shell"><section class="join-card"><div class="eyebrow"><span class="live-dot"></span> BENGALURU · 2026</div><h1>What did you<br><em>ship?</em></h1><p class="join-intro">Add one small thing to tonight's sky. A scrappy side project counts. So does a thing you almost abandoned.</p>${formMarkup()}</section><div class="join-foot"><span>✦</span> ONE LAST SHIP <span>·</span> A SKY MADE TOGETHER</div></main>`;
  const form = document.querySelector<HTMLFormElement>('#join-form')!;
  wireForm(form, (_star, visible) => { form.innerHTML = `<div class="sent-mark">✦</div><h2>${visible ? 'Your star is in.' : 'Nothing was sent to the sky.'}</h2><p class="join-intro">${visible ? 'Look up when the sky opens. You might spot it.' : 'You left the box unticked, so it was not shown or kept.'}</p><button class="submit" type="button" onclick="location.reload()">Add another <span>↗</span></button>`; });
}

function renderSky() {
  const bottom = PUBLIC
    ? `<div class="stage-count"><b id="count">00</b><span>stars in this sky</span></div><div class="stage-controls"><button id="pause" aria-pressed="false">Pause</button><button id="next">Next</button><button id="add-star" class="cta"><span>✦</span> Add your star</button></div>`
    : `<div class="stage-count"><b id="count">00</b><span>stars in this sky</span></div><div class="stage-hint">1 HARBOUR <span>·</span> 2 HUSH <span>·</span> 3 VOYAGE <span>·</span> 4 MATCHES <span>·</span> 5 FINALE <span>·</span> SPACE HOLD <span>·</span> → SKIP</div><div class="stage-controls"><a id="join-link" href="/join" target="_blank" rel="noreferrer">JOIN THE SKY <span>↗</span></a><button id="replay-arrivals">Replay arrivals</button></div>`;
  const qr = PUBLIC ? '' : `<a class="qr-widget" href="/join" target="_blank" rel="noreferrer"><img src="/api/qr" alt="QR code to add your star"><span>SCAN TO ADD<br>YOUR STAR</span></a>`;
  document.body.classList.toggle('public', PUBLIC);
  app.innerHTML = `<div id="sky-wrap"><canvas id="sky"></canvas><div class="vignette"></div><div class="stage-top"><div class="brand"><span class="brand-star">✦</span><span>ONE LAST SHIP</span></div><div class="stage-meta">BENGALURU <i></i> 2026</div></div><div class="stage-title"><div class="eyebrow">${PUBLIC ? 'A SKY OF THINGS PEOPLE SHIPPED' : 'A YEAR, HELD IN COMMON'}</div><h1>One Last <em>Ship</em></h1><p>what we made, together</p></div><div class="scene-caption" id="scene-caption"></div><div class="entry-label" id="entry-label"></div><div id="profiles"></div><div class="toast" id="toast"></div><div class="match-card" id="match-card"></div><div class="stage-bottom">${bottom}</div>${qr}<div class="scene-progress"><div id="progress-fill"></div></div><div class="demo-banner on" id="demo-banner"><i class="legend-demo"></i> ${PUBLIC ? 'MADE-UP EXAMPLES' : 'SEEDED STARS'} <i class="legend-live"></i> ${PUBLIC ? 'REAL PEOPLE' : 'LIVE SUBMISSIONS'}</div></div>${PUBLIC ? '<dialog id="sheet" class="sheet" aria-label="Add your star"></dialog>' : ''}`;
  const star = new URLSearchParams(location.search).get('star') ?? '';
  // The private host link ends in #host=<key>. Take the key out of the address bar straight away.
  const host = PUBLIC ? new URLSearchParams(location.hash.slice(1)).get('host') ?? '' : '';
  if (host) history.replaceState(null, '', location.pathname + location.search);
  const options: any = { open: PUBLIC, star, host, mine: saved().at(-1)?.id };
  const stage = import('./stage').then(m => m.initSky(demo, options));
  stage.catch(error => { console.error(error); document.querySelector('.stage-title p')!.textContent = 'Your browser could not draw the 3D sky, but you can still add a star.'; });
  if (PUBLIC) publicControls(stage, options);
}

type Saved = { id: string; key: string; ship: string; alias: string };
// Every star added from this browser, newest last, with the key that lets it be removed. 'my-star' held only one.
function saved(): Saved[] { try { const old = JSON.parse(localStorage.getItem('my-star') || 'null'), list = JSON.parse(localStorage.getItem('my-stars') || '[]'); return old && !list.some(star => star.id === old.id) ? [old, ...list] : list; } catch { return []; } }
function save(stars: Saved[]) { try { localStorage.setItem('my-stars', JSON.stringify(stars)); localStorage.removeItem('my-star'); } catch { /* private browsing: the star still works */ } }

function publicControls(stage: Promise<any>, options: any) {
  const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>(id)!;
  const sheet = $<HTMLDialogElement>('#sheet'), cta = $('#add-star'), pause = $('#pause');
  const pair = /^[a-f0-9]{24}$/.exec(new URLSearchParams(location.search).get('pair') ?? '')?.[0] ?? '', phone = matchMedia('(pointer: coarse)').matches;
  let stars = saved(), mine: Saved | undefined = stars.at(-1), latest: any = null, paused = false;
  const label = () => { cta.innerHTML = `<span>✦</span> ${stars.length > 1 ? 'My stars' : mine ? 'My star' : 'Add your star'}`; };
  const hold = (on: boolean) => stage.then(s => s.hold(on)).catch(() => {});
  const link = () => `${location.origin}/?star=${mine!.id}`;
  const close = () => sheet.close();
  function frame(inner: string) { sheet.innerHTML = `<div class="join-card"><button class="sheet-close" type="button" aria-label="Close">×</button>${inner}</div>`; sheet.querySelector('.sheet-close')!.addEventListener('click', close); sheet.scrollTop = 0; }
  function showForm() {
    frame(`<div class="eyebrow"><span class="live-dot"></span> JOIN THE SKY</div><h1>What did you <em>ship?</em></h1><p class="join-intro">Big, small, or almost abandoned. It all counts.</p>${formMarkup()}`);
    wireForm(sheet.querySelector('form')!, star => { mine = { id: star.id, key: star.key, ship: star.ship, alias: star.alias }; latest = star; stars = [...stars, mine]; save(stars); label(); history.replaceState(null, '', `/?star=${star.id}`); showMine(true); }, pair);
  }
  // On a computer: show a QR code, wait for the phone, then fly this screen to the new star.
  async function showQr() {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
    const target = `${location.origin}/join?pair=${code}`;
    frame(`<div class="eyebrow"><span class="live-dot"></span> JOIN THE SKY</div><h1>Add it from your <em>phone</em></h1><p class="join-intro">Scan this with your camera. Your photo is right there, and this screen will fly to your star when you send it.</p><div class="qr-box"><img id="qr" alt="QR code that opens the form on your phone" width="280" height="280"></div><p class="qr-wait" id="qr-wait" role="status"><span class="live-dot"></span> Waiting for your star…</p><button class="textlink" type="button" id="here">No phone handy? Fill it in here</button>`);
    const image = $<HTMLImageElement>('#qr'), wait = $('#qr-wait');
    $('#here').addEventListener('click', showForm);
    import('qrcode').then(m => m.default.toDataURL(target, { margin: 2, width: 560, color: { dark: '#11152f', light: '#ffffff' } })).then(src => { image.src = src; }).catch(showForm);
    const active = () => sheet.open && image.isConnected, until = Date.now() + 10 * 60_000;
    while (true) {
      await new Promise(done => setTimeout(done, 2500));
      if (!active()) return;
      if (Date.now() > until) { wait.innerHTML = '<button class="textlink" type="button">Still there? Show a new code</button>'; wait.querySelector('button')!.addEventListener('click', showQr); return; }
      if (document.hidden) continue;
      const star = await fetch(`/api/pair/${code}`).then(r => r.ok ? r.json() : null).then(r => r?.star).catch(() => null);
      if (star && active()) { close(); history.replaceState(null, '', `/?star=${star.id}`); stage.then(s => s.visit(star.id, star)).catch(() => {}); return; }
    }
  }

  function showMine(fresh = false) {
    frame(`<div class="sent-mark">✦</div><h2>${fresh ? 'Your star is in.' : 'Your star'}</h2><p class="join-intro">${fresh ? pair ? 'Look at your computer: the ship is on its way there now. You can fly there on this phone too.' : 'The ship knows the way. Go and see it, then share it with friends.' : ''}<b class="my-ship"></b></p><button class="submit" type="button" id="fly">Fly to my star <span>↗</span></button><button class="ghost" type="button" id="share">Share my star</button><div class="small-row"><button type="button" id="another">Add another</button><button type="button" id="remove">Remove this star</button></div><p class="join-note" id="mine-note" role="status"></p>${stars.length > 1 ? '<div class="other-stars"><span>Your other stars</span></div>' : ''}`);
    for (const other of stars.filter(star => star.id !== mine!.id).reverse()) { const button = document.createElement('button'); button.type = 'button'; button.textContent = other.ship; button.addEventListener('click', () => { mine = other; showMine(); }); $('.other-stars').append(button); }
    const note = $('#mine-note'); $('.my-ship').textContent = fresh ? '' : mine!.ship;
    $('#fly').addEventListener('click', () => { close(); stage.then(s => s.visit(mine!.id, latest?.id === mine!.id ? latest : null)).catch(() => {}); });
    $('#share').addEventListener('click', async () => {
      const data = { title: 'One Last Ship', text: `I shipped: ${mine!.ship}. Fly to my star:`, url: link() };
      try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share(data); else { await navigator.clipboard.writeText(link()); note.textContent = 'Link copied. It opens right on your star.'; } }
      catch (error) { if (error?.name !== 'AbortError') note.textContent = link(); }
    });
    $('#another').addEventListener('click', phone ? showForm : showQr);
    $('#remove').addEventListener('click', async event => {
      const button = event.currentTarget as HTMLButtonElement;
      if (!button.dataset.sure) { button.dataset.sure = '1'; button.textContent = 'Tap again to remove'; return; }
      button.disabled = true;
      const response = await fetch(`/api/entries/${mine!.id}`, { method: 'DELETE', headers: { 'X-Star-Key': mine!.key } }).catch(() => null);
      if (!response?.ok) { button.disabled = false; note.textContent = 'Could not remove it. Check your connection and try again.'; return; }
      const id = mine!.id; stars = stars.filter(star => star.id !== id); mine = stars.at(-1); latest = null; save(stars); label(); history.replaceState(null, '', '/'); stage.then(s => s.forget(id)).catch(() => {});
      frame('<div class="sent-mark">✧</div><h2>Your star is gone.</h2><p class="join-intro">Your words and photo have been deleted.' + (mine ? ' Your other stars are still here.' : ' Come back any time.') + '</p>');
    });
    ($('#fly') as HTMLButtonElement).focus();
  }
  options.report = (star: any) => {
    const reasons = [['rude', 'Rude or hateful'], ['private', 'Shares someone’s private details or photo'], ['spam', 'Spam'], ['other', 'Something else']];
    frame(`<div class="eyebrow">REPORT</div><h2>What’s wrong with this star?</h2><p class="join-intro"><b class="my-ship"></b></p><div class="reasons">${reasons.map(([value, text]) => `<button class="ghost" type="button" data-reason="${value}">${text}</button>`).join('')}</div><p class="join-note" id="report-note" role="status">The host will take a look. You won’t see this star again in this browser.</p>`);
    $('.my-ship').textContent = [star.alias, star.ship].filter(Boolean).join(': ');
    sheet.querySelectorAll<HTMLButtonElement>('[data-reason]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      const response = await fetch(`/api/report/${star.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: button.dataset.reason }) }).catch(() => null);
      if (!response?.ok) { button.disabled = false; $('#report-note').textContent = (await response?.json().catch(() => null))?.error ?? 'Could not send. Check your connection and try again.'; $('#report-note').classList.add('bad'); return; }
      stage.then(s => s.hide(star.id)).catch(() => {});
      frame('<div class="sent-mark">✦</div><h2>Thank you.</h2><p class="join-intro">The host will take a look. You won’t see that star again in this browser.</p>');
    }));
    sheet.showModal(); hold(true);
  };

  // Host only: everything visitors reported, each with a decision to make.
  if (options.host) {
    const button = document.createElement('button'); button.id = 'reports'; button.textContent = 'Reports'; pause.before(button);
    const ask = (path: string, method = 'GET') => fetch(path, { method, headers: { 'X-Host-Key': options.host } }).then(async r => { if (!r.ok) throw new Error((await r.json()).error); return r.json(); });
    const load = () => ask('/api/reports').then(({ reports }) => { button.textContent = `Reports (${reports.length})`; return reports; });
    const showReports = async () => {
      frame('<div class="eyebrow">HOST</div><h2>Reported stars</h2><p class="join-note" id="report-note" role="status">Loading…</p><div class="reported"></div>');
      if (!sheet.open) { sheet.showModal(); hold(true); }
      const note = $('#report-note');
      try {
        const reports = await load(); note.textContent = reports.length ? 'Keep clears the reports. Remove deletes the star for everyone.' : 'Nothing has been reported.';
        for (const star of reports) {
          const row = document.createElement('article');
          row.innerHTML = `${star.photo ? '<img alt="" width="64" height="64">' : ''}<div><b></b><p></p><small></small></div><button type="button">Keep</button><button type="button">Remove</button>`;
          const image = row.querySelector('img'), [keep, remove] = row.querySelectorAll('button'); if (image) image.src = `/api/photo/${star.id}`;
          row.querySelector('b')!.textContent = star.alias || 'No name';
          row.querySelector('p')!.textContent = [star.ship, star.quote, star.need, star.offer].filter(Boolean).join(' · ');
          row.querySelector('small')!.textContent = `Reported ${star.count === 1 ? 'once' : `${star.count} times`}. Latest reason: ${star.reason}`;
          const decide = (path: string, gone: boolean) => async () => { keep.disabled = remove.disabled = true; try { await ask(path, 'DELETE'); if (gone) stage.then(s => s.forget(star.id)).catch(() => {}); showReports(); } catch (error) { note.textContent = error.message; keep.disabled = remove.disabled = false; } };
          keep.addEventListener('click', decide(`/api/report/${star.id}`, false)); remove.addEventListener('click', decide(`/api/entries/${star.id}`, true));
          $('.reported').append(row);
        }
      } catch (error) { note.textContent = error.message; }
    };
    button.addEventListener('click', showReports); load().catch(() => { button.textContent = 'Reports (key not accepted)'; });
  }

  const open = () => { sheet.showModal(); hold(true); if (pair && !latest) showForm(); else if (mine) showMine(); else if (phone) showForm(); else showQr(); };
  sheet.addEventListener('close', () => hold(paused));
  sheet.addEventListener('click', event => { if (event.target === sheet && !(sheet.querySelector<HTMLTextAreaElement>('#ship')?.value)) close(); });
  cta.addEventListener('click', open);
  pause.addEventListener('click', () => { paused = !paused; pause.textContent = paused ? 'Play' : 'Pause'; pause.setAttribute('aria-pressed', String(paused)); hold(paused); });
  $('#next').addEventListener('click', () => { paused = false; pause.textContent = 'Pause'; pause.setAttribute('aria-pressed', 'false'); stage.then(s => { s.hold(false); s.next(); }).catch(() => {}); });
  label();
  if (location.pathname === '/join') { history.replaceState(null, '', '/'); open(); }
}
