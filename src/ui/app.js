/* Foyer UI. Plain DOM, no framework. Everything focusable carries data-nav so a controller can reach it. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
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
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const ICON = {
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>',
  starO: '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8zm0 4.6l-1.6 3.4-3.7.5 2.7 2.5-.7 3.7 3.3-1.8 3.3 1.8-.7-3.7 2.7-2.5-3.7-.5z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
  info: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6h2zm0-8h-2V7h2z"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zm12.5 3a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a7 7 0 010 13.4v2.1a9 9 0 000-17.6z"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zm16.6 3l2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

let L = { games: [], launchers: [] }; let S = { favorites: [], collections: {}, hidden: [], play: {}, launchMode: {}, settings: {} };
let running = []; let tab = 'home'; let libFilter = 'all'; let libSort = 'recent'; let query = '';
let pageId = null; let kbMode = false;
const detailsCache = new Map();
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';

// ---------- helpers ----------
const fileUrl = (p) => (!p ? null : p.startsWith('/') ? 'foyer://file/' + encodeURIComponent(p) : p);
const byId = (id) => L.games.find((g) => g.id === id);
const isFav = (id) => S.favorites.includes(id);
const visibleGames = () => L.games.filter((g) => !S.hidden.includes(g.id));
const NATIVE_TIME = new Set(['steam', 'epic', 'gog', 'amazon', 'heroic']);
function stats(g) {
  const p = S.play[g.id] || {};
  const native = NATIVE_TIME.has(g.source) ? g.playtime || 0 : 0;
  return { minutes: Math.max(native, p.minutes || 0), last: Math.max(g.lastPlayed || 0, p.lastPlayed || 0), launches: p.launches || 0 };
}
function fmtTime(m) { if (!m) return null; if (m < 60) return `${m} min`; const hrs = Math.floor(m / 60); return hrs >= 100 ? `${hrs} hrs` : `${hrs} hr ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); }
function ago(t) {
  if (!t) return null; const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  const d = Math.round(s / 86400); if (d === 1) return 'yesterday'; if (d < 30) return `${d} days ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
}
const fmtSize = (b) => (!b ? null : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const SYS_SHORT = { nes: 'NES', snes: 'SNES', gb: 'GB', gbc: 'GBC', gba: 'GBA', n64: 'N64', nds: 'DS', gamecube: 'GC', wii: 'Wii', switch: 'Switch' };
function groupOf(g) { return g.source === 'rom' ? 'Nintendo' : g.sourceLabel; }

function launcherName(g, mode) {
  const spec = g.launch?.[mode] || g.launch?.store;
  if (!spec) return '';
  if (spec.type === 'builtin') return 'Foyer';
  if (spec.type === 'dolphin') return 'Dolphin';
  if (spec.type === 'ryujinx') return 'Ryujinx';
  if (mode === 'direct') return 'direct';
  if (g.via === 'Heroic') return 'Heroic';
  return ({ steam: 'Steam', epic: 'Epic', gog: 'GOG Galaxy', battlenet: 'Battle.net', ubisoft: 'Ubisoft Connect', ea: 'EA app', hoyoplay: 'HoYoPlay' })[g.source] || '';
}
const hasModes = (g) => !!(g.launch?.store && g.launch?.direct && JSON.stringify(g.launch.store) !== JSON.stringify(g.launch.direct));
const modeOf = (g) => (hasModes(g) ? S.launchMode[g.id] || S.settings.defaultLaunch || 'store' : 'store');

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
    hero: [a.hero, s && `${s}/library_hero.jpg`, a.header, s && `${s}/header.jpg`].map(fileUrl),
    logo: [a.logo, s && `${s}/logo.png`].map(fileUrl),
    icon: fileUrl(a.icon),
  };
}
function hue(str) { let x = 0; for (const c of str) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; }
function titleCard(g) {
  return h('div', { class: 'card-fallback' },
    h('div', { class: 'band', style: { background: `hsl(${hue(g.title)} 28% 34%)` } }),
    h('div', { class: 'ft' }, g.title), h('div', { class: 'fs' }, g.source === 'rom' ? g.sourceLabel : g.sourceLabel));
}
async function fillCover(box, g, wide) {
  const a = artOf(g);
  const token = (box._t = (box._t || 0) + 1);
  const put = (el) => { if (box._t === token) { box.replaceChildren(el); } };
  if (wide) {
    const u = await first([...a.hero.slice(0, 1), ...a.wide, ...a.hero.slice(1)]);
    if (u) return put(h('img', { src: u, alt: '', class: g.art?.pixel ? 'pixel' : null }));
  }
  const c = await first(a.cover);
  if (c) return put(h('img', { src: c, alt: '' }));
  if (a.icon) return put(h('div', { class: 'card-icon' }, h('img', { src: a.icon, alt: '' }), h('div', { class: 'nm' }, g.title)));
  const w = await first(a.wide);
  if (w) return put(h('div', { class: 'card-wide-img' }, h('img', { src: w, alt: '' }), h('div', { class: 'ft' }, g.title)));
  put(titleCard(g));
}

// ---------- tiles ----------
function tile(g, opts = {}) {
  const st = stats(g);
  const box = h('div', { class: 'art' });
  const isRun = running.some((r) => r.id === g.id);
  const el = h('button', { class: `tile${opts.wide ? ' wide' : ''}${g.source === 'rom' ? ' pixel' : ''}`, 'data-nav': true, 'data-id': g.id, title: g.title,
    onclick: () => (opts.onActivate ? opts.onActivate(g) : openPage(g.id)),
    oncontextmenu: (e) => { e.preventDefault(); openMenu(g, el); },
    onfocus: () => opts.onFocus && opts.onFocus(g) },
    box,
    isRun ? h('span', { class: 'tag play' }, 'Playing') : g.source === 'rom' ? h('span', { class: 'tag' }, SYS_SHORT[g.system]) : null,
    isFav(g.id) && !opts.wide ? h('span', { html: ICON.star.replace('<svg', '<svg class="fav"') }) : null,
    opts.wide ? h('div', { class: 'cap' }, h('b', {}, g.title), h('span', {}, [ago(st.last) && `Played ${ago(st.last)}`, fmtTime(st.minutes)].filter(Boolean).join(' · ') || g.sourceLabel)) : h('div', { class: 'label' }, g.title));
  fillCover(box, g, opts.wide);
  return el;
}
function refreshTiles(id) {
  const g = byId(id); if (!g) return;
  for (const t of $$(`.tile[data-id="${CSS.escape(id)}"]`)) {
    const fav = t.querySelector('.fav'); if (fav) fav.parentElement.remove();
    if (isFav(id) && !t.classList.contains('wide')) t.append(h('span', { html: ICON.star.replace('<svg', '<svg class="fav"') }));
    fillCover(t.querySelector('.art'), g, t.classList.contains('wide'));
  }
}

// ---------- details ----------
function getDetails(g) {
  if (!g || g.source === 'rom') return Promise.resolve(null);
  if (!detailsCache.has(g.id)) detailsCache.set(g.id, foyer.details(g.id).then((d) => { if (d?.appid && !g.steamAppId) { g.steamAppId = d.appid; refreshTiles(g.id); } return d; }).catch(() => null));
  return detailsCache.get(g.id);
}

// ---------- hero (home + game page) ----------
function makeHero(mode) {
  const imgA = h('img', { class: 'layer', alt: '' }); const imgB = h('img', { class: 'layer', alt: '' });
  const video = h('video', { class: 'layer', muted: true, playsinline: true, loop: true, preload: 'none' });
  const info = h('div', { class: 'info' });
  const muteBtn = h('button', { class: 'btn icon mute', 'data-nav': true, title: 'Trailer sound', hidden: true, onclick: () => toggleSound() });
  const root = h('section', { class: 'hero' }, imgA, imgB, video, h('div', { class: 'scrim' }), info, muteBtn);
  let cur = null; let token = 0; let hls = null; let front = imgA; let timer = null;
  const setSoundIcon = () => { muteBtn.innerHTML = video.muted ? ICON.soundOff : ICON.soundOn; };
  function toggleSound() { video.muted = !video.muted; S.settings.trailerSound = !video.muted; foyer.setState({ settings: { trailerSound: !video.muted } }); setSoundIcon(); }
  function stopVideo() {
    clearTimeout(timer); video.classList.remove('show'); muteBtn.hidden = true;
    if (hls) { hls.destroy(); hls = null; }
    video.pause(); video.removeAttribute('src'); try { video.load(); } catch {}
  }
  async function bg(url, pixel) {
    if (!url) return;
    const back = front === imgA ? imgB : imgA;
    back.classList.toggle('pixel', !!pixel);
    back.src = url; try { await back.decode(); } catch { return; }
    back.classList.add('show'); front.classList.remove('show'); front = back;
  }
  function playMovie(m, t) {
    if (t !== token || !m) return;
    video.muted = !S.settings.trailerSound; setSoundIcon();
    const show = () => { if (t !== token) return; video.classList.add('show'); muteBtn.hidden = false; };
    video.oncanplay = () => { video.play().then(show).catch(() => {}); };
    video.onerror = () => stopVideo();
    if (m.mp4 || m.webm) { video.src = m.mp4 || m.webm; video.load(); }
    else if (m.hls && window.Hls?.isSupported()) {
      hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 24, startLevel: -1 });
      hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) stopVideo(); });
      hls.loadSource(m.hls); hls.attachMedia(video);
    } else if (m.hls && video.canPlayType('application/vnd.apple.mpegurl')) { video.src = m.hls; }
  }
  async function set(g, { force } = {}) {
    if (!g || (cur === g.id && !force)) return;
    cur = g.id; const t = ++token; stopVideo();
    const a = artOf(g);
    first(a.hero).then((u) => { if (t !== token) return; if (u) bg(u, g.art?.pixel); else first([...a.cover]).then((c) => t === token && bg(c)); });
    renderInfo(g, null, t);
    const d = await getDetails(g);
    if (t !== token) return;
    renderInfo(g, d, t);
    if (d?.details) {
      const hasArt = await first(a.hero);
      if (t !== token) return;
      if (!hasArt) bg(d.details.background || d.details.screenshots?.[0]?.full);
    }
    if (!S.settings.autoplay || S.settings.reduceMotion) return;
    const movies = d?.details?.movies || [];
    const m = movies.find((x) => x.highlight) || movies[0];
    if (m) timer = setTimeout(() => playMovie(m, t), mode === 'page' ? 500 : 1300);
  }
  async function renderInfo(g, d, t) {
    const st = stats(g);
    const a = artOf(g);
    const logoUrl = await first(a.logo);
    if (t !== token) return;
    const desc = g.description || d?.details?.description;
    const runningNow = running.some((r) => r.id === g.id);
    const m = modeOf(g); const via = launcherName(g, m);
    info.replaceChildren(
      logoUrl ? h('img', { class: 'logo', src: logoUrl, alt: g.title }) : h('h1', {}, g.title),
      h('div', { class: 'meta' },
        h('b', {}, g.sourceLabel), g.via ? h('span', {}, g.via) : null,
        fmtTime(st.minutes) ? h('span', {}, `${fmtTime(st.minutes)} played`) : null,
        ago(st.last) ? h('span', {}, `Last played ${ago(st.last)}`) : null),
      desc && mode === 'page' ? h('p', { class: 'blurb' }, desc) : null,
      h('div', { class: 'actions' },
        runningNow
          ? h('button', { class: 'btn primary', 'data-nav': true, 'data-id': g.id, onclick: () => foyer.quit(g.id) }, 'Quit game')
          : h('button', { class: 'btn primary', 'data-nav': true, 'data-id': g.id, 'data-play': true, onclick: () => play(g) }, h('span', { html: ICON.play }), 'Play', via ? h('small', {}, via) : null),
        mode === 'home' ? h('button', { class: 'btn', 'data-nav': true, 'data-id': g.id, onclick: () => openPage(g.id) }, 'Details') : null,
        h('button', { class: `btn icon${isFav(g.id) ? ' on' : ''}`, 'data-nav': true, 'data-id': g.id, 'data-fav': true, title: 'Favorite', html: isFav(g.id) ? ICON.star : ICON.starO, onclick: (e) => { toggleFav(g.id); e.currentTarget.innerHTML = isFav(g.id) ? ICON.star : ICON.starO; e.currentTarget.classList.toggle('on', isFav(g.id)); } }),
        h('button', { class: 'btn icon', 'data-nav': true, 'data-id': g.id, title: 'More', html: ICON.more, onclick: (e) => openMenu(g, e.currentTarget) })));
  }
  return { root, set, stop: () => { token++; stopVideo(); cur = null; }, refresh: () => { if (cur) { const g = byId(cur); if (g) renderInfo(g, null, token).then(() => getDetails(g).then((d) => renderInfo(g, d, token))); } } };
}

// ---------- views ----------
let homeHero = null; let pageHero = null;
function setTab(t, opts = {}) {
  tab = t;
  for (const b of $$('.tab')) b.classList.toggle('on', b.dataset.tab === t);
  render(opts);
}
function render(opts = {}) {
  if (homeHero && tab !== 'home') { homeHero.stop(); homeHero = null; }
  const v = $('#view');
  const keep = opts.keepFocus ? document.activeElement?.dataset?.id || document.activeElement?.dataset?.key : null;
  const top = v.scrollTop;
  v.replaceChildren(tab === 'home' ? viewHome() : tab === 'library' ? viewLibrary() : tab === 'emulators' ? viewEmulators() : viewSettings());
  if (opts.keepFocus) { v.scrollTop = top; const el = keep && (v.querySelector(`[data-id="${CSS.escape(keep)}"]`) || v.querySelector(`[data-key="${CSS.escape(keep)}"]`)); if (el) el.focus({ preventScroll: true }); }
  else v.scrollTop = 0;
  topbar();
}
function topbar() { $('#top').classList.toggle('solid', !(tab === 'home' && $('#view').scrollTop < 60) || !$('#page').hidden); }

function row(title, items, sub) {
  if (!items.length) return null;
  return h('section', { class: 'row' }, h('h2', { class: 'row-title' }, title, sub ? h('small', {}, sub) : null), h('div', { class: 'row-scroll' }, items));
}

function viewHome() {
  const games = visibleGames();
  if (!games.length) return h('div', { class: 'pad' }, h('div', { class: 'empty' }, h('b', {}, 'No games found yet'), 'Foyer looks in Steam, Heroic (Epic, GOG, Amazon), CrossOver bottles (Steam, Epic, GOG Galaxy, Battle.net, Ubisoft Connect, EA app, HoYoPlay), Battle.net and Epic for Mac, PlayCover, game apps in /Applications and your ROM folder. Install a game, or add one from Library.'));
  homeHero = makeHero('home');
  const focusHero = (g) => homeHero.set(g);
  const recent = games.filter((g) => stats(g).last).sort((a, b) => stats(b).last - stats(a).last).slice(0, 14);
  const lead = recent.length ? recent : [...games].sort((a, b) => a.title.localeCompare(b.title)).slice(0, 14);
  const rows = [];
  rows.push(row(recent.length ? 'Jump back in' : 'Your games', lead.map((g, i) => tile(g, { wide: i === 0, onFocus: focusHero }))));
  const favs = games.filter((g) => isFav(g.id));
  rows.push(row('Favorites', favs.map((g) => tile(g, { onFocus: focusHero }))));
  for (const [name, ids] of Object.entries(S.collections || {})) rows.push(row(name, ids.map(byId).filter(Boolean).map((g) => tile(g, { onFocus: focusHero })), 'Collection'));
  const groups = {};
  for (const g of games) (groups[groupOf(g)] ||= []).push(g);
  for (const [name, list] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) {
    list.sort((a, b) => stats(b).last - stats(a).last || a.title.localeCompare(b.title));
    rows.push(row(name, list.map((g) => tile(g, { onFocus: focusHero })), `${list.length}`));
  }
  const newsRow = h('section', { class: 'row', hidden: true });
  rows.push(newsRow);
  rows.push(row('Launchers', L.launchers.map((l) => h('button', { class: 'launcher', 'data-nav': true, 'data-key': l.id, onclick: () => foyer.openLauncher(l.id).then((e) => e && toast(e, true)) },
    l.icon ? h('img', { src: fileUrl(l.icon), alt: '' }) : h('div', { class: 'mono' }, l.title.slice(0, 1)),
    h('div', {}, h('b', {}, l.title), h('span', {}, l.via || 'Mac'))))));
  // news across the games you play most
  const newsIds = [...new Set([...recent, ...favs, ...games].filter((g) => g.source !== 'rom').map((g) => g.id))].slice(0, 10);
  foyer.newsFeed(newsIds).then((items) => {
    if (!items?.length || !newsRow.isConnected) return;
    newsRow.hidden = false;
    newsRow.append(h('h2', { class: 'row-title' }, 'News from your games'), h('div', { class: 'row-scroll' }, items.map((n) => h('button', { class: 'news', 'data-nav': true, 'data-key': n.url, onclick: () => foyer.openUrl(n.url), onfocus: () => focusHero(byId(n.gameId)) },
      h('div', { class: 'im', style: { backgroundImage: `url("${n.image || `${CDN}/${n.appid}/header.jpg`}")` } }),
      h('div', { class: 'bd' }, h('div', { class: 'gm' }, n.game), h('b', {}, n.title), h('span', {}, `${n.label || 'News'} · ${ago(n.date)}`))))));
  });
  homeHero.set(lead[0]);
  return h('div', {}, homeHero.root, h('div', { class: 'rows' }, rows));
}

function libraryList() {
  let list = libFilter === 'hidden' ? L.games.filter((g) => S.hidden.includes(g.id)) : visibleGames();
  if (libFilter === 'fav') list = list.filter((g) => isFav(g.id));
  else if (libFilter === 'recent') list = list.filter((g) => stats(g).last);
  else if (libFilter.startsWith('src:')) list = list.filter((g) => groupOf(g) === libFilter.slice(4));
  else if (libFilter.startsWith('sys:')) list = list.filter((g) => g.system === libFilter.slice(4));
  else if (libFilter.startsWith('col:')) { const ids = S.collections[libFilter.slice(4)] || []; list = list.filter((g) => ids.includes(g.id)); }
  if (query) { const q = query.toLowerCase(); list = list.filter((g) => g.title.toLowerCase().includes(q) || (g.sourceLabel || '').toLowerCase().includes(q)); }
  const by = { recent: (a, b) => stats(b).last - stats(a).last || a.title.localeCompare(b.title), az: (a, b) => a.title.localeCompare(b.title), time: (a, b) => stats(b).minutes - stats(a).minutes || a.title.localeCompare(b.title), size: (a, b) => (b.size || 0) - (a.size || 0) };
  return list.sort(by[libSort] || by.az);
}
function viewLibrary() {
  const games = visibleGames();
  const f = (key, label, n) => h('button', { class: `filter${libFilter === key ? ' on' : ''}`, 'data-nav': true, 'data-key': `f:${key}`, onclick: () => { libFilter = key; render({ keepFocus: true }); } }, label, n != null ? h('span', {}, n) : null);
  const groups = {}; for (const g of games) groups[groupOf(g)] = (groups[groupOf(g)] || 0) + 1;
  const list = libraryList();
  const titleFor = libFilter === 'all' ? 'All games' : libFilter === 'fav' ? 'Favorites' : libFilter === 'recent' ? 'Recently played' : libFilter === 'hidden' ? 'Hidden' : libFilter.split(':').slice(1).join(':').replace(/^(\w+)$/, (m) => SYS_SHORT[m] ? (L.systems[m]?.name || m) : m);
  return h('div', { class: 'pad' }, h('div', { class: 'lib' },
    h('nav', { class: 'filters' },
      h('h3', {}, 'Library'), f('all', 'All games', games.length), f('fav', 'Favorites', games.filter((g) => isFav(g.id)).length), f('recent', 'Recently played', games.filter((g) => stats(g).last).length),
      h('h3', {}, 'Stores'), Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, n]) => f(`src:${k}`, k, n)),
      Object.keys(S.collections || {}).length ? [h('h3', {}, 'Collections'), Object.entries(S.collections).map(([k, ids]) => f(`col:${k}`, k, ids.filter(byId).length))] : null,
      S.hidden.length ? [h('h3', {}, 'Other'), f('hidden', 'Hidden', S.hidden.length)] : null),
    h('div', {},
      h('div', { class: 'lib-head' }, h('h1', {}, query ? `“${query}”` : titleFor), h('span', { class: 'count' }, `${list.length}`), h('div', { class: 'sp' }),
        h('select', { class: 'select', 'data-nav': true, 'data-key': 'sort', onchange: (e) => { libSort = e.target.value; render({ keepFocus: true }); } },
          [['recent', 'Recently played'], ['az', 'A–Z'], ['time', 'Most played'], ['size', 'Size']].map(([v, t]) => h('option', { value: v, selected: libSort === v }, t))),
        h('button', { class: 'btn', 'data-nav': true, 'data-key': 'add', onclick: addGame }, 'Add a game')),
      list.length ? h('div', { class: 'grid' }, list.map((g) => tile(g))) : h('div', { class: 'empty' }, h('b', {}, query ? 'No matches' : 'Nothing here yet'), query ? 'Try another name.' : 'Games show up here as soon as a store or folder has them installed.'))));
}

function viewEmulators() {
  const roms = L.games.filter((g) => g.source === 'rom' && !S.hidden.includes(g.id));
  const em = L.emulators || {};
  const status = (sys) => {
    const e = L.systems[sys].emu;
    if (e === 'builtin') return h('div', { class: 'st ok' }, 'Plays inside Foyer');
    if (e === 'dolphin') return em.dolphin ? h('div', { class: 'st ok' }, 'Dolphin ready') : h('div', { class: 'st no' }, 'Needs Dolphin');
    return em.ryujinx ? h('div', { class: 'st ok' }, 'Ryujinx ready') : h('div', { class: 'st no' }, 'Needs Ryujinx');
  };
  const systems = Object.entries(L.systems).map(([k, s]) => {
    const n = roms.filter((g) => g.system === k).length;
    return h('button', { class: 'sys', 'data-nav': true, 'data-key': `sys:${k}`, onclick: () => { libFilter = `sys:${k}`; query = ''; setTab('library'); } },
      h('b', {}, s.name), h('div', { class: 'n' }, n), h('span', {}, s.ext.map((x) => '.' + x).join('  ')), status(k));
  });
  const rows = Object.entries(L.systems).map(([k, s]) => row(s.name, roms.filter((g) => g.system === k).sort((a, b) => stats(b).last - stats(a).last || a.title.localeCompare(b.title)).map((g) => tile(g))));
  return h('div', { class: 'pad emu' },
    h('h1', {}, 'Nintendo'),
    h('p', { class: 'lead' }, 'NES, SNES, Game Boy, GBA, N64 and DS play right here. GameCube and Wii open in Dolphin, Switch in Ryujinx.'),
    h('div', { class: 'actions', style: { marginBottom: '28px' } },
      h('button', { class: 'btn primary', 'data-nav': true, 'data-key': 'romdir', onclick: () => foyer.openPath(L.romRoot) }, 'Open ROM folder'),
      h('button', { class: 'btn', 'data-nav': true, 'data-key': 'rescan', onclick: rescan }, 'Scan again'),
      em.dolphin ? null : h('button', { class: 'btn', 'data-nav': true, 'data-key': 'getdol', onclick: () => foyer.openUrl('https://dolphin-emu.org/download/') }, 'Get Dolphin'),
      em.ryujinx ? null : h('button', { class: 'btn', 'data-nav': true, 'data-key': 'getryu', onclick: () => foyer.openUrl('https://ryujinx.app/') }, 'Get Ryujinx')),
    h('p', { class: 'note' }, `Drop ROMs into the matching folder in ${L.romRoot.replace(/^\/Users\/[^/]+/, '~')}. Only use games you own. Ryujinx also needs your own prod.keys and firmware dumped from your Switch. Save states for built-in systems live in each game's in-game menu.`),
    h('div', { class: 'systems' }, systems),
    rows);
}

function viewSettings() {
  const st = S.settings;
  const set = (patch) => { Object.assign(S.settings, patch); foyer.setState({ settings: patch }); if ('reduceMotion' in patch) document.body.classList.toggle('reduce', !!patch.reduceMotion); render({ keepFocus: true }); };
  const sw = (key, label, desc) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), desc ? h('span', {}, desc) : null),
    h('button', { class: `sw${st[key] ? ' on' : ''}`, 'data-nav': true, 'data-key': `s:${key}`, role: 'switch', 'aria-checked': String(!!st[key]), onclick: () => set({ [key]: !st[key] }) }));
  const folders = (key, label, desc) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), h('span', {}, desc),
    h('div', {}, (st[key] || []).map((p) => h('span', { class: 'chip' }, p.replace(/^\/Users\/[^/]+/, '~'), h('button', { 'data-nav': true, 'data-key': `rm:${key}:${p}`, title: 'Remove', onclick: () => { set({ [key]: st[key].filter((x) => x !== p) }); rescan(); } }, '×'))))),
    h('button', { class: 'btn', 'data-nav': true, 'data-key': `add:${key}`, onclick: async () => { const p = await foyer.pickFolder(); if (p && !(st[key] || []).includes(p)) { set({ [key]: [...(st[key] || []), p] }); rescan(); } } }, 'Add folder'));
  const appPath = (key, label, found) => h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, label), h('span', {}, st[key] ? st[key] : found ? 'Found automatically' : 'Not found in Applications')),
    st[key] ? h('button', { class: 'btn', 'data-nav': true, 'data-key': `auto:${key}`, onclick: () => set({ [key]: '' }) }, 'Use automatic') : null,
    h('button', { class: 'btn', 'data-nav': true, 'data-key': `pick:${key}`, onclick: async () => { const p = await foyer.pickApp(); if (p) { set({ [key]: p }); rescan(); } } }, 'Choose…'));
  const hidden = S.hidden.map(byId).filter(Boolean);
  return h('div', { class: 'pad' }, h('div', { class: 'settings' },
    h('h1', {}, 'Settings'), h('p', { class: 'lead' }, `${L.games.length} games from ${new Set(L.games.map(groupOf)).size} sources, scanned in ${L.scannedIn || 0} ms.`),
    h('div', { class: 'group' }, h('h4', {}, 'Launching'),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Start games'), h('span', {}, 'Through the store keeps cloud saves, overlays and DRM working. Direct skips the store client. Each game can override this.')),
        h('div', { class: 'seg' }, [['store', 'Through store'], ['direct', 'Direct']].map(([v, t]) => h('button', { class: st.defaultLaunch === v ? 'on' : '', 'data-nav': true, 'data-key': `dl:${v}`, onclick: () => set({ defaultLaunch: v }) }, t)))),
      sw('minimizeWhilePlaying', 'Minimise Foyer while a game runs', 'It comes back when the game closes, or press the Guide button (or View + Menu) on your controller.'),
      sw('startFullscreen', 'Open in full screen', 'Couch mode. Toggle any time with Control-Command-F.')),
    h('div', { class: 'group' }, h('h4', {}, 'Home'),
      sw('autoplay', 'Play trailers', 'The focused game’s trailer plays behind it, from its Steam store page.'),
      sw('trailerSound', 'Trailer sound', 'Off keeps trailers muted until you turn sound on.'),
      sw('reduceMotion', 'Reduce motion', 'No trailers, zooms or fades.')),
    h('div', { class: 'group' }, h('h4', {}, 'Folders'),
      folders('appFolders', 'Extra game folders', 'Every .app in these folders counts as a game.'),
      folders('romFolders', 'ROM folders', 'Searched three levels deep. Folder names like “SNES” or “Wii” set the system.')),
    h('div', { class: 'group' }, h('h4', {}, 'Emulators'),
      appPath('dolphinPath', 'Dolphin (GameCube, Wii)', L.emulators?.dolphin), appPath('ryujinxPath', 'Ryujinx (Switch)', L.emulators?.ryujinx)),
    h('div', { class: 'group' }, h('h4', {}, 'Library'),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Scan again'), h('span', {}, 'Foyer also rescans each time it starts. Shortcut: Command-R.')), h('button', { class: 'btn', 'data-nav': true, 'data-key': 'rescan2', onclick: rescan }, 'Scan')),
      h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Add a game by hand'), h('span', {}, 'Any .app, script or file Foyer didn’t find.')), h('button', { class: 'btn', 'data-nav': true, 'data-key': 'add2', onclick: addGame }, 'Add…')),
      hidden.length ? h('div', { class: 'set' }, h('div', { class: 't' }, h('b', {}, 'Hidden games'), h('div', {}, hidden.map((g) => h('span', { class: 'chip' }, g.title, h('button', { 'data-nav': true, 'data-key': `unhide:${g.id}`, title: 'Show again', onclick: () => toggleHidden(g.id) }, '×')))))) : null)));
}

// ---------- game page ----------
function openPage(id) {
  const g = byId(id); if (!g) return;
  if (homeHero) homeHero.stop();
  pageId = id;
  const p = $('#page'); p.hidden = false; p.scrollTop = 0;
  pageHero = makeHero('page');
  const back = h('button', { class: 'back', 'data-nav': true, onclick: closePage, html: ICON.back + 'Back' });
  const left = h('div', {}); const side = h('div', { class: 'side' });
  p.replaceChildren(back, pageHero.root, h('div', { class: 'sections' }, left, side));
  pageHero.set(g);
  renderPageBody(g, null, left, side);
  getDetails(g).then((d) => { if (pageId === id) renderPageBody(g, d, left, side); });
  topbar();
  setTimeout(() => (p.querySelector('[data-play]') || p.querySelector('.btn.primary') || back).focus({ preventScroll: true }), 60);
}
function closePage() {
  if (pageHero) { pageHero.stop(); pageHero = null; }
  const id = pageId; pageId = null; $('#page').hidden = true; $('#page').replaceChildren();
  topbar();
  if (tab === 'home') render({ keepFocus: false }); // restart the home hero
  const t = id && $(`#view .tile[data-id="${CSS.escape(id)}"]`);
  (t || $('#view [data-nav]'))?.focus({ preventScroll: false });
}
function renderPageBody(g, d, left, side) {
  const det = d?.details; const st = stats(g);
  const media = [];
  for (const [i, m] of (det?.movies || []).entries()) media.push(h('button', { class: 'shot', 'data-nav': true, style: { backgroundImage: `url("${m.thumb}")` }, onclick: () => lightbox(det, i, 'movie') }, h('span', { class: 'pl', html: ICON.play + (m.name || 'Trailer').replace(/</g, '&lt;') })));
  for (const [i, s] of (det?.screenshots || []).entries()) media.push(h('button', { class: 'shot', 'data-nav': true, style: { backgroundImage: `url("${s.thumb}")` }, onclick: () => lightbox(det, i, 'shot') }));
  if (g.source === 'rom') {
    const a = g.art || {};
    for (const u of [a.header, a.hero].filter(Boolean)) media.push(h('button', { class: 'shot', 'data-nav': true, style: { backgroundImage: `url("${u}")`, imageRendering: 'pixelated' }, onclick: () => foyer.openUrl(u) }));
  }
  const news = d?.news || [];
  left.replaceChildren(
    media.length ? h('div', { class: 'sec' }, h('h3', {}, 'Trailers and screenshots'), h('div', { class: 'media' }, media)) : null,
    det?.about || g.description ? h('div', { class: 'sec about' }, h('h3', {}, 'About'), h('p', {}, det?.about || g.description)) : null,
    news.length ? h('div', { class: 'sec' }, h('h3', {}, 'News and updates'), h('div', {}, news.map((n) => h('button', { class: 'newsitem', 'data-nav': true, onclick: () => foyer.openUrl(n.url) },
      h('div', { class: 'd' }, `${n.label || 'News'} · ${ago(n.date)}`), h('b', {}, n.title), n.text ? h('p', {}, n.text) : null)))) : null,
    !d && g.source !== 'rom' ? h('div', { class: 'sec' }, h('p', { style: { color: 'var(--dim)' } }, 'Loading store page…')) : null,
    d && !d.appid ? h('div', { class: 'sec' }, h('p', { style: { color: 'var(--dim)' } }, 'No store page found for this game, so there are no trailers or news. You can still set your own cover art from the … menu.')) : null);

  const ach = d?.achievements;
  const facts = [
    ['Source', g.sourceLabel], ['Runs through', g.via], ['Developer', det?.developers?.join(', ') || g.developer], ['Publisher', det?.publishers?.join(', ')],
    ['Released', det?.release], ['Genres', det?.genres?.join(', ')], ['Size', fmtSize(g.size)], ['Metacritic', det?.metacritic],
  ].filter(([, v]) => v);
  const cols = Object.entries(S.collections || {}).filter(([, ids]) => ids.includes(g.id)).map(([k]) => k);
  const m = modeOf(g);
  side.replaceChildren(
    h('div', { class: 'panel' }, h('h3', {}, 'Your play'),
      h('dl', { class: 'facts' }, h('dt', {}, 'Played'), h('dd', {}, fmtTime(st.minutes) || 'Not yet'), h('dt', {}, 'Last played'), h('dd', {}, ago(st.last) || '—'), st.launches ? [h('dt', {}, 'Launched from Foyer'), h('dd', {}, `${st.launches}×`)] : null)),
    hasModes(g) ? h('div', { class: 'panel' }, h('h3', {}, 'Start this game'),
      h('div', { class: 'seg' }, [['store', `Through ${launcherName(g, 'store')}`], ['direct', 'Direct']].map(([v, t]) => h('button', { class: m === v ? 'on' : '', 'data-nav': true, onclick: () => { S.launchMode[g.id] = v; foyer.setState({ launchMode: S.launchMode }); renderPageBody(g, d, left, side); pageHero.set(g, { force: false }); pageHero.refresh(); } }, t)))) : null,
    ach ? h('div', { class: 'panel' }, h('h3', {}, 'Achievements'), h('div', { style: { color: 'var(--muted)' } }, `${ach.unlocked} of ${ach.total}`), h('div', { class: 'bar' }, h('i', { style: { width: `${(100 * ach.unlocked) / ach.total}%` } })),
      h('div', { class: 'ach' }, ach.list.slice(0, 30).map((a) => h('button', { 'data-nav': true, title: `${a.name}${a.desc && !(a.hidden && !a.unlocked) ? ' — ' + a.desc : ''}${a.unlocked && a.time ? ` (${new Date(a.time).toLocaleDateString()})` : ''}` },
        a.icon ? h('img', { src: a.icon, class: a.unlocked ? '' : 'locked', alt: a.name }) : h('div', { class: 'x' }))))) : det?.achievementsTotal ? h('div', { class: 'panel' }, h('h3', {}, 'Achievements'), h('div', { style: { color: 'var(--muted)' } }, `${det.achievementsTotal} on Steam`)) : null,
    h('div', { class: 'panel' }, h('h3', {}, 'Details'), h('dl', { class: 'facts' }, facts.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
      cols.length ? h('div', { style: { marginTop: '12px' } }, cols.map((c) => h('span', { class: 'chip', style: { paddingRight: '10px' } }, c))) : null,
      h('div', { class: 'actions', style: { marginTop: '16px' } },
        h('button', { class: 'btn', 'data-nav': true, onclick: () => foyer.reveal(g.id) }, 'Show in Finder'),
        d?.appid || g.storeUrl ? h('button', { class: 'btn', 'data-nav': true, onclick: () => foyer.openUrl(g.storeUrl || `https://store.steampowered.com/app/${d.appid}`) }, 'Store page') : null)));
}

// ---------- lightbox ----------
let lbHls = null;
function lightbox(det, index, kind) {
  const lb = $('#lightbox');
  const items = [...(det.movies || []).map((m) => ({ kind: 'movie', m })), ...(det.screenshots || []).map((s) => ({ kind: 'shot', s }))];
  let i = kind === 'movie' ? index : (det.movies || []).length + index;
  const show = () => {
    if (lbHls) { lbHls.destroy(); lbHls = null; }
    const it = items[i];
    let media;
    if (it.kind === 'movie') {
      media = h('video', { controls: true, autoplay: true, playsinline: true });
      if (it.m.mp4 || it.m.webm) media.src = it.m.mp4 || it.m.webm;
      else if (window.Hls?.isSupported()) { lbHls = new Hls({ startLevel: -1 }); lbHls.loadSource(it.m.hls); lbHls.attachMedia(media); }
    } else media = h('img', { src: it.s.full, alt: '' });
    lb.replaceChildren(media,
      h('button', { class: 'nv prev', 'data-nav': true, onclick: () => { i = (i - 1 + items.length) % items.length; show(); } }, '‹'),
      h('button', { class: 'nv next', 'data-nav': true, onclick: () => { i = (i + 1) % items.length; show(); } }, '›'),
      h('div', { class: 'cap' }, `${i + 1} / ${items.length}${it.kind === 'movie' && it.m.name ? ' · ' + it.m.name : ''}`));
    lb.querySelector('.next').focus();
  };
  if (pageHero) pageHero.stop();
  lb.hidden = false; lb.onclick = (e) => { if (e.target === lb) closeLightbox(); };
  show();
}
function closeLightbox() {
  if (lbHls) { lbHls.destroy(); lbHls = null; }
  const lb = $('#lightbox'); lb.hidden = true; lb.replaceChildren();
  if (pageId && pageHero) { pageHero.set(byId(pageId), { force: true }); }
  $('#page .shot')?.focus();
}

// ---------- actions ----------
async function play(g, mode) {
  mode = mode || modeOf(g);
  toast(`Starting ${g.title}${launcherName(g, mode) && launcherName(g, mode) !== 'Foyer' ? ` with ${launcherName(g, mode)}` : ''}…`);
  const err = await foyer.launch(g.id, mode);
  if (err) toast(err, true);
}
function toggleFav(id) {
  S.favorites = isFav(id) ? S.favorites.filter((x) => x !== id) : [...S.favorites, id];
  foyer.setState({ favorites: S.favorites });
  refreshTiles(id);
  toast(isFav(id) ? 'Added to Favorites' : 'Removed from Favorites');
}
function toggleHidden(id) {
  S.hidden = S.hidden.includes(id) ? S.hidden.filter((x) => x !== id) : [...S.hidden, id];
  foyer.setState({ hidden: S.hidden });
  if (pageId === id) closePage();
  render({ keepFocus: true });
}
async function rescan() {
  toast('Scanning…');
  apply(await foyer.rescan());
  render({ keepFocus: true });
  toast(`Found ${L.games.length} games`);
}
async function addGame() { const p = await foyer.addGame(); if (p) { apply(p); render({ keepFocus: true }); toast('Game added'); } }
function apply(p) { L = p; S = p.state; running = p.running || []; updatePlaying(); }

function openMenu(g, anchor) {
  const menu = $('#menu');
  const item = (label, fn) => h('button', { 'data-nav': true, onclick: () => { closeMenu(); fn(); } }, label);
  const store = g.storeUrl || (g.steamAppId ? `https://store.steampowered.com/app/${g.steamAppId}` : null);
  menu.replaceChildren(h('div', { class: 'mh' }, g.title),
    running.some((r) => r.id === g.id) ? item('Quit game', () => foyer.quit(g.id)) : item(`Play${launcherName(g, modeOf(g)) ? ` (${launcherName(g, modeOf(g))})` : ''}`, () => play(g)),
    hasModes(g) ? item(modeOf(g) === 'store' ? 'Play directly' : `Play through ${launcherName(g, 'store')}`, () => play(g, modeOf(g) === 'store' ? 'direct' : 'store')) : null,
    pageId !== g.id ? item('Details', () => openPage(g.id)) : null,
    h('hr'),
    item(isFav(g.id) ? 'Remove from Favorites' : 'Add to Favorites', () => { toggleFav(g.id); pageHero?.refresh(); homeHero?.refresh(); }),
    item('Add to a collection…', () => collectionModal(g)),
    item('Set cover art…', async () => { apply({ ...L, state: await foyer.setCover(g.id) }); g.art.custom = S.covers[g.id]; refreshTiles(g.id); }),
    S.covers?.[g.id] ? item('Use store cover art', async () => { S = await foyer.resetCover(g.id); delete g.art.custom; refreshTiles(g.id); }) : null,
    h('hr'),
    item('Show in Finder', () => foyer.reveal(g.id)),
    store ? item('Open store page', () => foyer.openUrl(store)) : null,
    item(S.hidden.includes(g.id) ? 'Show in library again' : 'Hide from library', () => toggleHidden(g.id)),
    g.source === 'custom' ? item('Remove from Foyer', async () => { apply(await foyer.removeGame(g.id)); if (pageId) closePage(); render(); }) : null);
  menu.hidden = false;
  const r = anchor.getBoundingClientRect();
  const mw = 260, mh = menu.offsetHeight;
  menu.style.left = `${Math.min(window.innerWidth - mw - 12, Math.max(12, r.left))}px`;
  menu.style.top = `${r.bottom + mh + 8 < window.innerHeight ? r.bottom + 8 : Math.max(12, r.top - mh - 8)}px`;
  menu._return = anchor;
  menu.querySelector('button').focus();
}
function closeMenu() { const m = $('#menu'); if (m.hidden) return; m.hidden = true; const r = m._return; m.replaceChildren(); if (r?.isConnected) r.focus({ preventScroll: true }); }

function collectionModal(g) {
  const modal = $('#modal');
  const draw = () => {
    const input = h('input', { class: 'input', 'data-nav': true, placeholder: 'New collection name' });
    const add = () => { const n = input.value.trim(); if (!n) return; S.collections[n] = [...new Set([...(S.collections[n] || []), g.id])]; foyer.setState({ collections: S.collections }); draw(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    modal.replaceChildren(h('div', { class: 'box' }, h('h3', {}, `Collections for ${g.title}`),
      Object.entries(S.collections).map(([n, ids]) => h('button', { class: `opt${ids.includes(g.id) ? ' on' : ''}`, 'data-nav': true, onclick: () => {
        S.collections[n] = ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id];
        if (!S.collections[n].length) delete S.collections[n];
        foyer.setState({ collections: S.collections }); draw();
      } }, n)),
      h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px' } }, input, h('button', { class: 'btn', 'data-nav': true, onclick: add }, 'Add')),
      h('div', { class: 'row2' }, h('button', { class: 'btn primary', 'data-nav': true, onclick: closeModal }, 'Done'))));
    (modal.querySelector('.opt') || input).focus();
  };
  modal.hidden = false; modal.onclick = (e) => { if (e.target === modal) closeModal(); };
  draw();
}
function closeModal() { $('#modal').hidden = true; $('#modal').replaceChildren(); if (tab !== 'home' || !pageId) render({ keepFocus: true }); }

let toastT;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), bad ? 5000 : 2600); }

function updatePlaying() {
  const el = $('#playing');
  if (!running.length) { el.hidden = true; return; }
  const r = running[0]; const g = byId(r.id);
  el.hidden = false;
  el.replaceChildren(h('span', { class: 'dot' }), `${g ? g.title : 'Game'} · ${Math.max(1, Math.round((Date.now() - r.since) / 60000))} min`, h('button', { 'data-nav': true, onclick: () => foyer.quit(r.id) }, 'Quit'));
  for (const t of $$('.tile')) { const on = running.some((x) => x.id === t.dataset.id); const tag = t.querySelector('.tag.play'); if (on && !tag) t.append(h('span', { class: 'tag play' }, 'Playing')); if (!on && tag) tag.remove(); }
}

// ---------- spatial navigation ----------
function layer() {
  for (const s of ['#modal', '#menu', '#lightbox', '#page']) if (!$(s).hidden) return $(s);
  return null;
}
function focusables() {
  const L2 = layer();
  let els = L2 ? $$('[data-nav]', L2) : [...$$('[data-nav]', $('#top')), ...$$('[data-nav]', $('#view'))];
  if (L2 && L2.id === 'page') els = [...els];
  return els.filter((e) => { if (e.disabled) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; });
}
function move(dir) {
  const els = focusables(); const cur = document.activeElement;
  if (!els.includes(cur)) { (els.find((e) => e.matches('.tile, .btn.primary')) || els[0])?.focus(); afterFocus(document.activeElement); return; }
  const r = cur.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bs = Infinity;
  const vert = dir === 'up' || dir === 'down';
  if (vert) {
    const cands = els.filter((e) => e !== cur).map((e) => ({ e, q: e.getBoundingClientRect() })).filter(({ q }) => (dir === 'down' ? q.top >= r.bottom - 4 : q.bottom <= r.top + 4));
    if (!cands.length) return;
    const gap = ({ q }) => (dir === 'down' ? q.top - r.bottom : r.top - q.bottom);
    const minGap = Math.min(...cands.map(gap));
    for (const c of cands.filter((c) => gap(c) <= minGap + 30)) {
      const overlap = c.q.left < r.right && c.q.right > r.left;
      const d = overlap ? Math.abs((c.q.left + c.q.width / 2) - cx) * 0.2 : Math.min(Math.abs(c.q.left - r.right), Math.abs(r.left - c.q.right)) + 50;
      if (d < bs) { bs = d; best = c.e; }
    }
  } else {
    for (const e of els) {
      if (e === cur) continue; const q = e.getBoundingClientRect();
      const ok = dir === 'right' ? q.left >= r.right - 4 : q.right <= r.left + 4; if (!ok) continue;
      const gap = dir === 'right' ? q.left - r.right : r.left - q.right;
      const overlap = q.top < r.bottom - 4 && q.bottom > r.top + 4;
      const d = overlap ? gap : gap + Math.abs(q.top + q.height / 2 - cy) * 3 + 400;
      if (d < bs) { bs = d; best = e; }
    }
  }
  if (best) { best.focus({ preventScroll: true }); afterFocus(best); }
}
function afterFocus(el) {
  if (!el) return;
  const rowScroll = el.closest('.row-scroll, .media');
  if (rowScroll) {
    const r = el.getBoundingClientRect(), s = rowScroll.getBoundingClientRect();
    if (r.left < s.left + 40) rowScroll.scrollBy({ left: r.left - s.left - 48, behavior: 'smooth' });
    else if (r.right > s.right - 40) rowScroll.scrollBy({ left: r.right - s.right + 48, behavior: 'smooth' });
  }
  const scroller = el.closest('#page') || el.closest('#view');
  if (!scroller) return;
  if (el.closest('#top')) return;
  if (tab === 'home' && !el.closest('#page')) {
    const rows = $$('#view .rows .row:not([hidden])');
    const idx = rows.indexOf(el.closest('.row'));
    if (idx <= 0 || el.closest('.hero')) { scroller.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  }
  if (el.closest('.hero')) { scroller.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const r = el.getBoundingClientRect();
  const target = el.closest('.row, .sec, .panel, .set, .sys') || el;
  const tr = target.getBoundingClientRect();
  if (tr.top < 80 || r.bottom > window.innerHeight - 40) scroller.scrollBy({ top: tr.top - window.innerHeight * 0.32, behavior: 'smooth' });
}
function focusedGame() { const id = document.activeElement?.closest('[data-id]')?.dataset.id || pageId; return id ? byId(id) : null; }
function back() {
  if (!$('#modal').hidden) return closeModal();
  if (!$('#menu').hidden) return closeMenu();
  if (!$('#lightbox').hidden) return closeLightbox();
  if (pageId) return closePage();
  if (document.activeElement === $('#q') && query) { query = ''; $('#q').value = ''; render(); return; }
  if (tab !== 'home') { setTab('home'); setTimeout(() => move('down'), 50); return; }
  $('#view .tile')?.focus(); $('#view').scrollTo({ top: 0, behavior: 'smooth' });
}
function cycleTab(d) {
  if (layer()) return;
  const order = ['home', 'library', 'emulators', 'settings'];
  setTab(order[(order.indexOf(tab) + d + order.length) % order.length]);
  setTimeout(() => { const el = $('#view .tile, #view .sys, #view .filter.on, #view [data-nav]'); el?.focus({ preventScroll: true }); }, 30);
}
function menuForFocused() { const g = focusedGame(); if (g) openMenu(g, document.activeElement?.closest('[data-id]') || document.activeElement); }

// keyboard
document.addEventListener('keydown', (e) => {
  const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (map[e.key] && !(inField && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) && !(document.activeElement?.tagName === 'SELECT')) { e.preventDefault(); kbMode = true; move(map[e.key]); return; }
  if (e.key === 'Escape') { e.preventDefault(); if (inField && document.activeElement.id === 'q' && !query) { document.activeElement.blur(); move('down'); return; } back(); return; }
  if (inField) return;
  if (e.key === 'Backspace') { e.preventDefault(); back(); }
  else if (e.key === '/' ) { e.preventDefault(); $('#q').focus(); }
  else if (e.key === 'f' || e.key === 'F') { const g = focusedGame(); if (g) toggleFav(g.id); }
  else if (e.key === 'i' || e.key === 'I') { const g = focusedGame(); if (g && pageId !== g.id) openPage(g.id); }
  else if (e.key === 'm' || e.key === 'ContextMenu') { menuForFocused(); }
  else if ((e.metaKey || e.ctrlKey) && /^[1-4]$/.test(e.key)) { setTab(['home', 'library', 'emulators', 'settings'][+e.key - 1]); }
  else if (e.key === '[' ) cycleTab(-1); else if (e.key === ']') cycleTab(1);
});

// gamepad
const pad = { prev: [], dir: null, next: 0, connected: false };
function hints(show) {
  const el = $('#hints'); el.hidden = !show; if (!show) return;
  el.innerHTML = '<span><i>A</i>Select</span><span><i>B</i>Back</span><span><i>X</i>Details</span><span><i>Y</i>Favorite</span><span><i class="sq">≡</i>Options</span><span><i class="sq">LB RB</i>Tabs</span>';
}
function pollPad() {
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  if (!gp) { if (pad.connected) { pad.connected = false; hints(false); } return; }
  if (!pad.connected) { pad.connected = true; hints(true); }
  const b = (i) => !!gp.buttons[i]?.pressed; const down = (i) => b(i) && !pad.prev[i];
  const focused = document.hasFocus();
  if (down(16) || (b(8) && b(9) && (down(8) || down(9)))) foyer.summon();
  if (focused) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const dir = b(12) || ay < -0.55 ? 'up' : b(13) || ay > 0.55 ? 'down' : b(14) || ax < -0.55 ? 'left' : b(15) || ax > 0.55 ? 'right' : null;
    const now = performance.now();
    if (dir && (dir !== pad.dir || now >= pad.next)) { move(dir); pad.next = now + (dir !== pad.dir ? 380 : 120); }
    pad.dir = dir;
    if (down(0)) { const el = document.activeElement; if (el && el !== document.body) el.click(); else move('down'); }
    if (down(1)) back();
    if (down(2)) { const g = focusedGame(); if (g && pageId !== g.id && !layer()) openPage(g.id); }
    if (down(3)) { const g = focusedGame(); if (g) { toggleFav(g.id); pageHero?.refresh(); homeHero?.refresh(); } }
    if (down(4)) cycleTab(-1);
    if (down(5)) cycleTab(1);
    if (down(9) && !b(8)) { if (!$('#menu').hidden) closeMenu(); else menuForFocused(); }
    if (down(8) && !b(9)) $('#q').focus();
    const ry = gp.axes[3] || 0;
    if (Math.abs(ry) > 0.3) (layer() || $('#view')).scrollBy({ top: ry * 22 });
    if (down(6) || down(7)) (layer() || $('#view')).scrollBy({ top: (down(7) ? 1 : -1) * window.innerHeight * 0.7, behavior: 'smooth' });
  }
  pad.prev = gp.buttons.map((x) => x.pressed);
}
setInterval(pollPad, 16);
window.addEventListener('gamepadconnected', () => { hints(true); toast('Controller connected'); });
window.addEventListener('gamepaddisconnected', () => hints(false));

// ---------- boot ----------
function clock() { $('#clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
async function boot() {
  for (const b of $$('.tab')) b.addEventListener('click', () => { if (pageId) closePage(); setTab(b.dataset.tab); });
  const q = $('#q');
  q.addEventListener('input', () => { query = q.value.trim(); if (pageId) closePage(); if (tab !== 'library') { libFilter = 'all'; setTab('library'); q.focus(); } else render({ keepFocus: true }); q.focus(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); move('down'); } });
  $('#view').addEventListener('scroll', topbar, { passive: true });
  document.addEventListener('mousedown', (e) => { if (!$('#menu').hidden && !e.target.closest('#menu')) closeMenu(); });
  clock(); setInterval(clock, 15000); setInterval(updatePlaying, 30000);
  foyer.onRunning((r) => { running = r; updatePlaying(); homeHero?.refresh(); pageHero?.refresh(); });
  foyer.onState((s) => { S = s; });
  foyer.onLibrary((p) => { apply(p); render({ keepFocus: true }); });
  foyer.onMetaId((id, appid) => { const g = byId(id); if (g) { g.steamAppId = appid; detailsCache.delete(id); refreshTiles(id); } });
  foyer.onMenu((m) => { if (m === 'add') addGame(); if (m === 'search') q.focus(); });
  apply(await foyer.get());
  document.body.classList.toggle('reduce', !!S.settings.reduceMotion);
  setTab('home');
  setTimeout(() => { $('#view .tile')?.focus({ preventScroll: true }); }, 80);
}
boot();
