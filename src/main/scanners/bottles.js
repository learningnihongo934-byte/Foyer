// CrossOver bottles: Windows Steam, Epic, GOG Galaxy, Battle.net, Ubisoft Connect, EA app, HoYoPlay.
const fs = require('fs');
const path = require('path');
const { AS, ls, exists, isDir, readJSON, readText, parseReg, winToMac, cleanTitle } = require('../util');
const { scanSteam } = require('./steam');
const { findMainExe, macToWin } = require('./common');
const bnet = require('./battlenet');
const { heroicEpicArt } = require('./heroic');

const BOTTLES = path.join(AS, 'CrossOver', 'Bottles');
const PF = ['Program Files (x86)', 'Program Files'];

function firstExisting(dir, rels) {
  for (const r of rels) { const p = path.join(dir, 'drive_c', r); if (exists(p)) return p; }
  return null;
}

function listBottles() {
  return ls(BOTTLES).filter((b) => isDir(path.join(BOTTLES, b, 'drive_c'))).map((name) => ({ name, dir: path.join(BOTTLES, name) }));
}

function scanBottles() {
  const games = []; const launchers = [];
  const epicArt = heroicEpicArt();
  for (const b of listBottles()) {
    const via = `CrossOver · ${b.name}`;
    const wine = (exe, args = [], cwd) => ({ type: 'wine', bottle: b.name, exe: macToWin(b.dir, exe), args, cwd: cwd || path.dirname(exe) });
    const addLauncher = (key, label, exe) => { if (exe) launchers.push({ id: `launcher:${key}:${b.name}`, title: label, via, launch: wine(exe) }); };

    // Steam
    const steamRoot = firstExisting(b.dir, PF.map((p) => `${p}/Steam`));
    if (steamRoot && exists(path.join(steamRoot, 'steam.exe'))) {
      games.push(...scanSteam(steamRoot, { bottle: b }));
      addLauncher('steam', 'Steam', path.join(steamRoot, 'steam.exe'));
    }

    // Epic Games Launcher
    const epicExe = firstExisting(b.dir, PF.flatMap((p) => [`${p}/Epic Games/Launcher/Portal/Binaries/Win64/EpicGamesLauncher.exe`, `${p}/Epic Games/Launcher/Portal/Binaries/Win32/EpicGamesLauncher.exe`]));
    addLauncher('epic', 'Epic Games Launcher', epicExe);
    const manDir = path.join(b.dir, 'drive_c', 'ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
    for (const f of ls(manDir)) {
      if (!f.endsWith('.item')) continue;
      const m = readJSON(path.join(manDir, f)); if (!m || m.bIsIncompleteInstall) continue;
      if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue; // DLC
      if (m.bIsApplication === false) continue;
      const dir = winToMac(b.dir, m.InstallLocation); if (!dir || !isDir(dir)) continue;
      const exe = m.LaunchExecutable ? path.join(dir, m.LaunchExecutable.replace(/\\/g, '/')) : null;
      const art = epicArt[m.AppName] || {};
      const url = `com.epicgames.launcher://apps/${m.CatalogNamespace}%3A${m.CatalogItemId}%3A${m.AppName}?action=launch&silent=true`;
      games.push({
        id: `epic-cx:${b.name}:${m.AppName}`, title: cleanTitle(m.DisplayName), source: 'epic', sourceLabel: 'Epic Games', via,
        installDir: dir, size: Number(m.InstallSize || 0), lastPlayed: 0, playtime: 0,
        art: { cover: art.cover || null, hero: art.hero || null, header: art.header || null }, description: art.description || null, developer: art.developer || null,
        needles: [dir, exe && path.basename(exe)].filter(Boolean),
        launch: { store: epicExe ? wine(epicExe, [url]) : null, direct: exe && exists(exe) ? wine(exe) : null },
      });
    }

    // GOG Galaxy (each GOG install ships a goggame-<id>.info file)
    const galaxyExe = firstExisting(b.dir, PF.map((p) => `${p}/GOG Galaxy/GalaxyClient.exe`));
    addLauncher('gog', 'GOG Galaxy', galaxyExe);
    const gogRoots = [...PF.map((p) => path.join(b.dir, 'drive_c', p, 'GOG Galaxy', 'Games')), path.join(b.dir, 'drive_c', 'GOG Games'), ...PF.map((p) => path.join(b.dir, 'drive_c', p, 'GOG Games'))];
    for (const root of gogRoots) for (const d of ls(root)) {
      const dir = path.join(root, d);
      const info = ls(dir).find((f) => /^goggame-\d+\.info$/.test(f)); if (!info) continue;
      const j = readJSON(path.join(dir, info)); if (!j) continue;
      const task = (j.playTasks || []).find((t) => t.isPrimary) || (j.playTasks || [])[0];
      const exe = task?.path ? path.join(dir, task.path.replace(/\\/g, '/')) : findMainExe(dir, j.name);
      const gid = j.gameId || info.match(/\d+/)[0];
      games.push({
        id: `gog-cx:${b.name}:${gid}`, title: cleanTitle(j.name || d), source: 'gog', sourceLabel: 'GOG', via, installDir: dir, lastPlayed: 0, playtime: 0, art: {},
        needles: [dir, exe && path.basename(exe)].filter(Boolean),
        launch: {
          store: galaxyExe ? wine(galaxyExe, ['/command=runGame', `/gameId=${gid}`, `/path=${macToWin(b.dir, dir)}`]) : null,
          direct: exe && exists(exe) ? wine(exe, task?.arguments ? task.arguments.split(' ') : []) : null,
        },
      });
    }

    // Battle.net
    const bnetExe = firstExisting(b.dir, PF.map((p) => `${p}/Battle.net/Battle.net.exe`));
    addLauncher('bnet', 'Battle.net', bnetExe);
    for (const x of bnet.readProductDb(path.join(b.dir, 'drive_c', 'ProgramData', 'Battle.net', 'Agent', 'product.db'))) {
      const dir = winToMac(b.dir, x.path.replace(/\//g, '\\')); if (!dir || !isDir(dir)) continue;
      const title = bnet.titleFor(x.code, x.path);
      const exe = findMainExe(dir, title);
      games.push({
        id: `bnet-cx:${b.name}:${x.uid}`, title, source: 'battlenet', sourceLabel: 'Battle.net', via, installDir: dir, lastPlayed: 0, playtime: 0, art: {},
        needles: [dir, exe && path.basename(exe)].filter(Boolean),
        launch: { store: bnetExe ? wine(bnetExe, [`--exec=launch ${bnet.launchCode(x.code)}`]) : null, direct: exe ? wine(exe) : null },
      });
    }

    // Registry: Ubisoft Connect + EA app installs
    const reg = (() => { const t = readText(path.join(b.dir, 'system.reg')); return t ? parseReg(t) : {}; })();
    const uninstall = {};
    for (const [k, v] of Object.entries(reg)) {
      const m = /\\microsoft\\windows\\currentversion\\uninstall\\(.+)$/.exec(k);
      if (m) uninstall[m[1]] = v;
    }
    const upcExe = firstExisting(b.dir, PF.map((p) => `${p}/Ubisoft/Ubisoft Game Launcher/upc.exe`));
    addLauncher('ubi', 'Ubisoft Connect', upcExe);
    for (const [k, v] of Object.entries(reg)) {
      const m = /\\ubisoft\\launcher\\installs\\(\d+)$/.exec(k); if (!m || !v.installdir) continue;
      const dir = winToMac(b.dir, v.installdir); if (!dir || !isDir(dir)) continue;
      const id = m[1];
      const un = uninstall[`uplay install ${id}`];
      const title = cleanTitle(un?.displayname || path.basename(dir.replace(/\/+$/, '')));
      const exe = findMainExe(dir, title);
      games.push({
        id: `ubi-cx:${b.name}:${id}`, title, source: 'ubisoft', sourceLabel: 'Ubisoft', via, installDir: dir, lastPlayed: 0, playtime: 0, art: {},
        needles: [dir, exe && path.basename(exe)].filter(Boolean),
        launch: { store: upcExe ? wine(upcExe, [`uplay://launch/${id}/0`]) : null, direct: exe ? wine(exe) : null },
      });
    }
    const eaExe = firstExisting(b.dir, PF.map((p) => `${p}/Electronic Arts/EA Desktop/EA Desktop/EADesktop.exe`));
    addLauncher('ea', 'EA app', eaExe);
    for (const root of PF.map((p) => path.join(b.dir, 'drive_c', p, 'EA Games'))) for (const d of ls(root)) {
      const dir = path.join(root, d); if (!isDir(dir)) continue;
      const xml = readText(path.join(dir, '__Installer', 'installerdata.xml')) || '';
      const offer = (/<contentID>([^<]+)<\/contentID>/i.exec(xml) || [])[1];
      const exe = findMainExe(dir, d);
      games.push({
        id: `ea-cx:${b.name}:${d}`, title: cleanTitle(d), source: 'ea', sourceLabel: 'EA', via, installDir: dir, lastPlayed: 0, playtime: 0, art: {},
        needles: [dir, exe && path.basename(exe)].filter(Boolean),
        launch: { store: eaExe && offer ? wine(eaExe, [`origin2://game/launch?offerIds=${offer}`]) : null, direct: exe ? wine(exe) : null },
      });
    }

    // HoYoPlay (Genshin, Star Rail, ZZZ, Honkai 3rd)
    const hoyo = firstExisting(b.dir, PF.map((p) => `${p}/HoYoPlay`));
    if (hoyo) {
      const launcherExe = [path.join(hoyo, 'launcher.exe'), ...ls(hoyo).map((v) => path.join(hoyo, v, 'HYP.exe'))].find(exists);
      addLauncher('hoyo', 'HoYoPlay', launcherExe);
      const KNOWN = { 'GenshinImpact.exe': 'Genshin Impact', 'YuanShen.exe': 'Genshin Impact', 'StarRail.exe': 'Honkai: Star Rail', 'ZenlessZoneZero.exe': 'Zenless Zone Zero', 'BH3.exe': 'Honkai Impact 3rd' };
      const walk = (d, lvl) => {
        for (const f of ls(d)) {
          const p = path.join(d, f);
          if (KNOWN[f]) games.push({ id: `hoyo-cx:${b.name}:${f}`, title: KNOWN[f], source: 'hoyoplay', sourceLabel: 'HoYoPlay', via, installDir: d, lastPlayed: 0, playtime: 0, art: {}, needles: [f], launch: { store: launcherExe ? wine(launcherExe) : null, direct: wine(p) } });
          else if (lvl < 3 && isDir(p)) walk(p, lvl + 1);
        }
      };
      walk(path.join(hoyo, 'games'), 0);
    }
  }
  return { games, launchers };
}

module.exports = { scanBottles, listBottles, BOTTLES };
