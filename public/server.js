import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { lookup } from 'node:dns/promises';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT || 3000;
const KEY = process.env.TMDB_API_KEY || '';
const PUB = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const TMDB_PATHS = /^\/(trending|search|discover|movie|tv)\//;
const cache = new Map();

const json = (res, body, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

// Block loopback, private and link-local addresses so the addon proxy can't reach your own network.
const isPrivate = (ip) => {
  ip = ip.toLowerCase().replace(/^::ffff:/, '');
  return /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)
    || ip === '::1' || ip === '::' || /^(fc|fd|fe8|fe9|fea|feb)/.test(ip);
};

async function safeFetch(url, hops = 0) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) URLs are allowed');
  const addrs = await lookup(u.hostname, { all: true });
  if (addrs.some((a) => isPrivate(a.address))) throw new Error('Address not allowed');
  const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
  if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
    if (hops >= 3) throw new Error('Too many redirects');
    return safeFetch(new URL(r.headers.get('location'), u).href, hops + 1);
  }
  const text = await r.text();
  if (text.length > 2_000_000) throw new Error('Response too large');
  return { status: r.status, text };
}

async function tmdb(u) {
  const path = u.searchParams.get('path') || '';
  if (!TMDB_PATHS.test(path) || path.includes('..')) return [{ error: 'Path not allowed' }, 400];
  const q = new URLSearchParams(u.searchParams);
  q.delete('path');
  const bearer = KEY.length > 40;
  if (!bearer) q.set('api_key', KEY);
  const url = `https://api.themoviedb.org/3${path}?${q}`;
  const hit = cache.get(url);
  if (hit && hit.exp > Date.now()) return [hit.body, 200];
  const r = await fetch(url, { headers: bearer ? { Authorization: `Bearer ${KEY}` } : {}, signal: AbortSignal.timeout(8000) });
  const body = await r.json();
  if (r.ok) cache.set(url, { body, exp: Date.now() + 10 * 60_000 });
  return [body, r.status];
}

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/api/config') return json(res, { tmdb: !!KEY });

    if (u.pathname === '/api/tmdb') {
      if (!KEY) return json(res, { error: 'TMDB_API_KEY is not set on the server' }, 503);
      const [body, status] = await tmdb(u);
      return json(res, body, status);
    }

    if (u.pathname === '/api/addon') {
      const target = u.searchParams.get('url') || '';
      if (!/\.json(\?|$)/.test(target)) return json(res, { error: 'Expected a .json addon URL' }, 400);
      const { status, text } = await safeFetch(target);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      return res.end(text);
    }

    let p = normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p === '/' || p === '\\') p = '/index.html';
    const file = join(PUB, p);
    if (!file.startsWith(PUB)) return json(res, { error: 'Not found' }, 404);
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    if (e.code === 'ENOENT') return json(res, { error: 'Not found' }, 404);
    json(res, { error: e.message }, 502);
  }
}).listen(PORT, () => console.log(`StreamPulse running on http://localhost:${PORT}${KEY ? '' : '  (TMDB_API_KEY not set)'}`));
