import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openDb } from '../src/db.js';
import { generate } from '../src/generate.js';
import { addImage, assignImage } from '../src/images.js';
import { bulk, deleteBatches, editItem } from '../src/items.js';
import { createKryje } from '../src/kryje.js';
import { createPublisher } from '../src/publish.js';
import { enqueue } from '../src/queue.js';
import { API_FILE, TOKEN, fakeKryje } from './fake-kryje.js';

async function setup(t, config = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  const fake = fakeKryje();
  await new Promise((done) => fake.server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${fake.server.address().port}`;
  const db = openDb(dir);
  const kryje = createKryje(db, dir);
  kryje.loadSpec(API_FILE);
  kryje.setBaseUrl(url);
  kryje.setToken(TOKEN);
  t.after(() => { fake.server.close(); fake.server.closeAllConnections(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  const s = { dir, fake, db, kryje, url, publisher: createPublisher(db, dir, kryje) };
  s.make = (c) => generate(db, { clients: 10, masters: 20, requests: 20, minOffers: 1, maxOffers: 3, withoutPhotos: 0, ...c });
  s.approveAll = () => { for (const type of ['client', 'master', 'request', 'offer']) bulk(db, { action: 'approve', filter: { type } }); return enqueue(db); };
  s.send = async () => { s.publisher.start(); await s.publisher.finished(); return s.publisher.state().job; };
  s.count = (status) => db.get('SELECT count(*) n FROM items WHERE status = ?', status).n;
  s.photo = (n, kind, trade) => addImage(db, dir, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(`${kind}${trade}${n}`)]), { kind, trade, source: 'own', license: 'own' });
  return s;
}

test('the live site, a missing token and an unknown API are refused', async (t) => {
  const s = await setup(t);
  s.make(); s.approveAll();
  s.kryje.clearToken();
  assert.throws(() => s.publisher.start(), /Sign in/);
  s.kryje.setBaseUrl('https://kryje.com');
  s.kryje.setToken(TOKEN);
  assert.throws(() => s.publisher.start(), /live site/);
  assert.throws(() => s.kryje.insert('createBatch', { body: {} }), /live site/);
  assert.equal(s.fake.calls.length, 0);
});

test('a queue is sent in pieces of 500 with its photos, and no contact details', async (t) => {
  const s = await setup(t);
  for (let i = 0; i < 6; i++) { s.photo(i, 'request', 'moler'); s.photo(i, 'portfolio', 'moler'); }
  s.make({ clients: 300, masters: 200, requests: 400, trades: ['moler'] });
  const { queued } = s.approveAll();
  const job = await s.send();
  assert.equal(job.error, null);
  assert.equal(s.count('published'), queued);
  assert.equal(s.fake.batches.size, 1);
  const [batch] = s.fake.batches.values();
  assert.equal(batch.refs.size, queued);
  assert.equal(s.fake.calls.filter((c) => c.endsWith('/records')).length, Math.ceil(queued / 500));
  const sent = JSON.stringify([...batch.refs.values()]);
  assert.doesNotMatch(sent, /userName|email|phone|\.invalid/i);
  const used = s.db.get('SELECT count(*) n FROM images WHERE item_id IS NOT NULL').n;
  assert.ok(used > 0);
  assert.equal(new Set(sent.match(/\/uploads\/\d+\.png/g)).size, used);
});

test('sent records are fixed until their batch is deleted from Kryje', async (t) => {
  const s = await setup(t);
  const [batch] = s.make(); s.approveAll();
  await s.send();
  const { id } = s.db.get("SELECT id FROM items WHERE type = 'request' LIMIT 1");
  assert.throws(() => editItem(s.db, id, { title: 'Titull i ri' }), /test copy/);
  assert.throws(() => deleteBatches(s.db, [batch.id]), /test copy/);
  assert.throws(() => assignImage(s.db, Number(s.photo(1, 'request', 'moler').id), id), /test copy/);
  assert.equal(bulk(s.db, { action: 'delete', filter: {} }).changed, 0);
  await s.publisher.remove(s.publisher.list()[0].id, false);
  assert.equal(s.fake.batches.size, 0);
  assert.equal(s.count('published'), 0);
  assert.deepEqual(s.publisher.list(), []);
  deleteBatches(s.db, [batch.id]);
});

test('a refused record is named, and sending again continues without repeats', async (t) => {
  const s = await setup(t);
  s.photo(1, 'request', 'moler');
  s.make({ trades: ['moler'] }); const { queued } = s.approveAll();
  const target = s.db.get("SELECT id, data FROM items WHERE type = 'request' ORDER BY id DESC LIMIT 1");
  const { title } = JSON.parse(target.data);
  s.fake.fail = (r) => r.ref === `request-${target.id}`;
  const job = await s.send();
  assert.match(job.error, /400/);
  assert.deepEqual(job.problems, [{ itemId: target.id, type: 'request', name: title, message: 'Titulli nuk pranohet' }]);
  assert.equal(s.count('queued'), queued);
  s.fake.fail = null;
  assert.equal((await s.send()).error, null);
  assert.equal(s.count('published'), queued);
  assert.equal(s.fake.batches.size, 1);
  assert.equal(s.fake.uploads.length, 1);
});

test('later requests join the batch of their client, and offers across batches stay behind', async (t) => {
  const s = await setup(t);
  s.make({ requests: 0 }); s.approveAll();
  await s.send();
  s.make({ clients: 0, masters: 0 }); s.approveAll();
  assert.equal((await s.send()).error, null);
  assert.equal(s.fake.batches.size, 1);
  s.make({ masters: 0 });
  s.approveAll();
  const job = await s.send();
  assert.equal(job.error, null);
  assert.ok(job.left > 0);
  assert.equal(s.count('queued'), job.left);
  assert.equal(s.db.get("SELECT count(*) n FROM items WHERE status = 'queued' AND type <> 'offer'").n, 0);
});

test('a database from the first version is upgraded with its content', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const first = openDb(dir);
  generate(first, { clients: 3, masters: 3, requests: 3, minOffers: 1, maxOffers: 2 });
  const before = first.get('SELECT count(*) n FROM items').n;
  first.close();
  // Puts the old rule back.
  const raw = new DatabaseSync(join(dir, 'studio.db'));
  const { sql } = raw.prepare("SELECT sql FROM sqlite_master WHERE name = 'items'").get();
  raw.exec(`PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON; ${sql.replace(/CREATE TABLE "?items"?/, 'CREATE TABLE old').replace(",'published'", '')}; INSERT INTO old SELECT * FROM items; DROP TABLE items; ALTER TABLE old RENAME TO items;`);
  assert.throws(() => raw.exec("UPDATE items SET status = 'published'"));
  raw.close();
  const db = openDb(dir);
  assert.equal(db.get('SELECT count(*) n FROM items').n, before);
  db.run("UPDATE items SET status = 'published'");
  assert.equal(db.all('PRAGMA foreign_key_check').length, 0);
  db.run('DELETE FROM batches');
  assert.equal(db.get('SELECT count(*) n FROM items').n + db.get('SELECT count(*) n FROM people').n, 0);
  db.close();
});
