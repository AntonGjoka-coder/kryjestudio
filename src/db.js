import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT,
  config TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('client','master','request','offer')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected','queued','published')),
  city TEXT NOT NULL, trade TEXT,
  parent_id INTEGER REFERENCES items(id) ON DELETE CASCADE, -- request: its client. offer: its request.
  master_id INTEGER REFERENCES items(id) ON DELETE CASCADE, -- offer: its master.
  search TEXT NOT NULL, data TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS items_list ON items(type, status, id);
CREATE INDEX IF NOT EXISTS items_batch ON items(batch_id, type);
CREATE INDEX IF NOT EXISTS items_parent ON items(parent_id);
CREATE INDEX IF NOT EXISTS items_master ON items(master_id);
CREATE TABLE IF NOT EXISTS people (
  item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS pool (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('request','masterBio','clientBio')),
  trade TEXT, data TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, used INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY, file TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('request','portfolio','profile')), trade TEXT,
  source TEXT NOT NULL, license TEXT NOT NULL,
  item_id INTEGER REFERENCES items(id) ON DELETE SET NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS images_item ON images(item_id);
-- Batches that were sent to a Kryje API, and the records in each.
CREATE TABLE IF NOT EXISTS publications (
  id INTEGER PRIMARY KEY, batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
  target TEXT NOT NULL, remote_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sent (
  item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  publication_id INTEGER NOT NULL REFERENCES publications(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS sent_publication ON sent(publication_id);
CREATE TABLE IF NOT EXISTS uploads (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE, target TEXT NOT NULL, url TEXT NOT NULL, PRIMARY KEY (image_id, target)
);
CREATE TABLE IF NOT EXISTS research (
  id INTEGER PRIMARY KEY, trade TEXT, note TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY, at TEXT NOT NULL, what TEXT NOT NULL);
`;

/** The first version had no "published" status. SQLite can't change a CHECK, so the table is copied once. */
function allowPublished(raw) {
  const old = raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'items'").get()?.sql;
  if (!old || old.includes("'published'")) return;
  raw.exec('PRAGMA foreign_keys = OFF');
  raw.exec(`BEGIN; ${old.replace(/CREATE TABLE "?items"?/, 'CREATE TABLE items_new').replace("'queued')", "'queued','published')")};
    INSERT INTO items_new SELECT * FROM items; DROP TABLE items; ALTER TABLE items_new RENAME TO items; COMMIT;`);
  raw.exec('PRAGMA foreign_keys = ON');
}

/** Opens Studio's own database. `dir` null = in memory (tests). */
export function openDb(dir) {
  if (dir) mkdirSync(join(dir, 'images'), { recursive: true });
  const raw = new DatabaseSync(dir ? join(dir, 'studio.db') : ':memory:');
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  allowPublished(raw);
  raw.exec(SCHEMA);
  const cache = new Map();
  const prepare = (sql) => {
    if (!cache.has(sql)) {
      if (cache.size > 300) cache.clear();
      cache.set(sql, raw.prepare(sql));
    }
    return cache.get(sql);
  };
  const db = {
    all: (sql, ...args) => prepare(sql).all(...args),
    get: (sql, ...args) => prepare(sql).get(...args),
    run: (sql, ...args) => prepare(sql).run(...args),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
    log: (what) => db.run('INSERT INTO log (at, what) VALUES (?, ?)', now(), what),
    setting: (key, fallback) => {
      const row = db.get('SELECT value FROM settings WHERE key = ?', key);
      return row ? JSON.parse(row.value) : fallback;
    },
    setSetting: (key, value) =>
      db.run('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value)),
    close: () => raw.close(),
  };
  return db;
}

export const now = () => new Date().toISOString();

/** An error whose message is meant for the person using Studio. */
export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
