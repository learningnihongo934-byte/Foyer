// Nintendo ROMs: NES through DS run inside Foyer (EmulatorJS), GameCube/Wii in Dolphin, Switch in Ryujinx.
const fs = require('fs');
const path = require('path');
const { HOME, ls, isDir, exists } = require('../util');

const SYSTEMS = {
  nes:      { name: 'NES',              folder: 'NES',              ext: ['nes', 'fds', 'unf'],              core: 'nes',  thumbs: 'Nintendo - Nintendo Entertainment System', emu: 'builtin' },
  snes:     { name: 'Super Nintendo',   folder: 'SNES',             ext: ['sfc', 'smc', 'fig', 'swc'],        core: 'snes', thumbs: 'Nintendo - Super Nintendo Entertainment System', emu: 'builtin' },
  gb:       { name: 'Game Boy',         folder: 'Game Boy',         ext: ['gb'],                             core: 'gb',   thumbs: 'Nintendo - Game Boy', emu: 'builtin' },
  gbc:      { name: 'Game Boy Color',   folder: 'Game Boy Color',   ext: ['gbc'],                            core: 'gb',   thumbs: 'Nintendo - Game Boy Color', emu: 'builtin' },
  gba:      { name: 'Game Boy Advance', folder: 'Game Boy Advance', ext: ['gba'],                            core: 'gba',  thumbs: 'Nintendo - Game Boy Advance', emu: 'builtin' },
  n64:      { name: 'Nintendo 64',      folder: 'Nintendo 64',      ext: ['n64', 'z64', 'v64'],              core: 'n64',  thumbs: 'Nintendo - Nintendo 64', emu: 'builtin' },
  nds:      { name: 'Nintendo DS',      folder: 'Nintendo DS',      ext: ['nds'],                            core: 'nds',  thumbs: 'Nintendo - Nintendo DS', emu: 'builtin' },
  gamecube: { name: 'GameCube',         folder: 'GameCube',         ext: ['gcm', 'gcz', 'ciso', 'dol'],      thumbs: 'Nintendo - GameCube', emu: 'dolphin' },
  wii:      { name: 'Wii',              folder: 'Wii',              ext: ['wbfs', 'wad'],                    thumbs: 'Nintendo - Wii', emu: 'dolphin' },
  switch:   { name: 'Switch',           folder: 'Switch',           ext: ['nsp', 'xci', 'nca', 'nro', 'nsz', 'xcz'], emu: 'ryujinx' },
};
const SHARED_EXT = ['iso', 'rvz', 'zip', '7z']; // system decided by folder

const DEFAULT_ROOT = path.join(HOME, 'Documents', 'My Games', 'ROMs');

function ensureRomFolders(root = DEFAULT_ROOT) {
  try {
    fs.mkdirSync(root, { recursive: true });
    for (const s of Object.values(SYSTEMS)) fs.mkdirSync(path.join(root, s.folder), { recursive: true });
    const readme = path.join(root, 'README.txt');
    if (!exists(readme)) fs.writeFileSync(readme, 'Put ROMs you own in the matching folder. Foyer picks them up on the next scan.\nSwitch: Ryujinx also needs your own prod.keys and firmware, dumped from your Switch.\n');
  } catch {}
}

function systemForFolder(dirName) {
  const d = dirName.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [k, s] of Object.entries(SYSTEMS)) if (d === s.folder.toLowerCase().replace(/[^a-z0-9]/g, '') || d === k) return k;
  if (/gamecube|ngc|gc$/.test(d)) return 'gamecube';
  if (/supernintendo|superfamicom/.test(d)) return 'snes';
  if (/famicom/.test(d)) return 'nes';
  return null;
}

const prettyName = (file) => file.replace(/\.[^.]+$/, '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/_/g, ' ').trim() || file;
// libretro-thumbnails replaces these characters with underscores
const thumbName = (file) => file.replace(/\.[^.]+$/, '').replace(/[&*/:`<>?\\|"]/g, '_');

function scanRoms(roots) {
  const games = [];
  const seen = new Set();
  const walk = (dir, sys, lvl) => {
    for (const f of ls(dir)) {
      if (f.startsWith('.')) continue;
      const p = path.join(dir, f);
      if (isDir(p)) { if (lvl < 3) walk(p, systemForFolder(f) || sys, lvl + 1); continue; }
      const ext = f.split('.').pop().toLowerCase();
      let s = Object.keys(SYSTEMS).find((k) => SYSTEMS[k].ext.includes(ext));
      if (!s && SHARED_EXT.includes(ext)) s = sys || (ext === 'iso' || ext === 'rvz' ? 'gamecube' : null);
      if (s && sys && SYSTEMS[sys] && SHARED_EXT.includes(ext)) s = sys;
      if (s === 'gb' && sys === 'gbc') s = 'gbc';
      if (!s || seen.has(p)) continue;
      // zips only make sense for the cartridge systems EmulatorJS can unpack
      if ((ext === 'zip' || ext === '7z') && SYSTEMS[s].emu !== 'builtin') continue;
      seen.add(p);
      const S = SYSTEMS[s];
      let size = 0; try { size = fs.statSync(p).size; } catch {}
      const tn = S.thumbs ? encodeURIComponent(thumbName(f)) : null;
      const base = S.thumbs ? `https://thumbnails.libretro.com/${encodeURIComponent(S.thumbs)}` : null;
      games.push({
        id: `rom:${p}`, title: prettyName(f), source: 'rom', sourceLabel: S.name, system: s, installDir: path.dirname(p), romPath: p, size,
        lastPlayed: 0, playtime: 0,
        art: base ? { cover: `${base}/Named_Boxarts/${tn}.png`, hero: `${base}/Named_Snaps/${tn}.png`, header: `${base}/Named_Titles/${tn}.png`, pixel: true } : {},
        needles: [p],
        launch: { store: { type: S.emu, system: s, core: S.core, rom: p }, direct: { type: S.emu, system: s, core: S.core, rom: p } },
      });
    }
  };
  for (const r of roots) if (isDir(r)) walk(r, systemForFolder(path.basename(r)), 0);
  return games;
}

module.exports = { SYSTEMS, DEFAULT_ROOT, ensureRomFolders, scanRoms };
