// Starting games and watching their processes for playtime.
const { spawn } = require('child_process');
const path = require('path');
const { shell } = require('electron');
const { exists, run, HOME } = require('./util');

const CX_WINE = '/Applications/CrossOver.app/Contents/SharedSupport/CrossOver/bin/wine';

function detached(cmd, args, opts = {}) {
  const p = spawn(cmd, args, { detached: true, stdio: 'ignore', ...opts });
  p.on('error', () => {});
  p.unref();
  return p;
}

function findApp(names, custom) {
  if (custom && exists(custom)) return custom;
  const dirs = ['/Applications', path.join(HOME, 'Applications'), '/Applications/Games', path.join(HOME, 'Applications', 'Games')];
  for (const d of dirs) for (const n of names) { const p = path.join(d, n); if (exists(p)) return p; }
  return null;
}

const emulators = (settings = {}) => ({
  dolphin: findApp(['Dolphin.app', 'DolphinQt.app'], settings.dolphinPath),
  ryujinx: findApp(['Hinge.app', 'Ryujinx.app', 'Ryubing.app'], settings.ryujinxPath),
  crossover: exists(CX_WINE) ? '/Applications/CrossOver.app' : null,
});

/** Returns null on success, or a human-readable error. `openEmu` opens the built-in emulator window. */
async function launch(spec, { settings, openEmu }) {
  if (!spec) return 'This game has no way to start in that mode.';
  switch (spec.type) {
    case 'open': {
      // `open` hands custom schemes (steam://, heroic://, com.epicgames.launcher://) to their apps.
      const out = await run('open', [spec.url]);
      return out == null ? `Couldn't open ${spec.url.split(':')[0]}:// — is that launcher installed?` : null;
    }
    case 'app': {
      const args = ['-a', spec.path];
      if (spec.args?.length) args.push('--args', ...spec.args);
      const out = await run('open', args);
      return out == null ? `Couldn't open ${path.basename(spec.path)}.` : null;
    }
    case 'wine': {
      if (!exists(CX_WINE)) return 'CrossOver is not installed in /Applications.';
      detached(CX_WINE, ['--bottle', spec.bottle, spec.exe, ...(spec.args || [])], { cwd: spec.cwd && exists(spec.cwd) ? spec.cwd : HOME });
      return null;
    }
    case 'builtin':
      openEmu(spec);
      return null;
    case 'dolphin': {
      const app = emulators(settings).dolphin;
      if (!app) return 'Dolphin isn\'t installed. Get it from dolphin-emu.org, then try again.';
      detached(path.join(app, 'Contents', 'MacOS', path.basename(app, '.app')), ['-b', '-e', spec.rom]);
      return null;
    }
    case 'ryujinx': {
      const app = emulators(settings).ryujinx;
      if (!app) return 'No Switch emulator found. Install Hinge (or Ryujinx), then try again.';
      // Hinge is our Ryubing fork; its executable keeps the upstream name.
      detached(path.join(app, 'Contents', 'MacOS', 'Ryujinx'), ['--fullscreen', spec.rom]);
      return null;
    }
    case 'url':
      shell.openExternal(spec.url);
      return null;
  }
  return 'Unknown launch type.';
}

// Playtime: after a launch, look for a process whose command line mentions the game's folder or exe.
class Tracker {
  constructor({ onChange, onSession }) {
    this.watch = new Map(); // id -> { needles, since, seenAt, missing, pids }
    this.onChange = onChange; this.onSession = onSession;
    this.timer = setInterval(() => this.poll(), 8000);
  }
  start(id, needles) {
    const n = (needles || []).filter((x) => x && x.length > 3).map((x) => x.toLowerCase());
    if (!n.length) return;
    this.watch.set(id, { needles: n, since: Date.now(), seenAt: 0, missing: 0, pids: [] });
    setTimeout(() => this.poll(), 3000);
  }
  manual(id, on) { // built-in emulator windows report themselves
    if (on) { this.watch.set(id, { needles: [], since: Date.now(), seenAt: Date.now(), missing: 0, pids: [], manual: true }); this.emit(); }
    else { const w = this.watch.get(id); if (w) { this.finish(id, w); } }
  }
  running() { return [...this.watch].filter(([, w]) => w.seenAt).map(([id, w]) => ({ id, since: w.seenAt })); }
  emit() { this.onChange(this.running()); }
  finish(id, w) {
    this.watch.delete(id);
    if (w.seenAt) this.onSession(id, Math.max(0, Date.now() - w.seenAt));
    this.emit();
  }
  async poll() {
    const auto = [...this.watch].filter(([, w]) => !w.manual);
    if (!auto.length) return;
    const out = await run('ps', ['-axww', '-o', 'pid=,command='], { timeout: 5000 });
    if (out == null) return;
    const procs = out.split('\n').map((l) => { const m = /^\s*(\d+)\s+(.*)$/.exec(l); return m && { pid: Number(m[1]), cmd: m[2].toLowerCase() }; }).filter(Boolean)
      .filter((p) => !p.cmd.includes('foyer.app') && !p.cmd.includes('/electron'));
    let changed = false;
    for (const [id, w] of auto) {
      const hits = procs.filter((p) => w.needles.some((n) => p.cmd.includes(n)));
      if (hits.length) {
        if (!w.seenAt) { w.seenAt = Date.now(); changed = true; }
        w.missing = 0; w.pids = hits.map((h) => h.pid);
      } else if (w.seenAt) {
        if (++w.missing >= 2) { this.finish(id, w); continue; }
      } else if (Date.now() - w.since > 10 * 60e3) { this.watch.delete(id); } // never showed up (store may be updating)
    }
    if (changed) this.emit();
  }
  quit(id) {
    const w = this.watch.get(id); if (!w) return;
    for (const pid of w.pids) { try { process.kill(pid, 'SIGTERM'); } catch {} }
  }
}

module.exports = { launch, Tracker, emulators, CX_WINE };
