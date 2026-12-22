// The publishing queue. It decides what is ready and shows exactly what would be sent.
// Publishing itself is locked: see publishState().
import { tradeByKey } from './content/trades.js';
import { UserError, now } from './db.js';
import { TYPES } from './items.js';

const READY = {
  client: '1',
  master: '1',
  request: "EXISTS (SELECT 1 FROM items c WHERE c.id = i.parent_id AND c.status = 'queued')",
  offer: `EXISTS (SELECT 1 FROM items r JOIN items c ON c.id = r.parent_id WHERE r.id = i.parent_id AND r.status = 'queued' AND c.status = 'queued')
    AND EXISTS (SELECT 1 FROM items m WHERE m.id = i.master_id AND m.status = 'queued')`,
};

export const publishState = () => ({
  locked: true,
  reasons: [
    'The Kryje API has no endpoint yet that inserts a generated batch apart from real users.',
    'Publishing to the live site needs Anton\'s explicit approval.',
  ],
});

export function queueSummary(db) {
  const out = {};
  for (const t of TYPES) {
    out[t] = {
      queued: db.get("SELECT count(*) n FROM items WHERE type = ? AND status = 'queued'", t).n,
      waiting: db.get(`SELECT count(*) n FROM items i WHERE type = ? AND status = 'approved' AND NOT (${READY[t]})`, t).n,
      approved: db.get("SELECT count(*) n FROM items WHERE type = ? AND status = 'approved'", t).n,
    };
  }
  return { counts: out, publish: publishState() };
}

/** Queues approved records in order: people, then requests, then offers. Records whose people are not approved stay behind. */
export function enqueue(db, batchId) {
  return db.tx(() => {
    let queued = 0;
    for (const t of TYPES) {
      const args = Number(batchId) ? [now(), t, Number(batchId)] : [now(), t];
      queued += Number(db.run(`UPDATE items AS i SET status = 'queued', updated_at = ? WHERE type = ? AND status = 'approved' ${Number(batchId) ? 'AND batch_id = ?' : ''} AND ${READY[t]}`, ...args).changes);
    }
    const left = db.get(`SELECT count(*) n FROM items WHERE status = 'approved' ${Number(batchId) ? 'AND batch_id = ?' : ''}`, ...(Number(batchId) ? [Number(batchId)] : [])).n;
    return { queued, left };
  });
}

export function clearQueue(db) {
  return { removed: Number(db.run("UPDATE items SET status = 'approved' WHERE status = 'queued'").changes) };
}

/** The Kryje category of each trade. Fails loudly when the site has no matching category. */
export function categoryIds(categories) {
  const bySlug = new Map(categories.map((c) => [c.slug, c.id]));
  return new Map([...tradeByKey.values()].map((t) => [t.key, bySlug.get(t.category.find((s) => bySlug.has(s))) ?? null]));
}

/** The queue as one document, with Kryje's own field names and values. */
export function buildDocument(db, categories, { limit = -1 } = {}) {
  const ids = categoryIds(categories);
  const category = (trade) => {
    const id = ids.get(trade);
    if (!id) throw new UserError(`Kryje has no active category for "${tradeByKey.get(trade).label}". Refresh the categories in Settings, or remove these records from the queue.`, 409);
    return id;
  };
  const rows = (type) => db.all("SELECT * FROM items WHERE type = ? AND status = 'queued' ORDER BY id LIMIT ?", type, limit).map((r) => ({ ...r, d: JSON.parse(r.data) }));
  const photos = new Map();
  for (const p of db.all("SELECT id, item_id, kind FROM images WHERE item_id IN (SELECT id FROM items WHERE status = 'queued')")) photos.set(p.item_id, [...(photos.get(p.item_id) ?? []), p]);
  const photoRefs = (id, kind) => (photos.get(id) ?? []).filter((p) => p.kind === kind).map((p) => `photo-${p.id}`);
  const person = (r) => ({ ref: `${r.type}-${r.id}`, batch: r.batch_id, fullName: r.d.fullName, userName: r.d.userName, email: r.d.email, city: r.city, description: r.d.bio, image: photoRefs(r.id, 'profile')[0] ?? null });
  return {
    format: 'kryje-studio/1',
    clients: rows('client').map((r) => ({ ...person(r), userType: 'USER' })),
    masters: rows('master').map((r) => ({ ...person(r), userType: 'MASTER', categoryIds: [...new Set(r.d.trades.map(category))], experienceYears: r.d.years, skills: r.d.skills, gallery: photoRefs(r.id, 'portfolio') })),
    requests: rows('request').map((r) => ({
      ref: `request-${r.id}`, batch: r.batch_id, client: `client-${r.parent_id}`, title: r.d.title, description: r.d.description, categoryId: category(r.trade),
      location: r.city, budget: r.d.budget, deadlineInDays: r.d.deadlineDays, images: photoRefs(r.id, 'request'),
    })),
    offers: rows('offer').map((r) => ({
      ref: `offer-${r.id}`, batch: r.batch_id, request: `request-${r.parent_id}`, master: `master-${r.master_id}`, details: r.d.details, price: r.d.price, completionTime: r.d.completionTime,
    })),
  };
}
