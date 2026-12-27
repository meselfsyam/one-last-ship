// Runs the public site's Worker locally with an empty, temporary database, and tests its API from the outside.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`, HOST = { 'X-Host-Key': 'test-host' };
const data = mkdtempSync(join(tmpdir(), 'one-last-ship-')), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const wrangler = ['--yes', 'wrangler@4.177.0'];
let server, visitor = 0;

async function call(method, path, body, headers = {}) {
  const response = await fetch(BASE + path, { method, headers: { 'CF-Connecting-IP': `10.0.${visitor >> 8}.${visitor++ & 255}`, ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const type = response.headers.get('Content-Type') ?? '';
  return { status: response.status, type, body: type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer()) };
}
const add = (entry, headers) => call('POST', '/api/entries', entry, headers);
const total = async () => (await call('GET', '/api/entries')).body.total;
const jpeg = size => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, 97)]);
const dataUrl = (bytes, type = 'jpeg') => `data:image/${type};base64,${bytes.toString('base64')}`;

before(async () => {
  const setup = spawnSync('npx', [...wrangler, 'd1', 'migrations', 'apply', 'one-last-ship', '--local', '--persist-to', data], { env, encoding: 'utf8' });
  assert.equal(setup.status, 0, setup.stdout + setup.stderr);
  server = spawn('npx', [...wrangler, 'dev', '--port', String(PORT), '--persist-to', data, '--var', 'HOST_KEY:test-host'], { env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) { if (await fetch(BASE + '/api/entries').then(r => r.ok, () => false)) return; await new Promise(done => setTimeout(done, 500)); }
  throw new Error('The local site did not start.');
});
after(() => { try { process.kill(-server.pid); } catch { /* already stopped */ } rmSync(data, { recursive: true, force: true, maxRetries: 5 }); });

test('a star with a photo can be added, seen, and removed by its owner only', async () => {
  const star = await add({ ship: 'My   app\u202e', alias: '<b>Zed</b>', photo: dataUrl(jpeg(20_000)) });
  assert.equal(star.status, 201); assert.equal(star.body.ship, 'My app');
  const photo = await call('GET', `/api/photo/${star.body.id}`);
  assert.equal(photo.type, 'image/jpeg'); assert.deepEqual(photo.body, jpeg(20_000));
  const list = await call('GET', `/api/entries?star=${star.body.id}`);
  assert.equal(list.body.stars[0].id, star.body.id); assert.ok(!JSON.stringify(list.body).includes(star.body.key));
  assert.equal((await call('DELETE', `/api/entries/${star.body.id}`)).status, 403);
  assert.equal((await call('DELETE', `/api/entries/${star.body.id}`, undefined, { 'X-Star-Key': 'wrong' })).status, 403);
  assert.equal((await call('DELETE', `/api/entries/${star.body.id}`, undefined, { 'X-Star-Key': star.body.key })).status, 200);
  assert.equal((await call('GET', `/api/photo/${star.body.id}`)).status, 404); assert.equal(await total(), 0);
});

test('bad submissions are refused', async () => {
  for (const [entry, status] of [[{ ship: 'a' }, 400], [{ ship: 'see http://x.example' }, 400], [{ ship: 'at evil.dev now' }, 400], [{ ship: 'bit.ly/abc' }, 400], ['nope', 400], ['null', 400],
    [{ ship: 'abc', photo: dataUrl(Buffer.from('<html>')) }, 400], [{ ship: 'abc', photo: dataUrl(jpeg(10), 'svg+xml') }, 400], [{ ship: 'abc', photo: dataUrl(jpeg(70_000)) }, 413], [{ ship: 'a'.repeat(200_000) }, 413]])
    assert.equal((await add(entry)).status, status, JSON.stringify(entry).slice(0, 60));
  assert.equal((await add({ ship: 'abc' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await add({ ship: 'bot', website: 'x' })).status, 201); assert.equal(await total(), 0);
});

test('ordinary technical words are not mistaken for links', async () => {
  for (const ship of ['Built with socket.io', 'Node.js and Vue.js v2.0', 'I shipped it.In June', "x'); DROP TABLE stars;--"]) {
    const star = await add({ ship }); assert.equal(star.status, 201, ship);
    assert.equal((await call('DELETE', `/api/entries/${star.body.id}`, undefined, HOST)).status, 200);
  }
});

test('one network can only add so many stars a minute', async () => {
  const codes = async address => { const seen = []; for (let i = 0; i < 12; i++) seen.push((await add({ ship: 'a' }, { 'CF-Connecting-IP': address(i) })).status); return seen.filter(code => code === 429).length; };
  assert.equal(await codes(() => '10.200.0.1'), 4); assert.equal(await codes(i => `2001:db8:1:2::${i + 1}`), 4);
});

test('a computer can find the star sent from its QR code', async () => {
  const pair = 'ab'.repeat(12);
  assert.equal((await call('GET', `/api/pair/${pair}`)).body.star, null);
  const star = await add({ ship: 'From my phone', pair });
  assert.equal((await call('GET', `/api/pair/${pair}`)).body.star.id, star.body.id);
  await call('DELETE', `/api/entries/${star.body.id}`, undefined, HOST);
});

test('visitors can report a star, and only the host can see and settle reports', async () => {
  const a = (await add({ ship: 'Reported thing', alias: 'Ann' })).body, b = (await add({ ship: 'Fine thing' })).body;
  const report = (id, reason, headers) => call('POST', `/api/report/${id}`, { reason }, headers);
  assert.equal((await report(a.id, 'rude')).status, 201); assert.equal((await report(a.id, 'spam')).status, 201); assert.equal((await report(b.id, 'other')).status, 201);
  assert.equal((await report(a.id, '<script>')).status, 400); assert.equal((await report(a.id, 'rude', { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await report('aaaaaaaaaa', 'rude')).status, 201);
  assert.equal((await call('GET', '/api/reports')).status, 403); assert.equal((await call('GET', '/api/reports', undefined, { 'X-Host-Key': 'wrong' })).status, 403);
  assert.equal((await call('DELETE', `/api/report/${b.id}`)).status, 403);
  const { reports } = (await call('GET', '/api/reports', undefined, HOST)).body;
  assert.deepEqual(reports.map(r => [r.alias, r.count, r.reason]), [['Ann', 2, 'spam'], ['', 1, 'other']]); assert.ok(!JSON.stringify(reports).includes('key'));
  assert.equal((await call('DELETE', `/api/report/${b.id}`, undefined, HOST)).status, 200);
  assert.equal((await call('DELETE', `/api/entries/${a.id}`, undefined, HOST)).status, 200);
  assert.deepEqual((await call('GET', '/api/reports', undefined, HOST)).body.reports, []);
  assert.equal(await total(), 1); await call('DELETE', `/api/entries/${b.id}`, undefined, HOST);
});
