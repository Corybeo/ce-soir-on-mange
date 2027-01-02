// Relie les téléphones d'une famille. Une famille = un objet durable, qui garde des paires clé/valeur numérotées.
// Chaque téléphone envoie ce qu'il a changé et reçoit ce qui a changé depuis son dernier passage.
import { DurableObject } from 'cloudflare:workers';

const HOUR = 3600e3, DAY = 24 * HOUR;
const MAX = { families: 20, devices: 20, body: 800_000, ops: 8000, key: 200, value: 20_000, rows: 15_000 };
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const code = () => { let s = ''; while (s.length < 8) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += ABC[b % 31]; } return s; };
const label = s => String(s || 'Téléphone').replace(/[\u0000-\u001f]/g, '').slice(0, 60);
const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const fail = (error, status) => json({ error }, status);

export class Family extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
  }
  // Une famille inconnue ne doit rien écrire : les tables n'existent qu'après create()
  live() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='device'").toArray().length > 0; }
  meta(k) { return this.sql.exec('SELECT v FROM meta WHERE k=?', k).toArray()[0]?.v ?? 0; }
  setMeta(k, v) { this.sql.exec('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }
  async who(token) {
    if (!token) return null;
    const h = await hash(token);
    return this.live() ? this.sql.exec('SELECT id,name,seen FROM device WHERE token=?', h).toArray()[0] || null : null;
  }
  async add(name) {
    const token = hex(32), h = await hash(token), now = Date.now();
    if (this.sql.exec('SELECT COUNT(*) n FROM device').one().n >= MAX.devices) return { error: 'full' };
    this.sql.exec('INSERT INTO device(id,token,name,added,seen) VALUES(?,?,?,?,?)', hex(6), h, label(name), now, now);
    return { token };
  }
  async create(name) {
    if (this.live()) return { error: 'exists' };
    this.sql.exec('CREATE TABLE meta(k TEXT PRIMARY KEY, v INTEGER) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE device(id TEXT PRIMARY KEY, token TEXT UNIQUE, name TEXT, added INTEGER, seen INTEGER)');
    this.sql.exec('CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT, rev INTEGER, at INTEGER)');
    this.sql.exec('CREATE INDEX kv_rev ON kv(rev)');
    return this.add(name);
  }
  async join(name) { return this.live() ? this.add(name) : { error: 'code' }; }

  async sync(token, { since, ops, name }) {
    const d = await this.who(token);
    if (!d) return { error: 'gone' };
    const now = Date.now();
    let rev = this.meta('rev'), wrote = false, tooBig = false;
    try { this.ctx.storage.transactionSync(() => {
      for (const [k, v] of ops) {
        const old = this.sql.exec('SELECT v FROM kv WHERE k=?', k).toArray()[0];
        if (old ? old.v === v : v === null) continue;
        this.sql.exec('INSERT INTO kv(k,v,rev,at) VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,rev=excluded.rev,at=excluded.at', k, v, ++rev, now);
        wrote = true;
      }
      if (wrote) {
        if (this.sql.exec('SELECT COUNT(*) n FROM kv').one().n > MAX.rows) { tooBig = true; throw new Error('rows'); }
        this.setMeta('rev', rev);
      }
      if (name && label(name) !== d.name || now - d.seen > HOUR) this.sql.exec('UPDATE device SET name=?,seen=? WHERE id=?', label(name || d.name), now, d.id);
      // Les effacements sont oubliés après quatre mois ; un téléphone resté éteint plus longtemps reprend tout
      if (now - this.meta('pruned') > DAY) {
        const m = this.sql.exec('SELECT MAX(rev) m FROM kv WHERE v IS NULL AND at<?', now - 120 * DAY).one().m;
        if (m) { this.sql.exec('DELETE FROM kv WHERE v IS NULL AND at<?', now - 120 * DAY); this.setMeta('floor', m); }
        this.setMeta('pruned', now);
      }
    }); } catch (e) { if (tooBig) return { error: 'big' }; throw e; }
    if (wrote) for (const ws of this.ctx.getWebSockets()) if (!this.ctx.getTags(ws).includes(d.id)) try { ws.send(String(rev)); } catch {}
    const full = !since || since < this.meta('floor') || since > rev;
    const changes = full ? this.sql.exec('SELECT k,v FROM kv WHERE v IS NOT NULL').raw().toArray() : this.sql.exec('SELECT k,v FROM kv WHERE rev>?', since).raw().toArray();
    return { rev, full, changes };
  }
  async devices(token) {
    const d = await this.who(token);
    return d ? { devices: this.sql.exec('SELECT id,name,added,seen FROM device ORDER BY added').toArray().map(x => ({ ...x, me: x.id === d.id })) } : { error: 'gone' };
  }
  // Retirer un téléphone ; au départ du dernier, tout est effacé
  async remove(token, id) {
    const d = await this.who(token);
    if (!d) return { error: 'gone' };
    id ||= d.id;
    this.sql.exec('DELETE FROM device WHERE id=?', id);
    for (const ws of this.ctx.getWebSockets(id)) try { ws.close(4001, 'retiré'); } catch {}
    if (this.sql.exec('SELECT COUNT(*) n FROM device').one().n) return { ok: 1 };
    await this.ctx.storage.deleteAll();
    return { ok: 1, empty: 1 };
  }
  async check(token) { return !!await this.who(token); }

  async fetch(req) {
    const d = await this.who(req.headers.get('x-token'));
    if (!d) return fail('gone', 401);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [d.id]);
    return new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': 'csom' } });
  }
  webSocketMessage() {}
  webSocketClose(ws) { try { ws.close(); } catch {} }
}

