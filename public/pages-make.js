import { act, api, button, confirmBox, date, dateTime, empty, field, formData, h, input, pageHead, plural, toast } from './ui.js';

const NAMES = { client: ['client', 'clients'], master: ['master', 'masters'], request: ['request', 'requests'], offer: ['offer', 'offers'] };

export async function overview() {
  const s = await api('GET', '/api/stats');
  const total = Object.values(s.counts).reduce((n, c) => n + c.total, 0);
  if (!total) return h('div', {}, pageHead('Overview', 'Generate people, requests and offers, review them, then queue what you approve.'),
    empty('Nothing here yet. A first batch of 30 clients, 15 masters and 60 requests takes about a second.', h('a', { class: 'btn primary', href: '#/generate' }, 'Generate the first batch')));
  const row = (type) => {
    const c = s.counts[type];
    const part = (k) => h('td', {}, c[k] ? h('a', { href: `#/review?type=${type}&status=${k}` }, c[k].toLocaleString('en')) : h('span', { class: 'zero' }, '0'));
    return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#/review?type=${type}` }, NAMES[type][1])), part('draft'), part('approved'), part('queued'), part('published'), part('rejected'), h('td', {}, h('b', {}, c.total.toLocaleString('en'))));
  };
  const line = (label, value, href) => h('div', {}, h('dt', {}, label), h('dd', {}, href ? h('a', { href }, value) : value));
  return h('div', {}, pageHead('Overview', `Last generated ${dateTime(s.lastGenerated)}. The live site is never changed from here.`, h('a', { class: 'btn primary', href: '#/review' }, 'Continue reviewing')),
    h('div', { class: 'cols' },
      h('section', { class: 'panel' }, h('h2', {}, 'Where everything stands'),
        h('div', { class: 'scroll' }, h('table', { class: 'numbers' }, h('thead', {}, h('tr', {}, ['', 'To review', 'Approved', 'In queue', 'Sent', 'Rejected', 'Total'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ['client', 'master', 'request', 'offer'].map(row)))),
        h('dl', { class: 'facts' },
          line('Requests with offers', s.withOffers.toLocaleString('en'), '#/review?type=request&offers=some'), line('Requests without offers', s.withoutOffers.toLocaleString('en'), '#/review?type=request&offers=none'),
          line('Batches', String(s.batches), '#/batches'), line('Unused photos', `${s.freeImages} of ${s.images}`, '#/photos'), line('Unused Claude texts', String(s.fed), '#/feed'))),
      h('section', { class: 'panel' }, h('h2', {}, 'Recent activity'), h('ol', { class: 'log' }, s.log.map((l) => h('li', {}, h('time', {}, dateTime(l.at)), h('span', {}, l.what)))))));
}

function choices(name, title, list, groups) {
  const boxes = [];
  const box = (x) => { const i = h('input', { type: 'checkbox', name, value: x.key, checked: true }); boxes.push(i); return h('label', { class: 'chip' }, i, h('span', {}, x.label)); };
  const set = (test) => boxes.forEach((b) => (b.checked = test(b.value)));
  const quick = (label, test) => h('button', { type: 'button', class: 'link', onclick: () => set(test) }, label);
  return h('fieldset', {}, h('legend', {}, title), h('div', { class: 'quick' }, quick('All', () => true), quick('None', () => false), groups?.map(([label, test]) => quick(label, test))), h('div', { class: 'chips' }, list.map(box)));
}

export async function generatePage({ meta }) {
  const num = (name, value, max, props) => input(name, value, { type: 'number', min: 0, max, required: true, inputMode: 'numeric', ...props });
  const inCountry = (code) => (key) => meta.cities.find((c) => c.key === key).country === code;
  const result = h('div', { 'aria-live': 'polite' });
  const form = h('form', { class: 'panel generate', onsubmit: act(async (e) => {
    const f = new FormData(form);
    const body = { ...formData(form), cities: f.getAll('cities'), trades: f.getAll('trades'), requestPhotos: f.has('requestPhotos'), profilePhotos: f.has('profilePhotos'), offersForExisting: f.has('offersForExisting') };
    if (!body.cities.length || !body.trades.length) throw new Error('Choose at least one town and one trade.');
    if (e.submitter?.dataset.only) for (const k of ['clients', 'masters', 'requests']) if (k !== e.submitter.dataset.only) body[k] = 0;
    if (e.submitter?.dataset.only && e.submitter.dataset.only !== 'offers') body.offersForExisting = false;
    if (e.submitter?.dataset.only === 'offers') body.offersForExisting = true;
    if (e.submitter?.dataset.only === 'requests') body.minOffers = body.maxOffers = 0;
    const made = await api('POST', '/api/batches', body);
    result.replaceChildren(...made.map((b) => h('section', { class: 'panel done' }, h('h2', {}, `${b.name} is ready to review`),
      h('p', {}, [plural(b.clients, 'client'), plural(b.masters, 'master'), plural(b.requests, 'request'), plural(b.offers, 'offer')].join(', ') + '.'),
      b.notes.length > 0 && h('ul', { class: 'notes' }, b.notes.map((n) => h('li', {}, n))), h('a', { class: 'btn primary', href: `#/review?batch=${b.id}` }, 'Review this batch'))));
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }) },
    h('div', { class: 'grid' }, field('Batch name', input('name', '', { maxLength: 80, placeholder: 'December examples' }), 'Optional'), field('Clients', num('clients', 30, meta.limits.clients)), field('Masters', num('masters', 15, meta.limits.masters)), field('Requests', num('requests', 60, meta.limits.requests)),
      field('Minimum offers per request', num('minOffers', 0, 5)), field('Maximum offers per request', num('maxOffers', 4, 5), 'Kryje accepts 5 at most'),
      field('Number of batches', num('batches', 1, meta.limits.batches, { min: 1 }), 'Each gets these amounts'), field('Expires on', input('expiresAt', '', { type: 'date' }), 'Optional. Nothing is deleted by itself')),
    choices('cities', 'Towns', meta.cities, [['Only Kosovo', inCountry('KS')], ['Only Albania', inCountry('AL')]]),
    choices('trades', 'Trades', meta.trades),
    h('fieldset', {}, h('legend', {}, 'Photos and offers'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'requestPhotos', checked: true }), 'Add photos to requests and master portfolios'),
      h('label', { class: 'check inline' }, 'Requests without photos', num('withoutPhotos', 50, 100), '%'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'profilePhotos' }), 'Add profile photos. Without them people show initials'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'offersForExisting' }), 'Also make offers for earlier requests that have none')),
    h('div', { class: 'submit' }, h('button', { class: 'btn primary big' }, 'Generate everything'), h('span', {}, 'or only'),
      [['clients', 'Clients'], ['masters', 'Masters'], ['requests', 'Requests'], ['offers', 'Missing offers']].map(([k, label]) => h('button', { class: 'btn', 'data-only': k }, label))));
  return h('div', {}, pageHead('Generate', 'Creates drafts in Studio. Nothing is sent to Kryje.'), result, form);
}

