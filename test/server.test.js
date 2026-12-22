import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { environmentOf } from '../src/kryje.js';
import { createApp } from '../src/server.js';

const TOKEN = 'aaa.bbb.cccSECRET';
const dir = mkdtempSync(join(tmpdir(), 'studio-'));
const app = createApp({ dir });
const seen = [];
const SPEC = {
  format: 'kryje-studio-api/1',
  openapi: { components: { schemas: { Login: { type: 'object', properties: { identifier: { type: 'string' } } } } }, paths: {
    '/api/things': { get: { responses: { 200: { description: 'OK' } } }, post: { requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Login' } } } }, responses: {} } },
    '/api/things/{id}': { get: { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: {} } },
  } },
  auth: { 'GET /api/things': 'public', 'POST /api/things': 'admin' },
  capabilities: [{ group: 'A', name: 'Read', endpoint: 'GET /api/things' }, { group: 'A', name: 'Missing', endpoint: null }, { group: 'A', name: 'Wrong', endpoint: 'GET /api/nope' }],
};
// A stand-in for a local Kryje API.
const kryje = createServer((req, res) => {
  seen.push({ method: req.method, url: req.url, auth: req.headers.authorization });
  const body = req.url === '/api/auth/login' ? { token: TOKEN, user: { roles: ['ADMIN'] } } : req.url === '/api/auth/me' ? { roles: ['ADMIN'] } : { siteName: 'Kryje', token: TOKEN };
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
});
let base, local;
const listen = (s) => new Promise((done) => s.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${s.address().port}`)));
before(async () => { base = await listen(app.server); local = await listen(kryje); });
after(() => { app.server.close(); kryje.close(); app.server.closeAllConnections(); kryje.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });

async function call(method, path, body, headers = { 'x-studio': '1' }) {
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body) });
  return { status: res.status, headers: res.headers, text: await res.clone().text(), json: await res.json().catch(() => null) };
}
const png = (n) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(`photo ${n}`)]);
const upload = (n, query) => call('POST', `/api/images?${new URLSearchParams({ kind: 'request', trade: 'moler', source: 'made with AI', license: 'own', ...query })}`, png(n));

test('other sites and other hosts cannot use Studio', async () => {
  assert.equal((await call('POST', '/api/batches', {}, {})).status, 403);
  const status = await new Promise((done) => request(`${base}/api/stats`, { headers: { host: 'evil.example' } }, (r) => { r.resume(); done(r.statusCode); }).end());
  assert.equal(status, 403);
  assert.equal((await call('GET', '/..%2f..%2fpackage.json')).status, 404);
  assert.match((await call('GET', '/')).headers.get('content-security-policy'), /script-src 'self'/);
});

test('every photo is used on one record only and comes back when its batch is deleted', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await upload(i)).status, 200);
  assert.equal((await upload(0)).status, 409);
  assert.equal((await upload(9, { license: ' ' })).status, 400);
  assert.equal((await call('POST', '/api/images?kind=request&trade=moler&source=a&license=b', Buffer.from('<svg/>'))).status, 400);
  const [batch] = (await call('POST', '/api/batches', { clients: 5, masters: 0, requests: 10, minOffers: 0, maxOffers: 0, batches: 1, withoutPhotos: 0, requestPhotos: true, cities: ['Prishtina'], trades: ['moler'] })).json;
  const used = app.db.all('SELECT item_id FROM images WHERE item_id IS NOT NULL');
  assert.equal(used.length, 4);
  await call('POST', '/api/batches/delete', { ids: [batch.id] });
  assert.equal(app.db.get('SELECT count(*) n FROM images WHERE item_id IS NOT NULL').n, 0);
  assert.equal(app.db.get('SELECT count(*) n FROM images').n, 4);
  const { images } = (await call('GET', '/api/images')).json;
  assert.equal((await fetch(`${base}/media/${images[0].id}`)).headers.get('content-type'), 'image/png');
});

test('only local or named hosts count as development', () => {
  for (const u of ['https://kryje.com', 'https://api.kryje.com', 'https://kryjeapi.azurewebsites.net', 'https://localhost.evil.com']) assert.equal(environmentOf(u), 'production', u);
  for (const u of ['http://localhost:5091', 'http://127.0.0.1:1', 'http://192.168.1.4']) assert.equal(environmentOf(u), 'development', u);
});

test('the live site is read only', async () => {
  assert.equal((await call('GET', '/api/explorer')).json.endpoints.length, 0);
  assert.equal((await call('POST', '/api/explorer/load', SPEC)).json.paths, 2);
  assert.equal((await call('PUT', '/api/settings', { baseUrl: 'https://kryje.com' })).status, 200);
  const r = await call('POST', '/api/explorer/call', { method: 'POST', path: '/api/things', body: {} });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /only reads from the live site/);
});

test('the token is used but never shown, saved or sent to another address', async () => {
  await call('PUT', '/api/settings', { baseUrl: local });
  const signIn = await call('POST', '/api/settings/sign-in', { identifier: 'a', password: 'hunter2hunter2' });
  assert.deepEqual(signIn.json, { roles: ['ADMIN'] });
  assert.equal((await call('POST', '/api/settings/check', {})).json.token, true);
  assert.equal(seen.at(-1).auth, `Bearer ${TOKEN}`);
  const answers = [signIn, await call('GET', '/api/settings'), await call('POST', '/api/explorer/call', { method: 'POST', path: '/api/things', body: {} })];
  for (const a of answers) assert.ok(!a.text.includes(TOKEN));
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) {
    const content = readFileSync(join(f.parentPath, f.name));
    assert.ok(!content.includes(TOKEN) && !content.includes('hunter2hunter2'), f.name);
  }
  await call('PUT', '/api/settings', { baseUrl: 'https://kryje.com' });
  assert.equal((await call('GET', '/api/settings')).json.hasToken, false);
});

test('the explorer shows only documented endpoints and says what was not discovered', async () => {
  const { endpoints, capabilities } = (await call('GET', '/api/explorer')).json;
  assert.deepEqual(endpoints.map((e) => `${e.method} ${e.path} ${e.auth}`), ['GET /api/things public', 'POST /api/things admin', 'GET /api/things/{id} unknown']);
  assert.deepEqual(capabilities.map((c) => c.found), [true, false, false]);
  assert.equal((await call('GET', '/api/explorer/endpoint?method=POST&path=/api/things')).json.body.schema.properties.identifier.type, 'string');
  assert.equal((await call('POST', '/api/explorer/call', { method: 'GET', path: '/api/made-up' })).status, 404);
  await call('PUT', '/api/settings', { baseUrl: local });
  await call('POST', '/api/explorer/call', { method: 'GET', path: '/api/things/{id}', params: { id: 'a/../b' } });
  assert.equal(seen.at(-1).url, '/api/things/a%2F..%2Fb');
  assert.equal((await call('POST', '/api/explorer/load', { hello: 1 })).status, 400);
});
