// Steam: native Mac client and Windows Steam inside CrossOver bottles.
const path = require('path');
const { exists, ls, readVDF, cleanTitle, isDir } = require('../util');
const { findMacApp, findMainExe, macToWin } = require('./common');

// Tools, runtimes and redistributables that show up as "apps" but aren't games.
const SKIP_IDS = new Set(['228980', '1070560', '1391110', '1628350', '1493710', '1826330', '2180100', '1161040', '1420170', '1580130', '1887720', '2348590', '3658110', '250820', '1245040', '1113280', '961940', '1054830', '1716740']);
const SKIP_NAME = /(proton|steam linux runtime|steamworks|redistributable|steamvr|soundtrack|dedicated server|\bsdk\b)/i;

function steamUsers(root) {
  return ls(path.join(root, 'userdata')).filter((u) => /^\d+$/.test(u) && u !== '0');
}

// Playtime + last played from every local account's localconfig.vdf.
function readLocalConfig(root) {
  const out = {};
  for (const u of steamUsers(root)) {
    const cfg = readVDF(path.join(root, 'userdata', u, 'config', 'localconfig.vdf'));
    const apps = cfg?.userlocalconfigstore?.software?.valve?.steam?.apps || {};
    for (const [id, a] of Object.entries(apps)) {
      const cur = out[id] || { playtime: 0, lastPlayed: 0 };
      cur.playtime = Math.max(cur.playtime, Number(a.playtime || 0));
      cur.lastPlayed = Math.max(cur.lastPlayed, Number(a.lastplayed || 0) * 1000);
      out[id] = cur;
    }
  }
  return out;
}

function localArt(root, id) {
  const dir = path.join(root, 'appcache', 'librarycache');
  const sub = path.join(dir, id);
  const pick = (name) => {
    if (exists(path.join(sub, name))) return path.join(sub, name);
    if (exists(path.join(dir, `${id}_${name}`))) return path.join(dir, `${id}_${name}`);
    // newer clients keep hashed copies in sub-folders: <id>/<hash>/library_600x900.jpg
    for (const h of ls(sub)) if (isDir(path.join(sub, h)) && exists(path.join(sub, h, name))) return path.join(sub, h, name);
    return null;
  };
  return { cover: pick('library_600x900.jpg'), hero: pick('library_hero.jpg'), logo: pick('logo.png'), header: pick('library_header.jpg') || pick('header.jpg') };
}

/**
 * @param root   Steam folder on disk (mac path)
 * @param ctx    { bottle?: {name, dir} } when this is a Windows Steam in a bottle
 */
function scanSteam(root, ctx = {}) {
  const games = [];
  if (!exists(path.join(root, 'steamapps'))) return games;
  const lf = readVDF(path.join(root, 'steamapps', 'libraryfolders.vdf'));
  const libs = new Set([root]);
  for (const v of Object.values(lf?.libraryfolders || {})) {
    if (!v || typeof v !== 'object' || !v.path) continue;
    let p = v.path;
    if (ctx.bottle && /^[a-z]:\\/i.test(p)) p = require('../util').winToMac(ctx.bottle.dir, p);
    if (p) libs.add(p);
  }
  const local = readLocalConfig(root);
  const bottle = ctx.bottle;
  const steamExeWin = bottle ? macToWin(bottle.dir, path.join(root, 'steam.exe')) : null;

  for (const lib of libs) {
    const sa = path.join(lib, 'steamapps');
    for (const f of ls(sa)) {
      const m = /^appmanifest_(\d+)\.acf$/.exec(f); if (!m) continue;
      const st = readVDF(path.join(sa, f))?.appstate; if (!st) continue;
      const id = String(st.appid || m[1]);
      const name = cleanTitle(st.name || '');
      if (SKIP_IDS.has(id) || SKIP_NAME.test(name) || !name) continue;
      const flags = Number(st.stateflags || 0);
      if (!(flags & 4)) continue; // not fully installed
      const installDir = path.join(sa, 'common', st.installdir || name);
      const lc = local[id] || {};
      const g = {
        id: bottle ? `steam-cx:${bottle.name}:${id}` : `steam:${id}`,
        title: name,
        source: 'steam',
        sourceLabel: 'Steam',
        via: bottle ? `CrossOver · ${bottle.name}` : null,
        steamAppId: Number(id),
        installDir,
        size: Number(st.sizeondisk || 0),
        lastPlayed: Math.max(Number(st.lastplayed || 0) * 1000, lc.lastPlayed || 0),
        playtime: lc.playtime || 0,
        art: localArt(root, id),
        needles: [installDir],
        launch: {},
        storeUrl: `https://store.steampowered.com/app/${id}`,
      };
      if (bottle) {
        g.launch.store = { type: 'wine', bottle: bottle.name, exe: steamExeWin, args: ['-silent', '-applaunch', id] };
        const exe = findMainExe(installDir, name);
        if (exe) { g.launch.direct = { type: 'wine', bottle: bottle.name, exe: macToWin(bottle.dir, exe), cwd: path.dirname(exe) }; g.needles.push(path.basename(exe)); }
      } else {
        g.launch.store = { type: 'open', url: `steam://rungameid/${id}` };
        const app = findMacApp(installDir, name);
        if (app) g.launch.direct = { type: 'app', path: app };
      }
      g.achievementsRoot = bottle ? null : root;
      games.push(g);
    }
  }
  return games;
}

module.exports = { scanSteam, steamUsers };
