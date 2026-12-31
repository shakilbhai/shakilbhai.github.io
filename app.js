import * as cloud from './cloud.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Only http(s), inline raster images, or relative paths are allowed.
const safe = u => { u = String(u ?? '').trim(); return /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);|(?![a-z][a-z0-9+.-]*:))/i.test(u) ? u : ''; };
// Web3Forms access key (meant to be public). The admin panel field overrides it.
const FORM_KEY = 'ac7a694d-0c3d-44b1-b705-d05c0e5fed72';
const formKey = () => data.profile.formKey.trim() || FORM_KEY;
const KEY = 'portfolio-draft-v2';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t.h); t.h = setTimeout(() => t.classList.remove('on'), 4500); };

let lastView, data, published, tab = 'apps', editing = null, filter = 'All';

// Admin stays open for one hour after sign-in, also across reloads. This only controls the UI;
// writes are still checked by Firebase Auth and firestore.rules.
const SESSION = 'admin-until', HOUR = 3600000;
const unlocked = () => Number(store.get(SESSION)) > Date.now();
let expiry;
function watchSession() {
  clearTimeout(expiry);
  if (unlocked()) expiry = setTimeout(endSession, Number(store.get(SESSION)) - Date.now() + 50);
}
async function endSession() {
  if (unlocked()) return watchSession();
  if (!store.get(SESSION)) return;
  store.del(SESSION);
  if (cloud.enabled) await cloud.signOut().catch(() => {});
  toast('Your admin session ended. Please sign in again.');
  if (location.hash === '#admin') location.hash = '#home'; else route();
}

const str = v => typeof v === 'string' ? v : '';
const slug = s => str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, str(o?.[k])]));
const APP = ['id','name','category','status','description','disclaimer','icon','url','changelog','version','size','minAndroid','sha256'];
function normalize(d) {
  if (!d || !d.profile || !Array.isArray(d.apps) || !Array.isArray(d.projects)) throw new Error('Not a portfolio JSON file');
  const ids = new Set();
  const uid = (o, name) => { let id = slug(o.id || name), n = 2; const base = id; while (ids.has(id)) id = `${base}-${n++}`; ids.add(id); return id; };
  return {
    profile: pick(d.profile, ['photo','about','whatsapp','email','github','linkedin','facebook','instagram','telegram','phone','projectCount','formKey','hideApps','hideProjects','status','stat1','stat2','stat3']),
    apps: d.apps.map(a => ({ ...pick(a, APP), id: uid(a, a.name), screenshots: (Array.isArray(a.screenshots) ? a.screenshots : []).filter(x => typeof x === 'string') })),
    projects: d.projects.map(p => ({ ...pick(p, ['title','description','thumb','url']), id: uid(p, p.title), mockup: !!p.mockup, demo: !!p.demo, tags: (Array.isArray(p.tags) ? p.tags : []).map(str).filter(Boolean) }))
  };
}

const pic = (src, cls, label) => safe(src)
  ? `<img class="${cls}" src="${esc(safe(src))}" alt="${esc(label)}" loading="lazy">`
  : `<div class="${cls} ph" role="img" aria-label="${esc(label)}">${esc(label.split(/\s+/).map(w => w[0]).slice(0, 2).join(''))}</div>`;
const statusBadge = s => s ? `<span class="badge ${/beta|experimental/i.test(s) ? 'warn' : ''}">${esc(s)}</span>` : '';
const meta = a => [a.version ? 'v' + a.version.replace(/^v/i, '') : 'Version not set', a.size || 'Size not set'].map(esc).join(' · ');

const appCard = a => `<article class="card app">
  <div class="top">${pic(a.icon, 'icon', a.name)}<div><h3>${esc(a.name)}</h3><p class="mut">${esc(a.category)}</p>
    <span class="tag">${a.version || a.size ? meta(a) : 'APK coming soon'}</span></div></div>
  <p class="mut desc">${esc(a.description)}</p>${statusBadge(a.status)}
  ${safe(a.url) ? `<a class="btn get" href="${esc(safe(a.url))}" rel="noopener">⬇ Download APK (Direct)</a><a class="more" href="#app/${a.id}">Details</a>` : `<a class="btn get" href="#app/${a.id}">View &amp; Download</a>`}</article>`;
