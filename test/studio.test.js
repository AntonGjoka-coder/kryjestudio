import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb } from '../src/db.js';
import { askClaude, buildPrompt, importTexts } from '../src/claude.js';
import { cityByKey } from '../src/content/cities.js';
import { REPLIES } from '../src/content/replies.js';
import { TRADES } from '../src/content/trades.js';
import { EMAIL_DOMAIN, generate } from '../src/generate.js';
import { bulk, deleteBatches, editItem, getItem, listBatches, listItems, rerollItem, stats } from '../src/items.js';
import { buildDocument, clearQueue, enqueue, publishState } from '../src/queue.js';
import { readFileSync } from 'node:fs';

const make = (config = {}) => {
  const db = openDb(null);
  const batches = generate(db, { clients: 20, masters: 30, requests: 40, minOffers: 0, maxOffers: 4, batches: 1, withoutPhotos: 50, seed: 7, cities: [...cityByKey.keys()], trades: TRADES.map((t) => t.key), ...config });
  return { db, batches };
};
const rows = (db, type) => db.all('SELECT * FROM items WHERE type = ?', type).map((r) => ({ ...r, data: JSON.parse(r.data) }));
const REQUEST = { trade: 'hidraulik', title: 'Rubineti pikon', description: 'Rubineti i banjës pikon gjatë gjithë natës.', priceLow: 20, priceHigh: 40, daysLow: 1, daysHigh: 2, offers: ['E ndërroj gominën ose tërë rubinetin.', 'Mund ta shoh nesër pasdite.'] };

test('a batch has the amounts asked for and is all draft', () => {
  const { db, batches } = make();
  assert.equal(rows(db, 'client').length, 20);
  assert.equal(rows(db, 'master').length, 30);
  assert.equal(rows(db, 'request').length, 40);
  assert.equal(batches[0].offers, rows(db, 'offer').length);
  assert.equal(db.get("SELECT count(*) n FROM items WHERE status <> 'draft'").n, 0);
});

test('people are unique, unnumbered, without phone numbers, and cannot receive mail', () => {
  const { db } = make({ clients: 600, masters: 400, requests: 0 });
  const people = [...rows(db, 'client'), ...rows(db, 'master')];
  for (const key of ['fullName', 'userName', 'email']) assert.equal(new Set(people.map((p) => p.data[key])).size, 1000, key);
  for (const { data } of people) {
    assert.doesNotMatch(data.userName, /\d/);
    assert.ok(data.email.endsWith(`@${EMAIL_DOMAIN}`));
    assert.ok(!Object.keys(data).some((k) => /phone|verified|rating/i.test(k)));
  }
});

test('texts are finished, varied and free of forbidden words', () => {
  const { db } = make({ clients: 200, masters: 200, requests: 1500 });
  const texts = [...rows(db, 'request').map((r) => r.data.description), ...rows(db, 'offer').map((o) => o.data.details), ...rows(db, 'master').map((m) => m.data.bio)];
  for (const t of texts) {
    assert.doesNotMatch(t, /[{}|]|undefined|NaN|null/);
    assert.doesNotMatch(t, /\b(demo|test|fake)\b|verifikuar|licenc/i);
    assert.doesNotMatch(t, /\+?\d[\d ]{7,}/);
  }
  const requests = rows(db, 'request').map((r) => r.data.description);
  assert.equal(new Set(requests).size, requests.length);
});

test('every request template has its own replies', () => {
  for (const t of TRADES) {
    assert.equal(REPLIES[t.key].length, t.requests.length, t.key);
    assert.ok(REPLIES[t.key].every((r) => r.length >= 3), t.key);
  }
});

test('offers come from different masters of that trade and country, within the limits', () => {
  const { db } = make({ minOffers: 1, maxOffers: 5, masters: 120 });
  const byId = new Map([...rows(db, 'master'), ...rows(db, 'request')].map((r) => [r.id, r]));
  const perRequest = new Map();
  for (const o of rows(db, 'offer')) {
    const m = byId.get(o.master_id), r = byId.get(o.parent_id);
    assert.ok(m.data.trades.includes(r.trade));
    assert.equal(cityByKey.get(m.city).country, cityByKey.get(r.city).country);
    perRequest.set(r.id, [...(perRequest.get(r.id) ?? []), o]);
  }
  for (const offers of perRequest.values()) {
    assert.ok(offers.length <= 5);
    assert.equal(new Set(offers.map((o) => o.master_id)).size, offers.length);
    assert.equal(new Set(offers.map((o) => o.data.details)).size, offers.length);
  }
});

test('bad settings are refused', () => {
  for (const bad of [{ clients: 999999 }, { clients: -1 }, { minOffers: 4, maxOffers: 2 }, { trades: ['x'] }, { clients: 0, masters: 0, requests: 0 }]) assert.throws(() => make(bad), { name: /Error/ });
});

