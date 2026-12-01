// Native Mac: game .apps, Epic/GOG/Battle.net Mac clients, PlayCover iOS games, Sikarugir wrappers, store launchers.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { HOME, AS, ls, exists, isDir, readJSON, readText, run, cleanTitle } = require('../util');
const { findMacApp } = require('./common');
const bnet = require('./battlenet');

const LAUNCHER_APPS = {
  'Steam.app': 'Steam', 'Heroic.app': 'Heroic', 'Battle.net.app': 'Battle.net', 'GOG Galaxy.app': 'GOG Galaxy', 'Epic Games Launcher.app': 'Epic Games Launcher',
  'GeForceNOW.app': 'GeForce NOW', 'CrossOver.app': 'CrossOver', 'PlayCover.app': 'PlayCover', 'Sikarugir Creator.app': 'Sikarugir', 'Whisky.app': 'Whisky',
  'Craftlaunch.app': 'Craftlaunch', 'Prism Launcher.app': 'Prism Launcher', 'itch.app': 'itch', 'Riot Client.app': 'Riot Client', 'OpenEmu.app': 'OpenEmu', 'RetroArch.app': 'RetroArch',
};
const KNOWN_GAMES = /^(minecraft|roblox|league of legends|hearthstone|world of warcraft|diablo|starcraft|valorant|fortnite)/i;
const NOT_GAMES = /^(ryujinx|dolphin|xcode|game ?center|chess|roblox ?studio)\.app$/i;

async function plist(appPath) {
  const out = await run('plutil', ['-convert', 'json', '-o', '-', path.join(appPath, 'Contents', 'Info.plist')], { timeout: 5000 });
  try { return out ? JSON.parse(out) : null; } catch { return null; }
}

async function pmap(items, n, fn) {
  const res = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); } }));
  return res;
}

// .icns -> cached png (for tiles of apps that have no store art).
async function appIcon(appPath, info, iconDir) {
  try {
    let name = info?.CFBundleIconFile || 'AppIcon';
    if (!/\.icns$/i.test(name)) name += '.icns';
    const icns = path.join(appPath, 'Contents', 'Resources', name);
    if (!exists(icns)) return null;
    const out = path.join(iconDir, crypto.createHash('md5').update(icns).digest('hex') + '.png');
    if (!exists(out)) await run('sips', ['-s', 'format', 'png', '-Z', '512', icns, '--out', out], { timeout: 10000 });
    return exists(out) ? out : null;
  } catch { return null; }
}

// iOS bundles (PlayCover): icon pngs sit at the bundle root.
async function iosIcon(appPath, iconDir) {
  const pngs = ls(appPath).filter((f) => /^AppIcon.*\.png$/i.test(f)).map((f) => { let s = 0; try { s = fs.statSync(path.join(appPath, f)).size; } catch {} return { f, s }; });
  pngs.sort((a, b) => b.s - a.s);
  if (!pngs[0]) return null;
  // iOS ships Apple-optimised (CgBI) PNGs that browsers can't decode; sips rewrites them as normal PNGs.
  const src = path.join(appPath, pngs[0].f);
  const out = path.join(iconDir, crypto.createHash('md5').update(src).digest('hex') + '.png');
  if (!exists(out)) await run('sips', ['-s', 'format', 'png', '-Z', '512', src, '--out', out], { timeout: 10000 });
  return exists(out) ? out : null;
}

function steamShortcut(appPath) {
  const sh = readText(path.join(appPath, 'Contents', 'MacOS', 'run.sh'));
  return sh && /steam:\/\/run/.test(sh);
}