// Codes d'invitation (une heure) et garde-fous contre les abus
export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec('CREATE TABLE IF NOT EXISTS code(h TEXT PRIMARY KEY, fam TEXT, exp INTEGER)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS fam(id TEXT PRIMARY KEY)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS hit(who TEXT, at INTEGER)');
    });
  }
  // Au plus n essais par adresse et par période
  slow(who, n, ms) {
    const now = Date.now();
    this.sql.exec('DELETE FROM hit WHERE at<?', now - DAY);
    if (this.sql.exec('SELECT COUNT(*) n FROM hit WHERE who=? AND at>?', who, now - ms).one().n >= n) return true;
    this.sql.exec('INSERT INTO hit(who,at) VALUES(?,?)', who, now);
    return false;
  }
  async open(ip) {
    const who = await hash('n' + ip);
    if (this.slow(who, 5, DAY)) return { error: 'slow' };
    if (this.sql.exec('SELECT COUNT(*) n FROM fam').one().n >= MAX.families) return { error: 'closed' };
    const id = hex(16);
    this.sql.exec('INSERT INTO fam(id) VALUES(?)', id);
    return { id };
  }
  close(id) { this.sql.exec('DELETE FROM fam WHERE id=?', id); this.sql.exec('DELETE FROM code WHERE fam=?', id); }
  async invite(fam) {
    const c = code(), exp = Date.now() + HOUR, h = await hash(c);
    this.sql.exec('DELETE FROM code WHERE fam=? OR exp<?', fam, Date.now());
    this.sql.exec('INSERT INTO code(h,fam,exp) VALUES(?,?,?)', h, fam, exp);
    return { code: c, exp };
  }
  async redeem(c, ip) {
    const who = await hash('j' + ip), h = await hash(c);
    if (this.slow(who, 15, 15 * 60e3)) return { error: 'slow' };
    const r = this.sql.exec('SELECT fam FROM code WHERE h=? AND exp>?', h, Date.now()).toArray()[0];
    return r ? { fam: r.fam } : { error: 'code' };
  }
}

const STATUS = { gone: 401, code: 404, slow: 429, closed: 503, full: 409, exists: 409, big: 413 };
const reply = r => r.error ? fail(r.error, STATUS[r.error] || 400) : json(r);
const auth = s => /^([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(s || '');
const goodOps = o => Array.isArray(o) && o.length <= MAX.ops && o.every(x => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && x[0] && x[0].length <= MAX.key && (x[1] === null || typeof x[1] === 'string' && x[1].length <= MAX.value));

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      const act = path.slice(5), dir = env.DIRECTORY.getByName('codes'), ip = req.headers.get('cf-connecting-ip') || '?';
      if (act === 'live') {
        const a = auth(req.headers.get('sec-websocket-protocol')?.split(',').at(-1).trim());
        if (req.headers.get('upgrade') !== 'websocket' || !a) return fail('bad', 400);
        const h = new Headers(req.headers); h.set('x-token', a[2]);
        return env.FAMILY.getByName(a[1]).fetch(new Request(req, { headers: h }));
      }
      if (req.method !== 'POST') return fail('bad', 405);
      if (+req.headers.get('content-length') > MAX.body) return fail('big', 413);
      const text = await req.text();
      if (text.length > MAX.body) return fail('big', 413);
      let b; try { b = JSON.parse(text || '{}'); } catch { return fail('bad', 400); }
      if (!b || typeof b !== 'object') return fail('bad', 400);

      if (act === 'new') {
        const o = await dir.open(ip);
        if (o.error) return reply(o);
        const r = await env.FAMILY.getByName(o.id).create(b.name);
        return reply(r.error ? r : { f: o.id, t: r.token });
      }
      if (act === 'join') {
        const o = await dir.redeem(String(b.code || '').toUpperCase().replace(/[^0-9A-Z]/g, ''), ip);
        if (o.error) return reply(o);
        const r = await env.FAMILY.getByName(o.fam).join(b.name);
        return reply(r.error ? r : { f: o.fam, t: r.token });
      }
      const a = auth(req.headers.get('authorization')?.replace(/^Bearer /, ''));
      if (!a) return fail('gone', 401);
      const fam = env.FAMILY.getByName(a[1]);
      if (act === 'sync') {
        if (!Number.isSafeInteger(b.since) || b.since < 0 || !goodOps(b.ops)) return fail('bad', 400);
        return reply(await fam.sync(a[2], { since: b.since, ops: b.ops, name: b.name }));
      }
      if (act === 'devices') return reply(await fam.devices(a[2]));
      if (act === 'invite') return await fam.check(a[2]) ? reply(await dir.invite(a[1])) : fail('gone', 401);
      if (act === 'remove') {
        const r = await fam.remove(a[2], b.id ? String(b.id) : '');
        if (r.empty) await dir.close(a[1]);
        return reply(r);
      }
      return fail('bad', 404);
    } catch (e) {
      console.error('api', e?.message);
      return fail('server', 500);
    }
  }
};
