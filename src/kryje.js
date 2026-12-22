// Everything that talks to the Kryje API: connection settings, the explorer and the category list.
// Sending the queue is in publish.js, through insert() below.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { UserError } from './db.js';

const here = (name) => new URL(`./content/${name}`, import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const DEFAULT_URL = 'https://kryje.com';

/** Only addresses on this computer or network, or hosts named in KRYJE_TEST_HOSTS, count as development. */
export function environmentOf(baseUrl) {
  const host = new URL(baseUrl).hostname.replace(/^\[|\]$/g, '');
  if (host === 'kryje.com' || host.endsWith('.kryje.com')) return 'production';
  const local = host === 'localhost' || host === '::1' || /^127\./.test(host) || /^10\.\d+\.\d+\.\d+$/.test(host)
    || /^192\.168\.\d+\.\d+$/.test(host) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
  const named = (process.env.KRYJE_TEST_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return local || named.includes(host) ? 'development' : 'production';
}

export function createKryje(db, dir) {
  // The token lives in memory only: never on disk, never in a response, never in a log.
  let token = process.env.KRYJE_API_TOKEN?.trim() || null;
  const baseUrl = () => db.setting('baseUrl', DEFAULT_URL);
  // The API description is not part of this repository. It is loaded in Settings and kept in the data folder.
  const file = dir && join(dir, 'kryje-api.json');
  let { openapi: spec, auth: authMap, capabilities, publish = null } = file && existsSync(file) ? readJson(file) : { openapi: { paths: {} }, auth: {}, capabilities: [] };
  function keep(next) {
    if (!next.openapi?.paths || typeof next.openapi.paths !== 'object') throw new UserError('This file does not describe an API. Use kryje-api.json, or the swagger.json of a local Kryje API.');
    spec = next.openapi;
    authMap = next.auth ?? authMap;
    capabilities = Array.isArray(next.capabilities) ? next.capabilities : capabilities;
    const p = next.publish;
    if (p && ['createBatch', 'insertRecords', 'deleteBatches', 'uploadImage'].every((k) => /^\/api\/[\w\-/{}]+$/.test(p[k] ?? ''))) publish = p;
    if (file) writeFileSync(file, JSON.stringify({ format: 'kryje-studio-api/1', openapi: spec, auth: authMap, capabilities, publish }));
    return { paths: Object.keys(spec.paths).length };
  }

  async function send(method, path, { body, form, auth = true, maxBytes = 1_000_000, timeout = 30_000 } = {}) {
    const url = new URL(path, baseUrl());
    if (url.origin !== new URL(baseUrl()).origin) throw new UserError('This path leaves the API address.');
    const headers = { accept: 'application/json', 'user-agent': 'kryje-studio' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (auth && token) headers.authorization = `Bearer ${token}`;
    const started = Date.now();
    let res;
    try {
      res = await fetch(url, { method, headers, body: form ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual', signal: AbortSignal.timeout(timeout) });
    } catch (err) {
      throw new UserError(`No answer from ${url.host}: ${err.name === 'TimeoutError' ? 'it took too long' : (err.cause?.code ?? err.message)}.`, 502);
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    const cut = bytes.length > maxBytes;
    const text = bytes.toString('utf8', 0, maxBytes);
    let json;
    if (!cut) try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, ms: Date.now() - started, bytes: bytes.length, type: res.headers.get('content-type') ?? '', json, text, cut };
  }

  const authOf = (method, path) => authMap[`${method} ${path.toLowerCase()}`] ?? 'unknown';
  const operation = (method, path) => spec.paths[path]?.[method.toLowerCase()];

  /** Follows $ref a few levels down, so that the page can show a readable schema. */
  function resolve(schema, depth = 0) {
    if (!schema) return null;
    if (schema.$ref) {
      const name = schema.$ref.split('/').pop();
      if (depth > 3) return { type: name };
      return { name, ...resolve(spec.components.schemas[name], depth + 1) };
    }
    const out = { ...schema };
    if (schema.items) out.items = resolve(schema.items, depth + 1);
    if (schema.properties) out.properties = Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, resolve(v, depth + 1)]));
    return out;
  }

  return {
    baseUrl,
    settings: () => ({ baseUrl: baseUrl(), environment: environmentOf(baseUrl()), hasToken: Boolean(token), tokenEnd: token ? token.slice(-4) : null, categoriesAt: db.setting('categoriesAt', null), paths: Object.keys(spec.paths).length, canPublish: Boolean(publish) }),

    setBaseUrl(value) {
      let url;
      try { url = new URL(String(value).trim()); } catch { throw new UserError('This is not a valid address. Example: https://kryje.com'); }
      if (url.username || url.password) throw new UserError('Leave the user name and password out of the address.');
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && environmentOf(url.origin) === 'development')) throw new UserError('Use https. Plain http is accepted only for a local API.');
      if (url.origin !== new URL(baseUrl()).origin) token = null; // a token never follows to another server
      db.setSetting('baseUrl', url.origin);
    },
    setToken(value) {
      const t = String(value ?? '').trim().replace(/^Bearer\s+/i, '');
      if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t)) throw new UserError('This does not look like a Kryje token. It has three parts separated by dots.');
      token = t;
    },
    clearToken() { token = null; },
    async signIn({ identifier, password }) {
      const r = await send('POST', '/api/auth/login', { body: { identifier, password }, auth: false });
      if (r.status !== 200 || !r.json?.token) throw new UserError(r.json?.error ?? `The API answered ${r.status}.`, 502);
      token = r.json.token;
      return { roles: r.json.user?.roles ?? [] };
    },
    async check() {
      const site = await send('GET', '/api/platform/site-name', { auth: false });
      const me = token ? await send('GET', '/api/auth/me') : null;
      return { api: site.status === 200, site: site.json?.siteName ?? null, status: site.status, token: me ? me.status === 200 : null, roles: me?.json?.roles ?? [] };
    },

    endpoints() {
      const list = [];
      for (const [path, item] of Object.entries(spec.paths))
        for (const m of METHODS) if (item[m]) list.push({ method: m.toUpperCase(), path, tag: item[m].tags?.[0] ?? '', auth: authOf(m.toUpperCase(), path), summary: item[m].summary ?? '' });
      const known = new Set(list.map((e) => `${e.method} ${e.path}`));
      return {
        endpoints: list,
        capabilities: capabilities.map((c) => ({ ...c, found: c.endpoint ? known.has(c.endpoint) : false, auth: c.endpoint && known.has(c.endpoint) ? authOf(...c.endpoint.split(' ')) : null })),
      };
    },
    endpoint(method, path) {
      const op = operation(method, path);
      if (!op) throw new UserError('This endpoint is not in the specification.', 404);
      const content = op.requestBody?.content ?? {};
      const kind = Object.keys(content)[0] ?? null;
      return {
        method, path, auth: authOf(method, path), summary: op.summary ?? '', description: op.description ?? '',
        parameters: (op.parameters ?? []).map((p) => ({ name: p.name, in: p.in, required: Boolean(p.required), schema: resolve(p.schema) })),
        body: kind ? { type: kind, required: Boolean(op.requestBody.required), schema: resolve(content[kind].schema) } : null,
        responses: Object.entries(op.responses ?? {}).map(([status, r]) => ({ status, description: r.description, schema: resolve(Object.values(r.content ?? {})[0]?.schema) })),
      };
    },
    async call({ method, path, params = {}, body }) {
      const op = operation(String(method), String(path));
      if (!op) throw new UserError('This endpoint is not in the specification.', 404);
      if (method !== 'GET' && environmentOf(baseUrl()) === 'production')
        throw new UserError('Studio only reads from the live site. To try an endpoint that changes data, set a development API in Settings.', 403);
      let target = path;
      const query = new URLSearchParams();
      for (const p of op.parameters ?? []) {
        const value = params[p.name];
        if (value === undefined || value === '') {
          if (p.in === 'path') throw new UserError(`Fill in "${p.name}".`);
          continue;
        }
        if (p.in === 'path') {
          if (/^\.{1,2}$/.test(String(value))) throw new UserError(`"${p.name}" is not valid.`);
          target = target.replace(`{${p.name}}`, encodeURIComponent(value));
        } else if (p.in === 'query') query.append(p.name, value);
      }
      const r = await send(method, target + (query.size ? `?${query}` : ''), { body });
      const mask = (v) => Array.isArray(v) ? v.map(mask) : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /token|password/i.test(k) && typeof x === 'string' ? '••••' : mask(x)])) : v;
      return { status: r.status, ms: r.ms, bytes: r.bytes, cut: r.cut, body: r.json !== undefined ? JSON.stringify(mask(r.json), null, 2) : r.text };
    },
    /** Calls one of the insert endpoints named in kryje-api.json. Development only. */
    insert(name, { id, body, form }) {
      if (environmentOf(baseUrl()) === 'production') throw new UserError('Studio does not publish to the live site.', 403);
      if (!publish) throw new UserError('Studio does not know the insert endpoints.', 409);
      if (name === 'deleteBatches') body = { ...body, confirm: publish.deleteConfirm };
      return send('POST', publish[name].replace('{id}', encodeURIComponent(id ?? '')), { body, form, timeout: 180_000 });
    },
    async refreshSpec() {
      const r = await send('GET', '/swagger/v1/swagger.json', { maxBytes: 20_000_000, auth: false });
      if (r.status !== 200 || !r.json?.paths) throw new UserError(`No specification at ${baseUrl()}/swagger/v1/swagger.json (answer ${r.status}). Kryje serves it only when the API runs in development.`, 502);
      return keep({ openapi: r.json });
    },
    /** Accepts kryje-api.json (specification, access levels and what Studio needs) or a plain OpenAPI file. */
    loadSpec: (doc) => keep(doc.openapi?.paths ? doc : { openapi: doc }),

    categories: () => db.setting('categories', null) ?? readJson(here('categories.snapshot.json')),
    async refreshCategories() {
      const r = await send('GET', '/api/categories/active', { auth: false, maxBytes: 20_000_000 });
      if (r.status !== 200 || !Array.isArray(r.json)) throw new UserError(`The API answered ${r.status} for the categories.`, 502);
      const list = r.json.map(({ id, slug, title }) => ({ id, slug, title }));
      db.setSetting('categories', list);
      db.setSetting('categoriesAt', new Date().toISOString());
      return { count: list.length };
    },
  };
}
