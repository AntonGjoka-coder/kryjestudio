import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { askClaude, buildPrompt, hasKey, importTexts, model, poolSummary } from './claude.js';
import { CITIES } from './content/cities.js';
import { TRADES, tradeByKey } from './content/trades.js';
import { UserError, now, openDb } from './db.js';
import { LIMITS, generate } from './generate.js';
import { MAX_IMAGE, addImage, assignImage, deleteImage, listImages, readImage } from './images.js';
import { bulk, deleteBatches, editItem, getItem, listBatches, listItems, rerollItem, stats, updateBatch } from './items.js';
import { createKryje } from './kryje.js';
import { createPublisher } from './publish.js';
import { buildDocument, clearQueue, enqueue, queueSummary } from './queue.js';
import { textProblem } from './text.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const SECURITY = {
  'content-security-policy': "default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store',
};

export function createApp({ dir }) {
  const db = openDb(dir);
  const kryje = createKryje(db, dir);
  const publisher = createPublisher(db, dir, kryje);
  const seen = db.setting('seededResearch', false);
  if (!seen) {
    for (const [trade, note, source] of JSON.parse(readFileSync(join(ROOT, 'src/content/research.json'), 'utf8')))
      db.run('INSERT INTO research (trade, note, source, created_at) VALUES (?, ?, ?, ?)', trade, note, source, now());
    db.setSetting('seededResearch', true);
  }

  // "METHOD /path/:id": (params, query, body) => result
  const routes = {
    'GET /api/meta': () => ({
      cities: CITIES.map(({ key, country, label }) => ({ key, country, label })), trades: TRADES.map(({ key, label }) => ({ key, label })),
      limits: LIMITS, ai: { hasKey: hasKey(), model: model() },
    }),
    'GET /api/stats': () => stats(db),
    'GET /api/batches': () => listBatches(db),
    'POST /api/batches': (_, __, body) => generate(db, body),
    'PATCH /api/batches/:id': ({ id }, _, body) => updateBatch(db, id, body),
    'POST /api/batches/delete': (_, __, body) => deleteBatches(db, body.ids),
    'GET /api/items': (_, q) => listItems(db, q),
    'GET /api/items/:id': ({ id }) => getItem(db, id),
    'PATCH /api/items/:id': ({ id }, _, body) => editItem(db, id, body),
    'POST /api/items/:id/reroll': ({ id }, _, body) => rerollItem(db, id, body.field),
    'POST /api/items/bulk': (_, __, body) => bulk(db, body),
    'GET /api/images': (_, q) => listImages(db, q),
    'POST /api/images': (_, q, bytes) => addImage(db, dir, bytes, q),
    'PATCH /api/images/:id': ({ id }, _, body) => assignImage(db, id, body.itemId === null ? null : Number(body.itemId)),
    'DELETE /api/images/:id': ({ id }) => deleteImage(db, dir, id),
    'GET /api/research': () => db.all('SELECT * FROM research ORDER BY id DESC'),
    'POST /api/research': (_, __, body) => {
      const problem = textProblem(body.note, 10, 600, 'The note');
      if (problem) throw new UserError(problem);
      if (body.trade && !tradeByKey.has(body.trade)) throw new UserError('Unknown trade.');
      db.run('INSERT INTO research (trade, note, source, created_at) VALUES (?, ?, ?, ?)', body.trade || null, body.note.trim(), String(body.source ?? '').trim().slice(0, 300), now());
    },
    'DELETE /api/research/:id': ({ id }) => void db.run('DELETE FROM research WHERE id = ?', id),
    'GET /api/pool': () => poolSummary(db),
    'POST /api/pool/prompt': (_, __, body) => ({ prompt: buildPrompt(db, body) }),
    'POST /api/pool/import': (_, __, body) => importTexts(db, body.json),
    'POST /api/pool/ask': (_, __, body) => askClaude(db, body),
    'GET /api/queue': () => ({ ...queueSummary(db), publish: publisher.state(), sent: publisher.list() }),
    'POST /api/queue': (_, __, body) => enqueue(db, body.batch),
    'GET /api/publish': () => publisher.state(),
    'POST /api/publish': () => publisher.start(),
    'POST /api/publications/:id/delete': ({ id }, _, body) => publisher.remove(id, body.forget === true),
    'POST /api/queue/clear': () => clearQueue(db),
    'GET /api/queue/preview': () => buildDocument(db, kryje.categories(), { limit: 2 }),
    'GET /api/queue/document': () => buildDocument(db, kryje.categories()),
    'GET /api/explorer': () => kryje.endpoints(),
    'GET /api/explorer/endpoint': (_, q) => kryje.endpoint(q.method, q.path),
    'POST /api/explorer/call': (_, __, body) => kryje.call(body),
    'POST /api/explorer/load': (_, __, body) => kryje.loadSpec(body),
    'POST /api/explorer/refresh': () => kryje.refreshSpec(),
    'GET /api/settings': () => kryje.settings(),
    'PUT /api/settings': (_, __, body) => (kryje.setBaseUrl(body.baseUrl), kryje.settings()),
    'POST /api/settings/token': (_, __, body) => (kryje.setToken(body.token), kryje.settings()),
    'DELETE /api/settings/token': () => (kryje.clearToken(), kryje.settings()),
    'POST /api/settings/sign-in': (_, __, body) => kryje.signIn(body),
    'POST /api/settings/check': () => kryje.check(),
    'POST /api/settings/categories': () => kryje.refreshCategories(),
  };
  const compiled = Object.entries(routes).map(([key, handler]) => {
    const [method, path] = key.split(' ');
    return { method, handler, re: new RegExp(`^${path.replace(/:id/g, '(?<id>\\d+)')}$`) };
  });

  async function readBody(req, limit) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      if ((size += chunk.length) > limit) throw new UserError('This is too large.', 413);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function handle(req, res) {
    const reply = (status, body, type = 'application/json; charset=utf-8', extra = {}) => res.writeHead(status, { ...SECURITY, 'content-type': type, ...extra }).end(body);
    try {
      // Only this computer: a web page elsewhere must not be able to reach Studio through the browser.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) throw new UserError('Open Studio at http://localhost.', 403);
      if (req.method !== 'GET' && req.headers['x-studio'] !== '1') throw new UserError('This request did not come from Studio.', 403);
      const url = new URL(req.url, 'http://localhost');
      const media = /^\/media\/(\d+)$/.exec(url.pathname);
      if (media && req.method === 'GET') {
        const { mime, bytes } = readImage(db, dir, Number(media[1]));
        return reply(200, bytes, mime);
      }
      if (url.pathname.startsWith('/api/')) {
        const hit = compiled.map((r) => ({ r, m: r.method === req.method && r.re.exec(url.pathname) })).find((x) => x.m);
        if (!hit) throw new UserError('Not found.', 404);
        if (req.method !== 'GET' && publisher.running()) throw new UserError('Studio is sending the queue. Wait until it is done.', 409);
        const params = hit.m.groups?.id ? { id: Number(hit.m.groups.id) } : {};
        let body;
        if (req.method !== 'GET') {
          const raw = await readBody(req, MAX_IMAGE + 1024);
          if (hit.r.method === 'POST' && url.pathname === '/api/images') body = raw;
          else {
            try { body = raw.length ? JSON.parse(raw) : {}; } catch { throw new UserError('Not valid JSON.'); }
            if (!body || typeof body !== 'object') throw new UserError('Not valid JSON.');
          }
        }
        const result = await hit.r.handler(params, Object.fromEntries(url.searchParams), body);
        return reply(200, JSON.stringify(result ?? { ok: true }));
      }
      if (req.method !== 'GET') throw new UserError('Not found.', 404);
      const wanted = extname(url.pathname) ? normalize(decodeURIComponent(url.pathname)) : '/index.html';
      const file = join(ROOT, 'public', wanted);
      if (!file.startsWith(join(ROOT, 'public')) || !TYPES[extname(file)]) throw new UserError('Not found.', 404);
      let content;
      try { content = readFileSync(file); } catch { throw new UserError('Not found.', 404); }
      return reply(200, content, TYPES[extname(file)]);
    } catch (err) {
      if (res.headersSent) return res.destroy();
      if (!(err instanceof UserError)) console.error(err);
      return reply(err instanceof UserError ? err.status : 500, JSON.stringify({ error: err instanceof UserError ? err.message : 'Something went wrong in Studio. The terminal shows the details.' }));
    }
  }
  const server = createServer(handle);
  server.on('close', () => db.close());
  return { server, db, kryje, publisher };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4310;
  const { server } = createApp({ dir: join(ROOT, 'data') });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Studio may already be running, or set another PORT in .env.` : err);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => console.log(`Kryje Studio is running at http://localhost:${port}\nPress Ctrl+C to stop.`));
}