test('editing sends an approved record back to review, and bad edits are refused', () => {
  const { db } = make();
  const id = rows(db, 'request')[0].id;
  bulk(db, { action: 'approve', ids: [id] });
  assert.equal(editItem(db, id, { title: 'Titull i ri', budget: '120' }).status, 'draft');
  assert.equal(getItem(db, id).data.budget, 120);
  assert.throws(() => editItem(db, id, { title: '   ' }));
  assert.throws(() => editItem(db, id, { budget: '-3' }));
  assert.equal(listItems(db, { type: 'request', q: 'titull i ri' }).total, 1);
});

test('drawing again changes the part asked for', () => {
  const { db } = make();
  const c = rows(db, 'client')[0];
  assert.notEqual(rerollItem(db, c.id, 'name').data.fullName, c.data.fullName);
  const o = rows(db, 'offer')[0];
  assert.notEqual(rerollItem(db, o.id, 'text').data.details, o.data.details);
  assert.throws(() => rerollItem(db, o.parent_id, 'text'), /already has offers/);
});

test('only approved records whose people are approved join the queue', () => {
  const { db } = make();
  bulk(db, { action: 'approve', filter: { type: 'request' } });
  assert.deepEqual(enqueue(db), { queued: 0, left: 40 });
  for (const type of ['client', 'master', 'offer']) bulk(db, { action: 'approve', filter: { type } });
  const total = db.get('SELECT count(*) n FROM items').n;
  assert.deepEqual(enqueue(db), { queued: total, left: 0 });
  // Rejecting a client takes the requests and offers that hang on it out of the queue.
  const request = rows(db, 'request').find((r) => getItem(db, r.id).children > 0);
  bulk(db, { action: 'reject', ids: [request.parent_id] });
  assert.equal(getItem(db, request.id).status, 'approved');
  assert.ok(getItem(db, request.id).related.every((o) => o.status === 'approved'));
  clearQueue(db);
  assert.equal(db.get("SELECT count(*) n FROM items WHERE status = 'queued'").n, 0);
});

test('publishing is locked, and the document uses real Kryje categories', () => {
  assert.equal(publishState().locked, true);
  const { db } = make();
  for (const type of ['client', 'master', 'request', 'offer']) bulk(db, { action: 'approve', filter: { type } });
  enqueue(db);
  const categories = JSON.parse(readFileSync(new URL('../src/content/categories.snapshot.json', import.meta.url)));
  const doc = JSON.stringify(buildDocument(db, categories));
  assert.match(doc, /kryje-studio\/1/);
  assert.doesNotMatch(doc, /"categoryIds?":(null|\[null)/i);
});

test('deleting a batch leaves the other batches alone', () => {
  const { db } = make({ batches: 2 });
  const [a, b] = listBatches(db);
  deleteBatches(db, [a.id]);
  assert.deepEqual(listBatches(db).map((x) => x.id), [b.id]);
  assert.equal(stats(db).counts.client.total, 20);
  assert.equal(db.get('SELECT count(*) n FROM items WHERE batch_id = ?', a.id).n, 0);
});

test('texts from Claude are checked, stored once and used first', () => {
  const { db } = make({ requests: 0 });
  const answer = `Here you go:\n\`\`\`json\n${JSON.stringify({ requests: [REQUEST, { ...REQUEST, title: 'Me telefon', description: 'Më telefononi në 044 123 456 sa më shpejt.' }, { ...REQUEST, trade: 'x' }], masterBios: [], clientBios: [] })}\n\`\`\``;
  const r = importTexts(db, answer);
  assert.equal(r.added, 1);
  assert.equal(r.skipped.length, 2);
  assert.equal(importTexts(db, answer).added, 0);
  assert.throws(() => importTexts(db, 'no json here'));
  generate(db, { clients: 1, masters: 0, requests: 1, minOffers: 2, maxOffers: 2, batches: 1, withoutPhotos: 100, cities: ['Prishtina'], trades: ['hidraulik'] });
  assert.equal(rows(db, 'request')[0].data.title, REQUEST.title);
});

test('asking Claude sends the notes and handles an unfinished answer', async () => {
  const { db } = make();
  const client = (stop_reason) => ({ beta: { messages: { stream: () => ({ finalMessage: async () => ({ stop_reason, content: [{ type: 'text', text: JSON.stringify({ requests: [REQUEST], masterBios: [], clientBios: [] }) }] }) }) } } });
  assert.equal((await askClaude(db, { trades: ['hidraulik'], perTrade: 1, bios: 0 }, client('end_turn'))).added, 1);
  await assert.rejects(askClaude(db, { trades: ['hidraulik'] }, client('refusal')), /did not finish/);
  await assert.rejects(askClaude(db, { trades: ['hidraulik'] }, null), /ANTHROPIC_API_KEY/);
  db.run('INSERT INTO research (trade, note, source, created_at) VALUES (?, ?, ?, ?)', null, 'People mention the floor.', '', '2026-01-01');
  assert.match(buildPrompt(db, { trades: ['hidraulik'] }), /People mention the floor/);
});
