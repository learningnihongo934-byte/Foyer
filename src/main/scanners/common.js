// Helpers shared by scanners: find the runnable thing inside an install folder.
const fs = require('fs');
const path = require('path');
const { ls, isDir, norm } = require('../util');

const NOT_MAIN = /(unins|uninstall|crash|report|redist|vcredist|directx|dxsetup|setup|install|launcherhelper|easyanticheat|eac|battleye|be_|ue4prereq|prereq|helper|update|patch|cefprocess|webhelper|unitycrash|dotnet|vc_|oalinst|touchup|cleanup|config|settings)/i;

// Best guess at the game's .exe: prefer a name match, else the biggest exe near the top.
function findMainExe(dir, title, depth = 3) {
  if (!isDir(dir)) return null;
  const found = [];
  const walk = (d, lvl) => {
    for (const f of ls(d)) {
      const p = path.join(d, f);
      if (/\.exe$/i.test(f)) {
        if (NOT_MAIN.test(f)) continue;
        let size = 0; try { size = fs.statSync(p).size; } catch {}
        found.push({ p, f, size, lvl });
      } else if (lvl < depth && isDir(p) && !/^(_commonredist|redist|directx|engine|support|__installer|prereq)/i.test(f)) walk(p, lvl + 1);
    }
  };
  walk(dir, 0);
  if (!found.length) return null;
  const t = norm(title);
  const named = found.filter((x) => { const n = norm(x.f.replace(/\.exe$/i, '')); return n && (t.includes(n) || n.includes(t)); });
  const pool = named.length ? named : found;
  pool.sort((a, b) => a.lvl - b.lvl || b.size - a.size);
  return pool[0].p;
}

// A .app bundle inside a mac install folder (Steam common/, Heroic installs, etc.).
function findMacApp(dir, title, depth = 2) {
  if (!dir) return null;
  if (/\.app$/i.test(dir) && isDir(dir)) return dir;
  if (!isDir(dir)) return null;
  const apps = [];
  const walk = (d, lvl) => {
    for (const f of ls(d)) {
      const p = path.join(d, f);
      if (/\.app$/i.test(f)) apps.push({ p, f, lvl });
      else if (lvl < depth && isDir(p)) walk(p, lvl + 1);
    }
  };
  walk(dir, 0);
  if (!apps.length) return null;
  const t = norm(title);
  apps.sort((a, b) => {
    const am = norm(a.f.replace(/\.app$/i, '')), bm = norm(b.f.replace(/\.app$/i, ''));
    const as = t.includes(am) || am.includes(t) ? 0 : 1, bs = t.includes(bm) || bm.includes(t) ? 0 : 1;
    return as - bs || a.lvl - b.lvl;
  });
  return apps[0].p;
}

// mac path inside a bottle -> Windows path (C:\...)
function macToWin(bottleDir, p) {
  const dc = path.join(bottleDir, 'drive_c') + path.sep;
  if (!p || !p.startsWith(dc)) return p;
  return 'C:\\' + p.slice(dc.length).split(path.sep).join('\\');
}

module.exports = { findMainExe, findMacApp, macToWin };
