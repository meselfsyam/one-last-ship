// The public sky: static files are served by Cloudflare, this handles /api only.
const MAX_PHOTO = 60_000, MAX_BODY = 100_000, MAX_STARS = 8_000; // 8,000 stars with photos fit in D1's free 500 MB
const FIELDS = 'seq, id, ship, alias, quote, need, offer, photo';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const problem = (error: string, status = 400) => json({ error }, status);
const token = (length: number) => { const set = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(length)), byte => set[byte % set.length]).join(''); };
const hash = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), byte => byte.toString(16).padStart(2, '0')).join('');
// Drop control and text-direction characters that could garble other people's names.
const clean = (value: unknown, max: number) => Array.from(String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
// Catches web addresses, but leaves names such as Node.js and socket.io alone, and a missing space ("done.In June").
// Links are never clickable on the page anyway.
const hasLink = (text: string) => /https?:|www\./i.test(text) || /\b[\w-]+\.([a-z]{2,}\/|(com|net|org|xyz|ru|cn|in|top|shop|info|link|bet|site|online|app|dev|co|me|biz|club|live|store|vip)\b)/.test(text);
// One home or phone usually holds a whole IPv6 /64, so count that as one visitor.
const network = (ip: string) => {
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return full.slice(0, 4).map(part => parseInt(part, 16).toString(16)).join(':');
};
const shape = (row: any) => ({ id: row.id, ship: row.ship, alias: row.alias, quote: row.quote, need: row.need, offer: row.offer, photo: Boolean(row.photo), visible: true });

async function list(url: URL, env: any) {
  const after = url.searchParams.get('after'), star = url.searchParams.get('star');
  const total = env.DB.prepare(`SELECT value FROM totals WHERE name = 'stars'`);
  if (after !== null) {
    const [rows, sum] = await env.DB.batch([env.DB.prepare(`SELECT ${FIELDS} FROM stars WHERE seq > ? ORDER BY seq LIMIT 20`).bind(Math.max(0, Number(after) || 0)), total]);
    return json({ stars: rows.results.map(shape), cursor: rows.results.at(-1)?.seq ?? (Number(after) || 0), total: sum.results[0].value });
  }
  // First look: the linked star, the newest arrivals, and a random handful of everyone else.
  const spot = Math.random();
  const [mine, fresh, up, down, sum] = await env.DB.batch([
    env.DB.prepare(`SELECT ${FIELDS} FROM stars WHERE id = ?`).bind(star ?? ''),
    env.DB.prepare(`SELECT ${FIELDS} FROM stars ORDER BY seq DESC LIMIT 16`),
    env.DB.prepare(`SELECT ${FIELDS} FROM stars WHERE shuffle >= ? ORDER BY shuffle LIMIT 32`).bind(spot),
    env.DB.prepare(`SELECT ${FIELDS} FROM stars WHERE shuffle < ? ORDER BY shuffle DESC LIMIT 16`).bind(spot),
    total,
  ]);
  const seen = new Set<string>(), rows = [mine, fresh, up, down].flatMap(part => part.results).filter((row: any) => !seen.has(row.id) && seen.add(row.id));
  return json({ stars: rows.map(shape), cursor: fresh.results[0]?.seq ?? 0, total: sum.results[0].value });
}

async function add(request: Request, env: any) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return problem('Please use the form on the site.', 403);
  const { success } = await env.LIMIT.limit({ key: network(request.headers.get('CF-Connecting-IP') ?? 'local') });
  if (!success) return problem('Lots of stars from your network. Try again in a minute.', 429);
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) return problem('That photo is too large. Try another one.', 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return problem('That photo is too large. Try another one.', 413);
  let input: any;
  try { input = JSON.parse(text); } catch { return problem('Something went wrong. Please try again.'); }
  if (!input || typeof input !== 'object') return problem('Something went wrong. Please try again.');
  if (input.website) return json({ id: token(10), key: token(28) }, 201); // a field only bots can see
  const star = { ship: clean(input.ship, 120), alias: clean(input.alias, 24), quote: clean(input.quote, 90), need: clean(input.need, 80), offer: clean(input.offer, 80) };
  if (star.ship.length < 3) return problem('Tell us what you shipped (at least 3 characters).');
  if (Object.values(star).some(hasLink)) return problem('Links are not allowed. Describe it in words instead.');
  let photo: Uint8Array | null = null;
  if (input.photo) {
    const data = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(String(input.photo))?.[1];
    try { photo = data ? Uint8Array.from(atob(data), char => char.charCodeAt(0)) : null; } catch { photo = null; }
    if (!photo || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) return problem('That photo could not be read. Try another one.');
    if (photo.length > MAX_PHOTO) return problem('That photo is too large. Try another one.', 413);
  }
  const total = await env.DB.prepare(`SELECT value FROM totals WHERE name = 'stars'`).first();
  if (total.value >= MAX_STARS) return problem('The sky is full. Thank you for looking up!', 409);
  const id = token(10), key = token(28);
  const work = [
    env.DB.prepare('INSERT INTO stars (id, ship, alias, quote, need, offer, photo, shuffle, key_hash, pair, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id, star.ship, star.alias, star.quote, star.need, star.offer, photo ? 1 : 0, Math.random(), await hash(key), /^[a-f0-9]{24}$/.test(String(input.pair)) ? input.pair : null, Date.now()),
    env.DB.prepare(`UPDATE totals SET value = value + 1 WHERE name = 'stars'`),
  ];
  if (photo) work.push(env.DB.prepare('INSERT INTO photos (id, data) VALUES (?, ?)').bind(id, photo));
  await env.DB.batch(work);
  return json({ ...star, id, photo: Boolean(photo), visible: true, key }, 201);
}

async function remove(id: string, request: Request, env: any) {
  const row = await env.DB.prepare('SELECT key_hash FROM stars WHERE id = ?').bind(id).first();
  if (!row) return json({ removed: true });
  const host = request.headers.get('X-Host-Key'), own = request.headers.get('X-Star-Key');
  const allowed = (own && await hash(own) === row.key_hash) || (host && env.HOST_KEY && await hash(host) === await hash(env.HOST_KEY));
  if (!allowed) return problem('Only the person who added this star can remove it.', 403);
  await env.DB.batch([
    env.DB.prepare(`UPDATE totals SET value = value - 1 WHERE name = 'stars' AND EXISTS (SELECT 1 FROM stars WHERE id = ?)`).bind(id),
    env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM stars WHERE id = ?').bind(id),
  ]);
  return json({ removed: true });
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url), item = /^\/api\/(entries|photo)\/([A-Za-z0-9]{10})$/.exec(url.pathname);
    try {
      if (url.pathname === '/api/entries' && request.method === 'GET') return await list(url, env);
      if (url.pathname === '/api/entries' && request.method === 'POST') return await add(request, env);
      const pair = /^\/api\/pair\/([a-f0-9]{24})$/.exec(url.pathname);
      if (pair && request.method === 'GET') {
        const row = await env.DB.prepare(`SELECT ${FIELDS} FROM stars WHERE pair = ? ORDER BY seq DESC LIMIT 1`).bind(pair[1]).first();
        return json({ star: row ? shape(row) : null });
      }
      if (item?.[1] === 'entries' && request.method === 'DELETE') return await remove(item[2], request, env);
      if (item?.[1] === 'photo' && request.method === 'GET') {
        const row = await env.DB.prepare('SELECT data FROM photos WHERE id = ?').bind(item[2]).first();
        if (!row) return new Response(null, { status: 404 });
        return new Response(new Uint8Array(row.data), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
      }
      return problem('Not found', 404);
    } catch (error) {
      console.error(error);
      return problem('The sky is very busy right now. Please try again later.', 503);
    }
  },
};
