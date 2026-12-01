// Store metadata with no API keys: Steam store search, app details (trailers, screenshots), news, local achievements.
const fs = require('fs');
const path = require('path');
const { net } = require('electron');
const { ls, parseBinVDF, norm, exists } = require('./util');

const DAY = 864e5;
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', reg: '®', trade: '™', copy: '©' };
const unent = (s) => String(s || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m));
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';

class Meta {
  constructor(file) {
    this.file = file;
    this.c = { ids: {}, details: {}, news: {}, v: 2 };
    try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j.v === 2) Object.assign(this.c, j); else this.c.ids = j.ids || {}; } catch {}
    this.active = 0; this.waiting = []; this.saveT = null;
  }
  save() { clearTimeout(this.saveT); this.saveT = setTimeout(() => { try { fs.writeFileSync(this.file, JSON.stringify(this.c)); } catch {} }, 800); }

  // Steam's store endpoints rate-limit hard; keep at most 3 requests in flight.
  async get(url) {
    if (this.active >= 3) await new Promise((r) => this.waiting.push(r));
    this.active++;
    try {
      const r = await net.fetch(url, { headers: { 'Accept-Language': 'en-US,en' } });
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } finally { this.active--; const n = this.waiting.shift(); if (n) n(); }
  }

  static art(id) {
    return { cover: `${CDN}/${id}/library_600x900.jpg`, hero: `${CDN}/${id}/library_hero.jpg`, logo: `${CDN}/${id}/logo.png`, header: `${CDN}/${id}/header.jpg` };
  }

  // Map a title from any store to a Steam app id, so non-Steam games get trailers, screenshots and news too.
  async steamIdFor(title) {
    const key = norm(title);
    if (!key) return 0;
    const hit = this.c.ids[key];
    if (hit && (hit.id || Date.now() - hit.t < 7 * DAY)) return hit.id;
    let id = 0;
    try {
      const j = await this.get(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&cc=us&l=en`);
      const items = (j.items || []).filter((x) => x.type === 'app');
      const exact = items.find((x) => norm(x.name) === key);
      const close = items.find((x) => { const n = norm(x.name); return (n.startsWith(key) || key.startsWith(n)) && Math.min(n.length, key.length) / Math.max(n.length, key.length) > 0.7; });
      id = (exact || close)?.id || 0;
    } catch { return 0; }
    this.c.ids[key] = { id, t: Date.now() }; this.save();
    return id;
  }

  async details(appid) {
    const hit = this.c.details[appid];
    if (hit && Date.now() - hit.t < 3 * DAY) return hit.d;
    try {
      const j = await this.get(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=english&cc=us`);
      const d = j?.[appid]?.data; if (!d) throw new Error('no data');
      const out = {
        name: d.name, description: unent(d.short_description), about: unent(unent((d.about_the_game || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()).slice(0, 1200),
        developers: d.developers || [], publishers: d.publishers || [], genres: (d.genres || []).map((g) => g.description),
        release: d.release_date?.date || null, metacritic: d.metacritic?.score || null, website: d.website || null,
        header: d.header_image, background: d.background_raw || d.background,
        screenshots: (d.screenshots || []).map((s) => ({ thumb: s.path_thumbnail, full: s.path_full })),
        movies: (d.movies || []).map((m) => ({ name: m.name, thumb: m.thumbnail, hls: m.hls_h264 || null, mp4: m.mp4?.max || m.mp4?.['480'] || null, webm: m.webm?.max || null, highlight: !!m.highlight })).filter((m) => m.hls || m.mp4 || m.webm),
        achievementsTotal: d.achievements?.total || 0,
      };
      this.c.details[appid] = { t: Date.now(), d: out }; this.save();
      return out;
    } catch { return hit?.d || null; }
  }

  async news(appid) {
    const hit = this.c.news[appid];
    if (hit && Date.now() - hit.t < 6 * 36e5) return hit.d;
    try {
      const j = await this.get(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=8&maxlength=0&format=json`);
      const out = (j?.appnews?.newsitems || []).map((n) => {
        const raw = n.contents || '';
        const img = (/\{STEAM_CLAN_IMAGE\}\/([^\s\[\]"]+\.(?:png|jpe?g|gif|webp))/i.exec(raw) || [])[1];
        const ext = (/(https?:\/\/[^\s\[\]"]+\.(?:png|jpe?g|webp))/i.exec(raw) || [])[1];
        const text = raw.replace(/\{STEAM_CLAN_IMAGE\}[^\s\[\]]*/g, '').replace(/\[\/?[a-z0-9*]+(=[^\]]*)?\]/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
        return { title: unent(n.title), url: n.url, date: n.date * 1000, label: n.feedlabel, author: n.author, text: unent(text).slice(0, 600), image: img ? `https://clan.akamai.steamstatic.com/images/${img}` : ext || null };
      });
      this.c.news[appid] = { t: Date.now(), d: out }; this.save();
      return out;
    } catch { return hit?.d || []; }
  }

  // Achievements from Steam's local cache: schema (names, icons) + each account's unlock bits.
  achievements(steamRoot, appid) {
    if (!steamRoot) return null;
    const dir = path.join(steamRoot, 'appcache', 'stats');
    const sf = path.join(dir, `UserGameStatsSchema_${appid}.bin`);
    if (!exists(sf)) return null;
    let schema; try { schema = parseBinVDF(fs.readFileSync(sf)); } catch { return null; }
    const stats = schema?.[String(appid)]?.stats; if (!stats) return null;
    const userFiles = ls(dir).filter((f) => f.startsWith('UserGameStats_') && f.endsWith(`_${appid}.bin`));
    const unlocked = {}; // `${stat}:${bit}` -> time
    for (const f of userFiles) {
      let u; try { u = parseBinVDF(fs.readFileSync(path.join(dir, f))); } catch { continue; }
      const cache = u?.cache || {};
      for (const [sid, v] of Object.entries(cache)) {
        if (!v || typeof v !== 'object' || typeof v.data !== 'number') continue;
        for (let bit = 0; bit < 32; bit++) if (v.data & (1 << bit)) unlocked[`${sid}:${bit}`] = Math.max(unlocked[`${sid}:${bit}`] || 0, (v.achievementtimes?.[bit] || 0) * 1000);
      }
    }
    const list = [];
    for (const [sid, st] of Object.entries(stats)) {
      for (const [bit, a] of Object.entries(st?.bits || {})) {
        const name = a?.display?.name?.english || a?.name; if (!name) continue;
        const k = `${sid}:${bit}`; const got = k in unlocked;
        const icon = got ? a.display?.icon : (a.display?.icon_gray || a.display?.icon);
        list.push({ name, desc: a.display?.desc?.english || '', hidden: !!Number(a.display?.hidden || 0), unlocked: got, time: unlocked[k] || 0, icon: icon ? `https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/${appid}/${icon}` : null });
      }
    }
    if (!list.length) return null;
    list.sort((a, b) => (b.unlocked - a.unlocked) || (b.time - a.time));
    return { total: list.length, unlocked: list.filter((a) => a.unlocked).length, list };
  }
}

module.exports = { Meta };