export async function batches({ reload }) {
  const list = await api('GET', '/api/batches');
  if (!list.length) return h('div', {}, pageHead('Batches'), empty('There are no batches yet.', h('a', { class: 'btn primary', href: '#/generate' }, 'Generate a batch')));
  const chosen = new Set();
  const remove = async (ids, which) => {
    const picked = ids === 'expired' ? list.filter((b) => b.expired) : list.filter((b) => ids.includes(b.id));
    const records = picked.reduce((n, b) => n + b.counts.client + b.counts.master + b.counts.request + b.counts.offer, 0);
    const others = picked.reduce((n, b) => n + b.dependants, 0);
    if (!(await confirmBox(`Delete ${which}?`, `This removes ${plural(records, 'record')} from Studio${others ? `, and up to ${plural(others, 'record')} in other batches that belong to these people or requests` : ''}. Photos go back to the library. Nothing on Kryje changes.`, 'Delete'))) return;
    const r = await api('POST', '/api/batches/delete', { ids });
    toast(`Deleted ${plural(r.batches, 'batch', 'batches')} with ${plural(r.records, 'record')}.`);
    await reload();
  };
  const delChosen = button('Delete selected', () => remove([...chosen], plural(chosen.size, 'batch', 'batches')), 'danger', { disabled: true });
  const hasExpired = list.some((b) => b.expired);
  return h('div', {}, pageHead('Batches', 'Every generation is one batch. Deleting a batch removes only its own content.', delChosen, hasExpired && button('Delete expired', () => remove('expired', 'expired batches'), 'danger'), button('Delete all', () => remove(list.map((b) => b.id), 'all batches'), 'quiet')),
    h('div', { class: 'scroll panel flush' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['', 'Batch', 'Clients', 'Masters', 'Requests', 'Offers', 'To review', 'Expires', ''].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, list.map((b) => h('tr', {},
        h('td', {}, h('input', { type: 'checkbox', 'aria-label': `Select ${b.name}`, onchange: (e) => { e.target.checked ? chosen.add(b.id) : chosen.delete(b.id); delChosen.disabled = !chosen.size; } })),
        h('td', {}, h('a', { href: `#/review?batch=${b.id}` }, h('b', {}, b.name)), h('small', {}, `Created ${dateTime(b.createdAt)} · seed ${b.config.seed}`), b.notes.length > 0 && h('details', {}, h('summary', {}, plural(b.notes.length, 'note')), h('ul', { class: 'notes' }, b.notes.map((n) => h('li', {}, n))))),
        ['client', 'master', 'request', 'offer', 'drafts'].map((k) => h('td', { class: 'n' }, b.counts[k].toLocaleString('en'))),
        h('td', {}, h('input', { type: 'date', value: b.expiresAt?.slice(0, 10) ?? '', 'aria-label': `Expiry date of ${b.name}`, onchange: act(async (e) => { const v = e.target.value; await api('PATCH', `/api/batches/${b.id}`, { expiresAt: v || null }); toast(v ? `Expires ${date(v)}.` : 'No expiry date.'); await reload(); }) }), b.expired && h('small', { class: 'bad' }, 'Expired')),
        h('td', {}, button('Delete', () => remove([b.id], `"${b.name}"`), 'quiet small'))))))));
}
