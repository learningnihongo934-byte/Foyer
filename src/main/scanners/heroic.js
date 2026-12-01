// Heroic Games Launcher: Epic (legendary), GOG (gogdl), Amazon (nile) and sideloaded apps.
const path = require('path');
const { AS, readJSON, cleanTitle } = require('../util');
const { findMacApp } = require('./common');

function scanHeroic() {
  const H = path.join(AS, 'heroic');
  const games = [];
  const ts = readJSON(path.join(H, 'store', 'timestamp.json')) || {};
  const libOf = (file, key = 'library') => {
    const j = readJSON(path.join(H, 'store_cache', file));
    const list = Array.isArray(j) ? j : (j?.[key] || j?.games || []);
    const m = {}; for (const x of list) if (x?.app_name) m[x.app_name] = x; return m;
  };
  const push = (runner, appName, info, lib, label, src) => {
    const title = cleanTitle(info.title || lib?.title || appName);
    const t = ts[appName] || {};
    const installDir = info.install_path || info.path || lib?.install?.install_path || null;
    const mac = /mac|osx/i.test(info.platform || lib?.install?.platform || '');
    const g = {
      id: `heroic:${runner}:${appName}`,
      title,
      source: src,
      sourceLabel: label,
      via: 'Heroic',
      installDir,
      size: Number(info.install_size || 0),
      lastPlayed: t.lastPlayed ? Date.parse(t.lastPlayed) : 0,
      playtime: Number(t.totalPlayed || 0),
      art: { cover: lib?.art_square || null, hero: lib?.art_background || lib?.art_cover || null, header: lib?.art_cover || null, logo: lib?.art_logo || null },
      description: lib?.extra?.about?.description || lib?.extra?.about?.shortDescription || null,
      developer: lib?.developer || null,
      needles: [installDir, info.executable && path.basename(info.executable)].filter(Boolean),
      launch: { store: { type: 'open', url: `heroic://launch?appName=${encodeURIComponent(appName)}&runner=${runner}` } },
      storeUrl: lib?.store_url || lib?.extra?.storeUrl || null,
    };
    if (mac) { const app = findMacApp(installDir, title); if (app) g.launch.direct = { type: 'app', path: app }; }
    games.push(g);
  };

  // Epic
  const epicLib = libOf('legendary_library.json');
  const epicInst = readJSON(path.join(H, 'legendaryConfig', 'legendary', 'installed.json')) || {};
  for (const [appName, info] of Object.entries(epicInst)) {
    if (!info || info.is_dlc) continue;
    push('legendary', appName, info, epicLib[appName], 'Epic Games', 'epic');
  }
  // GOG
  const gogLib = libOf('gog_library.json', 'games');
  const gogInst = readJSON(path.join(H, 'gog_store', 'installed.json'));
  for (const info of gogInst?.installed || []) {
    if (!info?.appName || info.is_dlc) continue;
    push('gog', info.appName, info, gogLib[info.appName], 'GOG', 'gog');
  }
  // Amazon
  const nileLib = libOf('nile_library.json');
  const nileInst = readJSON(path.join(H, 'nile_config', 'nile', 'installed.json')) || [];
  for (const info of Array.isArray(nileInst) ? nileInst : []) {
    if (!info?.id) continue;
    push('nile', info.id, { ...info, install_path: info.path }, nileLib[info.id], 'Amazon Games', 'amazon');
  }
  // Sideloaded
  const side = readJSON(path.join(H, 'sideload_apps', 'library.json'));
  for (const x of side?.games || []) {
    if (!x?.app_name || x.is_installed === false) continue;
    push('sideload', x.app_name, { title: x.title, install_path: x.install?.executable ? path.dirname(x.install.executable) : null, executable: x.install?.executable, platform: x.install?.platform }, x, 'Heroic', 'heroic');
  }
  return games;
}

// Heroic's own Epic library knows art for Epic games installed elsewhere (e.g. in a CrossOver bottle).
function heroicEpicArt() {
  const j = readJSON(path.join(AS, 'heroic', 'store_cache', 'legendary_library.json'));
  const m = {};
  for (const x of j?.library || []) if (x?.app_name) m[x.app_name] = { cover: x.art_square, hero: x.art_cover, header: x.art_cover, description: x.extra?.about?.description, developer: x.developer };
  return m;
}

module.exports = { scanHeroic, heroicEpicArt };
