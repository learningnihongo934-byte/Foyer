/* Foyer UI. Desktop mode (Playnite-style panels) and Fullscreen mode (couch carousel). Plain DOM, no framework. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clean = (kids) => kids.flat(Infinity).filter((c) => c != null && c !== false && c !== '');
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of clean(kids)) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const fill = (el, ...kids) => { el.replaceChildren(...clean(kids).map((c) => (c.nodeType ? c : document.createTextNode(String(c))))); return el; };
const svg = (d, vb = '0 0 24 24') => `<svg class="i" viewBox="${vb}"><path d="${d}"/></svg>`;
const I = {
  library: svg('M4 4h4v16H4zm6 0h4v16h-4zm6.6.6l3.8 1 -3.7 15.4-3.9-1z'),
  nintendo: svg('M8 3h8a5 5 0 015 5v8a5 5 0 01-5 5H8a5 5 0 01-5-5V8a5 5 0 015-5zm0 2a3 3 0 00-3 3v8a3 3 0 003 3h3V5zm5 0v14h3a3 3 0 003-3V8a3 3 0 00-3-3zm3 7.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM8 7a1.5 1.5 0 110 3 1.5 1.5 0 010-3z'),
  settings: svg('M19.4 13a7.5 7.5 0 000-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 00-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 00-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 000 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 001.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 001.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z'),
  tv: svg('M3 5h18v12H3zm2 2v8h14V7zm3 12h8v2H8z'),
  add: svg('M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z'),
  details: svg('M3 5h6v2H3zm0 4h6v2H3zm0 4h6v2H3zm0 4h6v2H3zM11 5h10v14H11z'),
  grid: svg('M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z'),
  list: svg('M4 5h16v2H4zm0 6h16v2H4zm0 6h16v2H4z'),
  filter: svg('M3 5h18l-7 8v6l-4-2v-4z'),
  play: svg('M7 4.5v15l12-7.5z'),
  star: svg('M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z'),
  starO: svg('M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8zm0 4.6l-1.6 3.4-3.7.5 2.7 2.5-.7 3.7 3.3-1.8 3.3 1.8-.7-3.7 2.7-2.5-3.7-.5z'),
  more: svg('M5 10a2 2 0 110 4 2 2 0 010-4zm7 0a2 2 0 110 4 2 2 0 010-4zm7 0a2 2 0 110 4 2 2 0 010-4z'),
  chev: svg('M7 9l5 5 5-5z'),
  soundOn: svg('M4 9v6h4l5 4V5L8 9zm12.5 3a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a7 7 0 010 13.4v2.1a9 9 0 000-17.6z'),
  soundOff: svg('M4 9v6h4l5 4V5L8 9zm16.6 3l2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4z'),
  pause: svg('M7 5h4v14H7zm6 0h4v14h-4z'),
};
const SEARCH_SVG = '<svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4.5 4.5"/></svg>';
const BACK_SVG = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';

// ---------- state ----------
let L = { games: [], launchers: [], systems: {} };
let S = { favorites: [], collections: {}, hidden: [], play: {}, launchMode: {}, settings: {}, ui: {} };
let running = [];
const UI = { mode: 'desktop', section: 'library', view: 'details', group: 'store', sort: 'name', filter: 'all', explorer: true, collapsed: [], fsCat: 'recent' };
let query = ''; let selected = null; let pageId = null;
const detailsCache = new Map();
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';
const saveUI = () => foyer.setState({ ui: { ...UI, collapsed: UI.collapsed } });

// ---------- helpers ----------
const fileUrl = (p) => (!p ? null : p.startsWith('/') ? 'foyer://file/' + encodeURIComponent(p) : p);
const byId = (id) => L.games.find((g) => g.id === id);
const isFav = (id) => S.favorites.includes(id);
const visibleGames = () => L.games.filter((g) => !S.hidden.includes(g.id));
const isRunning = (id) => running.some((r) => r.id === id);
const NATIVE_TIME = new Set(['steam', 'epic', 'gog', 'amazon', 'heroic']);
function stats(g) {
  const p = S.play[g.id] || {};
  const native = NATIVE_TIME.has(g.source) ? g.playtime || 0 : 0;
  return { minutes: Math.max(native, p.minutes || 0), last: Math.max(g.lastPlayed || 0, p.lastPlayed || 0), launches: p.launches || 0 };
}
function fmtTime(m) { if (!m) return null; if (m < 60) return `${m} min`; const hr = Math.floor(m / 60); return hr >= 100 ? `${hr} hours` : `${hr}h ${m % 60 ? (m % 60) + 'm' : ''}`.trim(); }
function ago(t) {
  if (!t) return null; const s = (Date.now() - t) / 1000;
  if (s < 90) return 'Just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  const d = Math.round(s / 86400); if (d === 1) return 'Yesterday'; if (d < 30) return `${d} days ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
const fmtSize = (b) => (!b ? null : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const SYS_SHORT = { nes: 'NES', snes: 'SNES', gb: 'GB', gbc: 'GBC', gba: 'GBA', n64: 'N64', nds: 'DS', gamecube: 'GC', wii: 'Wii', switch: 'Switch' };
const groupOf = (g) => (g.source === 'rom' ? 'Nintendo' : g.sourceLabel);
const SWATCH = { Steam: '#5c9fd6', 'Epic Games': '#c9c9c9', GOG: '#a463c9', 'Battle.net': '#3aa0e8', Ubisoft: '#4f7de0', EA: '#e25a4f', HoYoPlay: '#e6b84d', PlayCover: '#7fb8b0', Mac: '#9aa0a8', Nintendo: '#e4473b', 'Amazon Games': '#f0a030', 'Wine wrapper': '#b07a4f', 'Added by you': '#6c727a' };
const pickOf = (g) => Math.min((S.installPick || {})[g.id] || 0, (g.installs?.length || 1) - 1);
const instOf = (g) => g.installs?.[pickOf(g)] || g;
function launcherName(g, mode) {
  const inst = instOf(g); const spec = inst.launch?.[mode] || inst.launch?.store;
  if (!spec) return '';
  if (spec.type === 'builtin') return 'Foyer';
  if (spec.type === 'dolphin') return 'Dolphin';
  if (spec.type === 'ryujinx') return L.emulators?.switchName || 'Hinge';
  if (mode === 'direct') return 'Direct';
  if (inst.via === 'Heroic') return 'Heroic';
  return ({ steam: 'Steam', epic: 'Epic', gog: 'GOG Galaxy', battlenet: 'Battle.net', ubisoft: 'Ubisoft Connect', ea: 'EA app', hoyoplay: 'HoYoPlay' })[g.source] || '';
}
const hasModes = (g) => { const i = instOf(g); return !!(i.launch?.store && i.launch?.direct && JSON.stringify(i.launch.store) !== JSON.stringify(i.launch.direct)); };
const modeOf = (g) => (hasModes(g) ? S.launchMode[g.id] || S.settings.defaultLaunch || 'store' : 'store');
const subline = (g) => { const st = stats(g); return [g.source === 'rom' ? g.sourceLabel : null, fmtTime(st.minutes), st.last ? ago(st.last) : null].filter(Boolean).join(' · ') || (g.via || g.sourceLabel); };

// ---------- art ----------
const probes = new Map();
function probe(url) {
  if (!probes.has(url)) probes.set(url, new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth > 2); i.onerror = () => res(false); i.src = url; }));
  return probes.get(url);
}
async function first(urls) { for (const u of urls) if (u && (await probe(u))) return u; return null; }
function artOf(g) {
  const a = g.art || {}; const s = g.steamAppId ? `${CDN}/${g.steamAppId}` : null;
  return {
    cover: [a.custom, a.cover, s && `${s}/library_600x900.jpg`].map(fileUrl),
    wide: [a.header, s && `${s}/header.jpg`].map(fileUrl),
    hero: [a.hero, s && `${s}/library_hero.jpg`].map(fileUrl),
    logo: [a.logo, s && `${s}/logo.png`].map(fileUrl),
    icon: fileUrl(a.icon),
  };
}
const tints = new Map();
function iconTint(url) { // average colour of an app icon, for its placeholder card
  if (!tints.has(url)) tints.set(url, new Promise((res) => {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } res(n ? [r / n, g / n, b / n] : null); } catch { res(null); } };
    i.onerror = () => res(null); i.src = url;
  }));
  return tints.get(url);
}
function hue(str) { let x = 0; for (const c of str) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; }
async function fillCover(box, g) {
  const a = artOf(g); const t = (box._t = (box._t || 0) + 1);
  const put = (el) => { if (box._t === t) { const v = box.querySelector('video'); fill(box, el, v); } };
  box.classList.toggle('pixel', false);
  const c = await first(a.cover);
  if (c) return put(h('img', { src: c, alt: '', loading: 'lazy' }));
  const mini = box.classList.contains('ic');
  if (a.icon && (await probe(a.icon))) {
    const rgb = await iconTint(a.icon);
    const bgc = rgb ? `rgb(${rgb.map((v) => Math.round(v * 0.45)).join(',')})` : 'var(--s3)';
    return put(h('div', { class: `ph${mini ? ' mini' : ''}`, style: { background: bgc } }, h('img', { src: a.icon, alt: '' }), mini ? null : h('div', { class: 'pt' }, g.title)));
  }
  if (mini) { const w0 = await first(a.wide); if (w0) return put(h('img', { src: w0, alt: '', style: { objectPosition: '30% 50%' } })); return put(h('div', { class: 'ph mini', style: { background: `hsl(${hue(g.title)} 26% 30%)` } }, h('div', { class: 'pt' }, g.title.slice(0, 1)))); }
  const w = await first(a.wide);
  if (w) return put(h('div', { class: 'ph wide' }, h('img', { src: w, alt: '' }), h('div', { class: 'pt' }, g.title)));
  put(h('div', { class: 'ph text', style: { background: `linear-gradient(180deg, hsl(${hue(g.title)} 30% 30%), hsl(${hue(g.title)} 24% 16%))` } }, h('div', { class: 'pt' }, g.title), h('div', { class: 'ps' }, g.sourceLabel)));
}

// ---------- details + trailers ----------
function getDetails(g) {
  if (!g || g.source === 'rom') return Promise.resolve(null);
  if (!detailsCache.has(g.id)) detailsCache.set(g.id, foyer.details(g.id).then((d) => { if (d?.appid && !g.steamAppId) { g.steamAppId = d.appid; refreshArt(g.id); } return d; }).catch(() => null));
  return detailsCache.get(g.id);
}
const trailerOf = (d) => { const m = d?.details?.movies || []; return m.find((x) => x.highlight) || m[0] || null; };

// Plays one trailer into a <video>; owns its hls.js instance.
class Trailer {
  constructor(video) { this.v = video; this.hls = null; this.key = null; }
  play(movie, { muted = true, onShow } = {}) {
    if (!movie) return;
    const key = movie.hls || movie.mp4 || movie.webm;
    if (this.key === key) { this.v.play().catch(() => {}); return; }
    this.stop(); this.key = key;
    const v = this.v; v.muted = muted; v.loop = true; v.playsInline = true;
    v.oncanplay = () => v.play().then(() => { v.classList.add('show'); onShow && onShow(); }).catch(() => {});
    v.onerror = () => this.stop();
    if (movie.mp4 || movie.webm) v.src = movie.mp4 || movie.webm;
    else if (window.Hls?.isSupported()) {
      this.hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 20, startLevel: -1 });
      this.hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) this.stop(); });
      this.hls.loadSource(movie.hls); this.hls.attachMedia(v);
    }
  }
  stop() {
    this.key = null; this.v.classList.remove('show');
    if (this.hls) { this.hls.destroy(); this.hls = null; }
    this.v.oncanplay = null; this.v.pause(); this.v.removeAttribute('src'); try { this.v.load(); } catch {}
  }
}

// Hovering a cover plays its trailer inside the cover, after a short pause.
const preview = { el: null, t: null, tr: null };
function hoverPreview(el, g) {
  el.addEventListener('mouseenter', () => {
    clearTimeout(preview.t);
    if (S.settings.reduceMotion || g.source === 'rom') return;
    preview.t = setTimeout(async () => {
      const d = await getDetails(g); const m = trailerOf(d);
      if (!m || !el.matches(':hover')) return;
      stopPreview();
      const v = h('video', { muted: true, playsinline: true });
      el.querySelector('.art').append(v);
      preview.el = el; preview.tr = new Trailer(v); preview.tr.play(m, { muted: true });
    }, 550);
  });
  el.addEventListener('mouseleave', () => { clearTimeout(preview.t); if (preview.el === el) stopPreview(); });
}
function stopPreview() { if (preview.tr) { preview.tr.stop(); preview.tr.v.remove(); } preview.el = null; preview.tr = null; }

// ---------- the details panel (desktop right side, and the fullscreen game page) ----------
function buildDetail(host, g, { page = false } = {}) {
  host._trailer?.stop(); clearTimeout(host._auto);
  if (!g) { fill(host, h('div', { class: 'empty' }, h('b', {}, 'No game selected'), 'Pick a game on the left.')); return; }
  const bgA = h('img', { class: 'bg', alt: '' }); const bgB = h('img', { class: 'bg', alt: '' });
  const video = h('video', { muted: true, playsinline: true });
  const tr = new Trailer(video); host._trailer = tr;
  const soundBtn = h('button', { title: 'Trailer sound', 'data-nav': true, html: S.settings.trailerSound ? I.soundOn : I.soundOff, onclick: (e) => { e.stopPropagation(); S.settings.trailerSound = !S.settings.trailerSound; video.muted = !S.settings.trailerSound; soundBtn.innerHTML = S.settings.trailerSound ? I.soundOn : I.soundOff; foyer.setState({ settings: { trailerSound: S.settings.trailerSound } }); } });
  const hero = h('div', { class: 'dp-hero' }, bgA, bgB, video, h('div', { class: 'fade' }), h('div', { class: 'vctl' }, soundBtn), h('div', { class: 'hint' }));
  const cover = h('div', { class: 'dp-cover' });
  const title = h('div', { class: 'dp-title' });
  const actions = h('div', { class: 'dp-actions' });
  const statsEl = h('div', { class: 'dp-stats' });
  const body = h('div', { class: 'dp-body' }, h('div', { class: 'muted' }, g.source === 'rom' ? '' : 'Loading store info…'));
  fill(host, page ? h('button', { class: 'back', 'data-nav': true, html: BACK_SVG + 'Back', onclick: closePage }) : null, hero, h('div', { class: 'dp-head' }, cover, title), actions, statsEl, body);
  fillCover(cover, g);
  let front = bgA; let det = null; let token = (host._tok = (host._tok || 0) + 1);
  const alive = () => host._tok === token && host.isConnected;
  const setBg = async (url, pixel) => {
    if (!url || !alive()) return; const back = front === bgA ? bgB : bgA;
    back.classList.toggle('pixel', !!pixel); back.src = url; try { await back.decode(); } catch { return; }
    if (!alive()) return; back.classList.add('show'); front.classList.remove('show'); front = back;
  };
  const playTrailer = () => { const m = trailerOf(det); if (m && alive()) tr.play(m, { muted: !S.settings.trailerSound }); };
  hero.addEventListener('mouseenter', () => { if (det) playTrailer(); else getDetails(g).then((d) => { det = d; if (hero.matches(':hover')) playTrailer(); }); });

  const drawHead = async () => {
    const a = artOf(g); const logo = await first(a.logo); if (!alive()) return;
    const inst = instOf(g);
    fill(title, logo ? h('img', { class: 'logo', src: logo, alt: g.title }) : h('h1', {}, g.title),
      h('div', { class: 'chips' }, h('span', { class: 'chip src' }, h('span', { class: 'sw', style: { width: '7px', height: '7px', borderRadius: '2px', background: SWATCH[groupOf(g)] || '#888' } }), groupOf(g)),
        inst.via && inst.via !== g.sourceLabel ? h('span', { class: 'chip' }, inst.via) : null,
        g.source === 'rom' ? h('span', { class: 'chip' }, L.systems[g.system]?.name) : null,
        ...(det?.details?.genres || []).slice(0, 3).map((x) => h('span', { class: 'chip' }, x))));
    const m = modeOf(g); const via = launcherName(g, m);
    fill(actions,
      isRunning(g.id)
        ? h('button', { class: 'playbtn quit', 'data-nav': true, 'data-play': true, onclick: () => foyer.quit(g.id) }, 'Stop playing')
        : h('button', { class: 'playbtn', 'data-nav': true, 'data-play': true, onclick: () => play(g) }, h('span', { html: I.play }), 'Play', via && via !== 'Foyer' ? h('small', {}, via) : null),
      (g.installs?.length > 1 || hasModes(g)) ? h('button', { class: 'ab', 'data-nav': true, title: 'Play with…', html: I.chev, onclick: (e) => playWithMenu(g, e.currentTarget) }) : null,
      h('button', { class: `ab${isFav(g.id) ? ' on' : ''}`, 'data-nav': true, title: isFav(g.id) ? 'Remove from favorites' : 'Add to favorites', html: isFav(g.id) ? I.star : I.starO, onclick: () => { toggleFav(g.id); drawHead(); } }),
      h('button', { class: 'ab', 'data-nav': true, title: 'More', html: I.more, onclick: (e) => openMenu(g, e.currentTarget) }),
      page ? null : h('button', { class: 'ab', 'data-nav': true, onclick: () => foyer.reveal(g.id) }, 'Show in Finder'));
    const st = stats(g); const ach = det?.achievements;
    fill(statsEl,
      h('div', {}, h('span', {}, 'Time played'), h('b', {}, fmtTime(st.minutes) || 'Not played')),
      h('div', {}, h('span', {}, 'Last played'), h('b', {}, ago(st.last) || 'Never')),
      ach ? h('div', {}, h('span', {}, 'Achievements'), h('b', {}, `${ach.unlocked} / ${ach.total}`)) : null,
      g.size ? h('div', {}, h('span', {}, 'Size'), h('b', {}, fmtSize(g.size))) : null,
      det?.details?.metacritic ? h('div', {}, h('span', {}, 'Metacritic'), h('b', {}, det.details.metacritic)) : null);
  };
  const drawBody = () => {
    if (!alive()) return;
    const D = det?.details; const ach = det?.achievements; const news = det?.news || [];
    const media = [];
    (D?.movies || []).forEach((m, i) => media.push(h('button', { class: 'shot', 'data-nav': true, style: { backgroundImage: `url("${m.thumb}")` }, onclick: () => lightbox(D, i) }, h('span', { class: 'pl', html: I.play.replace('class="i"', '') + (m.name || 'Trailer').replace(/</g, '&lt;') }))));
    (D?.screenshots || []).forEach((s, i) => media.push(h('button', { class: 'shot', 'data-nav': true, style: { backgroundImage: `url("${s.thumb}")` }, onclick: () => lightbox(D, (D.movies || []).length + i) })));
    if (g.source === 'rom') for (const u of [g.art?.header, g.art?.hero].filter(Boolean)) media.push(h('div', { class: 'shot', style: { backgroundImage: `url("${u}")`, imageRendering: 'pixelated' } }));
    const inst = instOf(g);
    const facts = [
      ['Developer', D?.developers?.join(', ') || g.developer], ['Publisher', D?.publishers?.join(', ')], ['Released', D?.release],
      ['Genres', D?.genres?.join(', ')], ['Store', groupOf(g)], ['Runs through', inst.via !== g.sourceLabel ? inst.via : null],
      ['Installs', g.installs?.length > 1 ? `${g.installs.length} (${g.installs.map((x) => x.via).join(', ')})` : null],
      ['Location', inst.installDir ? inst.installDir.replace(/^\/Users\/[^/]+/, '~') : null],
    ].filter(([, v]) => v);
    const cols = Object.entries(S.collections || {}).filter(([, ids]) => ids.includes(g.id)).map(([k]) => k);
    fill(body,
      h('div', {},
        media.length ? h('div', { class: 'sec' }, h('h3', {}, 'Media'), h('div', { class: 'media' }, media)) : null,
        D?.about || D?.description || g.description ? h('div', { class: 'sec about' }, h('h3', {}, 'About'), h('p', {}, D?.about || g.description || D?.description)) : null,
        news.length ? h('div', { class: 'sec' }, h('h3', {}, 'News and updates'), h('div', {}, news.slice(0, 6).map((n) => h('button', { class: 'ni', 'data-nav': true, onclick: () => foyer.openUrl(n.url) }, h('div', { class: 'd' }, `${n.label || 'News'} · ${ago(n.date)}`), h('b', {}, n.title), n.text ? h('p', {}, n.text) : null)))) : null,
        det && !det.appid && g.source !== 'rom' ? h('p', { class: 'muted' }, 'No store page matched this game, so there are no trailers or news. Right-click it to set your own cover art.') : null),
      h('div', {},
        h('div', { class: 'box' }, h('dl', { class: 'facts' }, facts.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
          cols.length ? h('div', { style: { marginTop: '10px' } }, cols.map((c) => h('span', { class: 'chip', style: { marginRight: '4px' } }, c))) : null,
          det?.appid || g.storeUrl ? h('div', { style: { marginTop: '10px' } }, h('span', { class: 'lnk', onclick: () => foyer.openUrl(g.storeUrl || `https://store.steampowered.com/app/${det.appid}`) }, 'Store page'), D?.website ? [' · ', h('span', { class: 'lnk', onclick: () => foyer.openUrl(D.website) }, 'Website')] : null) : null),
        ach ? h('div', { class: 'box' }, h('h3', {}, 'Achievements'), h('div', { class: 'muted' }, `${ach.unlocked} of ${ach.total} unlocked`), h('div', { class: 'bar' }, h('i', { style: { width: `${(100 * ach.unlocked) / ach.total}%` } })),
          h('div', { class: 'ach' }, ach.list.slice(0, 40).map((a) => h('button', { 'data-nav': true, title: `${a.name}${a.desc && !(a.hidden && !a.unlocked) ? ' — ' + a.desc : ''}${a.unlocked && a.time ? ` · ${new Date(a.time).toLocaleDateString()}` : ''}` }, a.icon ? h('img', { src: a.icon, alt: '', class: a.unlocked ? '' : 'lk' }) : h('div', { class: 'x' }))))) : D?.achievementsTotal ? h('div', { class: 'box' }, h('h3', {}, 'Achievements'), h('div', { class: 'muted' }, `${D.achievementsTotal} on Steam`)) : null));
  };
  host._redraw = () => { drawHead(); drawBody(); };
  // background art: library hero > first screenshot > cover
  first(artOf(g).hero).then((u) => { if (u) setBg(u, g.art?.pixel); });
  drawHead(); if (g.source === 'rom') { drawBody(); if (!g.art?.hero) first(artOf(g).cover).then((u) => setBg(u)); }
  getDetails(g).then(async (d) => {
    if (!alive()) return; det = d; drawHead(); drawBody();
    if (!(await first(artOf(g).hero))) setBg(d?.details?.screenshots?.[0]?.full || (await first(artOf(g).cover)));
    if (trailerOf(d) && !S.settings.reduceMotion) {
      hero.querySelector('.hint').textContent = S.settings.autoplay ? '' : 'Hover to play trailer';
      if (S.settings.autoplay) host._auto = setTimeout(playTrailer, page ? 400 : 1200);
    }
  });
}

// ---------- desktop mode ----------
function renderRail() {
  const b = (key, label, icon, fn) => h('button', { class: UI.section === key ? 'on' : '', 'data-nav': true, 'data-key': `rail:${key}`, onclick: fn || (() => setSection(key)), html: icon + `<span>${label}</span>` });
  fill($('#rail'), b('library', 'Library', I.library), b('nintendo', 'Nintendo', I.nintendo), b('settings', 'Settings', I.settings), h('div', { class: 'sp' }),
    b('add', 'Add game', I.add, addGame), b('fs', 'Fullscreen', I.tv, () => setMode('fs')));
}
function renderTop() {
  const t = $('#top');
  if (UI.section !== 'library') { fill(t, h('div', { class: 'ttl' }, UI.section === 'nintendo' ? 'Nintendo' : 'Settings'), h('div', { class: 'gap' }), h('div', { id: 'playing', hidden: true })); updatePlaying(); return; }
  const v = (key, icon, label) => h('button', { class: UI.view === key ? 'on' : '', 'data-nav': true, title: label, html: icon + label, onclick: () => { UI.view = key; saveUI(); renderMain(); renderTop(); } });
  const q = h('input', { id: 'q', 'data-nav': true, placeholder: 'Search library', spellcheck: 'false', autocomplete: 'off', value: query });
  q.addEventListener('input', () => { query = q.value.trim(); renderLib(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); move('down'); } });
  fill(t,
    h('div', { class: 'ttl' }, 'Library'),
    h('div', { class: 'seg' }, v('details', I.details, 'Details'), v('grid', I.grid, 'Grid'), v('list', I.list, 'List')),
    h('button', { class: `tb${UI.explorer ? ' on' : ''}`, 'data-nav': true, html: I.filter + 'Filters', onclick: () => { UI.explorer = !UI.explorer; saveUI(); renderMain(); renderTop(); } }),
    h('select', { class: 'sel', 'data-nav': true, title: 'Group by', onchange: (e) => { UI.group = e.target.value; saveUI(); renderLib(); } }, [['store', 'Group by store'], ['played', 'Group by last played'], ['none', 'No grouping']].map(([k, l]) => h('option', { value: k, selected: UI.group === k }, l))),
    h('select', { class: 'sel', 'data-nav': true, title: 'Sort', onchange: (e) => { UI.sort = e.target.value; saveUI(); renderLib(); } }, [['name', 'Name'], ['recent', 'Last played'], ['time', 'Time played'], ['size', 'Size']].map(([k, l]) => h('option', { value: k, selected: UI.sort === k }, `Sort: ${l}`))),
    h('div', { class: 'gap' }),
    h('div', { id: 'playing', hidden: true }),
    h('label', { class: 'search', html: SEARCH_SVG }, q));
  updatePlaying();
}
function setSection(s) { UI.section = s; renderRail(); renderTop(); renderMain(); }
function renderMain() {
  stopPreview();
  const m = $('#main');
  if (UI.section === 'nintendo') return fill(m, viewNintendo());
  if (UI.section === 'settings') return fill(m, viewSettings());
  const lib = h('section', { id: 'lib', class: UI.view === 'details' ? 'details' : `${UI.view}-mode` });
  const det = h('section', { id: 'detail' });
  fill(m, UI.explorer ? h('aside', { id: 'explorer' }) : null, lib, det);
  renderExplorer(); renderLib();
  const g = byId(selected) || libraryList()[0];
  select(g?.id, { force: true });
}
function renderExplorer() {
  const ex = $('#explorer'); if (!ex) return;
  const games = visibleGames();
  const f = (key, label, n, sw) => h('button', { class: `fi${UI.filter === key ? ' on' : ''}`, 'data-nav': true, 'data-key': `f:${key}`, onclick: () => { UI.filter = key; saveUI(); renderExplorer(); renderLib(); } },
    sw ? h('span', { class: 'sw', style: { background: sw } }) : null, label, n != null ? h('span', { class: 'n' }, n) : null);
  const groups = {}; for (const g of games) groups[groupOf(g)] = (groups[groupOf(g)] || 0) + 1;
  const roms = games.filter((g) => g.source === 'rom');
  const systems = [...new Set(roms.map((g) => g.system))];
  fill(ex,
    h('h3', {}, 'Library'), f('all', 'All games', games.length), f('fav', 'Favorites', games.filter((g) => isFav(g.id)).length), f('recent', 'Recently played', games.filter((g) => stats(g).last).length),
    running.length ? f('running', 'Playing now', running.length) : null,
    h('h3', {}, 'Stores'), Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, n]) => f(`src:${k}`, k, n, SWATCH[k] || '#888')),
    systems.length ? [h('h3', {}, 'Nintendo'), systems.map((s) => f(`sys:${s}`, L.systems[s]?.name || s, roms.filter((g) => g.system === s).length))] : null,
    Object.keys(S.collections || {}).length ? [h('h3', {}, 'Collections'), Object.entries(S.collections).map(([k, ids]) => f(`col:${k}`, k, ids.filter(byId).length))] : null,
    S.hidden.length ? [h('h3', {}, 'Other'), f('hidden', 'Hidden', S.hidden.length)] : null);
}
function libraryList() {
  let list = UI.filter === 'hidden' ? L.games.filter((g) => S.hidden.includes(g.id)) : visibleGames();
  const F = UI.filter;
  if (F === 'fav') list = list.filter((g) => isFav(g.id));
  else if (F === 'recent') list = list.filter((g) => stats(g).last);
  else if (F === 'running') list = list.filter((g) => isRunning(g.id));
  else if (F.startsWith('src:')) list = list.filter((g) => groupOf(g) === F.slice(4));
  else if (F.startsWith('sys:')) list = list.filter((g) => g.system === F.slice(4));
  else if (F.startsWith('col:')) { const ids = S.collections[F.slice(4)] || []; list = list.filter((g) => ids.includes(g.id)); }
  if (query) { const q = query.toLowerCase(); list = list.filter((g) => g.title.toLowerCase().includes(q)); }
  const by = { name: (a, b) => a.title.localeCompare(b.title), recent: (a, b) => stats(b).last - stats(a).last || a.title.localeCompare(b.title), time: (a, b) => stats(b).minutes - stats(a).minutes || a.title.localeCompare(b.title), size: (a, b) => (b.size || 0) - (a.size || 0) || a.title.localeCompare(b.title) };
  return list.sort(by[UI.sort] || by.name);
}
function groupKey(g) {
  if (UI.group === 'store') return groupOf(g);
  if (UI.group === 'played') { const t = stats(g).last; if (!t) return 'Never played'; const d = (Date.now() - t) / 864e5; return d < 7 ? 'This week' : d < 31 ? 'This month' : 'Earlier'; }
  return '';
}
function grouped(list) {
  const order = UI.group === 'played' ? ['This week', 'This month', 'Earlier', 'Never played'] : null;
  const m = new Map(); for (const g of list) { const k = groupKey(g); if (!m.has(k)) m.set(k, []); m.get(k).push(g); }
  let entries = [...m.entries()];
  if (order) entries.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])); else entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return entries;
}
function renderLib() {
  const lib = $('#lib'); if (!lib) return;
  stopPreview();
  const list = libraryList();
  const head = h('div', { class: 'lib-head' }, h('b', {}, query ? `“${query}”` : filterName()), `${list.length} game${list.length === 1 ? '' : 's'}`);
  const scroll = h('div', { class: 'lib-scroll' });
  if (!list.length) fill(scroll, h('div', { class: 'empty' }, h('b', {}, query ? 'No matches' : 'Nothing here'), query ? 'Try a different name.' : 'Install a game in any store, or add one with Add game.'));
  else if (UI.view === 'details') {
    const kids = [];
    for (const [k, gs] of grouped(list)) {
      const closed = UI.collapsed.includes(k);
      if (k) kids.push(h('button', { class: `grp${closed ? ' closed' : ''}`, 'data-nav': true, 'data-key': `grp:${k}`, onclick: () => { UI.collapsed = closed ? UI.collapsed.filter((x) => x !== k) : [...UI.collapsed, k]; saveUI(); renderLib(); }, html: I.chev }, k, h('span', { class: 'n' }, gs.length)));
      if (!closed) for (const g of gs) {
        const ic = h('div', { class: 'ic' });
        kids.push(h('button', { class: `li${g.id === selected ? ' on' : ''}`, 'data-nav': true, 'data-id': g.id, onclick: () => select(g.id), ondblclick: () => play(g), oncontextmenu: (e) => { e.preventDefault(); select(g.id); openMenu(g, e.currentTarget, e); }, onfocus: () => select(g.id) },
          ic, h('div', { class: 't' }, h('b', {}, g.title), h('span', {}, subline(g))), isRunning(g.id) ? h('span', { class: 'run' }) : null));
        fillCover(ic, g);
      }
    }
    fill(scroll, kids);
  } else if (UI.view === 'grid') {
    const grid = h('div', { class: 'grid' });
    const groups = grouped(list);
    for (const [k, gs] of groups) {
      if (k && groups.length > 1) grid.append(h('div', { style: { gridColumn: '1 / -1', color: 'var(--muted)', fontWeight: 600, marginBottom: '-8px' } }, k, h('span', { style: { color: 'var(--dim)', fontWeight: 500, marginLeft: '6px' } }, gs.length)));
      for (const g of gs) grid.append(gridTile(g));
    }
    fill(scroll, grid);
  } else {
    const cols = [['name', 'Name'], [null, 'Store'], [null, 'Runs through'], ['time', 'Time played'], ['recent', 'Last played'], ['size', 'Size']];
    const tbl = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, cols.map(([k, l]) => h('th', {}, h('button', { class: k && UI.sort === k ? 'on' : '', 'data-nav': !!k || null, onclick: () => { if (k) { UI.sort = k; saveUI(); renderLib(); renderTop(); } } }, l))))),
      h('tbody', {}, list.map((g) => { const ic = h('div', { class: 'ic' }); fillCover(ic, g); const st = stats(g);
        return h('tr', { class: g.id === selected ? 'on' : '', 'data-row': g.id, ondblclick: () => play(g), oncontextmenu: (e) => { e.preventDefault(); select(g.id); openMenu(g, e.currentTarget, e); } },
          h('td', {}, h('button', { class: 'rowbtn', 'data-nav': true, 'data-id': g.id, onclick: () => select(g.id), onfocus: () => select(g.id) }, ic, g.title)),
          h('td', {}, groupOf(g)), h('td', {}, instOf(g).via && instOf(g).via !== g.sourceLabel ? instOf(g).via : '—'), h('td', {}, fmtTime(st.minutes) || '—'), h('td', {}, ago(st.last) || '—'), h('td', {}, fmtSize(g.size) || '—')); })));
    fill(scroll, tbl);
  }
  fill(lib, head, scroll);
}
function gridTile(g) {
  const art = h('div', { class: `art${g.source === 'rom' ? ' pixel' : ''}` });
  const el = h('button', { class: `gt${g.id === selected ? ' on' : ''}`, 'data-nav': true, 'data-id': g.id, onclick: () => select(g.id), ondblclick: () => play(g), onfocus: () => select(g.id), oncontextmenu: (e) => { e.preventDefault(); select(g.id); openMenu(g, e.currentTarget, e); } },
    art, isRunning(g.id) ? h('span', { class: 'badge play' }, 'Playing') : g.source === 'rom' ? h('span', { class: 'badge' }, SYS_SHORT[g.system]) : null,
    isFav(g.id) ? h('span', { html: I.star.replace('class="i"', 'class="favm"') }) : null,
    h('div', { class: 'nm' }, g.title), h('div', { class: 'sub' }, subline(g)));
  fillCover(art, g); hoverPreview(el, g);
  return el;
}
function filterName() {
  const F = UI.filter;
  return F === 'all' ? 'All games' : F === 'fav' ? 'Favorites' : F === 'recent' ? 'Recently played' : F === 'hidden' ? 'Hidden' : F === 'running' ? 'Playing now' : F.startsWith('sys:') ? L.systems[F.slice(4)]?.name : F.split(':').slice(1).join(':');
}
let selT = null;
function select(id, { force } = {}) {
  if (!id) { const d = $('#detail'); if (d) buildDetail(d, null); return; }
  if (id === selected && !force) return;
  selected = id;
  for (const el of $$('#lib [data-id], #lib [data-row]')) { const on = (el.dataset.id || el.dataset.row) === id; (el.closest('tr') || el).classList.toggle('on', on); }
  clearTimeout(selT);
  selT = setTimeout(() => { const d = $('#detail'); if (d) { d.scrollTop = 0; buildDetail(d, byId(id)); } }, force ? 0 : 90);
}
function refreshArt(id) {
  const g = byId(id); if (!g) return;
  for (const box of $$(`[data-id="${CSS.escape(id)}"] .art, [data-id="${CSS.escape(id)}"] .ic`)) fillCover(box, g);
}
function refreshSelected() { const d = $('#detail'); if (d?._redraw) d._redraw(); const p = $('#page'); if (!p.hidden && p._redraw) p._redraw(); if (UI.mode === 'fs') fsInfo(byId(fsSel)); }

// ---------- nintendo + settings pages ----------
function viewNintendo() {
  const roms = L.games.filter((g) => g.source === 'rom' && !S.hidden.includes(g.id));
  const em = L.emulators || {};
  const status = (sys) => {
    const e = L.systems[sys].emu;
    if (e === 'builtin') return h('div', { class: 'st ok' }, 'Plays inside Foyer');
    if (e === 'dolphin') return em.dolphin ? h('div', { class: 'st ok' }, 'Dolphin ready') : h('div', { class: 'st no' }, 'Needs Dolphin');
    return em.ryujinx ? h('div', { class: 'st ok' }, `${em.switchName} ready`) : h('div', { class: 'st no' }, 'Needs Hinge');
  };
  return h('div', { class: 'pagepad' },
    h('h1', {}, 'Nintendo'),
    h('p', { class: 'lead' }, `NES, SNES, Game Boy, GBA, N64 and DS play inside Foyer. GameCube and Wii open in Dolphin, Switch in Hinge (our Switch emulator). Put ROMs you own into the matching folder in ${L.romRoot.replace(/^\/Users\/[^/]+/, '~')}. Switch games also need your own prod.keys and firmware, dumped from your Switch.`),
    h('div', { class: 'btnrow' },
      h('button', { class: 'playbtn', 'data-nav': true, onclick: () => foyer.openPath(L.romRoot) }, 'Open ROM folder'),
      h('button', { class: 'ab', 'data-nav': true, onclick: rescan }, 'Scan again'),
      em.dolphin ? null : h('button', { class: 'ab', 'data-nav': true, onclick: () => foyer.openUrl('https://dolphin-emu.org/download/') }, 'Get Dolphin'),
      em.ryujinx ? null : h('button', { class: 'ab', 'data-nav': true, onclick: () => foyer.openUrl('https://github.com/learningnihongo934-byte/Hinge/releases/latest') }, 'Get Hinge')),
    h('div', { class: 'systems' }, Object.entries(L.systems).map(([k, s]) => h('button', { class: 'sys', 'data-nav': true, onclick: () => { UI.filter = `sys:${k}`; query = ''; saveUI(); setSection('library'); } },
      h('b', {}, s.name), h('div', { class: 'n' }, roms.filter((g) => g.system === k).length), h('span', {}, s.ext.map((x) => '.' + x).join('  ')), status(k)))));
}
function viewSettings() {
  const st = S.settings;
  const set = (patch) => { Object.assign(S.settings, patch); foyer.setState({ settings: patch }); document.body.classList.toggle('reduce', !!S.settings.reduceMotion); fill($('#main'), viewSettings()); };
  const tog = (key, label, desc) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), desc ? h('span', {}, desc) : null), h('button', { class: `tog${st[key] ? ' on' : ''}`, 'data-nav': true, role: 'switch', onclick: () => set({ [key]: !st[key] }) }));
  const folders = (key, label, desc) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), h('span', {}, desc),
    h('div', {}, (st[key] || []).map((p) => h('span', { class: 'fchip' }, p.replace(/^\/Users\/[^/]+/, '~'), h('button', { 'data-nav': true, title: 'Remove', onclick: () => { set({ [key]: st[key].filter((x) => x !== p) }); rescan(); } }, '×'))))),
    h('button', { class: 'ab', 'data-nav': true, onclick: async () => { const p = await foyer.pickFolder(); if (p && !(st[key] || []).includes(p)) { set({ [key]: [...(st[key] || []), p] }); rescan(); } } }, 'Add folder'));
  const appPath = (key, label, found) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), h('span', {}, st[key] || (found ? 'Found in Applications' : 'Not installed'))),
    st[key] ? h('button', { class: 'ab', 'data-nav': true, onclick: () => set({ [key]: '' }) }, 'Use automatic') : null,
    h('button', { class: 'ab', 'data-nav': true, onclick: async () => { const p = await foyer.pickApp(); if (p) { set({ [key]: p }); rescan(); } } }, 'Choose…'));
  const hidden = S.hidden.map(byId).filter(Boolean);
  return h('div', { class: 'pagepad' },
    h('h1', {}, 'Settings'), h('p', { class: 'lead' }, `${L.games.length} games from ${new Set(L.games.map(groupOf)).size} sources. Last scan took ${L.scannedIn || 0} ms.`),
    h('div', { class: 'group' }, h('h4', {}, 'Launching'),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Start games'), h('span', {}, 'Through the store keeps cloud saves, overlays and DRM working. Direct skips the store client. Each game can override this from its Play menu.')),
        h('div', { class: 'seg' }, [['store', 'Through the store'], ['direct', 'Direct']].map(([v, t]) => h('button', { class: st.defaultLaunch === v ? 'on' : '', 'data-nav': true, onclick: () => set({ defaultLaunch: v }) }, t)))),
      tog('minimizeWhilePlaying', 'Minimise Foyer while a game runs', 'It comes back when the game closes. On a controller, Guide or View + Menu brings it back.'),
      tog('startFullscreen', 'Start in Fullscreen mode', 'The couch view, made for controllers. Switch modes any time with F11.')),
    h('div', { class: 'group' }, h('h4', {}, 'Trailers'),
      tog('autoplay', 'Play trailers automatically', 'When off, a trailer plays only while you hover the artwork.'),
      tog('trailerSound', 'Trailer sound', 'Off keeps trailers muted.'),
      tog('reduceMotion', 'Reduce motion', 'No trailers or fades.')),
    h('div', { class: 'group' }, h('h4', {}, 'Folders'),
      folders('appFolders', 'Extra game folders', 'Every .app in these folders counts as a game.'),
      folders('romFolders', 'ROM folders', 'Searched three levels deep. Folder names like “SNES” or “Wii” set the system.')),
    h('div', { class: 'group' }, h('h4', {}, 'Emulators'),
      appPath('dolphinPath', 'Dolphin (GameCube, Wii)', L.emulators?.dolphin), appPath('ryujinxPath', 'Switch emulator (Hinge or Ryujinx)', L.emulators?.ryujinx)),
    h('div', { class: 'group' }, h('h4', {}, 'Library'),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Scan again'), h('span', {}, 'Foyer also scans each time it opens. Shortcut: Command-R.')), h('button', { class: 'ab', 'data-nav': true, onclick: rescan }, 'Scan')),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Add a game by hand'), h('span', {}, 'Any .app, script or file Foyer didn’t find.')), h('button', { class: 'ab', 'data-nav': true, onclick: addGame }, 'Add…')),
      hidden.length ? h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Hidden games'), h('div', {}, hidden.map((g) => h('span', { class: 'fchip' }, g.title, h('button', { 'data-nav': true, title: 'Show again', onclick: () => toggleHidden(g.id) }, '×')))))) : null));
}

// ---------- fullscreen mode ----------
let fsSel = null; let fsFront = null; let fsTrailer = null; let fsAuto = null; let fsTok = 0;
function fsCats() {
  const games = visibleGames();
  const cats = [];
  if (games.some((g) => stats(g).last)) cats.push(['recent', 'Recent']);
  cats.push(['all', 'All games']);
  if (games.some((g) => isFav(g.id))) cats.push(['fav', 'Favorites']);
  const groups = {}; for (const g of games) groups[groupOf(g)] = (groups[groupOf(g)] || 0) + 1;
  for (const [k] of Object.entries(groups).sort((a, b) => b[1] - a[1])) cats.push([`src:${k}`, k]);
  for (const k of Object.keys(S.collections || {})) cats.push([`col:${k}`, k]);
  return cats;
}
function fsList() {
  let list = visibleGames(); const c = UI.fsCat;
  if (c === 'recent') return list.filter((g) => stats(g).last).sort((a, b) => stats(b).last - stats(a).last);
  if (c === 'fav') list = list.filter((g) => isFav(g.id));
  else if (c.startsWith('src:')) list = list.filter((g) => groupOf(g) === c.slice(4));
  else if (c.startsWith('col:')) { const ids = S.collections[c.slice(4)] || []; list = list.filter((g) => ids.includes(g.id)); }
  return list.sort((a, b) => a.title.localeCompare(b.title));
}
function renderFS() {
  const fs = $('#fs');
  const cats = fsCats(); if (!cats.some(([k]) => k === UI.fsCat)) UI.fsCat = cats[0]?.[0] || 'all';
  const list = fsList();
  const bgA = h('img', { class: 'bg', alt: '' }), bgB = h('img', { class: 'bg', alt: '' }); fsFront = bgA;
  const video = h('video', { muted: true, playsinline: true });
  fsTrailer?.stop(); fsTrailer = new Trailer(video);
  const clock = h('div', { class: 'clock' });
  const car = h('div', { class: 'car' }, list.map((g) => {
    const art = h('div', { class: `art${g.source === 'rom' ? ' pixel' : ''}` });
    const el = h('button', { class: 'ct', 'data-nav': true, 'data-id': g.id, onfocus: () => fsSelect(g.id), onclick: () => (fsSel === g.id ? play(g) : fsSelect(g.id)), oncontextmenu: (e) => { e.preventDefault(); openMenu(g, el, e); },
      onmouseenter: () => { fsSelect(g.id); clearTimeout(fsAuto); fsAuto = setTimeout(() => fsPlay(g), 350); } }, art);
    fillCover(art, g);
    return el;
  }));
  fill(fs, bgA, bgB, video, h('div', { class: 'scrim' }),
    h('div', { class: 'fs-top' }, cats.map(([k, l]) => h('button', { class: `fcat${UI.fsCat === k ? ' on' : ''}`, 'data-nav': true, 'data-key': `cat:${k}`, onclick: () => { UI.fsCat = k; saveUI(); renderFS(); setTimeout(() => $('#fs .ct')?.focus(), 30); } }, l)),
      h('div', { class: 'gap' }), h('div', { id: 'playing', hidden: true }), clock,
      h('button', { class: 'fcat', 'data-nav': true, onclick: () => setMode('desktop'), title: 'Desktop mode (F11)' }, 'Desktop')),
    h('div', { class: 'info' }),
    list.length ? h('div', { class: 'car-wrap' }, h('div', { class: 'car-title' }, cats.find(([k]) => k === UI.fsCat)?.[1], h('span', {}, `${list.length}`)), car) : h('div', { class: 'empty' }, 'No games here.'));
  clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  updatePlaying();
  fsSel = null;
  const start = list.find((g) => g.id === selected) || list[0];
  if (start) fsSelect(start.id);
}
function fsSelect(id) {
  if (fsSel === id) return; fsSel = id; selected = id;
  const g = byId(id); if (!g) return;
  for (const el of $$('#fs .ct')) el.classList.toggle('on', el.dataset.id === id);
  const t = ++fsTok; fsTrailer?.stop(); clearTimeout(fsAuto);
  const setBg = async (url, pixel) => {
    if (!url || t !== fsTok) return; const fs = $('#fs'); const [a, b] = $$('.bg', fs); const back = fsFront === a ? b : a;
    back.classList.toggle('pixel', !!pixel); back.src = url; try { await back.decode(); } catch { return; }
    if (t !== fsTok) return; back.classList.add('show'); fsFront.classList.remove('show'); fsFront = back;
  };
  first(artOf(g).hero).then(async (u) => { if (u) return setBg(u, g.art?.pixel); const d = await getDetails(g); setBg(d?.details?.screenshots?.[0]?.full || (await first(artOf(g).cover))); });
  fsInfo(g);
  getDetails(g).then(() => { if (t !== fsTok) return; fsInfo(g); if (S.settings.autoplay && !S.settings.reduceMotion) fsAuto = setTimeout(() => fsPlay(g), 1300); });
}
async function fsPlay(g) {
  if (fsSel !== g.id || S.settings.reduceMotion) return;
  const m = trailerOf(await getDetails(g)); if (m && fsSel === g.id) fsTrailer.play(m, { muted: !S.settings.trailerSound });
}
async function fsInfo(g) {
  const info = $('#fs .info'); if (!info || !g) return;
  const t = fsTok; const d = detailsCache.has(g.id) ? await getDetails(g) : null;
  const logo = await first(artOf(g).logo); if (t !== fsTok) return;
  const st = stats(g); const via = launcherName(g, modeOf(g));
  fill(info, logo ? h('img', { class: 'logo', src: logo, alt: g.title }) : h('h1', {}, g.title),
    h('div', { class: 'meta' }, h('b', {}, groupOf(g)), fmtTime(st.minutes) ? h('span', {}, `${fmtTime(st.minutes)} played`) : null, st.last ? h('span', {}, `Last played ${/ago|now|day/i.test(ago(st.last)) ? ago(st.last).toLowerCase() : ago(st.last)}`) : null),
    g.description || d?.details?.description ? h('p', {}, g.description || d.details.description) : null,
    h('div', { class: 'row' },
      isRunning(g.id) ? h('button', { class: 'playbtn quit', 'data-nav': true, onclick: () => foyer.quit(g.id) }, 'Stop playing')
        : h('button', { class: 'playbtn', 'data-nav': true, onclick: () => play(g) }, h('span', { html: I.play }), 'Play', via && via !== 'Foyer' ? h('small', {}, via) : null),
      h('button', { class: 'ab', 'data-nav': true, onclick: () => openPage(g.id) }, 'Details'),
      h('button', { class: `ab${isFav(g.id) ? ' on' : ''}`, 'data-nav': true, html: isFav(g.id) ? I.star : I.starO, onclick: () => { toggleFav(g.id); fsInfo(g); } }),
      h('button', { class: 'ab', 'data-nav': true, html: I.more, onclick: (e) => openMenu(g, e.currentTarget) })));
}
function setMode(m) {
  stopPreview();
  UI.mode = m; saveUI();
  const app = $('#app');
  app.classList.toggle('fsmode', m === 'fs');
  $('#fs').hidden = m !== 'fs';
  if (m === 'fs') {
    for (const d of $$('#detail')) d._trailer?.stop();
    renderFS(); setTimeout(() => ($(`#fs .ct[data-id="${CSS.escape(fsSel || '')}"]`) || $('#fs .ct'))?.focus({ preventScroll: true }), 50);
  } else {
    fsTrailer?.stop(); fill($('#fs'));
    renderRail(); renderTop(); renderMain();
  }
}

// ---------- game page (fullscreen details) ----------
function openPage(id) {
  const g = byId(id); if (!g) return;
  fsTrailer?.stop(); clearTimeout(fsAuto);
  pageId = id; const p = $('#page'); p.hidden = false; p.scrollTop = 0;
  buildDetail(p, g, { page: true });
  setTimeout(() => (p.querySelector('[data-play]') || p.querySelector('[data-nav]'))?.focus({ preventScroll: true }), 80);
}
function closePage() {
  const p = $('#page'); p._trailer?.stop(); p._tok = (p._tok || 0) + 1;
  const id = pageId; pageId = null; p.hidden = true; fill(p);
  if (UI.mode === 'fs') { $(`#fs .ct[data-id="${CSS.escape(id || '')}"]`)?.focus({ preventScroll: true }); fsPlay(byId(id)); }
}

// ---------- lightbox ----------
let lbTrailer = null;
function lightbox(D, start) {
  const lb = $('#lightbox');
  const items = [...(D.movies || []).map((m) => ({ m })), ...(D.screenshots || []).map((s) => ({ s }))];
  let i = start;
  for (const host of [$('#detail'), $('#page')]) host?._trailer?.stop();
  const show = () => {
    lbTrailer?.stop(); const it = items[i]; let media;
    if (it.m) { media = h('video', { controls: true }); lbTrailer = new Trailer(media); lbTrailer.play(it.m, { muted: false }); media.classList.add('show'); }
    else media = h('img', { src: it.s.full, alt: '' });
    fill(lb, media,
      h('button', { class: 'nv prev', 'data-nav': true, onclick: () => { i = (i - 1 + items.length) % items.length; show(); } }, '‹'),
      h('button', { class: 'nv next', 'data-nav': true, onclick: () => { i = (i + 1) % items.length; show(); } }, '›'),
      h('div', { class: 'cap' }, `${i + 1} of ${items.length}${it.m?.name ? ' · ' + it.m.name : ''}`));
    lb.querySelector('.next').focus();
  };
  lb.hidden = false; lb.onclick = (e) => { if (e.target === lb) closeLightbox(); };
  show();
}
function closeLightbox() { lbTrailer?.stop(); lbTrailer = null; const lb = $('#lightbox'); lb.hidden = true; fill(lb); (($('#page').hidden ? $('#detail') : $('#page')) || document).querySelector('.shot')?.focus(); }

// ---------- actions ----------
async function play(g, mode, install) {
  mode = mode || modeOf(g);
  if (install != null) { S.installPick = { ...(S.installPick || {}), [g.id]: install }; foyer.setState({ installPick: S.installPick }); }
  const name = launcherName(g, mode);
  toast(`Starting ${g.title}${name && name !== 'Foyer' && name !== 'Direct' ? ` with ${name}` : ''}…`);
  const err = await foyer.launch(g.id, mode, pickOf(g));
  if (err) toast(err, true);
}
function playWithMenu(g, anchor) {
  const items = [];
  (g.installs || [g]).forEach((inst, idx) => {
    const both = inst.launch?.store && inst.launch?.direct && JSON.stringify(inst.launch.store) !== JSON.stringify(inst.launch.direct);
    const label = (g.installs?.length > 1 ? inst.via : '') || '';
    items.push([`${label ? label + ' — ' : ''}through ${launcherName({ ...g, installs: [inst] }, 'store') || 'store'}`, () => { S.launchMode[g.id] = 'store'; foyer.setState({ launchMode: S.launchMode }); play(g, 'store', idx); refreshSelected(); }]);
    if (both) items.push([`${label ? label + ' — ' : ''}direct`, () => { S.launchMode[g.id] = 'direct'; foyer.setState({ launchMode: S.launchMode }); play(g, 'direct', idx); refreshSelected(); }]);
  });
  showMenu('Play with', items, anchor);
}
function toggleFav(id) {
  S.favorites = isFav(id) ? S.favorites.filter((x) => x !== id) : [...S.favorites, id];
  foyer.setState({ favorites: S.favorites });
  toast(isFav(id) ? 'Added to Favorites' : 'Removed from Favorites');
  if (UI.mode === 'desktop' && UI.section === 'library') { renderExplorer(); const keep = document.activeElement?.dataset?.id; renderLib(); if (keep) $(`#lib [data-id="${CSS.escape(keep)}"]`)?.focus({ preventScroll: true }); }
}
function toggleHidden(id) {
  S.hidden = S.hidden.includes(id) ? S.hidden.filter((x) => x !== id) : [...S.hidden, id];
  foyer.setState({ hidden: S.hidden });
  if (pageId === id) closePage();
  if (UI.mode === 'fs') renderFS(); else renderMain();
}
async function rescan() { toast('Scanning…'); apply(await foyer.rescan()); rerender(); toast(`Found ${L.games.length} games`); }
async function addGame() { const p = await foyer.addGame(); if (p) { apply(p); rerender(); toast('Game added'); } }
function apply(p) { L = p; S = p.state; running = p.running || []; S.installPick ||= {}; }
function rerender() { if (UI.mode === 'fs') renderFS(); else { renderRail(); renderTop(); renderMain(); } }

function showMenu(head, items, anchor, ev) {
  const menu = $('#menu');
  fill(menu, head ? h('div', { class: 'mh' }, head) : null, items.map((it) => (it === '-' ? h('hr') : it ? h('button', { 'data-nav': true, onclick: () => { closeMenu(); it[1](); } }, it[0]) : null)));
  menu.hidden = false;
  const r = anchor.getBoundingClientRect(); const mw = menu.offsetWidth, mh = menu.offsetHeight;
  const x = ev?.clientX ?? r.left, y = ev?.clientY ?? r.bottom + 6;
  menu.style.left = `${Math.min(window.innerWidth - mw - 10, Math.max(10, x))}px`;
  menu.style.top = `${y + mh + 10 < window.innerHeight ? y : Math.max(10, (ev ? y : r.top - 6) - mh)}px`;
  menu._return = document.activeElement;
  menu.querySelector('button')?.focus();
}
function openMenu(g, anchor, ev) {
  const store = g.storeUrl || (g.steamAppId ? `https://store.steampowered.com/app/${g.steamAppId}` : null);
  showMenu(g.title, [
    isRunning(g.id) ? ['Stop playing', () => foyer.quit(g.id)] : [`Play${launcherName(g, modeOf(g)) && launcherName(g, modeOf(g)) !== 'Foyer' ? ` (${launcherName(g, modeOf(g))})` : ''}`, () => play(g)],
    g.installs?.length > 1 || hasModes(g) ? ['Play with…', () => playWithMenu(g, anchor)] : null,
    UI.mode === 'fs' && pageId !== g.id ? ['Details', () => openPage(g.id)] : null,
    '-',
    [isFav(g.id) ? 'Remove from Favorites' : 'Add to Favorites', () => { toggleFav(g.id); refreshSelected(); }],
    ['Add to collection…', () => collectionModal(g)],
    ['Set cover art…', async () => { S = await foyer.setCover(g.id); g.art.custom = S.covers[g.id]; refreshArt(g.id); refreshSelected(); }],
    S.covers?.[g.id] ? ['Use store cover art', async () => { S = await foyer.resetCover(g.id); delete g.art.custom; refreshArt(g.id); refreshSelected(); }] : null,
    '-',
    ['Show in Finder', () => foyer.reveal(g.id)],
    store ? ['Open store page', () => foyer.openUrl(store)] : null,
    [S.hidden.includes(g.id) ? 'Show in library' : 'Hide from library', () => toggleHidden(g.id)],
    g.source === 'custom' ? ['Remove from Foyer', async () => { apply(await foyer.removeGame(g.id)); if (pageId) closePage(); rerender(); }] : null,
  ], anchor, ev);
}
function closeMenu() { const m = $('#menu'); if (m.hidden) return; m.hidden = true; const r = m._return; fill(m); if (r?.isConnected) r.focus({ preventScroll: true }); }

function collectionModal(g) {
  const modal = $('#modal');
  const draw = () => {
    const input = h('input', { class: 'input', 'data-nav': true, placeholder: 'New collection' });
    const add = () => { const n = input.value.trim(); if (!n) return; S.collections[n] = [...new Set([...(S.collections[n] || []), g.id])]; foyer.setState({ collections: S.collections }); draw(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    fill(modal, h('div', { class: 'dlg' }, h('h3', {}, `Collections · ${g.title}`),
      Object.entries(S.collections).map(([n, ids]) => h('button', { class: `opt${ids.includes(g.id) ? ' on' : ''}`, 'data-nav': true, onclick: () => {
        S.collections[n] = ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id];
        if (!S.collections[n].length) delete S.collections[n];
        foyer.setState({ collections: S.collections }); draw();
      } }, (ids.includes(g.id) ? '✓  ' : '    ') + n)),
      h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } }, input, h('button', { class: 'ab', style: { height: '32px' }, 'data-nav': true, onclick: add }, 'Add')),
      h('div', { class: 'foot' }, h('button', { class: 'playbtn', style: { height: '32px', fontSize: '13px' }, 'data-nav': true, onclick: closeModal }, 'Done'))));
    (modal.querySelector('.opt') || input).focus();
  };
  modal.hidden = false; modal.onclick = (e) => { if (e.target === modal) closeModal(); };
  draw();
}
function closeModal() { $('#modal').hidden = true; fill($('#modal')); if (UI.mode === 'desktop' && UI.section === 'library') { renderExplorer(); refreshSelected(); } }

let toastT;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), bad ? 5000 : 2400); }

function updatePlaying() {
  for (const el of $$('#playing')) {
    if (!running.length) { el.hidden = true; continue; }
    const r = running[0]; const g = byId(r.id);
    el.hidden = false;
    fill(el, h('span', { class: 'dot' }), `${g ? g.title : 'Game'} · ${Math.max(1, Math.round((Date.now() - r.since) / 60000))} min`, h('button', { 'data-nav': true, onclick: () => foyer.quit(r.id) }, 'Stop'));
  }
}

// ---------- spatial navigation (keyboard + controller) ----------
function layer() { for (const s of ['#modal', '#menu', '#lightbox', '#page']) if (!$(s).hidden) return $(s); return UI.mode === 'fs' ? $('#fs') : null; }
function focusables() {
  const ly = layer();
  const els = ly ? $$('[data-nav]', ly) : [...$$('[data-nav]', $('#rail')), ...$$('[data-nav]', $('#top')), ...$$('[data-nav]', $('#main'))];
  return els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null && !e.disabled; });
}
function move(dir) {
  const els = focusables(); const cur = document.activeElement;
  if (!els.includes(cur)) { const start = els.find((e) => e.matches('.li.on, .gt.on, .ct.on, [data-play]')) || els.find((e) => e.matches('.li, .gt, .ct')) || els[0]; start?.focus(); after(start); return; }
  const r = cur.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const vert = dir === 'up' || dir === 'down';
  let best = null, bs = Infinity;
  for (const e of els) {
    if (e === cur) continue; const q = e.getBoundingClientRect();
    const ok = dir === 'down' ? q.top >= r.bottom - 6 : dir === 'up' ? q.bottom <= r.top + 6 : dir === 'right' ? q.left >= r.right - 6 : q.right <= r.left + 6;
    if (!ok) continue;
    const gap = vert ? (dir === 'down' ? q.top - r.bottom : r.top - q.bottom) : (dir === 'right' ? q.left - r.right : r.left - q.right);
    const overlap = vert ? q.left < r.right - 2 && q.right > r.left + 2 : q.top < r.bottom - 2 && q.bottom > r.top + 2;
    const off = vert ? Math.abs(q.left + q.width / 2 - cx) : Math.abs(q.top + q.height / 2 - cy);
    const d = Math.max(0, gap) * (vert ? 1 : 1) + (overlap ? off * 0.15 : 300 + off * 2);
    if (d < bs) { bs = d; best = e; }
  }
  if (best) { best.focus({ preventScroll: true }); after(best); }
}
function after(el) {
  if (!el) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  if (el.closest('.car')) { const c = el.closest('.car'); const r = el.getBoundingClientRect(); c.scrollBy({ left: r.left + r.width / 2 - window.innerWidth * 0.32, behavior: 'smooth' }); }
}
const focusedGame = () => { const id = document.activeElement?.closest('[data-id]')?.dataset.id || pageId || (UI.mode === 'fs' ? fsSel : selected); return id ? byId(id) : null; };
function back() {
  if (!$('#modal').hidden) return closeModal();
  if (!$('#menu').hidden) return closeMenu();
  if (!$('#lightbox').hidden) return closeLightbox();
  if (pageId) return closePage();
  if (UI.mode === 'desktop') { if (document.activeElement?.closest('#detail')) { $(`#lib [data-id="${CSS.escape(selected || '')}"]`)?.focus(); return; } if (UI.section !== 'library') setSection('library'); }
  else $(`#fs .ct[data-id="${CSS.escape(fsSel || '')}"]`)?.focus();
}
function cycle(d) {
  if (layer() && UI.mode !== 'fs') return;
  if (UI.mode === 'fs') { const cats = fsCats(); const i = cats.findIndex(([k]) => k === UI.fsCat); UI.fsCat = cats[(i + d + cats.length) % cats.length][0]; saveUI(); renderFS(); setTimeout(() => $('#fs .ct')?.focus(), 30); return; }
  const order = ['details', 'grid', 'list']; UI.view = order[(order.indexOf(UI.view) + d + 3) % 3]; saveUI(); if (UI.section !== 'library') setSection('library'); else { renderTop(); renderMain(); }
  setTimeout(() => $('#lib .on [data-id], #lib .on, #lib [data-id]')?.focus(), 30);
}
function menuForFocused() { const g = focusedGame(); if (g) openMenu(g, document.activeElement?.closest('[data-id]') || document.activeElement); }

document.addEventListener('keydown', (e) => {
  const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  const dirs = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (e.key === 'F11' || ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f')) { e.preventDefault(); setMode(UI.mode === 'fs' ? 'desktop' : 'fs'); return; }
  if (dirs[e.key] && !(inField && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || document.activeElement.tagName === 'SELECT'))) { e.preventDefault(); move(dirs[e.key]); return; }
  if (e.key === 'Escape') { e.preventDefault(); if (inField && document.activeElement.id === 'q') { if (query) { query = ''; document.activeElement.value = ''; renderLib(); } else move('down'); return; } back(); return; }
  if (inField) return;
  if (e.key === 'Enter' && document.activeElement?.matches('.li, .gt, .rowbtn')) { e.preventDefault(); const g = focusedGame(); if (g) play(g); return; }
  if (e.key === 'Backspace') { e.preventDefault(); back(); }
  else if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'f')) { e.preventDefault(); if (UI.mode === 'desktop') { if (UI.section !== 'library') setSection('library'); $('#q')?.focus(); } }
  else if (e.key.toLowerCase() === 'f' && !e.metaKey) { const g = focusedGame(); if (g) { toggleFav(g.id); refreshSelected(); } }
  else if (e.key.toLowerCase() === 'i' && UI.mode === 'fs') { const g = focusedGame(); if (g) openPage(g.id); }
  else if (e.key.toLowerCase() === 'm' || e.key === 'ContextMenu') menuForFocused();
  else if (e.key === '[') cycle(-1); else if (e.key === ']') cycle(1);
  else if ((e.metaKey || e.ctrlKey) && /^[1-3]$/.test(e.key)) { UI.view = ['details', 'grid', 'list'][+e.key - 1]; saveUI(); setSection('library'); }
});

// controller
const pad = { prev: [], dir: null, next: 0, on: false };
function hints(show) {
  const el = $('#hints'); el.hidden = !show; if (!show) return;
  el.innerHTML = UI.mode === 'fs'
    ? '<span><i>A</i>Play / select</span><span><i>X</i>Details</span><span><i>Y</i>Favorite</span><span><i>B</i>Back</span><span><i>LB RB</i>Category</span><span><i>View</i>Desktop</span>'
    : '<span><i>A</i>Select</span><span><i>B</i>Back</span><span><i>Y</i>Favorite</span><span><i>Menu</i>Options</span><span><i>LB RB</i>View</span><span><i>View</i>Fullscreen</span>';
}
function pollPad() {
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  if (!gp) { if (pad.on) { pad.on = false; hints(false); } return; }
  if (!pad.on) { pad.on = true; hints(true); }
  const b = (i) => !!gp.buttons[i]?.pressed; const down = (i) => b(i) && !pad.prev[i];
  if (down(16) || (b(8) && b(9) && (down(8) || down(9)))) foyer.summon();
  if (document.hasFocus()) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const dir = b(12) || ay < -0.55 ? 'up' : b(13) || ay > 0.55 ? 'down' : b(14) || ax < -0.55 ? 'left' : b(15) || ax > 0.55 ? 'right' : null;
    const now = performance.now();
    if (dir && (dir !== pad.dir || now >= pad.next)) { move(dir); pad.next = now + (dir !== pad.dir ? 360 : 110); }
    pad.dir = dir;
    if (down(0)) { const el = document.activeElement; if (el && el !== document.body) el.click(); else move('down'); }
    if (down(1)) back();
    if (down(2)) { const g = focusedGame(); if (g) { if (UI.mode === 'fs') openPage(g.id); else $('#detail [data-play]')?.focus(); } }
    if (down(3)) { const g = focusedGame(); if (g) { toggleFav(g.id); refreshSelected(); } }
    if (down(4)) cycle(-1);
    if (down(5)) cycle(1);
    if (down(9) && !b(8)) { if (!$('#menu').hidden) closeMenu(); else menuForFocused(); }
    if (down(8) && !b(9)) { setMode(UI.mode === 'fs' ? 'desktop' : 'fs'); hints(true); }
    const ry = gp.axes[3] || 0; const sc = layer() || $('#detail');
    if (Math.abs(ry) > 0.3 && sc) sc.scrollBy({ top: ry * 22 });
  }
  pad.prev = gp.buttons.map((x) => x.pressed);
}
setInterval(pollPad, 16);
window.addEventListener('gamepadconnected', () => { hints(true); toast('Controller connected. Press View for Fullscreen mode.'); });
window.addEventListener('gamepaddisconnected', () => hints(false));

// ---------- boot ----------
async function boot() {
  document.addEventListener('mousedown', (e) => { if (!$('#menu').hidden && !e.target.closest('#menu')) closeMenu(); });
  setInterval(() => { updatePlaying(); const c = $('#fs .clock'); if (c) c.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }, 15000);
  foyer.onRunning((r) => { running = r; updatePlaying(); refreshSelected(); if (UI.mode === 'desktop' && UI.section === 'library') { renderExplorer(); for (const el of $$('#lib [data-id]')) { /* running dots */ } } });
  foyer.onState((s) => { S = { ...s, installPick: s.installPick || {} }; });
  foyer.onLibrary((p) => { apply(p); rerender(); });
  foyer.onMetaId((id, appid) => { const g = byId(id); if (g) { g.steamAppId = appid; detailsCache.delete(id); refreshArt(id); if (id === selected) refreshSelected(); } });
  foyer.onMenu((m) => { if (m === 'add') addGame(); if (m === 'search') { if (UI.mode === 'fs') setMode('desktop'); setSection('library'); $('#q')?.focus(); } if (m === 'fullscreen') setMode(UI.mode === 'fs' ? 'desktop' : 'fs'); });
  apply(await foyer.get());
  Object.assign(UI, S.ui || {});
  document.body.classList.toggle('reduce', !!S.settings.reduceMotion);
  const recent = visibleGames().filter((g) => stats(g).last).sort((a, b) => stats(b).last - stats(a).last)[0];
  selected = recent?.id || null;
  setMode(S.settings.startFullscreen ? 'fs' : 'desktop');
  if (UI.mode === 'desktop') { UI.section = 'library'; renderRail(); renderTop(); renderMain(); setTimeout(() => $(`#lib [data-id="${CSS.escape(selected || '')}"]`)?.focus({ preventScroll: false }), 100); }
}
boot();
