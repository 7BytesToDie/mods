(async () => {
const $ = id => document.getElementById(id);
// Every mod has its own page, such as /mods/xfx/, which site/build.py writes. The links between them load nothing: go() swaps the view.
const ROOT = new URL('.', document.currentScript.src).href;
const pathTo = (m, r) => ROOT + m.id + '/' + (r ? '#' + r.id : '');
for (const a of document.querySelectorAll('a[href]')) a.href = a.href;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rich = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const KIND = {new: 'New', improved: 'Improved', fixed: 'Fixed', compat: 'Game update', changed: 'Changed', removed: 'Removed'};
const still = matchMedia('(prefers-reduced-motion:reduce)');
const TAU = Math.PI * 2;

let data;
try { data = await (await fetch(ROOT + 'data.json')).json(); }
catch { $('read').textContent = 'The release history did not load. Reload the page to try again.'; return; }

const mods = data.mods, all = data.releases, byId = {}, byRelease = {};
const byDir = {};
for (const m of mods) { byId[m.id] = m; if (m.dir) byDir[m.dir.toLowerCase()] = m; m.ring = -1; m.rel = all.filter(r => r.m === m.id); }
for (const r of all) {
  r.id = r.m + '-' + r.v.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  r.mod = byId[r.m];
  r.n = r.c.filter(b => b[0] !== 'h').length;
  const size = r.c.reduce((sum, b) => sum + b[1].length, 0);
  r.w = Math.min(1, Math.max(0.12, Math.log(size / 25) / Math.log(200)));
  byRelease[r.id] = byRelease[r.mod.dir.toLowerCase() + '-' + r.v.toLowerCase()] = r;
}
// The main mods always get a ring on the disk, the others only if they ever had a big release.
// The order in mods.json: the most important mod gets the outermost ring.
const BIG = .55;
const rings = mods.filter(m => m.rel.length && (m.main || m.rel.some(r => r.w > BIG))).reverse();
rings.forEach((m, i) => { m.ring = i; });
const day = (d, o = {day: 'numeric', month: 'short', year: 'numeric'}) =>
  d ? new Date(d + 'T12:00').toLocaleDateString('en-GB', o) : 'Before July 2026';
// Where to download a mod. Every place gets the same treatment.
const stores = m => [['Nexus Mods', m.nexus], ['7daystodiemods.com', m.sdtdmods]]
  .filter(([, url]) => /^https:\/\//.test(url || '')).map(([name, url]) => [name, esc(url)]);
const first = r => (r.c.find(b => b[0] !== 'h') || ['', ''])[1];
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const mix = t => `rgb(${47 - 2 * t | 0},${230 + 10 * t | 0},${245 - 107 * t | 0})`;

/* ---------- Home ---------- */
const needs = m => {
  const uses = mods.filter(x => x.needs === m.id && x.main).map(x => x.name);
  const text = m.needs ? `Needs ${byId[m.needs].name}` : uses.length ? `Needed by ${uses.join(' and ')}` : '';
  return text && `<small>${esc(text)}</small>`;
};
const version = m => m.rel.length ? `${esc(m.rel[0].v)}<small>${day(m.rel[0].d)}<br>${count(m.rel.length, 'release')}</small>` : '';
// The mod's own ring from the disk, newest release first from the top.
const ring = m => {
  const n = m.rel.length || 24, step = 360 / n, at = a => `${(100 + 78 * Math.sin(a * TAU / 360)).toFixed(1)} ${(100 - 78 * Math.cos(a * TAU / 360)).toFixed(1)}`;
  const arcs = Array.from({length: n}, (_, i) => `<path d="M${at(i * step + 1.4)}A78 78 0 ${+(n === 1)} 1 ${at((i + 1) * step - 1.4)}" opacity="${m.rel[i] ? (.2 + .8 * m.rel[i].w ** 1.6).toFixed(2) : .22}"/>`);
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="62" fill="url(#halo)"/><g fill="none" stroke="url(#seg)" stroke-width="22">${arcs.join('')}</g></svg>`;
};
const main = mods.filter(m => m.main);
$('stars').innerHTML = main.slice(0, 3).map(m => `<a href="${pathTo(m)}">${ring(m)}<h3>${esc(m.name)}</h3><p>${esc(m.tag)}</p>${needs(m)}${m.rel.length ? `<div class="ver">${esc(m.rel[0].v)}<small>${day(m.rel[0].d)}, ${count(m.rel.length, 'release')}</small></div>` : ''}</a>`).join('');
$('list').innerHTML = main.slice(3).map(m => `<a class="row" href="${pathTo(m)}"><div><h3>${esc(m.name)}</h3><p>${esc(m.tag)}</p>${needs(m)}</div>
  <div class="bits" aria-hidden="true">${m.rel.map((r, i) => `<i style="--h:${r.w * 100 | 0}%;--c:${mix(1 - i / m.rel.length)}"></i>`).join('')}</div>
  <div class="ver">${version(m)}</div></a>`).join('');
$('older').innerHTML = mods.filter(m => !m.main).map(m => `<a href="${pathTo(m)}"><h3>${esc(m.name)}</h3><p>${esc(m.tag)}</p></a>`).join('');
const recent = all.filter(r => r.d).sort((a, b) => b.d.localeCompare(a.d));
$('feed').innerHTML = recent.slice(0, 8).map(r =>
  `<a href="${pathTo(r.mod, r)}"><time datetime="${r.d}"><b>${day(r.d, {day: 'numeric'})}</b>${day(r.d, {month: 'short', year: 'numeric'})}</time>
  <div><h3>${esc(r.mod.name)} ${esc(r.v)}</h3><p>${rich(first(r))}</p></div></a>`).join('');

/* ---------- Mod page ---------- */
let mod = null, shownMod = null, kind = 'all';
const seen = id => { try { return localStorage.getItem('have-' + id) || ''; } catch { return ''; } };
function body(r) {
  let last = '';
  return r.c.filter(b => kind === 'all' || b[0] === kind).map(([k, text]) => {
    if (k === 'h') { last = ''; return `<h4>${rich(text)}</h4>`; }
    const label = KIND[k] && k !== last ? KIND[k] : '';
    last = k;
    return `<div><span class="${k}">${label}</span><p>${rich(text)}</p></div>`;
  }).join('');
}
function log(open) {
  const have = mod.rel.findIndex(r => r.v === $('have').value);
  const list = have < 0 ? mod.rel : mod.rel.slice(0, have);
  const shown = list.filter(r => kind === 'all' || r.c.some(b => b[0] === kind));
  const tally = k => list.reduce((sum, r) => sum + r.c.filter(b => b[0] === k).length, 0);
  $('sum').innerHTML = [[list.length, (list.length === 1 ? 'release' : 'releases') + (have < 0 ? '' : ' to catch up on')], [tally('new'), 'new'], [tally('improved'), 'improved'], [tally('fixed'), 'fixed']]
    .map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('');
  const major = v => parseInt(v, 10);
  const jumps = have < 0 ? [] : list.filter((r, i) => major(r.v) > major((list[i + 1] || mod.rel[have]).v));
  $('note').innerHTML = have < 0 ? 'Pick yours and you only see what changed since.'
    : !list.length ? 'You have the latest version. Go play.'
    : jumps.length ? 'Read the major versions first, they can change an existing setup: ' + jumps.map(r => `<a href="${pathTo(r.mod, r)}">${esc(r.v)}</a>`).join(', ') + '.'
    : 'No major version in between.';
  $('log').innerHTML = shown.map((r, i) => `<details id="r-${r.id}" ${open === r.id || (!open && i < 2) || kind !== 'all' ? 'open' : ''}>
    <summary><h3>${esc(r.v)}</h3><span>${day(r.d)}</span><span>${count(r.n, 'change')}</span>${r.game ? `<span>Game version ${esc(r.game)}</span>` : ''}</summary><div class="notes">${body(r)}</div></details>`).join('');
}
function tab(name) {
  for (const t of ['about', 'changes']) {
    $('tab-' + t).hidden = t !== name;
    $('tabs').querySelector(`[data-tab=${t}]`).setAttribute('aria-pressed', t === name);
  }
}
$('tabs').onclick = e => { if (e.target.dataset.tab) tab(e.target.dataset.tab); };
// The description comes from nexus/descriptions, turned into HTML by site/bbcode.py.
function about(m, release) {
  $('tabs').hidden = !m.about || !m.rel.length;
  $('readme').hidden = !m.readme;
  $('readme').href = pathTo(m) + 'readme/';
  $('prose').innerHTML = (m.about || '').replaceAll('href="../', `href="${ROOT}`);
  $('more').innerHTML = 'This mod is also on ' + stores(m).map(([name, url]) => `<a href="${url}">${name}</a>`).join(' and ') + '.';
  tab(release || !m.about ? 'changes' : 'about');
}
function openMod(m, release) {
  if (shownMod !== m || release) {
    shownMod = mod = m;
    kind = 'all';
    $('have').innerHTML = '<option value="">Show me everything</option>' + m.rel.map(r => `<option>${esc(r.v)}</option>`).join('');
    $('have').value = release ? '' : m.rel.some(r => r.v === seen(m.id)) ? seen(m.id) : '';
    chips();
  }
  log(release);
}
function chips() {
  const has = new Set(mod.rel.flatMap(r => r.c.map(b => b[0])));
  $('chips').innerHTML = [['all', 'Everything'], ...Object.entries(KIND).filter(([k]) => has.has(k))]
    .map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${t}</button>`).join('');
}
$('chips').onclick = e => {
  const k = e.target.dataset.k;
  if (k) { kind = k; chips(); $('chips').querySelector(`[data-k=${k}]`).focus(); log(); }
};
$('have').onchange = () => { try { localStorage.setItem('have-' + mod.id, $('have').value); } catch {} log(); };

/* ---------- Readout and routing ---------- */
let pick = null;
function read(r, link) {
  pick = r;
  $('read').innerHTML = `<b>${esc(r.mod.name)} ${esc(r.v)}</b>${day(r.d)}, ${count(r.n, 'change')}. ${rich(first(r).length > 110 ? first(r).slice(0, 105).replace(/\s\S*$/, '') + '...' : first(r)).replace(/`/g, '')}<br>${link ? `<a href="${pathTo(r.mod, r)}">Read the notes</a>` : ''}<small>${mod && mod.ring >= 0 ? 'The bright ring is this mod. Each segment is a release.' : 'Each ring is a mod, each segment a release. Brighter means more changed.'}</small>`;
}
function buttons(m) {
  if (!m) return `<a class="main" href="${ROOT}#mods">Browse the mods</a><a href="${ROOT}#latest">Latest releases</a>`;
  return '<span>Get it on</span>' + stores(m).map(([name, url]) => `<a class="main" href="${url}">${name}</a>`).join('')
    + (m.needs ? `<a href="${pathTo(byId[m.needs])}">Needs ${esc(byId[m.needs].name)}</a>` : '');
}
function route(initial) {
  // Nexus links name the repo folder, such as /mods/#XFX-changelog. Older ones name a version too, such as /mods/#XFX-4.0.1.
  const page = byId[location.href.replace(/[?#].*/, '').slice(ROOT.length).split('/')[0]];
  const hash = decodeURIComponent(location.hash.slice(1)).toLowerCase(), r = byRelease[hash];
  const full = /(^|-)changelog$/.test(hash);
  const m = r ? r.mod : byId[hash] || byDir[hash.replace(/-(changelog|[\d.]+[^-]*)$/, '')] || page;
  if (m && (m !== page || byId[hash])) try { history.replaceState(history.state, '', pathTo(m, r) + (full ? '#changelog' : '')); } catch {}
  document.body.classList.toggle('mod', !!m);
  $('home-view').hidden = !!m; $('mod-view').hidden = !m || !m.rel.length && !m.about;
  $('title').textContent = m ? m.name : 'BYTEBLAZAR';
  $('lead').textContent = m ? m.tag : LEAD;
  $('go').innerHTML = buttons(m);
  document.title = m ? `${m.name} - 7 Days to Die mod by BYTEBLAZAR` : "BYTEBLAZAR's 7 Days to Die mods";
  mod = m || null;
  focus(m ? m.ring : -1);
  if (m) about(m, r || hash && !byId[hash]);
  if (m && !m.rel.length) { pick = null; $('read').textContent = 'No changelog here yet.'; scrollTo(0, 0); return; }
  read(r || (m ? m.rel[0] : recent[0]), true);
  if (m) {
    openMod(m, r && r.id);
    if (r) requestAnimationFrame(() => $('r-' + r.id).scrollIntoView());
    else if (full) requestAnimationFrame(() => $('mod-view').scrollIntoView());
    else scrollTo(0, 0);
  } else {
    if (['mods', 'latest', 'about'].includes(hash)) $(hash).scrollIntoView();
    else if (!initial) scrollTo(0, 0);
  }
}
const LEAD = $('lead').dataset.home || $('lead').textContent;
function show() { route(); if (still.matches) { Object.assign(cam, goal()); draw(0); } }
function go(url) {
  try {
    if (url !== location.href) { history.replaceState({y: scrollY}, ''); history.pushState(null, '', url); }
  } catch { location.hash = url.split('#')[1] || url.slice(ROOT.length).replace(/\/$/, ''); return; }
  show();
}

/* ---------- Search ---------- */
const lines = all.flatMap(r => r.c.filter(b => b[0] !== 'h').map(b => ({r, text: b[1], low: b[1].toLowerCase()})));
let at = -1;
function search() {
  const q = $('q').value.trim().toLowerCase(), box = $('hits');
  at = -1;
  if (q.length < 2) { box.hidden = true; return; }
  const words = q.split(/\s+/);
  const named = mods.filter(m => m.name.toLowerCase().includes(q));
  const versions = all.filter(r => words.length > 1 && (r.mod.name + ' ' + r.v).toLowerCase().includes(q)).slice(0, 5);
  const found = lines.filter(l => words.every(w => l.low.includes(w)));
  const glow = text => {
    const i = Math.max(0, text.toLowerCase().indexOf(words[0])), from = Math.max(0, i - 60);
    const cut = (from ? '...' : '') + text.slice(from, from + 190) + (text.length > from + 190 ? '...' : '');
    const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
    let out = '', end = 0;
    for (const hit of cut.matchAll(re)) { out += esc(cut.slice(end, hit.index)) + `<mark>${esc(hit[0])}</mark>`; end = hit.index + hit[0].length; }
    return out + esc(cut.slice(end));
  };
  box.innerHTML = named.map(m => `<a href="${pathTo(m)}"><b>${esc(m.name)}</b>${esc(m.tag)}</a>`).join('')
    + versions.map(r => `<a href="${pathTo(r.mod, r)}"><b>${esc(r.mod.name)} ${esc(r.v)}</b>${day(r.d)}</a>`).join('')
    + found.slice(0, 30).map(l => `<a href="${pathTo(l.r.mod, l.r)}"><b>${esc(l.r.mod.name)} ${esc(l.r.v)}</b>${glow(l.text)}</a>`).join('')
    + (found.length > 30 ? `<p>${found.length - 30} more. Add a word to narrow it down.</p>` : '')
    || '<p>Nothing in any changelog mentions that.</p>';
  box.hidden = false; box.scrollTop = 0;
}
$('q').oninput = search;
$('q').onfocus = search;
$('q').onkeydown = e => {
  const links = [...$('hits').querySelectorAll('a')];
  if (e.key === 'Escape') { $('hits').hidden = true; return; }
  if (e.key === 'Enter' && !$('hits').hidden && links.length) { e.preventDefault(); links[Math.max(0, at)].click(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || !links.length) return;
  e.preventDefault();
  at = (at + (e.key === 'ArrowDown' ? 1 : links.length - (at < 0 ? 0 : 1))) % links.length;
  links.forEach((a, i) => a.classList.toggle('on', i === at));
  links[at].scrollIntoView({block: 'nearest'});
};
addEventListener('click', e => {
  if (e.target.closest('#hits a')) { $('hits').hidden = true; $('q').value = ''; $('q').blur(); }
  else if (!e.target.closest('.chin')) $('hits').hidden = true;
  const a = e.target.closest('a[href]');
  if (a && a.href.startsWith(ROOT) && !/\/(readme|logocd)\/$/.test(a.href) && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) { e.preventDefault(); go(a.href); }
});

/* ---------- The disk: one ring per mod, one segment per release ---------- */
const hero = $('hero'), cv = $('disk'), g = cv.getContext('2d');
const BITS = [...'byteblazar'].flatMap(c => [...c.charCodeAt(0).toString(2).padStart(8, '0')].map(Number));
const INNER = 0.33, STEP = 0.67 / Math.max(1, rings.length - 1), WIDE = STEP * 0.7;
const ringR = i => INNER + i * STEP;
const spin = rings.map((m, i) => i * 0.7);
const jet = Array.from({length: 90}, () => ({a: Math.random() * TAU, z: Math.random(), s: 0.12 + Math.random() * 0.4}));
const cam = {x: 0, y: 0, k: 1, f: 0};
let W = 0, H = 0, R = 1, focused = -1, hover = null, mouse = null, px = 0, py = 0, flare = 0, seenAt = 0, visible = true, glow, core, disk;

function focus(i) { focused = i; flare = 1; }
function goal() {
  const wide = W > 860, m = focused >= 0;
  const x = wide ? W * (m ? 0.74 : 0.735) : W / 2, y = wide ? H * 0.45 : H * (m ? 0.21 : 0.33);
  const base = wide ? Math.min(W * 0.32, H * 0.50) : m ? Math.min(W * 0.46, 175) : Math.min(W * 0.60, H * 0.36);
  // A chosen mod's ring is scaled to the same size on screen, whichever ring it is.
  return {x, y, k: m ? base * 0.86 / ringR(focused) : base, f: m ? 1 : 0};
}
function sprites() {
  const make = stops => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), q = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    stops.forEach(([o, s]) => q.addColorStop(o, s)); x.fillStyle = q; x.fillRect(0, 0, 256, 256); return c;
  };
  glow = make([[0, '#14b4f0b0'], [.35, '#0a86bd55'], [1, '#0891c800']]);
  core = make([[0, '#ffffff'], [.36, '#f0ffff'], [.48, '#74f4ff'], [.7, '#12b8f290'], [1, '#0891c800']]);
}
function size() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  W = hero.clientWidth; H = hero.clientHeight;
  cv.width = W * ratio; cv.height = H * ratio; g.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (!cam.x || still.matches) Object.assign(cam, goal());
  if (still.matches) draw(0);
}
function place(i) { // Rings sit at different depths, so they shift against each other as the view moves.
  const depth = (i - 3) * 0.010;
  return [cam.x + px * depth * cam.k, cam.y + py * depth * cam.k];
}
function segment(m, i) {
  const n = m.rel.length, part = TAU / n, gap = Math.min(part * 0.22, 0.012 / ringR(m.ring) + 0.008);
  const from = spin[m.ring] - Math.PI / 2 + i * part;
  return [from + gap / 2, from + part - gap / 2];
}
function find(x, y) {
  for (const m of rings) {
    if (focused >= 0 && focused !== m.ring) continue;
    const [cx, cy] = place(m.ring), r = Math.hypot(x - cx, y - cy) / cam.k;
    if (Math.abs(r - ringR(m.ring)) > STEP / 2) continue;
    const a = ((Math.atan2(y - cy, x - cx) + Math.PI / 2 - spin[m.ring]) % TAU + TAU) % TAU;
    return m.rel[Math.min(m.rel.length - 1, a / TAU * m.rel.length | 0)];
  }
  return null;
}
function draw(t) {
  const {x, y, k} = cam, beat = still.matches ? 1 : 1 + 0.05 * Math.sin(t / 700) * Math.sin(t / 1130) + flare * 0.35;
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.fillStyle = '#020608'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const halo = k * 2.9 * beat; g.globalAlpha = 0.55; g.drawImage(glow, x - halo / 2, y - halo / 2, halo, halo);

  disk = g.createLinearGradient(x - k * .95, 0, x + k * .95, 0);
  disk.addColorStop(0, '#16d8ff'); disk.addColorStop(.42, '#3df5f5'); disk.addColorStop(.64, '#2df09a'); disk.addColorStop(1, '#1fd65f');
  g.strokeStyle = disk;
  for (const m of rings) {
    const [cx, cy] = place(m.ring), r = ringR(m.ring) * k, dim = (m.main || focused === m.ring ? 1 : 0.55) * (1 - cam.f * (focused === m.ring || focused < 0 ? 0 : 0.86));
    m.rel.forEach((rel, i) => {
      const [a, b] = segment(m, i), hot = rel === hover || (rel === pick && !hover);
      // The side turning towards the viewer looks brighter, as in a real disk.
      const near = 1 - 0.28 * Math.cos((a + b) / 2);
      g.beginPath(); g.arc(cx, cy, r, a, b);
      g.lineWidth = WIDE * k; g.globalAlpha = hot ? 1 : Math.min(1, (0.10 + 0.82 * rel.w ** 1.6) * near) * dim; g.stroke();
      if (hot || rel.w > BIG) { g.lineWidth = WIDE * k * (hot ? 1.9 : 1.55); g.globalAlpha = (hot ? .42 : .13) * dim; g.stroke(); }
      if (hot) { g.strokeStyle = '#fff'; g.lineWidth = WIDE * k; g.globalAlpha = .75; g.stroke(); g.strokeStyle = disk; }
    });
  }
  // The name in ASCII bits, on the innermost ring.
  g.lineWidth = .018 * k;
  BITS.forEach((bit, i) => {
    const a = i / 80 * TAU - Math.PI / 2 - spin[0] * .4;
    g.globalAlpha = bit ? .85 : .16; g.beginPath(); g.arc(x, y, .262 * k, a, a + TAU / 80 * .66); g.stroke();
  });
  // The jet points straight at the viewer: matter leaves the core and streams past.
  g.lineCap = 'round';
  for (const p of jet) {
    const near = p.z ** 2.4, r0 = (.1 + near * 2.4) * k, r1 = r0 + (.02 + near * .28) * k;
    g.strokeStyle = near > .3 ? '#d8fdff' : '#59e9ff'; g.lineWidth = .6 + near * 2.2; g.globalAlpha = Math.min(1, p.z * 3) * (1 - p.z) * .75;
    g.beginPath(); g.moveTo(x + Math.cos(p.a) * r0, y + Math.sin(p.a) * r0); g.lineTo(x + Math.cos(p.a) * r1, y + Math.sin(p.a) * r1); g.stroke();
  }
  g.lineCap = 'butt'; g.fillStyle = '#d5fdff';
  [[-26, .95], [153, .78], [-72, .5], [62, .58], [198, .52], [24, .4], [240, .6], [109, .42]].forEach(([deg, len], i) => {
    const a = deg * Math.PI / 180, l = len * k * beat, w = (i < 2 ? .02 : .011) * k;
    const q = g.createLinearGradient(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
    q.addColorStop(0, '#ffffffdd'); q.addColorStop(.45, '#b8fbff70'); q.addColorStop(1, '#7df2ff00');
    g.fillStyle = q; g.globalAlpha = .8; g.beginPath();
    g.moveTo(x - Math.sin(a) * w, y + Math.cos(a) * w); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineTo(x + Math.sin(a) * w, y - Math.cos(a) * w); g.fill();
  });
  g.globalAlpha = 1; const c = Math.min(k * .56, H * .3) * beat; g.drawImage(core, x - c / 2, y - c / 2, c, c);
}
function frame(t) {
  const dt = Math.min(.05, (t - seenAt) / 1000 || 0); seenAt = t;
  if (!visible) return;
  const to = goal(), ease = 1 - Math.exp(-dt * 4.5);
  for (const key in cam) cam[key] += (to[key] - cam[key]) * ease;
  px += ((mouse ? (mouse.x / W - .5) * 2 : Math.sin(t / 4100) * .5) - px) * ease;
  py += ((mouse ? (mouse.y / H - .5) * 2 : Math.cos(t / 5300) * .5) - py) * ease;
  flare *= Math.exp(-dt * 2.6);
  // Inner rings orbit faster (Kepler). The disk holds still while someone is aiming at it.
  if (!hover) rings.forEach((m, i) => { spin[i] += dt * .016 * ringR(i) ** -1.5; });
  for (const p of jet) if ((p.z += dt * p.s) > 1) { p.z = 0; p.a = Math.random() * TAU; }
  draw(t); requestAnimationFrame(frame);
}
function aim(e) {
  const box = cv.getBoundingClientRect(); mouse = {x: e.clientX - box.left, y: e.clientY - box.top};
  const hit = e.target.closest('a,input') ? null : find(mouse.x, mouse.y);
  if (hit !== hover) { hover = hit; hero.classList.toggle('hot', !!hit); if (hit) read(hit, true); if (still.matches) draw(0); }
  return hit;
}
hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') aim(e); });
hero.addEventListener('pointerleave', () => { mouse = null; hover = null; hero.classList.remove('hot'); if (still.matches) draw(0); });
hero.addEventListener('click', e => {
  if (e.target.closest('a')) return;
  const hit = aim(e);
  if (!hit) return;
  flare = 1;
  // A finger covers what it taps, so a tap selects and the link opens it.
  if (e.pointerType === 'mouse') go(pathTo(hit.mod, hit)); else { hover = null; mouse = null; }
});
sprites();
new ResizeObserver(size).observe(hero);
new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was && !still.matches) requestAnimationFrame(frame); }).observe(hero);
addEventListener('popstate', e => { show(); if (e.state) scrollTo(0, e.state.y); });
size(); route(true);
if (still.matches) draw(0); else requestAnimationFrame(frame);
})();
