// A stand-in for a test copy of the Kryje API. It checks what the insert endpoints promise to check.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

export const PUBLISH = { createBatch: '/api/x/batches', insertRecords: '/api/x/batches/{id}/records', deleteBatches: '/api/x/batches/delete', deleteConfirm: 'YES', uploadImage: '/api/x/upload' };
export const API_FILE = { format: 'kryje-studio-api/1', openapi: { components: { schemas: {} }, paths: { '/api/x': { get: { responses: {} } } } }, auth: {}, capabilities: [], publish: PUBLISH };
export const TOKEN = 'admin.token.secret';

export function fakeKryje() {
  const batches = new Map();
  const uploads = [];
  const fake = { batches, uploads, calls: [], fail: null, delay: 0 };
  fake.server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const reply = (status, body) => setTimeout(() => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body)), fake.delay);
    fake.calls.push(`${req.method} ${req.url}`);
    if (req.url === '/api/auth/login') return reply(200, { token: TOKEN, user: { roles: ['ADMIN'] } });
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return reply(401, {});
    if (req.url === PUBLISH.uploadImage) {
      if (!/multipart\/form-data/.test(req.headers['content-type']) || !raw.includes('name="file"')) return reply(400, { error: 'no file' });
      uploads.push(`/uploads/${uploads.length + 1}.png`);
      return reply(200, { url: uploads.at(-1) });
    }
    const body = JSON.parse(raw);
    if (req.url === PUBLISH.createBatch) {
      const id = randomUUID();
      batches.set(id, { ...body, refs: new Map() });
      return reply(200, { id });
    }
    if (req.url === PUBLISH.deleteBatches) {
      if (body.confirm !== 'YES') return reply(400, { error: 'confirm' });
      body.ids.forEach((id) => batches.delete(id));
      return reply(200, { message: 'ok' });
    }
    const batch = batches.get(/batches\/([^/]+)\/records/.exec(req.url)?.[1]);
    if (!batch) return reply(404, { error: 'gone' });
    const errors = [];
    const lists = ['clients', 'masters', 'requests', 'offers'];
    const incoming = new Map(lists.flatMap((l) => body[l].map((r) => [r.ref, r])));
    const known = (ref) => incoming.get(ref) ?? batch.refs.get(ref);
    const bad = (path, message) => errors.push({ path, message });
    if (incoming.size > 500) bad('', 'too many');
    body.clients.forEach((c, i) => c.fullName || bad(`clients[${i}].fullName`, 'missing'));
    body.masters.forEach((m, i) => m.categoryIds.length && m.categoryIds.every(Boolean) || bad(`masters[${i}].categoryIds`, 'missing'));
    body.requests.forEach((r, i) => {
      if (!known(r.clientRef)) bad(`requests[${i}].clientRef`, 'unknown');
      if (new Date(r.deadline) < new Date()) bad(`requests[${i}].deadline`, 'past');
      if (fake.fail?.(r)) bad(`requests[${i}].title`, 'Titulli nuk pranohet');
    });
    body.offers.forEach((o, i) => {
      const request = known(o.requestRef), master = known(o.masterRef);
      if (!request || !master) bad(`offers[${i}].requestRef`, 'unknown');
      else if (!master.categoryIds.includes(request.categoryId)) bad(`offers[${i}].masterRef`, 'wrong category');
    });
    if (errors.length) return reply(400, { error: 'Të dhënat nuk janë të sakta', errors });
    let alreadyExisted = 0;
    for (const [ref, r] of incoming) batch.refs.has(ref) ? alreadyExisted++ : batch.refs.set(ref, r);
    return reply(200, { inserted: incoming.size - alreadyExisted, alreadyExisted, records: [] });
  });
  return fake;
}
