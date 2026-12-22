// Sends the queue to a test copy of Kryje, as batches that its API keeps apart from real users.
// The live site is refused here, whatever the token or the settings say.
import { categoryIds } from './queue.js';
import { UserError, now } from './db.js';
import { readImage } from './images.js';
import { TYPES } from './items.js';

const CHUNK = 500; // the most records the API takes in one call
const LISTS = { client: 'clients', master: 'masters', request: 'requests', offer: 'offers' };
const ref = (type, id) => `${type}-${id}`;
const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

export function createPublisher(db, dir, kryje) {
  let job = null; // the current or last run, for the progress on the page

  const reasons = () => {
    const s = kryje.settings();
    if (s.environment === 'production')
      return [`${new URL(s.baseUrl).host} counts as the live site. Publishing there needs Anton's explicit approval and is not built in.`, 'To send this queue to a test copy of Kryje, set its address in Settings.'];
    const out = [];
    if (!s.canPublish) out.push('Studio does not know the insert endpoints. Load the newest kryje-api.json in Settings.');
    if (!s.hasToken) out.push('Sign in as an admin of the test copy in Settings.');
    return out;
  };
  const state = () => ({ locked: reasons().length > 0, reasons: reasons(), target: kryje.settings().baseUrl, job });
  const check = () => {
    const [reason] = reasons();
    if (reason) throw new UserError(reason, 403);
  };

  const failure = (r, what) => {
    if (r.status === 401) return new UserError('The token was not accepted. Sign in again in Settings.', 502);
    if (r.status === 403) return new UserError('This account is not an admin on the test copy.', 502);
    return new UserError(`${what} failed. The API answered ${r.status}${r.json?.error ? `: ${r.json.error}` : '.'}`, 502);
  };

  /** Requests go with their client, and offers with their request, because references work only inside one Kryje batch. */
  function plan(target) {
    const place = new Map();
    for (const r of db.all("SELECT i.id, p.batch_id, p.id pub, p.target FROM items i JOIN sent s ON s.item_id = i.id JOIN publications p ON p.id = s.publication_id"))
      place.set(r.id, r.target === target ? `pub-${r.pub}` : null);
    const groups = new Map();
    let left = 0;
    for (const type of TYPES)
      for (const r of db.all("SELECT * FROM items WHERE type = ? AND status = 'queued' ORDER BY id", type)) {
        const open = db.get('SELECT id FROM publications WHERE batch_id = ? AND target = ?', r.batch_id, target);
        const group = r.parent_id ? place.get(r.parent_id) : open ? `pub-${open.id}` : `batch-${r.batch_id}`;
        if (!group || (r.master_id && place.get(r.master_id) !== group)) { left++; continue; }
        place.set(r.id, group);
        groups.set(group, [...(groups.get(group) ?? []), r]);
      }
    return { groups, left };
  }

  async function publicationOf(group, target) {
    const [kind, id] = group.split('-');
    if (kind === 'pub') return db.get('SELECT * FROM publications WHERE id = ?', Number(id));
    const batch = db.get('SELECT * FROM batches WHERE id = ?', Number(id));
    const { seed, clients, masters, requests, minOffers, maxOffers } = JSON.parse(batch.config);
    const r = await kryje.insert('createBatch', { body: { name: batch.name, expiresAt: batch.expires_at, configuration: JSON.stringify({ source: 'Kryje Studio', seed, clients, masters, requests, minOffers, maxOffers }) } });
    if (r.status !== 200 || !r.json?.id) throw failure(r, 'Creating the batch');
    const { lastInsertRowid } = db.run('INSERT INTO publications (batch_id, target, remote_id, name, created_at) VALUES (?, ?, ?, ?, ?)', batch.id, target, r.json.id, batch.name, now());
    return db.get('SELECT * FROM publications WHERE id = ?', Number(lastInsertRowid));
  }

  /** Uploads the photos of a record. Finished uploads are remembered until the record is in, so a retry doesn't repeat them. */
  async function photosOf(item, target) {
    const out = { profile: [], portfolio: [], request: [] };
    for (const image of db.all('SELECT id, kind, file FROM images WHERE item_id = ? ORDER BY id', item.id)) {
      let url = db.get('SELECT url FROM uploads WHERE image_id = ? AND target = ?', image.id, target)?.url;
      if (!url) {
        const { mime, bytes } = readImage(db, dir, image.id);
        const form = new FormData();
        form.append('file', new Blob([bytes], { type: mime }), image.file);
        const r = await kryje.insert('uploadImage', { form });
        url = r.json?.url;
        if (r.status !== 200 || !url) throw failure(r, 'Uploading a photo');
        db.run('INSERT INTO uploads (image_id, target, url) VALUES (?, ?, ?)', image.id, target, url);
      }
      out[image.kind].push(url);
    }
    return out;
  }

  async function record(item, categories, target) {
    const d = JSON.parse(item.data);
    const photos = await photosOf(item, target);
    const own = { ref: ref(item.type, item.id) };
    const person = { ...own, fullName: d.fullName, city: item.city, description: d.bio, image: photos.profile[0] ?? null };
    switch (item.type) {
      case 'client': return person;
      case 'master': return { ...person, categoryIds: [...new Set(d.trades.map((t) => categories.get(t)))], experienceYears: d.years, gallery: photos.portfolio };
      case 'request': return {
        ...own, clientRef: ref('client', item.parent_id), title: d.title, description: d.description, categoryId: categories.get(item.trade), city: item.city,
        deadline: new Date(Date.now() + d.deadlineDays * 86_400_000).toISOString(), budget: d.budget, images: photos.request,
      };
      default: return { ...own, requestRef: ref('request', item.parent_id), masterRef: ref('master', item.master_id), details: d.details, price: d.price, completionTime: d.completionTime };
    }
  }

  /** Turns "requests[3].title" back into the record it means. */
  function explain(r, chunk) {
    const problems = (r.json?.errors ?? []).slice(0, 10).map(({ path, message }) => {
      const [, list, index] = /^(\w+)\[(\d+)\]/.exec(path ?? '') ?? [];
      const item = chunk.filter((i) => LISTS[i.type] === list)[Number(index)];
      const d = item && JSON.parse(item.data);
      return { itemId: item?.id ?? null, type: item?.type ?? null, name: d ? (d.fullName ?? d.title ?? d.details.slice(0, 60)) : path, message };
    });
    const err = failure(r, 'Inserting records');
    err.problems = problems;
    return err;
  }

  async function run({ groups }, target, categories) {
    for (const [group, items] of groups) {
      const publication = await publicationOf(group, target);
      for (let at = 0; at < items.length; at += CHUNK) {
        const chunk = items.slice(at, at + CHUNK);
        const body = { clients: [], masters: [], requests: [], offers: [] };
        for (const item of chunk) body[LISTS[item.type]].push(await record(item, categories, target));
        const r = await kryje.insert('insertRecords', { id: publication.remote_id, body });
        if (r.status === 404) throw new UserError(`The batch "${publication.name}" no longer exists on the test copy. Remove it under "Sent batches", then send again.`, 502);
        if (r.status !== 200) throw explain(r, chunk);
        db.tx(() => {
          for (const item of chunk) {
            db.run("UPDATE items SET status = 'published', updated_at = ? WHERE id = ?", now(), item.id);
            db.run('INSERT INTO sent (item_id, publication_id) VALUES (?, ?)', item.id, publication.id);
            db.run('DELETE FROM uploads WHERE image_id IN (SELECT id FROM images WHERE item_id = ?)', item.id);
          }
        });
        job.done += chunk.length;
      }
    }
  }

  return {
    state,
    running: () => Boolean(job?.running),
    /** Starts sending and returns at once. The page follows the progress. */
    start() {
      check();
      if (job?.running) throw new UserError('Studio is already sending.', 409);
      const target = kryje.settings().baseUrl;
      const work = plan(target);
      const total = [...work.groups.values()].reduce((n, g) => n + g.length, 0);
      if (!total) throw new UserError(work.left ? 'These records belong to people or requests that were sent in another batch, so they cannot be sent.' : 'The queue is empty.');
      const categories = categoryIds(kryje.categories());
      const missing = [...work.groups.values()].flat().find((i) => i.trade && i.type !== 'offer' && !categories.get(i.trade));
      if (missing) throw new UserError('The test copy has no active category for some records. Update the categories in Settings.', 409);
      job = { running: true, total, done: 0, left: work.left, target, error: null, problems: [] };
      job.finished = run(work, target, categories)
        .catch((err) => {
          if (!(err instanceof UserError)) console.error(err);
          job.error = err instanceof UserError ? err.message : 'Something went wrong in Studio. The terminal shows the details.';
          job.problems = err.problems ?? [];
        })
        .finally(() => {
          job.running = false;
          db.log(`Sent ${count(job.done, 'record')} to ${new URL(target).host}${job.error ? `, then stopped: ${job.error}` : '.'}`);
        });
      return state();
    },
    finished: () => job?.finished,
    list: () => db.all(`SELECT p.id, p.name, p.target, p.created_at createdAt, count(s.item_id) records FROM publications p LEFT JOIN sent s ON s.publication_id = p.id GROUP BY p.id ORDER BY p.id DESC`),
    /** Deletes a sent batch from the test copy. `forget` only clears Studio's memory of it, for a copy that is gone. */
    async remove(id, forget) {
      const p = db.get('SELECT * FROM publications WHERE id = ?', id);
      if (!p) throw new UserError('This batch is no longer in the list.', 404);
      if (!forget) {
        check();
        if (p.target !== kryje.settings().baseUrl) throw new UserError(`This batch is on ${p.target}. Set that address in Settings first.`, 409);
        const r = await kryje.insert('deleteBatches', { body: { ids: [p.remote_id] } });
        if (r.status !== 200 && r.status !== 404) throw failure(r, 'Deleting the batch');
      }
      db.tx(() => {
        db.run("UPDATE items SET status = 'approved', updated_at = ? WHERE id IN (SELECT item_id FROM sent WHERE publication_id = ?)", now(), id);
        db.run('DELETE FROM publications WHERE id = ?', id);
        db.log(forget ? `Forgot that "${p.name}" was sent to ${new URL(p.target).host}.` : `Deleted "${p.name}" from ${new URL(p.target).host}.`);
      });
    },
  };
}
