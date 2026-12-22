// Photo library. Files live in data/images; every photo needs a source and a licence, and is used at most once.
import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tradeByKey } from './content/trades.js';
import { UserError, now } from './db.js';
import { mustNotBePublished } from './items.js';

export const MAX_IMAGE = 5 * 1024 * 1024; // the Kryje API refuses larger files
const KINDS = ['request', 'portfolio', 'profile'];

/** The real type, from the first bytes; the file name is not trusted. */
function sniff(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png'];
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  return null;
}

export function addImage(db, dir, bytes, { kind, trade, source, license }) {
  if (!KINDS.includes(kind)) throw new UserError('Choose what the photo is for.');
  if (kind !== 'profile' && !tradeByKey.has(trade)) throw new UserError('Choose the trade the photo shows.');
  if (!source?.trim() || !license?.trim()) throw new UserError('Write where the photo comes from and its licence.');
  if (bytes.length > MAX_IMAGE) throw new UserError('The photo is larger than 5 MB, the limit of the Kryje API.');
  const type = sniff(bytes);
  if (!type) throw new UserError('Only JPG, PNG and WebP photos are accepted.');
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (db.get('SELECT 1 x FROM images WHERE sha256 = ?', sha)) throw new UserError('This photo is already in the library.', 409);
  const file = `${sha.slice(0, 32)}.${type[1]}`;
  writeFileSync(join(dir, 'images', file), bytes);
  const id = db.run('INSERT INTO images (file, mime, bytes, sha256, kind, trade, source, license, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    file, type[0], bytes.length, sha, kind, kind === 'profile' ? null : trade, source.trim().slice(0, 300), license.trim().slice(0, 120), now()).lastInsertRowid;
  return { id: Number(id) };
}

export function listImages(db, f) {
  const parts = [];
  const args = [];
  if (KINDS.includes(f.kind)) (parts.push('kind = ?'), args.push(f.kind));
  if (tradeByKey.has(f.trade)) (parts.push('trade = ?'), args.push(f.trade));
  if (f.free === '1') parts.push('item_id IS NULL');
  const w = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
  const page = Math.max(1, Math.floor(Number(f.page)) || 1);
  return {
    total: db.get(`SELECT count(*) n FROM images ${w}`, ...args).n, page, size: 60,
    images: db.all(`SELECT id, bytes, kind, trade, source, license, item_id itemId FROM images ${w} ORDER BY id DESC LIMIT 60 OFFSET ?`, ...args, (page - 1) * 60),
    free: db.all('SELECT kind, trade, count(*) n FROM images WHERE item_id IS NULL GROUP BY kind, trade'),
  };
}

export function readImage(db, dir, id) {
  const row = db.get('SELECT file, mime FROM images WHERE id = ?', id);
  if (!row) throw new UserError('This photo no longer exists.', 404);
  return { mime: row.mime, bytes: readFileSync(join(dir, 'images', row.file)) };
}

/** Puts a photo on a record, or takes it off (itemId null). */
export function assignImage(db, id, itemId) {
  const image = db.get('SELECT * FROM images WHERE id = ?', id);
  if (!image) throw new UserError('This photo no longer exists.', 404);
  if (itemId !== null) {
    const item = db.get('SELECT type, trade FROM items WHERE id = ?', itemId);
    if (!item) throw new UserError('This record no longer exists.', 404);
    const fits = { request: item.type === 'request', portfolio: item.type === 'master', profile: item.type === 'client' || item.type === 'master' }[image.kind];
    if (!fits) throw new UserError('This kind of photo does not belong on this record.');
    if (image.item_id && image.item_id !== itemId) throw new UserError('This photo is already used on another record.', 409);
  }
  for (const x of [image.item_id, itemId]) if (x) mustNotBePublished(db, x);
  db.tx(() => {
    for (const x of [image.item_id, itemId]) if (x) db.run("UPDATE items SET status = 'draft', updated_at = ? WHERE id = ?", now(), x);
    db.run('UPDATE images SET item_id = ? WHERE id = ?', itemId, id);
  });
}

export function deleteImage(db, dir, id) {
  const row = db.get('SELECT file, item_id FROM images WHERE id = ?', id);
  if (!row) throw new UserError('This photo no longer exists.', 404);
  if (row.item_id) mustNotBePublished(db, row.item_id);
  db.run('DELETE FROM images WHERE id = ?', id);
  rmSync(join(dir, 'images', row.file), { force: true });
}
