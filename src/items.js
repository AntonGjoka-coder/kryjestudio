// Reading, editing and deciding on drafts.
import { cityByKey } from './content/cities.js';
import { tradeByKey } from './content/trades.js';
import { UserError, now } from './db.js';
import { clientBio, createContext, masterBio, newName, offerData, requestText, searchText } from './generate.js';
import { createRandom, plain, textProblem } from './text.js';

export const TYPES = ['client', 'master', 'request', 'offer'];
const STATUSES = ['draft', 'approved', 'rejected', 'queued', 'published'];

/** WHERE clause for the review filters. */
function where(f) {
  const parts = [];
  const args = [];
  const add = (sql, ...values) => (parts.push(sql), args.push(...values));
  if (TYPES.includes(f.type)) add('i.type = ?', f.type);
  if (STATUSES.includes(f.status)) add('i.status = ?', f.status);
  if (cityByKey.has(f.city)) add('i.city = ?', f.city);
  if (f.country === 'KS' || f.country === 'AL')
    add(`i.city IN (${[...cityByKey.values()].filter((c) => c.country === f.country).map((c) => `'${c.key}'`).join(',')})`);
  if (tradeByKey.has(f.trade)) add('i.trade = ?', f.trade);
  if (Number(f.batch)) add('i.batch_id = ?', Number(f.batch));
  if (f.offers === 'none') add('NOT EXISTS (SELECT 1 FROM items o WHERE o.parent_id = i.id)');
  if (f.offers === 'some') add('EXISTS (SELECT 1 FROM items o WHERE o.parent_id = i.id)');
  for (const word of plain(String(f.q ?? '')).split(/\s+/).filter(Boolean).slice(0, 6)) add("i.search LIKE ? ESCAPE '\\'", `%${word.replace(/[\\%_]/g, '\\$&')}%`);
  return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', args };
}

const FROM = `FROM items i LEFT JOIN items p ON p.id = i.parent_id LEFT JOIN items m ON m.id = i.master_id JOIN batches b ON b.id = i.batch_id`;
const COLUMNS = `i.*, b.name batch_name, p.data parent_data, p.status parent_status, m.data master_data, m.status master_status,
  (SELECT count(*) FROM items o WHERE o.parent_id = i.id) children,
  (SELECT group_concat(id) FROM images WHERE item_id = i.id) image_ids`;

function view(row) {
  const data = JSON.parse(row.data);
  const parent = row.parent_data && JSON.parse(row.parent_data);
  const master = row.master_data && JSON.parse(row.master_data);
  return {
    id: row.id, type: row.type, status: row.status, city: row.city, trade: row.trade, batchId: row.batch_id, batch: row.batch_name,
    parentId: row.parent_id, masterId: row.master_id, children: row.children, createdAt: row.created_at,
    images: row.image_ids ? String(row.image_ids).split(',').map(Number) : [],
    parentName: parent ? (parent.fullName ?? parent.title) : null, parentStatus: row.parent_status,
    masterName: master?.fullName ?? null, masterStatus: row.master_status,
    data,
  };
}

export function listItems(db, f) {
  const size = [25, 50, 100].includes(Number(f.size)) ? Number(f.size) : 25;
  const page = Math.max(1, Math.floor(Number(f.page)) || 1);
  const w = where(f);
  const total = db.get(`SELECT count(*) n FROM items i ${w.sql}`, ...w.args).n;
  const rows = db.all(`SELECT ${COLUMNS} ${FROM} ${w.sql} ORDER BY i.id LIMIT ? OFFSET ?`, ...w.args, size, (page - 1) * size);
  return { total, page, size, items: rows.map(view) };
}

export function getItem(db, id) {
  const row = db.get(`SELECT ${COLUMNS} ${FROM} WHERE i.id = ?`, id);
  if (!row) throw new UserError('This record no longer exists.', 404);
  const item = view(row);
  item.related = db
    .all(`SELECT ${COLUMNS} ${FROM} WHERE i.parent_id = ? OR i.master_id = ? ORDER BY i.id LIMIT 50`, id, id)
    .map(view);
  return item;
}

/** A record that is on a Kryje copy stays as it was sent. */
export function mustNotBePublished(db, id) {
  if (db.get("SELECT 1 x FROM items WHERE id = ? AND status = 'published'", id)) throw new UserError('This record is already on the test copy. Delete its sent batch under Queue to change it.', 409);
}

function save(db, item, data) {
  db.run('UPDATE items SET data = ?, search = ?, status = ?, updated_at = ? WHERE id = ?',
    JSON.stringify(data), searchText(item.type, data), 'draft', now(), item.id);
  if (data.userName && data.userName !== item.data.userName) db.run('UPDATE people SET user_name = ? WHERE item_id = ?', data.userName, item.id);
  dequeueDependants(db, item.id);
}

