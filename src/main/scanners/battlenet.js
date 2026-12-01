// Battle.net: read the Agent's product.db (protobuf) to find installed games.
const fs = require('fs');
const path = require('path');
const { pbDecode, exists } = require('../util');

const NAMES = {
  wow: 'World of Warcraft', wow_classic: 'World of Warcraft Classic', wow_classic_era: 'WoW Classic Era', pro: 'Overwatch 2', fen: 'Diablo IV',
  osi: 'Diablo II: Resurrected', d3: 'Diablo III', anbs: 'Diablo Immortal', hs_beta: 'Hearthstone', wtcg: 'Hearthstone', s2: 'StarCraft II',
  s1: 'StarCraft: Remastered', hero: 'Heroes of the Storm', w3: 'Warcraft III: Reforged', auks: 'Call of Duty', odin: 'Call of Duty: Modern Warfare',
  lazr: 'Call of Duty: MW2 Campaign Remastered', zeus: 'Call of Duty: Black Ops Cold War', fore: 'Call of Duty: Vanguard', viper: 'Call of Duty: Black Ops 4',
  wlby: 'Crash Bandicoot 4', rtro: 'Blizzard Arcade Collection', gry: 'Warcraft Rumble', scor: 'Sea of Thieves', aqua: 'Avowed',
};
// Codes Battle.net's --exec=launch expects (product code upper-cased with a few exceptions).
const LAUNCH = { wtcg: 'WTCG', hs_beta: 'WTCG', pro: 'Pro', wow: 'WoW', wow_classic: 'WoW_wow_classic', wow_classic_era: 'WoW_wow_classic_era', d3: 'D3', s2: 'S2', s1: 'S1', hero: 'Hero', w3: 'W3', fen: 'Fen', osi: 'OSI', anbs: 'ANBS', odin: 'ODIN', auks: 'AUKS', lazr: 'LAZR', zeus: 'ZEUS', fore: 'FORE', viper: 'VIPR', wlby: 'WLBY', rtro: 'RTRO', gry: 'GRY' };
const SKIP = /^(agent|bna|battle\.net|catalogs)$/i;

const str = (b) => { const s = b.toString('utf8'); return /^[\x20-\x7e -￿]*$/.test(s) ? s : null; };

// Walk every nested message; pick ones shaped like ProductInstall {1: uid, 2: product_code, 3: settings{1: install_path}}.
function findInstalls(buf, out, depth = 0) {
  if (depth > 6) return;
  let fields; try { fields = pbDecode(buf); } catch { return; }
  const f1 = fields.find((f) => f.field === 1 && f.wire === 2);
  const f2 = fields.find((f) => f.field === 2 && f.wire === 2);
  const f3 = fields.find((f) => f.field === 3 && f.wire === 2);
  if (f1 && f2 && f3) {
    const uid = str(f1.value), code = str(f2.value);
    let p = null; try { const s = pbDecode(f3.value).find((x) => x.field === 1 && x.wire === 2); p = s && str(s.value); } catch {}
    if (uid && code && p && /[\\/]/.test(p) && /^[a-z0-9_]{1,24}$/i.test(code)) { out.push({ uid, code: code.toLowerCase(), path: p }); return; }
  }
  for (const f of fields) if (f.wire === 2 && f.value.length > 4) findInstalls(f.value, out, depth + 1);
}

function readProductDb(file) {
  if (!exists(file)) return [];
  const out = []; try { findInstalls(fs.readFileSync(file), out); } catch {}
  const seen = new Set();
  return out.filter((x) => !SKIP.test(x.code) && !seen.has(x.uid) && seen.add(x.uid));
}

const titleFor = (code, p) => NAMES[code] || path.basename(p.replace(/[\\/]+$/, '').replace(/\\/g, '/'));
const launchCode = (code) => LAUNCH[code] || code.toUpperCase();

module.exports = { readProductDb, titleFor, launchCode };
