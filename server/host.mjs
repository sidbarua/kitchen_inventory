import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { ServerStateStore } from './store.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(process.env.KITCHEN_DATA_DIR || path.join(root, 'data'));
const port = Number(process.env.PORT || 5173);
const store = new ServerStateStore(dataDir);
store.loadOnStart();
const scrypt = promisify(scryptCallback);
let enabled = true;
const clients = new Map();
const streams = new Set();
const sessions = new Map();
const loginFailures = new Map();
let credentials = null;
const credentialsPath = path.join(dataDir, 'kitchen-auth.json');
try { credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8')); } catch {}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
function announce(event, value) { for (const res of streams) res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`); }
function readBody(req) { return new Promise((resolve, reject) => { let text = ''; req.on('data', (chunk) => { text += chunk; if (text.length > 8_000_000) reject(new Error('Request body too large')); }); req.on('end', () => { try { resolve(JSON.parse(text || '{}')); } catch { reject(new Error('Invalid JSON')); } }); req.on('error', reject); }); }
function isLocalRequest(req) { return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress); }
function cookie(req, name) { return (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1); }
function getSession(req) { const token = cookie(req, 'kitchen_session'); const session = token && sessions.get(token); if (!session || session.expiresAt < Date.now()) { if (token) sessions.delete(token); return null; } return session; }
function setSessionCookie(res, token) { res.setHeader('Set-Cookie', `kitchen_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`); }
function sameOrigin(req) { const origin = req.headers.origin; return !origin || origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}`; }
async function hashPassword(password, salt = randomBytes(16).toString('hex')) { const hash = await scrypt(password, salt, 64); return { salt, hash: Buffer.from(hash).toString('hex') }; }
function credentialsConfigured() { return Boolean(credentials?.username && credentials?.salt && credentials?.hash); }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (req.method === 'OPTIONS') return send(res, 403, { error: 'Cross-origin requests are not supported.' });
    if (url.pathname.startsWith('/api/') && !sameOrigin(req)) return send(res, 403, { error: 'Cross-origin request denied.' });
    if ((url.pathname === '/manager' || url.pathname === '/manager/') && !isLocalRequest(req)) return send(res, 403, 'Manager is available on the host PC only.', 'text/plain');
    if (url.pathname.startsWith('/api/manager') && !isLocalRequest(req)) return send(res, 403, { error: 'Manager is available on the host PC only.' });
    if (url.pathname === '/api/auth/status' && req.method === 'GET') {
      const session = getSession(req);
      return send(res, 200, { configured: credentialsConfigured(), authenticated: Boolean(session), csrfToken: session?.csrfToken ?? null });
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      const address = req.socket.remoteAddress || 'unknown';
      const attempts = loginFailures.get(address);
      if (attempts?.lockedUntil > Date.now()) return send(res, 429, { error: 'Too many login attempts. Try again in 15 minutes.' });
      const body = await readBody(req);
      if (!credentialsConfigured()) return send(res, 409, { error: 'Set a username and password in the host Manager first.' });
      let valid = false;
      if (typeof body.password === 'string' && body.password.length <= 1024) {
        const actual = await scrypt(body.password, credentials.salt, 64);
        const expected = Buffer.from(credentials.hash, 'hex');
        valid = expected.length === actual.length && timingSafeEqual(expected, actual) && String(body.username) === credentials.username;
      }
      if (!valid) {
        const failures = (attempts?.count ?? 0) + 1;
        loginFailures.set(address, failures >= 5 ? { count: 0, lockedUntil: Date.now() + 15 * 60 * 1000 } : { count: failures, lockedUntil: 0 });
        return send(res, 401, { error: 'Incorrect username or password.' });
      }
      loginFailures.delete(address);
      const token = randomBytes(32).toString('hex'); const session = { csrfToken: randomBytes(32).toString('hex'), expiresAt: Date.now() + 12 * 60 * 60 * 1000 };
      sessions.set(token, session); setSessionCookie(res, token);
      return send(res, 200, { authenticated: true, csrfToken: session.csrfToken });
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') { const token = cookie(req, 'kitchen_session'); if (token) sessions.delete(token); res.setHeader('Set-Cookie', 'kitchen_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return send(res, 200, { ok: true }); }
    if (url.pathname === '/api/manager/credentials' && req.method === 'POST') {
      if (!isLocalRequest(req)) return send(res, 403, { error: 'Manager is available on the host PC only.' });
      const body = await readBody(req); const username = String(body.username || '').trim(); const password = String(body.password || '');
      if (username.length < 3 || username.length > 64 || password.length < 12 || password.length > 1024) return send(res, 400, { error: 'Use a username of 3–64 characters and a password of 12–1024 characters.' });
      const derived = await hashPassword(password); credentials = { username, ...derived }; fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(credentialsPath, JSON.stringify(credentials), { mode: 0o600 }); sessions.clear();
      return send(res, 200, { configured: true });
    }
    if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/auth/') && !url.pathname.startsWith('/api/manager')) {
      const session = getSession(req);
      if (!credentialsConfigured() || !session) return send(res, 401, { error: 'Login required.' });
      if (req.method !== 'GET' && req.headers['x-csrf-token'] !== session.csrfToken) return send(res, 403, { error: 'Invalid CSRF token.' });
    }
    if (url.pathname === '/api/manager' && req.method === 'GET') return send(res, 200, { enabled, configured: credentialsConfigured(), username: credentials?.username ?? null, devices: [...clients.values()], lastBackupAt: store.getSummary().lastBackupAt, summary: store.getSummary() });
    if (url.pathname === '/api/manager/toggle' && req.method === 'POST') {
      if (enabled) { store.overwriteBackupOnShutdown(); enabled = false; announce('server', { enabled }); }
      else { enabled = true; announce('server', { enabled }); }
      return send(res, 200, { enabled });
    }
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/heartbeat' && req.method === 'POST') {
        const body = await readBody(req); const id = String(body.id || '');
        if (!id) return send(res, 400, { error: 'Device id required' });
        clients.set(id, { id, label: String(body.label || 'Device').slice(0, 60), lastSeenAt: new Date().toISOString() });
        return send(res, 200, { enabled });
      }
      if (!enabled && url.pathname !== '/api/events') return send(res, 503, { error: 'Inventory server is off. Ask the host to turn it on at /manager.' });
      if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, store.getFullState());
      if (url.pathname === '/api/ops' && req.method === 'POST') { const { ops } = await readBody(req); const revision = store.applyOperations(ops); announce('change', { revision }); return send(res, 200, { revision }); }
      if (url.pathname === '/api/events' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(`event: server\ndata: ${JSON.stringify({ enabled })}\n\n`); streams.add(res); req.on('close', () => streams.delete(res)); return; }
      return send(res, 404, { error: 'Not found' });
    }
    const distRoot = path.join(root, 'dist');
    const requestPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const target = path.resolve(distRoot, `.${requestPath}`);
    if (!target.startsWith(distRoot + path.sep) && target !== distRoot) return send(res, 403, 'Forbidden', 'text/plain');
    const file = fs.existsSync(target) && fs.statSync(target).isFile() ? target : path.join(distRoot, 'index.html');
    if (!fs.existsSync(file)) return send(res, 503, 'Build missing. Run npm run host:build first.', 'text/plain');
    const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json', '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
    res.writeHead(200, { 'Content-Type': `${types[path.extname(file)] || 'application/octet-stream'}; charset=utf-8` }); fs.createReadStream(file).pipe(res);
  } catch (error) { send(res, 400, { error: error.message }); }
});

setInterval(() => { const cutoff = Date.now() - 20_000; for (const [id, client] of clients) if (Date.parse(client.lastSeenAt) < cutoff) clients.delete(id); }, 5000).unref();
server.listen(port, '0.0.0.0', () => { console.log(`Kitchen app host: http://localhost:${port}`); console.log(`Manager: http://localhost:${port}/manager`); console.log(`LAN interfaces: ${Object.values(os.networkInterfaces()).flat().filter((x) => x?.family === 'IPv4' && !x.internal).map((x) => `http://${x.address}:${port}`).join(', ') || 'none detected'}`); });
function shutdown() { try { store.overwriteBackupOnShutdown(); } finally { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); } }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