/** Whatever hangs on a record that is no longer approved leaves the queue too. */
function dequeueDependants(db, id) {
  db.run(`UPDATE items SET status = 'approved' WHERE status = 'queued' AND
    (parent_id = ? OR master_id = ? OR parent_id IN (SELECT id FROM items WHERE parent_id = ?))`, id, id, id);
}

const number = (value, name, min, max) => {
  const n = Number(value);
  if (value === '' || value === null || !Number.isInteger(n) || n < min || n > max) throw new UserError(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
};
const text = (value, min, max, what) => {
  const problem = textProblem(value, min, max, what);
  if (problem) throw new UserError(problem);
  return value.trim();
};

/** Saves an edit. An edited record goes back to draft, so it is always reviewed again. */
export function editItem(db, id, patch) {
  return db.tx(() => {
    mustNotBePublished(db, id);
    const item = getItem(db, id);
    const d = { ...item.data };
    if (item.type === 'client' || item.type === 'master') {
      if ('fullName' in patch) d.fullName = text(patch.fullName, 3, 100, 'The name');
      if ('bio' in patch) d.bio = patch.bio?.trim() ? text(patch.bio, 10, 280, 'The profile text') : null;
      if (item.type === 'master' && 'years' in patch) d.years = number(patch.years, 'Years of experience', 0, 60);
    } else if (item.type === 'request') {
      if ('title' in patch) d.title = text(patch.title, 5, 120, 'The title');
      if ('description' in patch) d.description = text(patch.description, 10, 2000, 'The description');
      if ('budget' in patch) d.budget = number(patch.budget, 'The budget', 0, 999999);
      if ('deadlineDays' in patch) d.deadlineDays = number(patch.deadlineDays, 'Days until the deadline', 1, 365);
    } else {
      if ('details' in patch) d.details = text(patch.details, 10, 2000, 'The offer text');
      if ('price' in patch) d.price = number(patch.price, 'The price', 1, 999999);
      if ('completionTime' in patch) d.completionTime = text(patch.completionTime, 3, 60, 'The completion time');
    }
    save(db, item, d);
    return getItem(db, id);
  });
}

/** Draws one part of a record again. */
export function rerollItem(db, id, field) {
  return db.tx(() => {
    mustNotBePublished(db, id);
    const item = getItem(db, id);
    const ctx = createContext(db, createRandom(Math.floor(Math.random() * 4294967295)));
    const d = { ...item.data };
    const person = item.type === 'client' || item.type === 'master';
    if (person && field === 'name') Object.assign(d, newName(ctx, item.city, d.gender));
    else if (item.type === 'client' && field === 'text') d.bio = clientBio(ctx, item.city);
    else if (item.type === 'master' && field === 'text') d.bio = masterBio(ctx, item.city, d.trades, d.years);
    else if (item.type === 'request' && field === 'text') {
      if (item.children) throw new UserError('This request already has offers that answer its text. Edit it by hand, or reject it.');
      const t = requestText(ctx, item.trade, item.city, item.images.length > 0);
      Object.assign(d, { title: t.title, description: t.description, work: t.work, days: t.days, offerTexts: t.offerTexts });
      if (d.budget) d.budget = Math.max(5, Math.round(t.work / 10) * 10);
    } else if (item.type === 'offer' && field === 'text') {
      const request = getItem(db, item.parentId);
      const siblings = request.related.filter((o) => o.id !== id).map((o) => o.data);
      Object.assign(d, offerData(ctx, { ...request.data, city: request.city, trade: request.trade },
        new Set([d.price, ...siblings.map((s) => s.price)]), new Set([d.details, ...siblings.map((s) => s.details)])));
    } else throw new UserError('This part cannot be drawn again.');
    save(db, item, d);
    return getItem(db, id);
  });
}

/** Approve, reject, back to draft or delete: chosen ids, or everything that matches a filter. */
export function bulk(db, { action, ids, filter }) {
  const target = { approve: 'approved', reject: 'rejected', draft: 'draft' }[action];
  if (!target && action !== 'delete') throw new UserError('Unknown action.');
  return db.tx(() => {
    let list;
    if (Array.isArray(ids)) list = ids.map(Number).filter(Number.isInteger);
    else if (filter && typeof filter === 'object') {
      const w = where(filter);
      list = db.all(`SELECT i.id FROM items i ${w.sql}`, ...w.args).map((r) => r.id);
    } else throw new UserError('Choose at least one record.');
    let changed = 0;
    const fixed = new Set(db.all("SELECT id FROM items WHERE status = 'published'").map((r) => r.id));
    const skipped = list.filter((id) => fixed.has(id)).length;
    for (const id of list) {
      if (fixed.has(id)) continue;
      if (action === 'delete') changed += Number(db.run('DELETE FROM items WHERE id = ?', id).changes);
      else {
        // Approving leaves queued records alone; they are already approved.
        const n = Number(db.run(`UPDATE items SET status = ?, updated_at = ? WHERE id = ? AND status <> ? ${action === 'approve' ? "AND status <> 'queued'" : ''}`, target, now(), id, target).changes);
        if (n && action !== 'approve') dequeueDependants(db, id);
        changed += n;
      }
    }
    if (action === 'delete') db.log(`Deleted ${changed} records from review.`);
    return { changed, skipped };
  });
}

export function stats(db) {
  const counts = Object.fromEntries(TYPES.map((t) => [t, { draft: 0, approved: 0, rejected: 0, queued: 0, published: 0, total: 0 }]));
  for (const r of db.all('SELECT type, status, count(*) n FROM items GROUP BY type, status')) {
    counts[r.type][r.status] = r.n;
    counts[r.type].total += r.n;
  }
  const withOffers = db.get("SELECT count(DISTINCT parent_id) n FROM items WHERE type = 'offer'").n;
  const last = db.get('SELECT created_at FROM batches ORDER BY id DESC LIMIT 1');
  return {
    counts, withOffers, withoutOffers: counts.request.total - withOffers,
    batches: db.get('SELECT count(*) n FROM batches').n, lastGenerated: last?.created_at ?? null,
    images: db.get('SELECT count(*) n FROM images').n, freeImages: db.get('SELECT count(*) n FROM images WHERE item_id IS NULL').n,
    fed: db.get('SELECT count(*) n FROM pool WHERE used = 0').n,
    log: db.all('SELECT at, what FROM log ORDER BY id DESC LIMIT 12'),
  };
}

export function listBatches(db) {
  const rows = db.all('SELECT * FROM batches ORDER BY id DESC');
  const counts = new Map();
  for (const r of db.all('SELECT batch_id, type, count(*) n, sum(status = \'draft\') drafts FROM items GROUP BY batch_id, type')) {
    const c = counts.get(r.batch_id) ?? { client: 0, master: 0, request: 0, offer: 0, drafts: 0 };
    c[r.type] = r.n;
    c.drafts += r.drafts;
    counts.set(r.batch_id, c);
  }
  // Records in OTHER batches that use this batch's people or requests. They go when it goes.
  const others = `SELECT count(*) n FROM items x WHERE x.batch_id <> ?1 AND (x.parent_id IN (SELECT id FROM items WHERE batch_id = ?1)
    OR x.master_id IN (SELECT id FROM items WHERE batch_id = ?1)
    OR x.parent_id IN (SELECT id FROM items WHERE parent_id IN (SELECT id FROM items WHERE batch_id = ?1)))`;
  return rows.map((b) => ({
    id: b.id, name: b.name, createdAt: b.created_at, expiresAt: b.expires_at, expired: Boolean(b.expires_at && b.expires_at < now()),
    config: JSON.parse(b.config), notes: JSON.parse(b.notes),
    counts: counts.get(b.id) ?? { client: 0, master: 0, request: 0, offer: 0, drafts: 0 },
    dependants: db.get(others, b.id).n,
  }));
}

export function updateBatch(db, id, patch) {
  const batch = db.get('SELECT * FROM batches WHERE id = ?', id);
  if (!batch) throw new UserError('This batch no longer exists.', 404);
  const name = 'name' in patch ? String(patch.name).trim().slice(0, 80) : batch.name;
  if (!name) throw new UserError('The batch needs a name.');
  let expires = batch.expires_at;
  if ('expiresAt' in patch) {
    const d = patch.expiresAt ? new Date(patch.expiresAt) : null;
    if (d && Number.isNaN(+d)) throw new UserError('The expiry date is not valid.');
    expires = d?.toISOString() ?? null;
  }
  db.run('UPDATE batches SET name = ?, expires_at = ? WHERE id = ?', name, expires, id);
}

/** Deletes whole batches from Studio. ids = 'expired' deletes those past their expiry date. */
export function deleteBatches(db, ids) {
  return db.tx(() => {
    const chosen = ids === 'expired' ? db.all('SELECT id FROM batches WHERE expires_at < ?', now()).map((b) => b.id) : ids;
    if (!Array.isArray(chosen)) throw new UserError('Choose at least one batch.');
    for (const id of chosen.map(Number))
      if (db.get("SELECT 1 x FROM items WHERE batch_id = ? AND status = 'published' LIMIT 1", id)) throw new UserError('Some of these records are on the test copy. Delete the sent batch under Queue first.', 409);
    let batches = 0;
    const before = db.get('SELECT count(*) n FROM items').n;
    for (const id of chosen.map(Number)) batches += Number(db.run('DELETE FROM batches WHERE id = ?', id).changes);
    const records = before - db.get('SELECT count(*) n FROM items').n;
    if (batches) db.log(`Deleted ${batches} batch${batches === 1 ? '' : 'es'} with ${records} records.`);
    return { batches, records };
  });
}

