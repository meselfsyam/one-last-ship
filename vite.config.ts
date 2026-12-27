import { defineConfig, type Plugin } from 'vite';
import os from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';

// The event stage: a small in-memory API for one computer and one room. The public site uses worker/ instead.
type Entry = { id: string; ship: string; alias: string; need: string; offer: string; quote: string; photo: boolean; visible: boolean; createdAt: number };
const entries: Entry[] = [];
const photos = new Map<string, Buffer>();
let acceptingEntries = true;
const MAX_ENTRIES = 450;
// go-live.sh writes the current public address here, so it can change without a restart.
const PUBLIC_URL_FILE = '/tmp/one-last-ship-url';
function lanAddress() {
  const interfaces = os.networkInterfaces();
  const candidates = Object.values(interfaces).flat().filter(item => item && item.family === 'IPv4' && !item.internal);
  return interfaces.en0?.find(item => item?.family === 'IPv4' && !item.internal)?.address ?? candidates[0]?.address ?? 'localhost';
}

function addEntry(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  if (entries.length >= MAX_ENTRIES) {
    res.statusCode = 409;
    res.end(JSON.stringify({ error: 'The sky is full tonight. Thank you!' }));
    return;
  }
  if (!acceptingEntries) {
    res.statusCode = 409;
    res.end(JSON.stringify({ error: 'The sky is closed for now. Catch the next one after the show.' }));
    return;
  }
  let body = '';
  req.setEncoding('utf8');
  req.on('data', chunk => { body += chunk; if (body.length > 300_000) req.destroy(); });
  req.on('end', () => {
    try {
      const input = JSON.parse(body);
      const ship = String(input.ship ?? '').trim().slice(0, 120);
      if (ship.length < 3) throw new Error('Tell us what you shipped (at least 3 characters).');
      const photo = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(input.photo ?? ''))?.[1];
      const entry: Entry = {
        id: crypto.randomUUID(), ship,
        quote: String(input.quote ?? '').trim().slice(0, 90),
        photo: Boolean(photo && input.visible),
        alias: String(input.alias ?? '').trim().slice(0, 24),
        need: String(input.need ?? '').trim().slice(0, 80),
        offer: String(input.offer ?? '').trim().slice(0, 80),
        visible: Boolean(input.visible),
        createdAt: Date.now()
      };
      // Without consent to show it, nothing is kept.
      if (entry.visible) { entries.push(entry); if (photo) photos.set(entry.id, Buffer.from(photo, 'base64')); }
      res.statusCode = 201;
      res.end(JSON.stringify(entry));
    } catch (error) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Could not save entry.' }));
    }
  });
}

// The only thing phones can reach: the built form page and the endpoint it posts to.
const recent = new Map<string, number[]>();
function openPhoneDoor(port: number) {
  const types: Record<string, string> = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };
  createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (path === '/api/entries' && req.method === 'POST') {
      // Mobile networks share addresses between many phones, so this limit is generous.
      const who = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress), now = Date.now();
      const times = (recent.get(who) ?? []).filter(time => now - time < 60_000);
      if (times.length >= 40) {
        res.statusCode = 429; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Lots of stars arriving. Try again in a minute.' }));
        return;
      }
      if (recent.size > 5000) recent.clear();
      recent.set(who, [...times, now]);
      addEntry(req, res);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.end(); return; }
    if (path === '/') { res.statusCode = 302; res.setHeader('Location', '/join'); res.end(); return; }
    const asset = /^\/assets\/([\w-]+(?:\.[\w-]+)*\.(js|css|woff2|woff))$/.exec(path);
    const file = path === '/join' ? join(process.cwd(), 'dist/index.html') : asset ? join(process.cwd(), 'dist/assets', asset[1]) : '';
    if (!file || !existsSync(file)) { res.statusCode = 404; res.end('Not found'); return; }
    res.setHeader('Content-Type', asset ? types[asset[2]] : 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', asset ? 'public, max-age=86400' : 'no-store');
    res.end(readFileSync(file));
  }).listen(port, '0.0.0.0');
}

function meetupApi(): Plugin {
  const joinUrl = () => {
    const base = (existsSync(PUBLIC_URL_FILE) && readFileSync(PUBLIC_URL_FILE, 'utf8').trim()) || process.env.PUBLIC_URL;
    return base ? new URL('/join', base).toString() : `http://${lanAddress()}:5173/join`;
  };
  return {
    name: 'one-last-ship-api',
    configureServer(server) {
      if (process.env.PHONE_PORT) openPhoneDoor(Number(process.env.PHONE_PORT));
      server.middlewares.use('/api/entries', (req, res, next) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method === 'GET') {
          res.end(JSON.stringify(entries.filter(entry => entry.visible)));
          return;
        }
        if (req.method !== 'POST') return next();
        addEntry(req, res);
      });
      server.middlewares.use('/api/photo', (req, res) => {
        const photo = photos.get((req.url ?? '').slice(1).split('?')[0]);
        if (!photo) { res.statusCode = 404; res.end(); return; }
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(photo);
      });
      server.middlewares.use('/api/phase', (req, res, next) => {
        if (req.method !== 'POST') return next();
        // Other websites open in the same browser must not be able to close the sky.
        const origin = req.headers.origin;
        if (origin && URL.parse(origin)?.host !== req.headers.host) { res.statusCode = 403; res.end(); return; }
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 1000) req.destroy(); });
        req.on('end', () => {
          try { acceptingEntries = Boolean(JSON.parse(body).accepting); } catch { acceptingEntries = false; }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ accepting: acceptingEntries }));
        });
      });
      server.middlewares.use('/api/info', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ joinUrl: joinUrl() }));
      });
      server.middlewares.use('/api/qr', (_req, res) => {
        const require = createRequire(join(process.cwd(), 'package.json'));
        const QRCode = require('qrcode');
        QRCode.toBuffer(joinUrl(), { type: 'png', errorCorrectionLevel: 'M', margin: 4, scale: 10 }).then(png => {
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'no-store');
          res.end(png);
        }).catch(() => {
            res.statusCode = 503;
            res.end('QR unavailable; use the displayed join URL.');
        });
      });
    }
  };
}

// The dev server is open to the local network, so it must never serve private files. The first four are Vite's own defaults.
const PRIVATE = ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.host-key*', 'wrangler.deploy.jsonc', 'stars-backup*.sql', '**/.live/**', '**/.wrangler/**'];

export default defineConfig({ plugins: [meetupApi()], server: { host: '0.0.0.0', fs: { deny: PRIVATE } }, build: { target: 'es2022' } });
