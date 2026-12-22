// Turns a configuration into a batch of drafts. Nothing here talks to Kryje.
import { CITIES, cityByKey, distanceKm } from './content/cities.js';
import { FEMALE, MALE, SURNAMES_AL, SURNAMES_KS } from './content/names.js';
import { CLIENT_BIOS, CLOSINGS, GENERIC_OFFERS, MASTER_BIOS, OPENINGS, PLACE, TRADES, tradeByKey } from './content/trades.js';
import { UserError, now } from './db.js';
import { createRandom, expand, plain } from './text.js';

export const LIMITS = { clients: 3000, masters: 2000, requests: 5000, offersPerRequest: 5, batches: 12 };
export const EMAIL_DOMAIN = 'kryje-studio.invalid'; // .invalid can never receive mail (RFC 2606)

const RELATED = {
  hidraulik: ['ngrohje', 'renovim'], elektricist: ['klima'], klima: ['ngrohje', 'elektricist'], ngrohje: ['klima', 'hidraulik'],
  pllaka: ['renovim', 'suvatim'], moler: ['knauf'], knauf: ['moler', 'renovim'], druri: ['mobilje', 'parket'], mobilje: ['druri', 'dyer'],
  fasade: ['suvatim', 'moler'], parket: ['pllaka', 'druri'], pastrim: [], kopsht: [], suvatim: ['fasade'], renovim: ['pllaka', 'knauf', 'moler'], dyer: ['mobilje'],
};

function wholeNumber(value, name, min, max) {
  const n = Number(value ?? min);
  if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}

export function readConfig(input) {
  const cfg = {
    name: String(input.name ?? '').trim().slice(0, 80),
    clients: wholeNumber(input.clients, 'Clients', 0, LIMITS.clients),
    masters: wholeNumber(input.masters, 'Masters', 0, LIMITS.masters),
    requests: wholeNumber(input.requests, 'Requests', 0, LIMITS.requests),
    minOffers: wholeNumber(input.minOffers, 'Minimum offers', 0, LIMITS.offersPerRequest),
    maxOffers: wholeNumber(input.maxOffers, 'Maximum offers', 0, LIMITS.offersPerRequest),
    batches: wholeNumber(input.batches ?? 1, 'Batches', 1, LIMITS.batches),
    withoutPhotos: wholeNumber(input.withoutPhotos ?? 50, 'Requests without photos (%)', 0, 100),
    requestPhotos: input.requestPhotos !== false,
    profilePhotos: input.profilePhotos === true,
    offersForExisting: input.offersForExisting === true,
    cities: [...new Set(input.cities ?? [])],
    trades: [...new Set(input.trades ?? [])],
    seed: input.seed ? wholeNumber(input.seed, 'Seed', 1, 4294967295) : Math.floor(Math.random() * 4294967294) + 1,
    expiresAt: null,
  };
  if (cfg.maxOffers < cfg.minOffers) throw new UserError('Maximum offers must be at least the minimum.');
  if (input.expiresAt) {
    const d = new Date(input.expiresAt);
    if (Number.isNaN(+d)) throw new UserError('The expiry date is not valid.');
    cfg.expiresAt = d.toISOString();
  }
  if (cfg.cities.some((k) => !cityByKey.has(k)) || cfg.trades.some((k) => !tradeByKey.has(k))) throw new UserError('Unknown town or trade.');
  if (!cfg.cities.length) cfg.cities = CITIES.map((c) => c.key);
  if (!cfg.trades.length) cfg.trades = TRADES.map((t) => t.key);
  if (!cfg.clients && !cfg.masters && !cfg.requests && !cfg.offersForExisting) throw new UserError('Choose at least one thing to generate.');
  return cfg;
}

