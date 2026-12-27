// Finto Supabase per le prove: Postgres e PostgREST veri, login e spazio file simulati (le regole RLS sono quelle vere).
//   PGRST=/percorso/postgrest node finto-supabase.mjs     (serve: npm i pg)  → http://localhost:8765
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const pg = createRequire(path.join(process.env.MODULI || process.cwd(), 'x.js'))('pg');
const REPO = path.resolve(import.meta.dirname, '../../..');
const SEGRETO = 'segreto-solo-per-le-prove-locali-0123456789';
export const UTENTI = { 'uno@prova.test': '11111111-1111-4111-8111-111111111111', 'due@prova.test': '22222222-2222-4222-8222-222222222222' };
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export const jwt = claims => {
  const t = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims);
  return t + '.' + crypto.createHmac('sha256', SEGRETO).update(t).digest('base64url');
};
const file = new Map();
const pool = new pg.Pool({ connectionString: process.env.DB || 'postgres://postgres@127.0.0.1:5499/postgres' });

async function come(claims, sql, valori) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${claims ? 'authenticated' : 'anon'}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims || {})]);
    const r = await c.query(sql, valori);
    await c.query('commit');
    return r.rows;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
const chi = req => {
  const t = (req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (t.length !== 3 || crypto.createHmac('sha256', SEGRETO).update(t[0] + '.' + t[1]).digest('base64url') !== t[2]) return null;
  return JSON.parse(Buffer.from(t[1], 'base64url'));
};
const corpo = req => new Promise(ok => { const p = []; req.on('data', d => p.push(d)); req.on('end', () => ok(Buffer.concat(p))); });
const json = (res, stato, o) => { res.writeHead(stato, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/auth/v1/')) {
      const b = JSON.parse((await corpo(req)).toString() || '{}');
      const email = b.email || chi(req)?.email, id = UTENTI[email];
      if (!id) return json(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
      const user = { id, email, aud: 'authenticated', role: 'authenticated' };
      if (url.pathname.endsWith('/user')) return json(res, 200, user);
      const scade = Math.floor(Date.now() / 1000) + 36000;
      return json(res, 200, { access_token: jwt({ sub: id, email, role: 'authenticated', exp: scade }), token_type: 'bearer', expires_in: 36000, expires_at: scade, refresh_token: 'r', user });
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const h = { ...req.headers }; delete h.apikey; delete h.host;
      if (!chi(req)) delete h.authorization;
      const p = http.request({ port: 3999, path: req.url.slice(8), method: req.method, headers: h }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      return req.pipe(p);
    }
    if (url.pathname.startsWith('/storage/v1/object/')) {
      const [bucket, ...resto] = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length)).replace(/^authenticated\//, '').split('/');
      const nome = resto.join('/'), u = chi(req);
      if (req.method === 'POST') {
        let dati = await corpo(req);
        if (/multipart/.test(req.headers['content-type'])) {
          const forma = await new Response(dati, { headers: { 'content-type': req.headers['content-type'] } }).formData();
          dati = Buffer.from(await [...forma.values()].find(v => typeof v !== 'string').arrayBuffer());
        }
        await come(u, 'insert into storage.objects values ($1, $2)', [bucket, nome]);
        file.set(bucket + '/' + nome, dati);
        return json(res, 200, { Key: bucket + '/' + nome, Id: crypto.randomUUID() });
      }
      if (req.method === 'DELETE') {
        const { prefixes } = JSON.parse(await corpo(req));
        const tolti = await come(u, 'delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [bucket, prefixes]);
        tolti.forEach(r => file.delete(bucket + '/' + r.name));
        return json(res, 200, tolti);
      }
      const c = await come(u, 'select name from storage.objects where bucket_id = $1 and name = $2', [bucket, nome]);
      if (!c.length) return json(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      res.writeHead(200, { 'content-type': 'application/octet-stream' });
      return res.end(file.get(bucket + '/' + nome));
    }
    if (url.pathname === '/_file') return json(res, 200, [...file.keys()]);
    let f = path.join(REPO, decodeURIComponent(url.pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (url.pathname === '/assets/js/toolbox-config.js') {            // mai il progetto vero durante le prove
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(`window.TOOLBOX_CONFIG = {};localStorage.setItem('tabshelf.config', JSON.stringify({ url: location.origin, key: '${jwt({ role: 'anon' })}' }));`);
    }
    if (!f.startsWith(REPO) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TIPI[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    json(res, 400, { message: e.message, code: e.code });
  }
}).listen(8765, () => console.log('pronto su http://localhost:8765'));