async function scanMac({ iconDir, extraFolders = [] }) {
  const games = []; const launchers = [];
  const roots = ['/Applications', '/Applications/Games', path.join(HOME, 'Applications'), path.join(HOME, 'Applications', 'Games'), ...extraFolders];
  const apps = [];
  const seen = new Set();
  for (const r of roots) for (const f of ls(r)) {
    if (!f.endsWith('.app')) continue;
    const p = path.join(r, f); if (seen.has(p)) continue; seen.add(p); apps.push({ p, f, extra: extraFolders.includes(r) });
  }
  // CrossOver makes .app shortcuts for each bottle's programs; those launchers are handled by the bottle scan.
  const infos = await pmap(apps, 12, (a) => plist(a.p));
  for (let i = 0; i < apps.length; i++) {
    const { p, f, extra } = apps[i]; const info = infos[i] || {};
    if (LAUNCHER_APPS[f]) { launchers.push({ id: `launcher:mac:${f}`, title: LAUNCHER_APPS[f], launch: { type: 'app', path: p }, icon: await appIcon(p, info, iconDir) }); continue; }
    if (NOT_GAMES.test(f) || steamShortcut(p)) continue;
    if (/^tech\.rennko\.foyer$/.test(String(info.CFBundleIdentifier || ''))) continue;
    const cat = String(info.LSApplicationCategoryType || '');
    const bid = String(info.CFBundleIdentifier || '');
    const name = cleanTitle(info.CFBundleDisplayName || info.CFBundleName || f.replace(/\.app$/, ''));
    const isGame = extra || /game/i.test(cat) || /\.games?($|\.)/i.test(bid) || KNOWN_GAMES.test(name) || /sikarugir|wineskin/i.test(bid) || exists(path.join(p, 'Contents', 'SharedSupport', 'prefix'));
    if (!isGame) continue;
    // GOG Mac installs ship goggame-<id>.info
    const res = path.join(p, 'Contents', 'Resources');
    const gog = ls(res).find((x) => /^goggame-\d+\.info$/.test(x));
    const wrapper = exists(path.join(p, 'Contents', 'SharedSupport', 'prefix')) || /sikarugir|wineskin/i.test(bid);
    games.push({
      id: `mac:${p}`, title: name.replace(/\.app$/, '').replace(/ Launcher$/, ''), source: gog ? 'gog' : wrapper ? 'wine' : 'mac', sourceLabel: gog ? 'GOG' : wrapper ? 'Wine wrapper' : 'Mac',
      via: wrapper ? 'Sikarugir' : null, installDir: p, lastPlayed: 0, playtime: 0, bundleId: bid,
      art: { icon: await appIcon(p, info, iconDir) },
      needles: [p], launch: { store: { type: 'app', path: p }, direct: { type: 'app', path: p } },
    });
  }

  // Epic Games Launcher for Mac
  const epicMan = path.join(AS, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  for (const f of ls(epicMan)) {
    if (!f.endsWith('.item')) continue;
    const m = readJSON(path.join(epicMan, f)); if (!m || m.bIsIncompleteInstall || m.bIsApplication === false) continue;
    if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue;
    if (!isDir(m.InstallLocation || '')) continue;
    const app = findMacApp(m.InstallLocation, m.DisplayName);
    games.push({
      id: `epic:${m.AppName}`, title: cleanTitle(m.DisplayName), source: 'epic', sourceLabel: 'Epic Games', installDir: m.InstallLocation, lastPlayed: 0, playtime: 0, art: {},
      needles: [m.InstallLocation], size: Number(m.InstallSize || 0),
      launch: { store: { type: 'open', url: `com.epicgames.launcher://apps/${m.CatalogNamespace}%3A${m.CatalogItemId}%3A${m.AppName}?action=launch&silent=true` }, direct: app ? { type: 'app', path: app } : null },
    });
  }

  // Battle.net for Mac
  const bnetApp = ['/Applications/Battle.net.app', path.join(HOME, 'Applications', 'Battle.net.app')].find(exists);
  for (const x of bnet.readProductDb('/Users/Shared/Battle.net/Agent/product.db')) {
    if (!isDir(x.path)) continue;
    const title = bnet.titleFor(x.code, x.path);
    const app = findMacApp(x.path, title);
    games.push({
      id: `bnet:${x.uid}`, title, source: 'battlenet', sourceLabel: 'Battle.net', installDir: x.path, lastPlayed: 0, playtime: 0, art: {}, needles: [x.path],
      launch: { store: bnetApp ? { type: 'app', path: bnetApp, args: [`--exec=launch ${bnet.launchCode(x.code)}`] } : null, direct: app ? { type: 'app', path: app } : null },
    });
  }

  // PlayCover (iOS games on Apple Silicon)
  const pc = path.join(HOME, 'Library', 'Containers', 'io.playcover.PlayCover', 'Applications');
  for (const f of ls(pc)) {
    if (!f.endsWith('.app')) continue;
    const p = path.join(pc, f);
    const info = (await plist(p)) || {};
    if (!exists(path.join(p, 'Info.plist')) && !Object.keys(info).length) continue;
    let iosInfo = info;
    if (!Object.keys(iosInfo).length) { const o = await run('plutil', ['-convert', 'json', '-o', '-', path.join(p, 'Info.plist')]); try { iosInfo = JSON.parse(o); } catch { iosInfo = {}; } }
    const name = cleanTitle(iosInfo.CFBundleDisplayName || iosInfo.CFBundleName || f.replace(/\.app$/, ''));
    games.push({
      id: `playcover:${f}`, title: name, source: 'playcover', sourceLabel: 'PlayCover', via: 'iOS', installDir: p, lastPlayed: 0, playtime: 0,
      art: { icon: await iosIcon(p, iconDir) }, needles: [p], launch: { store: { type: 'app', path: p }, direct: { type: 'app', path: p } },
    });
  }

  return { games, launchers };
}

module.exports = { scanMac, appIcon, plist };