export const slug = (s) => plain(s).replace(/ë/g, 'e').replace(/ç/g, 'c').replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');
const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);
const nice = (n) => (n >= 1000 ? Math.round(n / 50) * 50 : n >= 200 ? Math.round(n / 10) * 10 : round5(n));
export const cityVars = (city) => ({ city: cityByKey.get(city).label, from: cityByKey.get(city).from });
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything the generators need to know about what already exists. */
export function createContext(db, rnd) {
  const people = db.all("SELECT data FROM items WHERE type IN ('client','master')").map((r) => JSON.parse(r.data));
  return {
    db, rnd,
    names: new Set(people.map((p) => p.fullName)),
    userNames: new Set(db.all('SELECT user_name FROM people').map((r) => r.user_name)),
    texts: new Set(db.all("SELECT data FROM items WHERE type = 'request'").map((r) => JSON.parse(r.data).description)),
    bios: new Set(people.map((p) => p.bio).filter(Boolean)),
    decks: new Map(),
  };
}

export function newName(ctx, city, gender = ctx.rnd.chance(0.5) ? 'f' : 'm') {
  const surnames = cityByKey.get(city).country === 'KS' ? SURNAMES_KS : SURNAMES_AL;
  for (let i = 0; i < 400; i++) {
    const first = ctx.rnd.pick(gender === 'f' ? FEMALE : MALE);
    const last = ctx.rnd.pick(surnames);
    const fullName = `${first} ${last}`;
    if (ctx.names.has(fullName)) continue;
    // Readable user names without numbers: arben.krasniqi, arben.krasniqi.prizren, krasniqi.arben…
    const [a, b, c] = [slug(first), slug(last), slug(cityByKey.get(city).label)];
    const userName = [`${a}.${b}`, `${a}.${b}.${c}`, `${b}.${a}`, `${b}.${a}.${c}`].find((u) => !ctx.userNames.has(u));
    if (!userName) continue;
    ctx.names.add(fullName);
    ctx.userNames.add(userName);
    return { fullName, gender, userName, email: `${userName}@${EMAIL_DOMAIN}` };
  }
  throw new UserError('Studio has run out of unused names. Delete an old batch or ask for fewer people.');
}

/** Tries a few times to get a text that has not been used yet. */
function unused(seen, make) {
  let text = make();
  for (let i = 0; i < 25 && seen.has(text); i++) text = make();
  seen.add(text);
  return text;
}

export function clientBio(ctx, city) {
  const fed = takeFed(ctx, 'clientBio', null);
  if (fed) return fed.text;
  return unused(ctx.bios, () => expand(ctx.rnd.pick(CLIENT_BIOS), ctx.rnd, cityVars(city)));
}

export function masterBio(ctx, city, trades, years) {
  const fed = takeFed(ctx, 'masterBio', trades[0]);
  if (fed) return fed.text;
  return unused(ctx.bios, () => {
    const does = trades.map((t) => ctx.rnd.pick(tradeByKey.get(t).does)).join(', si dhe ');
    return expand(ctx.rnd.pick(MASTER_BIOS), ctx.rnd, { ...cityVars(city), y: years, does });
  });
}

/** The next unused text that Claude supplied for this trade, if there is one. */
function takeFed(ctx, kind, trade) {
  const row = ctx.db.get('SELECT id, data FROM pool WHERE used = 0 AND kind = ? AND trade IS ? ORDER BY id LIMIT 1', kind, trade);
  if (!row) return null;
  ctx.db.run('UPDATE pool SET used = 1 WHERE id = ?', row.id);
  return JSON.parse(row.data);
}

/** Deals templates like cards, so a template repeats only after every other one was used. */
function deal(ctx, key, list) {
  let deck = ctx.decks.get(key);
  if (!deck?.length) ctx.decks.set(key, (deck = ctx.rnd.shuffle(list)));
  return deck.pop();
}

