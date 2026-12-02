// Foyer main process: scanning, the foyer:// protocol, IPC, launching, playtime.
const { app, BrowserWindow, ipcMain, protocol, net, shell, dialog, session, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { exists, isDir } = require('./util');
const { scanHeroic } = require('./scanners/heroic');
const { scanBottles } = require('./scanners/bottles');
const { scanMac } = require('./scanners/mac');
const { scanSteam } = require('./scanners/steam');
const { scanRoms, ensureRomFolders, DEFAULT_ROOT, SYSTEMS } = require('./scanners/roms');
const { Meta } = require('./meta');
const { launch, Tracker, emulators } = require('./launch');

app.setName('Foyer');
protocol.registerSchemesAsPrivileged([{ scheme: 'foyer', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const UD = app.getPath('userData');
const P = (f) => path.join(UD, f);
const UI = path.join(__dirname, '..', 'ui');
const HLS = path.join(__dirname, '..', '..', 'node_modules', 'hls.js', 'dist', 'hls.min.js');

const DEFAULT_SETTINGS = {
  defaultLaunch: 'store', autoplay: true, trailerSound: false, romFolders: [DEFAULT_ROOT], appFolders: [],
  dolphinPath: '', ryujinxPath: '', startFullscreen: false, minimizeWhilePlaying: true, reduceMotion: false,
};
let state = { favorites: [], collections: {}, hidden: [], covers: {}, custom: [], play: {}, launchMode: {}, steamIds: {}, settings: {} };
try { state = { ...state, ...JSON.parse(fs.readFileSync(P('state.json'), 'utf8')) }; } catch {}
state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
let saveT; const saveState = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(P('state.json'), JSON.stringify(state, null, 1), () => {}), 300); };

let win = null; let library = { games: [], launchers: [] }; let allowed = new Set(); let meta; let tracker;
const emuWindows = new Map();
const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

// ---------- scanning ----------
function customGames() {
  return state.custom.filter((c) => exists(c.path)).map((c) => ({
    id: c.id, title: c.title, source: 'custom', sourceLabel: 'Added by you', installDir: c.path, lastPlayed: 0, playtime: 0, art: {},
    needles: [c.path], launch: { store: c.path.endsWith('.app') ? { type: 'app', path: c.path } : { type: 'url', url: pathToFileURL(c.path).href }, direct: null },
  }));
}

async function scanAll() {
  const t0 = Date.now();
  fs.mkdirSync(P('icons'), { recursive: true });
  ensureRomFolders();
  const safe = (fn, fallback) => { try { return fn(); } catch (e) { console.error(e); return fallback; } };
  const steamRoot = path.join(app.getPath('home'), 'Library', 'Application Support', 'Steam');
  const steam = safe(() => scanSteam(steamRoot), []);
  const heroic = safe(() => scanHeroic(), []);
  const bottles = safe(() => scanBottles(), { games: [], launchers: [] });
  const mac = await scanMac({ iconDir: P('icons'), extraFolders: state.settings.appFolders.filter(isDir) }).catch((e) => (console.error(e), { games: [], launchers: [] }));
  const roms = safe(() => scanRoms(state.settings.romFolders), []);
  let games = [...steam, ...heroic, ...bottles.games, ...mac.games, ...roms, ...customGames()];
  // one entry per id; Steam's own entry wins over a same-title Mac .app it installed
  const byId = new Map(); for (const g of games) if (!byId.has(g.id)) byId.set(g.id, g);
  const steamDirs = new Set(steam.map((g) => g.installDir));
  games = [...byId.values()].filter((g) => !(g.source === 'mac' && [...steamDirs].some((d) => g.installDir.startsWith(d + '/'))));
  games = mergeInstalls(games);
  for (const g of games) {
    if (!g.steamAppId && state.steamIds[g.id]) g.steamAppId = state.steamIds[g.id];
    if (state.covers[g.id]) g.art.custom = state.covers[g.id];
  }
  library = { games, launchers: [...mac.launchers, ...bottles.launchers], scannedIn: Date.now() - t0 };
  allowed = new Set();
  for (const g of games) { for (const v of Object.values(g.art || {})) if (typeof v === 'string' && v.startsWith('/')) allowed.add(v); if (g.romPath) allowed.add(g.romPath); }
  for (const l of library.launchers) if (l.icon) allowed.add(l.icon);
  resolveSteamIds();
  return payload();
}

// One game installed several ways (Heroic + two CrossOver bottles) becomes one entry with several installs.
const RANK = (g) => (!g.via ? 0 : g.via === 'Heroic' ? 1 : 2);
function mergeInstalls(games) {
  const key = (g) => g.source === 'rom' || g.source === 'custom' ? g.id : `${g.source}|${require('./util').norm(g.title)}`;
  const groups = new Map();
  for (const g of games) { const k = key(g); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); }
  const out = [];
  for (const list of groups.values()) {
    list.sort((a, b) => RANK(a) - RANK(b));
    const main = list[0];
    main.installs = list.map((g) => ({ id: g.id, via: g.via || g.sourceLabel, launch: g.launch, needles: g.needles, installDir: g.installDir }));
    for (const g of list.slice(1)) {
      main.playtime = Math.max(main.playtime || 0, g.playtime || 0); main.lastPlayed = Math.max(main.lastPlayed || 0, g.lastPlayed || 0);
      for (const k of ['cover', 'hero', 'header', 'logo']) if (!main.art[k] && g.art?.[k]) main.art[k] = g.art[k];
      main.description ||= g.description; main.steamAppId ||= g.steamAppId;
    }
    out.push(main);
  }
  return out;
}

function payload() {
  const em = emulators(state.settings);
  return { ...library, state, running: tracker ? tracker.running() : [], emulators: { dolphin: !!em.dolphin, ryujinx: !!em.ryujinx, switchName: em.ryujinx ? path.basename(em.ryujinx, '.app') : 'Hinge', crossover: !!em.crossover }, systems: SYSTEMS, romRoot: DEFAULT_ROOT };
}

// Find Steam store ids for games from other stores, so they get trailers and art too.
let resolving = false;
async function resolveSteamIds() {
  if (resolving) return; resolving = true;
  try {
    const todo = library.games.filter((g) => !g.steamAppId && g.source !== 'rom' && !(g.id in state.steamIds));
    for (const g of todo) {
      const id = await meta.steamIdFor(g.title);
      state.steamIds[g.id] = id || 0;
      if (id) { g.steamAppId = id; send('meta:id', g.id, id); }
    }
    saveState();
  } finally { resolving = false; }
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 980, minHeight: 640, backgroundColor: '#0e1012', show: false,
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 }, fullscreen: !!state.settings.startFullscreen,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.loadURL('foyer://app/index.html');
  win.once('ready-to-show', () => win.show());
  if (process.env.FOYER_SHOT) win.webContents.once('did-finish-load', () => setTimeout(async () => {
    // FOYER_SHOT=out.png [FOYER_SHOT_JS='["js1","js2"]'] -> out.png, out-1.png, out-2.png ... (dev only)
    const shot = async (n) => fs.writeFileSync(n ? process.env.FOYER_SHOT.replace('.png', `-${n}.png`) : process.env.FOYER_SHOT, (await win.webContents.capturePage()).toPNG());
    await shot(0);
    let steps = []; try { steps = JSON.parse(process.env.FOYER_SHOT_JS || '[]'); } catch {}
    for (const [i, js] of steps.entries()) {
      if (js && js.hover) { const r = await win.webContents.executeJavaScript(`(() => { const r = document.querySelector(${JSON.stringify(js.hover)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`).catch(() => [0, 0]); win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(r[0]), y: Math.round(r[1]) }); }
      else await win.webContents.executeJavaScript(js).catch((e) => console.error(e)); await new Promise((r) => setTimeout(r, Number(process.env.FOYER_SHOT_STEP) || 3500)); await shot(i + 1); }
    app.quit();
  }, Number(process.env.FOYER_SHOT_WAIT) || 6000));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('foyer://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

function openEmu(game) {
  const existing = emuWindows.get(game.id);
  if (existing && !existing.isDestroyed()) { existing.focus(); return; }
  const w = new BrowserWindow({
    width: 1100, height: 780, backgroundColor: '#000', title: game.title, parent: undefined,
    webPreferences: { preload: path.join(__dirname, 'emu-preload.js'), contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  const q = new URLSearchParams({ core: game.launch.store.core, rom: `foyer://file/${encodeURIComponent(game.romPath)}`, title: game.title, system: game.system, id: game.id });
  w.loadURL(`foyer://app/emu.html?${q}`);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  emuWindows.set(game.id, w);
  tracker.manual(game.id, true);
  w.on('closed', () => { emuWindows.delete(game.id); tracker.manual(game.id, false); if (win) win.focus(); });
}

// ---------- IPC ----------
const gameById = (id) => library.games.find((g) => g.id === id);

ipcMain.handle('library:get', () => (library.games.length ? payload() : scanAll()));
ipcMain.handle('library:rescan', () => scanAll());

ipcMain.handle('game:launch', async (_e, id, mode, install) => {
  const g = gameById(id); if (!g) return 'Game not found.';
  mode = mode || state.launchMode[id] || state.settings.defaultLaunch;
  const inst = (g.installs || [])[install || 0] || g;
  let spec = inst.launch[mode] || inst.launch.store || inst.launch.direct;
  const err = await launch(spec, { settings: state.settings, openEmu: () => openEmu(g) });
  if (err) return err;
  const p = state.play[id] || { minutes: 0, lastPlayed: 0, launches: 0 };
  p.lastPlayed = Date.now(); p.launches++; state.play[id] = p; saveState();
  if (spec.type !== 'builtin') tracker.start(id, inst.needles || g.needles);
  send('state', state);
  return null;
});
ipcMain.handle('game:quit', (_e, id) => { const w = emuWindows.get(id); if (w) w.close(); else tracker.quit(id); });

ipcMain.handle('game:details', async (_e, id) => {
  const g = gameById(id); if (!g) return null;
  let appid = g.steamAppId;
  if (!appid && g.source !== 'rom') { appid = await meta.steamIdFor(g.title); if (appid) { g.steamAppId = appid; state.steamIds[id] = appid; saveState(); } }
  if (!appid) return { appid: 0 };
  const [details, news] = await Promise.all([meta.details(appid), meta.news(appid)]);
  return { appid, details, news, achievements: meta.achievements(g.achievementsRoot, appid) };
});
ipcMain.handle('news:feed', async (_e, ids) => {
  const out = [];
  for (const id of ids.slice(0, 10)) {
    const g = gameById(id); if (!g?.steamAppId) continue;
    for (const n of (await meta.news(g.steamAppId)).slice(0, 3)) out.push({ ...n, gameId: id, game: g.title, appid: g.steamAppId });
  }
  return out.sort((a, b) => b.date - a.date).slice(0, 16);
});
ipcMain.handle('meta:details', async (_e, appid) => meta.details(appid));

ipcMain.handle('state:set', (_e, patch) => {
  for (const [k, v] of Object.entries(patch)) state[k] = k === 'settings' ? { ...state.settings, ...v } : v;
  saveState(); return state;
});
ipcMain.handle('game:reveal', (_e, id) => { const g = gameById(id); const p = g?.romPath || g?.installDir; if (p) shell.showItemInFolder(p); });
ipcMain.handle('open:url', (_e, url) => { if (/^(https?|steam|heroic|com\.epicgames\.launcher):/i.test(url)) shell.openExternal(url); });
ipcMain.handle('open:path', (_e, p) => { if (p && exists(p)) shell.openPath(p); });
ipcMain.handle('launcher:open', async (_e, id) => { const l = library.launchers.find((x) => x.id === id); return l ? launch(l.launch, { settings: state.settings }) : 'Not found.'; });

ipcMain.handle('cover:set', async (_e, id, file) => {
  if (!file) {
    const r = await dialog.showOpenDialog(win, { title: 'Choose cover art', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }] });
    if (r.canceled || !r.filePaths[0]) return state;
    file = r.filePaths[0];
  }
  fs.mkdirSync(P('covers'), { recursive: true });
  const dest = P(path.join('covers', `${Buffer.from(id).toString('base64url').slice(0, 80)}${path.extname(file)}`));
  fs.copyFileSync(file, dest);
  state.covers[id] = dest; allowed.add(dest); saveState();
  const g = gameById(id); if (g) g.art.custom = dest;
  return state;
});
ipcMain.handle('cover:reset', (_e, id) => { delete state.covers[id]; const g = gameById(id); if (g) delete g.art.custom; saveState(); return state; });

ipcMain.handle('game:add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add a game', defaultPath: '/Applications', properties: ['openFile', 'treatPackageAsDirectory'].slice(0, 1), filters: [{ name: 'Apps and games', extensions: ['app', 'exe', 'sh', 'command', 'jar', '*'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  const id = `custom:${p}`;
  if (!state.custom.find((c) => c.id === id)) state.custom.push({ id, path: p, title: path.basename(p).replace(/\.(app|exe|sh|command|jar)$/i, '') });
  saveState();
  return scanAll();
});
ipcMain.handle('game:rename', (_e, id, title) => { const c = state.custom.find((x) => x.id === id); if (c) { c.title = title; saveState(); } return scanAll(); });
ipcMain.handle('game:remove', (_e, id) => { state.custom = state.custom.filter((c) => c.id !== id); saveState(); return scanAll(); });
ipcMain.handle('pick:folder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('pick:app', async () => { const r = await dialog.showOpenDialog(win, { defaultPath: '/Applications', properties: ['openFile'], filters: [{ name: 'Apps', extensions: ['app'] }] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('window:summon', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); app.focus({ steal: true }); win.focus(); });
ipcMain.handle('window:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
ipcMain.handle('window:minimize', () => { if (win) win.minimize(); });

// ---------- boot ----------
app.whenReady().then(async () => {
  meta = new Meta(P('meta.json'));
  tracker = new Tracker({
    onChange: (running) => {
      send('running', running);
      if (!win || !state.settings.minimizeWhilePlaying) return;
      const external = running.filter((r) => !emuWindows.has(r.id));
      if (external.length && !win.isMinimized() && !win.isFullScreen()) win.minimize();
      if (!running.length && win.isMinimized()) { win.restore(); }
    },
    onSession: (id, ms) => {
      const p = state.play[id] || { minutes: 0, lastPlayed: 0, launches: 0 };
      p.minutes += Math.round(ms / 60000); p.lastPlayed = Date.now(); state.play[id] = p; saveState(); send('state', state);
    },
  });

  protocol.handle('foyer', async (req) => {
    const u = new URL(req.url);
    if (u.host === 'app') {
      let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
      if (rel === 'vendor/hls.min.js') return net.fetch(pathToFileURL(HLS).href);
      const file = path.normalize(path.join(UI, rel));
      if (!file.startsWith(UI) || !exists(file)) return new Response('not found', { status: 404 });
      return net.fetch(pathToFileURL(file).href);
    }
    if (u.host === 'file') {
      const file = decodeURIComponent(u.pathname.slice(1));
      if (!allowed.has(file) || !exists(file)) return new Response('not found', { status: 404 });
      const res = await net.fetch(pathToFileURL(file).href);
      const h = new Headers(res.headers); h.set('Access-Control-Allow-Origin', '*'); h.set('Cache-Control', 'max-age=86400');
      return new Response(res.body, { status: res.status, headers: h });
    }
    return new Response('not found', { status: 404 });
  });

  // Steam's trailer CDN doesn't send CORS headers for our origin; hls.js needs them.
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['*://*.steamstatic.com/*', '*://*.akamaihd.net/*'] }, (d, cb) => {
    const h = d.responseHeaders || {};
    for (const k of Object.keys(h)) if (k.toLowerCase() === 'access-control-allow-origin') delete h[k];
    h['Access-Control-Allow-Origin'] = ['*'];
    cb({ responseHeaders: h });
  });

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { label: 'Library', submenu: [
      { label: 'Rescan', accelerator: 'CmdOrCtrl+R', click: () => scanAll().then((p) => send('library', p)) },
      { label: 'Add a game…', accelerator: 'CmdOrCtrl+N', click: () => send('menu', 'add') },
      { label: 'Search', accelerator: 'CmdOrCtrl+F', click: () => send('menu', 'search') },
      { label: 'Fullscreen mode', accelerator: 'F11', click: () => send('menu', 'fullscreen') },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
    { role: 'windowMenu' },
  ]));

  createWindow();
  app.on('activate', () => { if (!win) createWindow(); else win.show(); });

  if (process.env.FOYER_SMOKE) {
    const p = await scanAll();
    console.log(JSON.stringify({ games: p.games.map((g) => [g.id, g.title, g.sourceLabel, g.via, !!g.launch.store, !!g.launch.direct]), launchers: p.launchers.map((l) => l.title + (l.via ? ` (${l.via})` : '')), ms: p.scannedIn }, null, 1));
    setTimeout(() => app.quit(), Number(process.env.FOYER_SMOKE) || 100);
  }
});
app.on('window-all-closed', () => app.quit());