const projectCard = p => `<article class="card project">${pic(p.thumb, 'thumb', p.title)}<div>
  <h3>${esc(p.title)}</h3><div class="row">${p.tags.length ? `<span class="tag">${p.tags.map(esc).join(' • ')}</span>` : ''}${p.demo ? '<span class="badge warn">Demo Sample</span>' : p.mockup ? '<span class="badge warn">Archive Preview / Mockup</span>' : ''}</div>
  <p class="mut">${esc(p.description)}</p><a class="btn" href="#project/${p.id}">${safe(p.url) ? 'View Live Project' : 'View Details'}</a></div></article>`;

// Footer contacts: only the filled ones are shown.
const web = (v, base = 'https://') => { v = v.trim(); return !v ? '' : safe(/^https?:\/\//i.test(v) ? v : base + v.replace(/^@/, '')); };
function socials() {
  const p = data.profile, w = p.whatsapp.trim().replace(/^@/, ''), wa = /[a-z]/i.test(w) ? encodeURIComponent(w) : w.replace(/\D/g, ''), tel = p.phone.replace(/[^\d+]/g, '');
  return [
    ['Facebook', 'fa-brands fa-facebook-f', web(p.facebook)],
    ['Instagram', 'fa-brands fa-instagram', web(p.instagram)],
    ['Telegram', 'fa-brands fa-telegram', web(p.telegram, /t\.me\//i.test(p.telegram) ? 'https://' : 'https://t.me/')],
    ['WhatsApp', 'fa-brands fa-whatsapp', wa && 'https://wa.me/' + wa],
    ['Call', 'fa-solid fa-phone', tel && 'tel:' + tel],
    ['Email', 'fa-solid fa-envelope', p.email.trim() && 'mailto:' + p.email.trim()]
  ].filter(c => c[2]).map(([label, icon, href]) => `<a class="soc" href="${esc(href)}" ${href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}><i class="${icon}" aria-hidden="true"></i>${label}</a>`).join('');
}
const projectCount = () => data.profile.projectCount.trim() || String(data.projects.filter(p => !p.demo).length);
const hidden = list => !!data.profile[list === 'apps' ? 'hideApps' : 'hideProjects'];
const projectsTitle = () => hidden('projects') ? 'My Projects' : `My Projects <span class="count">${esc(projectCount())}</span>`;
// Shown to visitors in place of a list that is switched off in the admin panel.
const SOON = {
  apps: ['📱', 'New releases are on the way', 'My Android apps are being refined and tested before public release.', 'Ask about the apps'],
  projects: ['🗂️', 'Portfolio being curated', 'Selected work is being prepared for presentation. Relevant samples are available on request.', 'Request work samples']
};
const soon = list => { const [i, t, m, b] = SOON[list]; return `<div class="card soon"><span class="ico" aria-hidden="true">${i}</span><h3>${t}</h3><p class="mut">${m}</p><a class="btn pri" href="#inquiry">${b} →</a></div>`; };
function inquiry(pick) {
  const to = data.profile.email.trim();
  return `<section class="inquiry"><h2>Send an Inquiry</h2><p class="sub">Tell me about your project</p>
  ${to ? '' : '<p class="note">The inquiry form is not switched on yet. Please check back soon.</p><br>'}
  <form id="inquiry" class="card">
    <label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
    <label>Your email<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
    <label>Phone / WhatsApp (optional)<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
    <label>What do you need?<select name="service">${[...SERVICES.map(x => x[1]), 'Something else'].map((t, i) => `<option${String(i) === pick ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label>Message<textarea name="message" required maxlength="2000" placeholder="Your business, what you need, and your timing"></textarea></label>
    <input type="text" name="_honey" tabindex="-1" autocomplete="off" class="honey" aria-hidden="true">
    <button class="btn pri" ${to ? '' : 'disabled'}>Send Inquiry</button>
    <p class="mut small" id="sendStatus" role="status">Your details are sent by email through ${formKey() ? 'Web3Forms' : 'FormSubmit'} and used only to reply to you.</p>
  </form></section>`;
}
async function sendInquiry(form, v) {
  const to = data.profile.email.trim(), btn = form.querySelector('button'), note = form.querySelector('#sendStatus');
  if (!to) return;
  btn.disabled = true; note.textContent = 'Sending…';
  try {
    // Web3Forms is used once its access key is saved in the admin panel; FormSubmit otherwise.
    const key = formKey(), subject = `Portfolio inquiry: ${v.service}`, { _honey, ...fields } = v;
    if (_honey) return;
    const res = await fetch(key ? 'https://api.web3forms.com/submit' : 'https://formsubmit.co/ajax/' + encodeURIComponent(to), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(key ? { ...fields, access_key: key, subject, replyto: v.email } : { ...fields, _subject: subject, _template: 'table' })
    });
    const out = await res.json();
    if (!res.ok || String(out.success) !== 'true') throw new Error(out.message || 'Not accepted');
    form.innerHTML = '<h3>Thank you!</h3><p>Your inquiry has been sent. I will reply by email.</p><a class="btn" href="#home">Back to home</a>';
  } catch (err) {
    console.warn('Inquiry not sent:', err.message);
    btn.disabled = false;
    // FormSubmit refuses messages until the site owner clicks its one-time activation email.
    note.innerHTML = `${/activat/i.test(err.message) ? 'The form is waiting for a one-time email activation.' : 'Could not send.'} <a href="${esc(`mailto:${to}?subject=${encodeURIComponent('Portfolio inquiry: ' + v.service)}&body=${encodeURIComponent(v.message + '\n\n' + v.name)}`)}">Send it from your email app</a> instead. <span class="mut">(Reason: ${esc(String(err.message).slice(0, 140))})</span>`;
  }
}
const JOURNEY = [
  ['2014', 'Started learning and building websites'],
  ['2016', 'WordPress work and domain &amp; hosting management'],
  ['2017', 'CMS-based websites: setup and configuration'],
  ['2019', 'Shopify website design and redesign'],
  ['2021', 'Moved to Dubai and started digital marketing'],
  ['2024', 'Android app development: learning and building utility apps with AI-assisted tools']
];
const SERVICES = [
  ['🌐', 'WordPress Website', ['Elementor design', 'Mobile-friendly layout', 'Easy to edit']],
  ['🛍️', 'Shopify Design', ['New store design', 'Store redesign', 'Product and collection pages']],
  ['🧩', 'CMS Setup', ['Setup and configuration', 'Theme and plugins', 'Content structure']],
  ['🖥️', 'Domain & Hosting', ['Domain setup', 'Hosting management', 'Website deployment']],
  ['📣', 'Digital Marketing', ['Online promotion', 'For websites and stores', 'Working in Dubai since 2021']],
  ['🏢', 'General Websites', ['Business and agency sites', 'Many niches', 'Beyond e-commerce']]
];
const hire = () => `<section id="contact"><h2>Hire Me</h2><p class="sub">Choose what you need</p>
  <div class="services">${SERVICES.map(([i, t, l], n) => `<article class="card service"><span class="ico">${i}</span><h3>${t}</h3>
    <ul>${l.map(x => `<li>${x}</li>`).join('')}</ul><a class="btn" href="#inquiry/${n}">Ask about this →</a></article>`).join('')}</div>
  <ol class="steps"><li><b>Tell me your idea</b>Share your business and what you need.</li><li><b>Agree the plan</b>We confirm scope, price and timing.</li><li><b>Build and review</b>You check it and ask for changes before launch.</li></ol>
  <a class="ctaBox" href="#inquiry"><h3>Have a project in mind?</h3><p>Send me a short description.</p><span class="btn pri">Send Inquiry →</span></a></section>`;
// Home list: 5 projects per page, one under another; swipe sideways for the next 5.
const projectPages = () => {
  const pages = [];
  for (let i = 0; i < data.projects.length; i += 5) pages.push(data.projects.slice(i, i + 5));
  return `${pages.length > 1 ? `<p class="swipe">👉 Slide left to see more projects <span id="pageNo">1 / ${pages.length}</span></p>` : ''}<div class="pages">${pages.map(p => `<div class="page">${p.map(projectCard).join('')}</div>`).join('')}</div>`;
};
const miniCard = a => `<a class="mini" href="#app/${a.id}">${pic(a.icon, 'icon', a.name)}<b>${esc(a.name)}</b><small>${esc(a.category)}</small><span>View</span></a>`;

const views = {
  home: () => `<section class="hero">
    <p class="kicker">E-COMMERCE SPECIALIST &amp; WEB DESIGNER</p>
    <h1>Abdus Shakur <em>Siddiki</em></h1>
    <p class="known">Known as <span class="secret">Shakil Siddique</span>${unlocked() ? ' <a class="badge dash" href="#admin">Dashboard</a>' : ''}</p>
    <p class="about">${esc(data.profile.about)}</p>
    <div class="stage">
      <figure class="photo">${pic(data.profile.photo, 'portrait', 'Shakil Siddique')}</figure>
      <div class="code"><div class="bar" aria-hidden="true"><span></span><span></span><span></span></div>
<pre><code><i>const</i> specialist = {
  journey: <s>'Building Since 2014'</s>,
  stack: [
    <s>'WordPress &amp; Elementor'</s>,
    <s>'Shopify'</s>,
    <s>'CMS Setup'</s>
  ],
  infra: [
    <s>'Domains &amp; Hosting (2016+)'</s>,
    <s>'Digital Marketing (2021+)'</s>
  ],
  base: <s>'Dubai (Since 2021)'</s>,
  status: <s>'Available for Hire'</s>
};</code></pre></div>
      <p class="chip">Android App Builder (AI-Assisted) · Since 2024</p>
    </div>
    <div class="cta"><a class="btn go" href="#inquiry">Hire Me -&gt;</a><a class="btn ghost" href="#projects">See My Projects</a></div>
    <dl class="stats">${[data.profile.stat1, data.profile.stat2, data.profile.stat3].filter(Boolean).map(v => { const [a, b = ''] = v.split('|'); return `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`; }).join('')}</dl></section>
    <h2>My Journey</h2><p class="sub">Websites of many kinds, not only e-commerce, plus AI-assisted Android utility apps</p>
    <ol class="journey">${JOURNEY.map(([y, t]) => `<li><b>${y}</b><span>${t}</span></li>`).join('')}</ol>
    <div class="${hidden('apps') && hidden('projects') ? 'duo' : ''}"><section>${hidden('apps') ? `<h2>My Android Apps</h2>${soon('apps')}` : `<div class="head"><h2>My Android Apps</h2><a href="#apps">View all apps →</a></div><p class="sub">Swipe to see more</p>
    <div class="slider">${data.apps.map(miniCard).join('')}</div>`}
</section><section>
    ${hidden('projects') ? `<h2>My Projects</h2>${soon('projects')}` : `<div class="head"><h2>${projectsTitle()}</h2><a href="#projects">View all →</a></div><p class="sub">Web &amp; E-Commerce</p>${projectPages()}`}</section></div>
    ${hire()}`,
  apps: () => hidden('apps') ? `<h2>My Android Apps</h2>${soon('apps')}` : `<h2>My Android Apps</h2><p class="mut">Direct APK downloads. These are not Google Play releases.</p><br><div class="grid apps">${data.apps.map(appCard).join('') || '<p>No apps yet.</p>'}</div>`,
  projects: () => {
    if (hidden('projects')) return `<h2>My Projects</h2>${soon('projects')}`;
    const list = data.projects.filter(p => filter === 'All' || p.tags.some(t => t.toLowerCase() === filter.toLowerCase()));
    return `<h2>${projectsTitle()}</h2><div class="row">${['All','WordPress','Shopify','Elementor','WooCommerce'].map(f =>
      `<button class="btn ${f === filter ? 'pri' : ''}" data-filter="${f}" aria-pressed="${f === filter}">${f}</button>`).join('')}</div><br>
      <div class="grid">${list.map(projectCard).join('') || '<p class="mut">No projects in this category yet.</p>'}</div>`;
  },
  inquiry: () => inquiry(location.hash.split('/')[1]),
  admin: () => adminPanel()
};

/* ---------- detail modals ---------- */
function appDetail(a) {
  const url = safe(a.url), rows = [['Version', a.version], ['File size', a.size], ['Minimum Android', a.minAndroid], ['SHA-256', a.sha256]].filter(r => r[1]);
  return `<div class="row">${pic(a.icon, 'icon', a.name)}<div><h2 style="margin:0">${esc(a.name)}</h2><p class="mut">${esc(a.category)}</p></div></div>
  ${statusBadge(a.status)}
  ${url ? `<a class="btn pri" href="${esc(url)}" rel="noopener">⬇ Download APK</a>` : '<button class="btn" disabled>APK not published yet</button>'}
  ${a.screenshots.length ? `<div class="shots">${a.screenshots.map((s, i) => `<button data-zoom="${esc(safe(s))}"><img src="${esc(safe(s))}" alt="${esc(a.name)} screenshot ${i + 1}"></button>`).join('')}</div>` : '<p class="mut small">Screenshots coming soon.</p>'}
  <h3>About this app</h3><p class="pre">${esc(a.description)}</p>
  ${a.disclaimer ? `<p class="note pre"><strong>Scope &amp; disclaimer:</strong> ${esc(a.disclaimer)}</p>` : ''}
  <h3>What's new</h3><p class="pre mut">${esc(a.changelog || 'No changelog yet.')}</p>
  ${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}`;
}
const projectDetail = p => `${pic(p.thumb, 'thumb', p.title)}${p.demo ? '<span class="badge warn">Demo Sample</span>' : p.mockup ? '<span class="badge warn">Archive Preview / Mockup</span>' : ''}
  <h2 style="margin:0">${esc(p.title)}</h2><div class="row">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
  <p class="pre">${esc(p.description)}</p>${safe(p.url) ? `<a class="btn pri" href="${esc(safe(p.url))}" target="_blank" rel="noopener">View Live Project ↗</a>` : ''}`;

function menu(open) { document.querySelector('header').classList.toggle('open', open); $('#burger').setAttribute('aria-expanded', open); }
$('#burger').addEventListener('click', () => menu(!document.querySelector('header').classList.contains('open')));
function route() {
  const [page, id] = location.hash.slice(1).split('/');
  const modal = $('#modal');
  if ($('#zoom').open) $('#zoom').close();
  let name = views[page] ? page : 'home', item;
  if (name === 'admin' && !unlocked()) name = 'home';
  if (page === 'app') { name = 'apps'; item = hidden('apps') ? null : data.apps.find(a => a.id === id); }
  if (page === 'project') { name = 'projects'; item = hidden('projects') ? null : data.projects.find(p => p.id === id); }
  $('#view').innerHTML = views[name]();
  $('#socials').innerHTML = socials();
  $('#socials').parentElement.hidden = !$('#socials').innerHTML;
  document.querySelector('.copyr .dash')?.remove();
  if (unlocked()) document.querySelector('.copyr').insertAdjacentHTML('beforeend', ' <a class="badge dash" href="#admin">Dashboard</a>');
  $('.avail').textContent = data.profile.status;
  $('.avail').hidden = !data.profile.status;
  menu(false);
  $('#draft').hidden = !store.get(KEY);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + name));
  if (item) { $('#modalBody').innerHTML = page === 'app' ? appDetail(item) : projectDetail(item); modal.dataset.back = '#' + name; if (!modal.open) modal.showModal(); modal.scrollTop = 0; }
  else if (modal.open) { modal.dataset.back = ''; modal.close(); }
  document.querySelectorAll('.imgf').forEach(preview);
  if (page === 'contact') $('#contact')?.scrollIntoView();
  else if (name !== lastView) scrollTo(0, 0);
  lastView = name;
}

/* ---------- admin ---------- */
function openSignIn() {
  if (unlocked()) { location.hash = '#admin'; return; }
  if (store.get(SESSION)) endSession();
  if (cloud.enabled) cloud.warm();
  const m = $('#modal'); m.dataset.back = '';
  $('#modalBody').innerHTML = `<h2 style="margin:0">Admin Sign-In</h2>` + (cloud.enabled && cloud.allowed ? `
    <button type="button" class="btn pri" data-act="google">Continue with Google</button>
    <form id="login"><label>Email<input name="email" type="email" required autocomplete="username"></label>
    <label>Password<input name="pw" type="password" required minlength="6" autocomplete="current-password"></label>
    <button class="btn">Sign in with email</button></form><p class="mut small">Only the authorized Gmail account can open the panel.</p>`
    : `<p class="note">Sign-in is not set up yet. Add your Firebase settings and allowed Gmail in the config, then try again.</p>`);
  if (!m.open) m.showModal();
}
async function signedIn(run) {
  try { await run(); await synced; store.set(SESSION, String(Date.now() + HOUR)); watchSession(); $('#modal').close(); location.hash = '#admin'; }
  catch (err) { toast(err.code || err.message); }
}
let taps = [];
document.addEventListener('click', e => {
  if (!e.target.closest('.secret')) return;
  if (unlocked()) { location.hash = '#admin'; return; } // signed in: one tap on the name is enough
  const now = performance.now();
  taps = [...taps.filter(t => now - t < 1400), now];
  if (taps.length >= 5) { taps = []; openSignIn(); }
});

const field = (label, name, v, type = 'text', extra = '') => `<label>${label}${type === 'area'
  ? `<textarea name="${name}" ${extra}>${esc(v)}</textarea>` : `<input name="${name}" type="${type}" value="${esc(v)}" ${extra}>`}</label>`;
// Image field: paste a URL or pick a file. Values live in a hidden textarea, one per line.
const images = (label, name, values, max, size) => `<div class="imgf" data-max="${max}" data-size="${size}">
  <label>${label}: ${max > 1 ? 'choose files' : 'choose a file'}<input type="file" accept="image/*" ${max > 1 ? 'multiple' : ''}></label>
  <label>…or ${max > 1 ? 'one URL per line' : 'image URL'}<textarea name="${name}" rows="2" style="min-height:48px">${esc(values.filter(Boolean).join('\n'))}</textarea></label>
  <div class="prev"></div></div>`;
const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
function preview(box) {
  const list = lines(box.querySelector('textarea').value);
  box.querySelector('.prev').innerHTML = list.map((s, i) => safe(s) ? `<span><img src="${esc(safe(s))}" alt="Preview ${i + 1}"><button type="button" data-rm="${i}" aria-label="Remove image">✕</button></span>` : '').join('');
}

function adminPanel() {
  const p = data.profile, list = data[tab], isApp = tab === 'apps';
  const x = list.find(i => i.id === editing) || {};
  const form = isApp ? `
    ${field('Name', 'name', x.name, 'text', 'required')}${field('Category', 'category', x.category)}
    ${images('App icon', 'icon', [x.icon], 1, 256)}
    ${field('APK direct download link (GitHub Releases)', 'url', x.url, 'url', 'placeholder="https://github.com/USER/REPO/releases/download/v1.0/app.apk"')}
    ${images('Screenshots (up to 6)', 'screenshots', x.screenshots || [], 6, 1000)}
    ${field('Status badge', 'status', x.status ?? 'Beta / Personal Build', 'text', 'list="st"')}<datalist id="st"><option>Beta / Personal Build<option>Utility Build<option>Stable</datalist>
    ${field('Description', 'description', x.description, 'area')}${field('Scope / disclaimer', 'disclaimer', x.disclaimer, 'area')}${field('Changelog', 'changelog', x.changelog, 'area')}
    ${field('Version', 'version', x.version)}${field('File size (e.g. 14 MB)', 'size', x.size)}${field('Minimum Android (e.g. Android 8.0)', 'minAndroid', x.minAndroid)}
    ${field('SHA-256 (optional)', 'sha256', x.sha256, 'text', 'pattern="[A-Fa-f0-9]{64}" title="64 hex characters"')}` : `
    ${field('Title', 'title', x.title, 'text', 'required')}${field('Platform / tags (comma separated)', 'tags', (x.tags || []).join(', '))}
    ${images('Thumbnail / screenshot', 'thumb', [x.thumb], 1, 1200)}
    ${field('Live link', 'url', x.url, 'url')}
    <label class="check"><input type="checkbox" name="mockup" ${x.mockup ? 'checked' : ''}> Archive Preview / Mockup</label>
    ${field('Description / case study', 'description', x.description, 'area')}`;
  return `<h2>Admin panel</h2>
  <div class="row">${cloud.enabled ? '<button class="btn pri" data-act="publish">Publish to Firebase</button>' : ''}
    <button class="btn" data-act="export">Export JSON</button><label class="btn">Import JSON<input id="import" type="file" accept=".json,application/json" hidden></label>
    <button class="btn del" data-act="discard">Discard draft</button><button class="btn" data-act="lock">Lock</button></div>
  <h2>Show or hide lists</h2><form id="visibility" class="card">
    <label class="check"><input type="checkbox" name="hideApps" ${p.hideApps ? 'checked' : ''}> Hide Android apps list</label>
    <label class="check"><input type="checkbox" name="hideProjects" ${p.hideProjects ? 'checked' : ''}> Hide projects list</label>
    <button class="btn pri">Save</button><p class="mut small">Visitors see a short notice instead. Press Publish to Firebase to apply it for everyone.</p></form>
  <h2>Status &amp; hero bio</h2><form id="site" class="card">${field('Status badge', 'status', p.status)}${field('Hero bio', 'about', p.about, 'area')}<button class="btn pri">Save</button></form>
  <h2>Profile &amp; media</h2><form id="profile" class="card">
    ${images('Portrait photo', 'photo', [p.photo], 1, 1200)}<button type="button" class="btn" data-act="photo">Download compressed photo</button>
    ${[1, 2, 3].map(n => field(`Stat ${n} (value|label)`, 'stat' + n, p['stat' + n])).join('')}<p class="mut small">Contacts: only filled ones appear in the footer.</p>
    ${field('Email (also receives inquiries)', 'email', p.email, 'email')}${field('Web3Forms access key (for the inquiry form)', 'formKey', p.formKey || FORM_KEY)}${field('Facebook link', 'facebook', p.facebook)}${field('Instagram link', 'instagram', p.instagram)}
    ${field('Telegram username or link', 'telegram', p.telegram)}${field('Call number (with country code)', 'phone', p.phone, 'tel')}${field('WhatsApp username, or number with country code', 'whatsapp', p.whatsapp, 'tel')}
    ${field('Project count (empty = automatic)', 'projectCount', p.projectCount)}<button class="btn pri">Save profile</button></form>
  ${data.projects.some(i => i.demo) ? '<button class="btn del" data-act="nodemo">Remove all demo projects</button>' : ''}
  <h2>Content</h2><div class="row"><button class="btn ${isApp ? 'pri' : ''}" data-tab="apps">Android Apps</button><button class="btn ${isApp ? '' : 'pri'}" data-tab="projects">Web Projects</button></div><br>
  <div class="grid">${list.map(i => `<div class="card"><h3>${esc(i.name || i.title)}</h3><div class="row"><button class="btn" data-edit="${i.id}">Edit</button><button class="btn del" data-del="${i.id}">Delete</button></div></div>`).join('')}</div>
  <h2 id="formTitle">${editing ? 'Edit' : 'Add new'} ${isApp ? 'app' : 'project'}</h2>
  <form id="item" class="card">${form}<div class="row"><button class="btn pri">Save</button>${editing ? '<button type="button" class="btn" data-act="cancel">Cancel</button>' : ''}</div></form>`;
}

function save(next, msg = 'Saved as a local draft') {
  if (!store.set(KEY, JSON.stringify(next))) { toast('Not saved: browser storage is full or blocked. Use smaller or fewer images.'); return false; }
  data = next; toast(msg); return true;
}
async function compress(file, max) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', .8);
}
function download(name, href) { const a = Object.assign(document.createElement('a'), { download: name, href }); document.body.append(a); a.click(); a.remove(); }

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, v = Object.fromEntries(new FormData(form)), next = structuredClone(data);
  if (form.id === 'inquiry') return sendInquiry(form, v);
  if (form.id === 'login') return signedIn(() => cloud.signIn(v.email.trim(), v.pw));
  if (form.id === 'visibility') { next.profile.hideApps = 'hideApps' in v ? '1' : ''; next.profile.hideProjects = 'hideProjects' in v ? '1' : ''; if (save(next)) route(); return; }
  if (form.id === 'site') { next.profile = { ...next.profile, ...v }; if (save(next)) route(); return; }
  if (form.id === 'profile') { next.profile = { ...next.profile, ...v }; next.profile.photo = lines(v.photo)[0] || ''; if (save(next)) route(); return; }
  if (form.id === 'item') {
    if (tab === 'apps') { v.icon = lines(v.icon)[0] || ''; v.screenshots = lines(v.screenshots).slice(0, 6); }
    else { v.thumb = lines(v.thumb)[0] || ''; v.mockup = 'mockup' in v; v.tags = v.tags.split(',').map(s => s.trim()).filter(Boolean); }
    const i = next[tab].findIndex(x => x.id === editing);
    if (i < 0) next[tab].push(v); else next[tab][i] = { ...v, id: editing };
    if (save(normalize(next))) { editing = null; route(); }
  }
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-close],[data-zoom],[data-filter],[data-tab],[data-edit],[data-del],[data-rm],[data-act]');
  if (!t) return;
  const d = t.dataset;
  if ('close' in d) t.closest('dialog').close();
  else if (d.zoom) { $('#zoomImg').src = d.zoom; $('#zoom').showModal(); }
  else if (d.filter) { filter = d.filter; route(); }
  else if (d.tab) { tab = d.tab; editing = null; route(); }
  else if (d.edit) { editing = d.edit; route(); $('#formTitle').scrollIntoView(); }
  else if (d.del) { if (confirm('Delete this item?')) { const n = structuredClone(data); n[tab] = n[tab].filter(x => x.id !== d.del); if (save(n)) { if (editing === d.del) editing = null; route(); } } }
  else if (d.rm) { const box = t.closest('.imgf'), ta = box.querySelector('textarea'), l = lines(ta.value); l.splice(+d.rm, 1); ta.value = l.join('\n'); preview(box); toast('Press Save to keep this change'); }
  else if (d.act === 'google') await signedIn(cloud.google);
  else if (d.act === 'nodemo') { if (confirm('Remove all demo projects?')) { const n = structuredClone(data); n.projects = n.projects.filter(x => !x.demo); if (save(n)) { editing = null; route(); } } }
  else if (d.act === 'cancel') { editing = null; route(); }
  else if (d.act === 'lock') { store.del(SESSION); clearTimeout(expiry); if (cloud.enabled) await cloud.signOut(); location.hash = '#home'; }
  else if (d.act === 'discard') { if (confirm('Discard all unpublished changes in this browser?')) { store.del(KEY); data = structuredClone(published); editing = null; route(); } }
  else if (d.act === 'export') { const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); download('data.json', u); setTimeout(() => URL.revokeObjectURL(u), 1000); }
  else if (d.act === 'photo') { const src = lines($('#profile [name=photo]').value)[0]; if (src?.startsWith('data:')) download('profile.webp', src); else toast('Choose a photo file first'); }
  else if (d.act === 'publish') {
    t.disabled = true; toast('Publishing…');
    try { if (!await synced && !await (synced = sync())) throw new Error('Could not read the live data. Check your connection, then reload.');
      published = await cloud.publish(data); store.set(CACHE, JSON.stringify(published)); data = structuredClone(published); store.del(KEY); toast('Published'); route(); }
    catch (err) { toast('Publish failed: ' + err.message); t.disabled = false; }
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'import') {
    try { const n = normalize(JSON.parse(await t.files[0].text())); if (save(n, 'Imported as a local draft')) { editing = null; route(); } }
    catch (err) { toast('Import failed: ' + err.message); }
    t.value = '';
  } else if (t.type === 'file') {
    const box = t.closest('.imgf'), ta = box.querySelector('textarea'), max = +box.dataset.max;
    try {
      const added = await Promise.all([...t.files].map(f => compress(f, +box.dataset.size)));
      ta.value = (max === 1 ? added.slice(0, 1) : [...lines(ta.value), ...added].slice(0, max)).join('\n');
      preview(box); toast('Image ready. Press Save.');
    } catch { toast('Could not read that image'); }
    t.value = '';
  }
});
document.addEventListener('input', e => { const box = e.target.closest('.imgf'); if (box && e.target.tagName === 'TEXTAREA') preview(box); });
document.addEventListener('scroll', e => {
  const box = e.target;
  if (box.classList?.contains('pages')) $('#pageNo') && ($('#pageNo').textContent = `${Math.round(box.scrollLeft / (box.clientWidth + 12)) + 1} / ${box.children.length}`);
}, true);
$('#modal').addEventListener('close', () => { const back = $('#modal').dataset.back; if (back && /^#(app|project)\//.test(location.hash)) location.hash = back; });

// Paint at once from the saved copy (or data.json), then refresh from Firebase in the background.
const CACHE = 'portfolio-cache-v1';
let synced = Promise.resolve(true);
async function sync() {
  try {
    const remote = await cloud.load();
    if (!remote) return true; // nothing published yet
    const next = normalize(remote), changed = JSON.stringify(next) !== JSON.stringify(published);
    store.set(CACHE, JSON.stringify(next));
    if (!changed) return true;
    published = next;
    if (!store.get(KEY)) { data = structuredClone(next); if (!/^#(inquiry|admin)/.test(location.hash)) route(); }
    return true;
  } catch (err) { console.warn(err); return false; }
}
async function start() {
  const file = async () => (await fetch('data.json', { cache: 'no-cache' })).json();
  if (cloud.enabled) try { published = normalize(JSON.parse(store.get(CACHE))); } catch {}
  if (!published) try { published = normalize(await file()); }
  catch (err) { $('#view').textContent = 'Could not load data.json. Serve this folder over http (GitHub Pages or "python3 -m http.server"), not by opening the file.'; return; }
  data = structuredClone(published);
  const draft = store.get(KEY);
  if (draft) try { data = normalize(JSON.parse(draft)); } catch { store.del(KEY); }
  $('#year').textContent = new Date().getFullYear();
  addEventListener('hashchange', route);
  route();
  if (cloud.enabled) synced = sync();
  if (unlocked()) { watchSession(); if (cloud.enabled) cloud.warm(); } else endSession();
}
start();