export function requestText(ctx, tradeKey, city, hasPhotos) {
  const { rnd } = ctx;
  const place = () => expand(rnd.pick(PLACE), rnd, cityVars(city));
  const fed = takeFed(ctx, 'request', tradeKey);
  if (fed) {
    const work = rnd.int(fed.priceLow, fed.priceHigh);
    const description = `${fed.description.trim()} ${place()}`;
    ctx.texts.add(description);
    return { title: fed.title, description, work, days: fed.days, offerTexts: fed.offers ?? [] };
  }
  const template = deal(ctx, tradeKey, tradeByKey.get(tradeKey).requests);
  let made;
  unused(ctx.texts, () => {
    const vars = cityVars(city);
    const title = capital(expand(template.title, rnd, vars));
    const opening = rnd.chance(0.45) ? rnd.pick(OPENINGS) : '';
    let body = expand(template.text, rnd, vars);
    if (opening.trim().endsWith(',')) body = body.charAt(0).toLowerCase() + body.slice(1);
    const parts = [opening + body];
    if (rnd.chance(0.7)) parts.push(place());
    const closings = CLOSINGS.filter((c) => (hasPhotos || !c.startsWith('Fotot')) && !(c.includes('material') && /material|blerë/i.test(body)));
    if (rnd.chance(0.75)) parts.push(expand(rnd.pick(closings), rnd, vars));
    made = { title, description: parts.join(' '), vars };
    return made.description;
  });
  const p = template.price;
  const work = Array.isArray(p)
    ? rnd.int(p[0], p[1])
    : Math.max(p.min, (made.vars[p.per] ?? 1) * (p.rate[0] + rnd.next() * (p.rate[1] - p.rate[0])));
  return { title: made.title, description: made.description, work: Math.round(work), days: template.days, offerTexts: template.replies };
}

export function offerData(ctx, request, usedPrices, usedTexts) {
  const { rnd } = ctx;
  let price = nice(request.work * (0.85 + rnd.next() * 0.4));
  for (let i = 0; i < 12 && usedPrices.has(price); i++) price = nice(request.work * (0.8 + rnd.next() * 0.5)) + i * 5;
  usedPrices.add(price);
  const vars = cityVars(request.city);
  // The reply that answers this request, sometimes with a general sentence before or after it.
  const replies = request.offerTexts.filter((t) => !usedTexts.has(t));
  const make = () => {
    if (!replies.length) return expand(rnd.pick(GENERIC_OFFERS), rnd, vars);
    const reply = rnd.pick(replies);
    usedTexts.add(reply);
    const own = expand(reply, rnd, vars);
    return rnd.chance(0.6) ? own : `${own} ${expand(rnd.pick(GENERIC_OFFERS), rnd, vars)}`;
  };
  const details = unused(usedTexts, make);
  const days = Math.max(1, Math.round(rnd.int(request.days[0], request.days[1]) * (0.8 + rnd.next() * 0.5)));
  return { price, details, days, completionTime: days === 1 ? '1 ditë pune' : `${days} ditë pune` };
}

