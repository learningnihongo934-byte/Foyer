// Shared helpers: file reads that never throw, Valve KeyValues (text + binary), a tiny protobuf walker.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const HOME = os.homedir();
const AS = path.join(HOME, 'Library', 'Application Support');

const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const ls = (p) => { try { return fs.readdirSync(p); } catch { return []; } };
const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const readJSON = (p) => { const t = readText(p); if (t == null) return null; try { return JSON.parse(t); } catch { return null; } };

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, timeout: opts.timeout || 15000, ...opts }, (err, stdout) => resolve(err ? null : String(stdout)));
  });
}

// Text KeyValues ("VDF") as used by Steam manifests. Keys are lower-cased for easy lookups.
function parseVDF(text) {
  const root = {}; const stack = [root]; let i = 0; const n = text.length; let pendingKey = null;
  const readStr = () => {
    let s = ''; i++;
    while (i < n && text[i] !== '"') { if (text[i] === '\\' && i + 1 < n) { const c = text[i + 1]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c; i += 2; } else s += text[i++]; }
    i++; return s;
  };
  while (i < n) {
    const c = text[i];
    if (c === '"') {
      const s = readStr();
      if (pendingKey == null) pendingKey = s.toLowerCase();
      else { stack[stack.length - 1][pendingKey] = s; pendingKey = null; }
    } else if (c === '{') { const o = {}; stack[stack.length - 1][pendingKey] = o; stack.push(o); pendingKey = null; i++; }
    else if (c === '}') { if (stack.length > 1) stack.pop(); i++; }
    else if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; }
    else if (!/\s/.test(c)) { // unquoted token
      let s = ''; while (i < n && !/[\s{}"]/.test(text[i])) s += text[i++];
      if (pendingKey == null) pendingKey = s.toLowerCase(); else { stack[stack.length - 1][pendingKey] = s; pendingKey = null; }
    } else i++;
  }
  return root;
}
const readVDF = (p) => { const t = readText(p); return t ? parseVDF(t) : null; };

// Binary KeyValues (appcache/stats/*.bin).
function parseBinVDF(buf) {
  let i = 0;
  const cstr = () => { const s = i; while (i < buf.length && buf[i] !== 0) i++; const out = buf.toString('utf8', s, i); i++; return out; };
  const obj = () => {
    const o = {};
    while (i < buf.length) {
      const t = buf[i++]; if (t === 0x08 || t === 0x0b) return o;
      const k = cstr().toLowerCase();
      if (t === 0x00) o[k] = obj();
      else if (t === 0x01) o[k] = cstr();
      else if (t === 0x02 || t === 0x04 || t === 0x06) { o[k] = buf.readInt32LE(i); i += 4; }
      else if (t === 0x03) { o[k] = buf.readFloatLE(i); i += 4; }
      else if (t === 0x07 || t === 0x0a) { o[k] = Number(buf.readBigUInt64LE(i)); i += 8; }
      else if (t === 0x05) { const s = i; while (i < buf.length - 1 && !(buf[i] === 0 && buf[i + 1] === 0)) i += 2; o[k] = buf.toString('utf16le', s, i); i += 2; }
      else return o;
    }
    return o;
  };
  try { return obj(); } catch { return null; }
}

// Minimal protobuf decoder: returns [{field, wire, value(Buffer|number)}]. Throws on garbage.
function pbDecode(buf) {
  const out = []; let i = 0;
  const varint = () => { let r = 0n, s = 0n; for (;;) { if (i >= buf.length) throw new Error('eof'); const b = buf[i++]; r |= BigInt(b & 0x7f) << s; if (!(b & 0x80)) break; s += 7n; if (s > 63n) throw new Error('varint'); } return r; };
  while (i < buf.length) {
    const key = Number(varint()); const field = key >> 3, wire = key & 7;
    if (field === 0) throw new Error('field0');
    if (wire === 0) out.push({ field, wire, value: Number(varint()) });
    else if (wire === 2) { const len = Number(varint()); if (i + len > buf.length) throw new Error('len'); out.push({ field, wire, value: buf.subarray(i, i + len) }); i += len; }
    else if (wire === 1) { i += 8; } else if (wire === 5) { i += 4; } else throw new Error('wire');
  }
  return out;
}

const cleanTitle = (s) => String(s || '').replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
const norm = (s) => cleanTitle(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');

// Windows path inside a CrossOver/Wine bottle -> mac path.
function winToMac(bottleDir, winPath) {
  if (!winPath) return null;
  const m = /^([a-zA-Z]):[\\/](.*)$/.exec(winPath.trim());
  if (!m) return null;
  const drive = m[1].toLowerCase();
  const rest = m[2].replace(/\\+/g, '/');
  if (drive === 'c') return path.join(bottleDir, 'drive_c', rest);
  const link = path.join(bottleDir, 'dosdevices', drive + ':');
  try { return path.join(fs.realpathSync(link), rest); } catch { return null; }
}

// Registry hive text files (system.reg / user.reg) -> { lowercased key path: { name: value } }
function parseReg(text) {
  const out = {}; let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[')) { const end = line.indexOf(']'); cur = {}; out[line.slice(1, end).replace(/\\\\/g, '\\').toLowerCase()] = cur; continue; }
    if (!cur) continue;
    const m = /^"((?:[^"\\]|\\.)*)"="((?:[^"\\]|\\.)*)"/.exec(line) || /^(@)="((?:[^"\\]|\\.)*)"/.exec(line);
    if (m) cur[m[1].toLowerCase()] = m[2].replace(/\\\\/g, '\\').replace(/\\"/g, '"');
  }
  return out;
}

module.exports = { HOME, AS, exists, isDir, ls, readText, readJSON, run, parseVDF, readVDF, parseBinVDF, pbDecode, cleanTitle, norm, winToMac, parseReg };