const INSERT = `INSERT INTO items (batch_id, type, city, trade, parent_id, master_id, search, data, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export const searchText = (type, d) =>
  plain(type === 'client' || type === 'master' ? `${d.fullName} ${d.userName} ${d.bio ?? ''}` : `${d.title ?? ''} ${d.description ?? ''} ${d.details ?? ''}`);

function insert(db, batchId, type, { city, trade = null, parentId = null, masterId = null }, data) {
  const at = now();
  const id = Number(db.run(INSERT, batchId, type, city, trade, parentId, masterId, searchText(type, data), JSON.stringify(data), at, at).lastInsertRowid);
  if (data.userName) db.run('INSERT INTO people VALUES (?, ?)', id, data.userName);
  return id;
}

/** Gives free photos to an item. Every photo is used at most once. Returns how many were found. */
export function attachPhotos(db, itemId, kind, trade, count) {
  const free = db.all('SELECT id FROM images WHERE item_id IS NULL AND kind = ? AND trade IS ? ORDER BY id LIMIT ?', kind, trade, count);
  for (const { id } of free) db.run('UPDATE images SET item_id = ? WHERE id = ?', itemId, id);
  return free.length;
}

function generateOne(db, cfg, name, rnd) {
  const ctx = createContext(db, rnd);
  const notes = [];
  const batchId = Number(
    db.run('INSERT INTO batches (name, created_at, expires_at, config) VALUES (?, ?, ?, ?)', name, now(), cfg.expiresAt, JSON.stringify(cfg)).lastInsertRowid,
  );
  const cities = cfg.cities.map((k) => cityByKey.get(k));
  const randomCity = () => rnd.weighted(cities, (c) => c.weight).key;
  const freePhotos = (kind) => db.get('SELECT count(*) n FROM images WHERE item_id IS NULL AND kind = ?', kind).n;
  let missingProfilePhotos = 0;
  const profilePhoto = (id, trade) => {
    if (cfg.profilePhotos && rnd.chance(0.6) && !attachPhotos(db, id, 'profile', null, 1)) missingProfilePhotos++;
    if (trade && cfg.requestPhotos && rnd.chance(0.5)) attachPhotos(db, id, 'portfolio', trade, rnd.int(1, 3));
  };

  const clients = [];
  for (let i = 0; i < cfg.clients; i++) {
    const city = randomCity();
    const data = { ...newName(ctx, city), bio: rnd.chance(0.55) ? clientBio(ctx, city) : null };
    const id = insert(db, batchId, 'client', { city }, data);
    profilePhoto(id);
    clients.push({ id, city });
  }

  const masters = [];
  for (let i = 0; i < cfg.masters; i++) {
    const city = randomCity();
    const main = deal(ctx, 'masterTrades', cfg.trades);
    const related = RELATED[main].filter((t) => cfg.trades.includes(t));
    const trades = related.length && rnd.chance(0.45) ? [main, rnd.pick(related)] : [main];
    const years = Math.min(rnd.int(2, 30), rnd.int(4, 34));
    const gender = tradeByKey.get(main).mixed && rnd.chance(0.6) ? 'f' : rnd.chance(0.04) ? 'f' : 'm';
    const skills = trades.flatMap((t, n) => rnd.shuffle(tradeByKey.get(t).skills).slice(0, n ? 2 : rnd.int(2, 4)));
    const data = { ...newName(ctx, city, gender), trades, years, skills: [...new Set(skills)], bio: masterBio(ctx, city, trades, years) };
    const id = insert(db, batchId, 'master', { city, trade: main }, data);
    profilePhoto(id, main);
    masters.push({ id, city, trades });
  }

  // Partial generation: reuse people from earlier batches where this one has none.
  const reuse = (type) => db.all("SELECT id, city, data FROM items WHERE type = ? AND status <> 'rejected'", type);
  if (!clients.length && cfg.requests) {
    clients.push(...reuse('client').filter((c) => cfg.cities.includes(c.city)));
    if (!clients.length) throw new UserError('Requests need clients. Generate some clients first, or in the same batch.');
  }
  if (!masters.length) for (const m of reuse('master')) masters.push({ id: m.id, city: m.city, trades: JSON.parse(m.data).trades });

  const byTrade = new Map();
  for (const m of masters) {
    m.place = cityByKey.get(m.city);
    for (const t of m.trades) byTrade.set(t, [...(byTrade.get(t) ?? []), m]);
  }
  const near = (trade, city) => {
    const from = cityByKey.get(city);
    return (byTrade.get(trade) ?? [])
      .filter((m) => m.place.country === from.country)
      .map((m) => ({ m, rank: distanceKm(m.place, from) + rnd.next() * 35 }))
      .sort((a, b) => a.rank - b.rank)
      .map((x) => x.m);
  };
  const tradesIn = { KS: [], AL: [] };
  for (const country of ['KS', 'AL'])
    tradesIn[country] = cfg.trades.map((key) => ({ key, n: (byTrade.get(key) ?? []).filter((m) => m.place.country === country).length }));

  const requests = [];
  const queueOfClients = [];
  let wantedPhotos = 0;
  let missingPhotos = 0;
  for (let i = 0; i < cfg.requests; i++) {
    if (!queueOfClients.length) queueOfClients.push(...rnd.shuffle(clients));
    const client = queueOfClients.pop();
    const options = tradesIn[cityByKey.get(client.city).country];
    // Prefer trades that have masters in that country, so that offers can be relevant.
    const withMasters = options.filter((t) => t.n > 0);
    const trade = rnd.weighted(withMasters.length ? withMasters : options, (t) => 1 + Math.min(t.n, 4)).key;
    const photos = cfg.requestPhotos && !rnd.chance(cfg.withoutPhotos / 100) ? rnd.pick([1, 1, 2, 2, 3]) : 0;
    const hasFree = photos > 0 && db.get("SELECT 1 x FROM images WHERE item_id IS NULL AND kind = 'request' AND trade = ? LIMIT 1", trade);
    const text = requestText(ctx, trade, client.city, Boolean(hasFree));
    const data = {
      title: text.title, description: text.description,
      budget: rnd.chance(0.5) ? nice(text.work * (0.8 + rnd.next() * 0.35)) : 0,
      deadlineDays: rnd.chance(0.12) ? 1 : rnd.int(4, 45),
      work: text.work, days: text.days, offerTexts: text.offerTexts,
    };
    const id = insert(db, batchId, 'request', { city: client.city, trade, parentId: client.id }, data);
    if (photos) {
      wantedPhotos++;
      if (!attachPhotos(db, id, 'request', trade, photos)) missingPhotos++;
    }
    requests.push({ id, city: client.city, trade, ...data });
  }

  if (cfg.offersForExisting)
    for (const row of db.all(`SELECT id, city, trade, data FROM items r WHERE type = 'request' AND status <> 'rejected' AND batch_id <> ?
        AND NOT EXISTS (SELECT 1 FROM items o WHERE o.parent_id = r.id)`, batchId))
      if (cfg.trades.includes(row.trade) && cfg.cities.includes(row.city)) requests.push({ ...row, ...JSON.parse(row.data) });

  let offers = 0;
  let short = 0;
  let planned = 0;
  for (const request of requests) {
    const wanted = rnd.int(cfg.minOffers, cfg.maxOffers);
    if (!wanted) continue;
    planned += wanted;
    const chosen = near(request.trade, request.city).slice(0, wanted);
    if (chosen.length < cfg.minOffers) short++;
    const prices = new Set();
    const texts = new Set();
    for (const m of chosen) {
      insert(db, batchId, 'offer', { city: m.city, trade: request.trade, parentId: request.id, masterId: m.id }, offerData(ctx, request, prices, texts));
      offers++;
    }
  }

  if (short) notes.push(`${short} request${short === 1 ? '' : 's'} got fewer offers than the minimum, because too few masters of that trade are in the same country. Add masters or choose fewer trades.`);
  else if (offers < planned * 0.8) notes.push(`${offers} offers were made of about ${planned} planned, because some requests have few matching masters in the same country. More masters or fewer trades gives more offers.`);
  if (missingPhotos) notes.push(`${missingPhotos} of ${wantedPhotos} requests that should have photos have none. Add photos for those trades in Photos.`);
  if (missingProfilePhotos) notes.push(`${missingProfilePhotos} people have no profile photo, because there were none left. They will show initials.`);
  if (!freePhotos('request') && wantedPhotos && !missingPhotos) notes.push('All request photos are now used.');
  db.run('UPDATE batches SET notes = ? WHERE id = ?', JSON.stringify(notes), batchId);
  db.log(`Generated batch "${name}": ${cfg.clients} clients, ${cfg.masters} masters, ${cfg.requests} requests, ${offers} offers.`);
  return { id: batchId, name, clients: cfg.clients, masters: cfg.masters, requests: cfg.requests, offers, notes };
}

/** Creates one or more batches. Each batch is saved whole or not at all. */
export function generate(db, input) {
  const cfg = readConfig(input);
  const base = cfg.name || `Batch ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  const made = [];
  for (let i = 0; i < cfg.batches; i++) {
    const seed = (cfg.seed + i * 7919) >>> 0;
    const name = cfg.batches > 1 ? `${base} (${i + 1} of ${cfg.batches})` : base;
    made.push(db.tx(() => generateOne(db, { ...cfg, seed, batches: 1 }, name, createRandom(seed))));
  }
  return made;
}
