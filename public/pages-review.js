import { act, api, avatar, button, confirmBox, empty, euro, field, formData, h, input, pageHead, pill, plural, select, toast } from './ui.js';

const TABS = [['request', 'Requests'], ['offer', 'Offers'], ['client', 'Clients'], ['master', 'Masters']];

export async function review({ meta, query, shell }) {
  const f = { type: 'request', status: '', page: '1', size: '25', ...query };
  const city = (k) => meta.cities.find((c) => c.key === k)?.label ?? k;
  const trade = (k) => meta.trades.find((t) => t.key === k)?.label ?? k;
  const batchList = await api('GET', '/api/batches');
  if (!batchList.length) return h('div', {}, pageHead('Review'), empty('There is nothing to review yet.', h('a', { class: 'btn primary', href: '#/generate' }, 'Generate a batch')));

  let data = { items: [], total: 0 };
  let current = null;
  const checked = new Set();
  const listBox = h('div', { class: 'rows' });
  const detail = h('section', { class: 'detail', 'aria-label': 'Selected record' });
  const bar = h('div', { class: 'bar' });
  const foot = h('div', { class: 'pager' });
  const split = h('div', { class: 'split' }, h('div', { class: 'listside' }, bar, listBox, foot), detail);

  const params = () => new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  const filterOnly = () => { const { page, size, ...rest } = f; return rest; };
  async function load(keep) {
    data = await api('GET', `/api/items?${params()}`);
    if (!data.items.length && data.total) { f.page = String(Math.ceil(data.total / data.size)); return load(keep); }
    history.replaceState(null, '', `#/review?${params()}`);
    checked.clear();
    paint();
    const next = data.items.find((i) => i.id === keep) ?? data.items[0];
    if (next) await open(next.id, false);
    else { current = null; detail.replaceChildren(); split.classList.remove('open'); }
  }
  const changeFilter = (key, value) => act(async () => { f[key] = value; f.page = '1'; paintTabs(); await load(); })();

  const title = (i) => i.data.fullName ?? i.data.title ?? i.data.details;
  const line = (i) => ({
    request: () => `${trade(i.trade)} · ${city(i.city)} · ${plural(i.children, 'offer')}`,
    offer: () => `${euro(i.data.price)} · ${i.masterName} for "${i.parentName}"`,
    client: () => `${city(i.city)} · ${plural(i.children, 'request')}`,
    master: () => `${i.data.trades.map(trade).join(', ')} · ${city(i.city)}`,
  })[i.type]();

  function paint() {
    listBox.replaceChildren(...(data.items.length ? data.items.map((i) => h('div', { class: `row ${current?.id === i.id ? 'on' : ''}`, 'data-id': i.id },
      h('input', { type: 'checkbox', checked: checked.has(i.id), 'aria-label': `Select ${title(i)}`, onchange: (e) => { e.target.checked ? checked.add(i.id) : checked.delete(i.id); paintBar(); } }),
      h('button', { type: 'button', class: 'pick', onclick: act(() => open(i.id, true)) },
        i.data.fullName ? avatar(i) : i.images[0] ? h('img', { class: 'thumb', src: `/media/${i.images[0]}`, alt: '' }) : null,
        h('span', { class: 'txt' }, h('b', {}, title(i)), h('small', {}, line(i))), pill(i.status)))) : [empty('Nothing matches these filters.')]));
    paintBar();
    const pages = Math.max(1, Math.ceil(data.total / data.size));
    const go = (n) => act(async () => { f.page = String(n); await load(); listBox.scrollTop = 0; });
    foot.replaceChildren(h('button', { type: 'button', class: 'btn small', disabled: data.page <= 1, onclick: go(data.page - 1) }, 'Previous'), h('span', {}, `Page ${data.page} of ${pages}`), h('button', { type: 'button', class: 'btn small', disabled: data.page >= pages, onclick: go(data.page + 1) }, 'Next'),
      select('size', [['25', '25 per page'], ['50', '50 per page'], ['100', '100 per page']], f.size, { 'aria-label': 'Records per page', onchange: (e) => changeFilter('size', e.target.value) }));
  }
  function paintBar() {
    const some = checked.size > 0;
    const run = (action, word) => async () => {
      const target = some ? { ids: [...checked] } : { filter: filterOnly() };
      const n = some ? checked.size : data.total;
      if ((!some || action === 'delete') && !(await confirmBox(`${word} ${plural(n, 'record')}?`, some ? 'This removes the selected records, and the requests and offers that hang on them.' : `This applies to all ${plural(n, 'record')} that match the filters, not only this page.`, word, action !== 'approve'))) return;
      const r = await api('POST', '/api/items/bulk', { action, ...target });
      toast(`${plural(r.changed, 'record')} changed.${r.skipped ? ` ${plural(r.skipped, 'record')} already on the test copy stayed as they are.` : ''}`);
      await load(current?.id);
      await shell();
    };
    const all = h('input', { type: 'checkbox', 'aria-label': 'Select this page', checked: some && checked.size === data.items.length, onchange: (e) => { data.items.forEach((i) => (e.target.checked ? checked.add(i.id) : checked.delete(i.id))); paint(); } });
    bar.replaceChildren(h('label', { class: 'all' }, all, some ? `${checked.size} selected` : `${data.total.toLocaleString('en')} found`),
      data.total > 0 && h('span', { class: 'actions' }, button(some ? 'Approve' : 'Approve all', run('approve', 'Approve'), 'small'), button(some ? 'Reject' : 'Reject all', run('reject', 'Reject'), 'small'), some && button('Delete', run('delete', 'Delete'), 'small quiet')));
  }

  async function decide(id, action, next = true) {
    if (current?.id === id && current.status === 'published') return;
    await api('POST', '/api/items/bulk', { action, ids: [id] });
    const at = data.items.findIndex((i) => i.id === current?.id);
    const row = data.items.find((i) => i.id === id);
    if (row) row.status = { approve: 'approved', reject: 'rejected', draft: 'draft' }[action];
    paint();
    if (next && data.items[at + 1]) await open(data.items[at + 1].id, false);
    else await open(current.id, false);
    await shell();
  }

  async function open(id, show) {
    current = await api('GET', `/api/items/${id}`);
    for (const r of listBox.children) r.classList?.toggle('on', Number(r.dataset.id) === id);
    if (show) split.classList.add('open');
    drawDetail();
    if (show && matchMedia('(max-width: 900px)').matches) detail.scrollIntoView();
  }

  function editForm(i) {
    const area = (name, value, max, rows) => h('textarea', { name, rows, maxLength: max }, value ?? '');
    const num = (name, value, min, max) => input(name, value, { type: 'number', min, max, required: true });
    const fields = {
      client: () => [field('Name', input('fullName', i.data.fullName, { maxLength: 100 })), field('Profile text', area('bio', i.data.bio, 280, 3), 'Can be empty')],
      master: () => [field('Name', input('fullName', i.data.fullName, { maxLength: 100 })), field('Years of experience', num('years', i.data.years, 0, 60)), field('Profile text', area('bio', i.data.bio, 280, 4))],
      request: () => [field('Title', input('title', i.data.title, { maxLength: 120 })), field('Description', area('description', i.data.description, 2000, 7)), field('Budget in euros', num('budget', i.data.budget, 0, 999999), '0 leaves it open'), field('Days until the deadline', num('deadlineDays', i.data.deadlineDays, 1, 365))],
      offer: () => [field('Offer text', area('details', i.data.details, 2000, 5)), field('Price in euros', num('price', i.data.price, 1, 999999)), field('Completion time', input('completionTime', i.data.completionTime, { maxLength: 60 }))],
    }[i.type]();
    const form = h('form', { class: 'edit', onsubmit: act(async () => { current = await api('PATCH', `/api/items/${i.id}`, formData(form)); toast('Saved. It is back in "To review".'); await load(i.id); await shell(); }) },
      fields, h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, 'Save'), button('Cancel', drawDetail, 'quiet')));
    return form;
  }

  function drawDetail() {
    const i = current;
    const reroll = (part, label) => button(label, async () => { current = await api('POST', `/api/items/${i.id}/reroll`, { field: part }); await load(i.id); await shell(); }, 'small');
    const person = Boolean(i.data.fullName);
    const sent = i.status === 'published';
    const fact = (k, v) => v !== null && v !== undefined && v !== '' && h('div', {}, h('dt', {}, k), h('dd', {}, v));
    const link = (id, label) => h('button', { type: 'button', class: 'link', onclick: act(() => open(id, true)) }, label);
    const notReady = (i.parentStatus && !['approved', 'queued', 'published'].includes(i.parentStatus)) || (i.masterStatus && !['approved', 'queued', 'published'].includes(i.masterStatus));
    const offers = i.type === 'request' ? i.related : [];
    const undecided = offers.filter((o) => o.status === 'draft');
    const body = h('div', { class: 'body' },
      h('div', { class: 'top' }, person && avatar(i), h('div', {}, h('h2', {}, i.data.fullName ?? i.data.title ?? `Offer of ${euro(i.data.price)}`), h('p', {}, person ? `@${i.data.userName}` : `${trade(i.trade)} · ${city(i.city)}`)), pill(i.status)),
      i.images.length > 0 && h('div', { class: 'gallery' }, i.images.map((id) => h('img', { src: `/media/${id}`, alt: 'Photo on this record' }))),
      h('p', { class: 'text', lang: 'sq' }, i.data.description ?? i.data.details ?? i.data.bio ?? h('i', { lang: 'en' }, 'No profile text.')),
      i.type === 'request' && h('div', { class: 'budget' }, i.data.budget ? euro(i.data.budget) : 'Open budget', h('small', {}, i.data.deadlineDays === 1 ? 'Urgent, by tomorrow' : `Within ${i.data.deadlineDays} days`)),
      h('dl', { class: 'facts' },
        i.type === 'request' && fact('Client', link(i.parentId, i.parentName)), i.type === 'offer' && [fact('Master', link(i.masterId, i.masterName)), fact('Request', link(i.parentId, i.parentName)), fact('Completion time', i.data.completionTime)],
        person && [fact('Town', city(i.city)), fact('Email', i.data.email)], i.type === 'master' && [fact('Trades', i.data.trades.map(trade).join(', ')), fact('Experience', plural(i.data.years, 'year')), fact('Skills', i.data.skills.join(', '))],
        fact('Batch', i.batch)),
      notReady && h('p', { class: 'warn' }, i.type === 'offer' ? 'The master or the request of this offer is not approved yet, so it cannot join the queue.' : 'The client of this request is not approved yet, so it cannot join the queue.'),
      sent ? h('p', { class: 'warn' }, 'This record is on the test copy. Delete its sent batch under Queue to change it.') : h('div', { class: 'tools' }, button('Edit', () => body.replaceWith(editForm(i)), 'small'), person && reroll('name', 'New name'), !(i.type === 'request' && i.children > 0) && reroll('text', i.type === 'offer' ? 'New text and price' : 'New text')),
      i.related.length > 0 && h('section', { class: 'related' }, h('h3', {}, { request: 'Offers', client: 'Requests', master: 'Offers sent' }[i.type]),
        i.related.map((o) => h('article', {}, h('header', {}, h('b', {}, o.type === 'offer' ? (i.type === 'master' ? o.parentName : o.masterName) : link(o.id, o.data.title)), o.type === 'offer' && h('span', { class: 'price' }, euro(o.data.price)), pill(o.status)),
          h('p', { lang: 'sq' }, o.data.details ?? o.data.description), h('footer', {}, o.data.completionTime && h('small', {}, o.data.completionTime), link(o.id, 'Open'))))));
    const approveAll = undecided.length > 0 && button(`Approve with ${plural(undecided.length, 'offer')} and people`, async () => {
      const ids = [i.id, i.parentId, ...undecided.flatMap((o) => [o.id, o.masterId])];
      await api('POST', '/api/items/bulk', { action: 'approve', ids });
      toast('Approved.');
      await decide(i.id, 'approve');
    }, '');
    detail.replaceChildren(...[h('button', { type: 'button', class: 'btn small back', onclick: () => split.classList.remove('open') }, 'Back to the list'), body,
      !sent && h('div', { class: 'decide' }, i.status !== 'approved' && i.status !== 'queued' && button('Approve', () => decide(i.id, 'approve'), 'primary', { title: 'Key: A' }), approveAll, i.status !== 'rejected' && button('Reject', () => decide(i.id, 'reject'), 'danger', { title: 'Key: R' }), i.status !== 'draft' && button('Back to review', () => decide(i.id, 'draft', false), 'quiet'))].filter(Boolean));
    detail.scrollTop = 0;
  }

  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'What to review' });
  const paintTabs = () => tabs.replaceChildren(...TABS.map(([key, label]) => h('button', { type: 'button', 'aria-pressed': String(f.type === key), onclick: () => { f.offers = ''; changeFilter('type', key); } }, label)));
  paintTabs();
  let wait;
  const filters = h('div', { class: 'filters' },
    h('input', { type: 'search', placeholder: 'Search names and texts', 'aria-label': 'Search', value: f.q ?? '', oninput: (e) => { clearTimeout(wait); wait = setTimeout(() => changeFilter('q', e.target.value), 250); } }),
    select('status', [['', 'Any status'], ['draft', 'To review'], ['approved', 'Approved'], ['queued', 'In queue'], ['published', 'Sent'], ['rejected', 'Rejected']], f.status, { 'aria-label': 'Status', onchange: (e) => changeFilter('status', e.target.value) }),
    select('batch', [['', 'All batches'], ...batchList.map((b) => [String(b.id), b.name])], f.batch, { 'aria-label': 'Batch', onchange: (e) => changeFilter('batch', e.target.value) }),
    select('city', [['', 'All towns'], ...meta.cities.map((c) => [c.key, c.label])], f.city, { 'aria-label': 'Town', onchange: (e) => changeFilter('city', e.target.value) }),
    select('trade', [['', 'All trades'], ...meta.trades.map((t) => [t.key, t.label])], f.trade, { 'aria-label': 'Trade', onchange: (e) => changeFilter('trade', e.target.value) }));
  const page = h('div', { class: 'review' }, pageHead('Review', 'Open a record to read it in full. Keys: A approves, R rejects, J and K move down and up.'), tabs, filters, split);

  const keys = (e) => {
    if (!page.isConnected) return removeEventListener('keydown', keys);
    if (e.ctrlKey || e.metaKey || e.altKey || !current || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]') || detail.querySelector('form')) return;
    const at = data.items.findIndex((i) => i.id === current.id);
    const move = { j: 1, k: -1 }[e.key.toLowerCase()];
    if (move && data.items[at + move]) act(() => open(data.items[at + move].id, false))().then(() => listBox.querySelector('.on')?.scrollIntoView({ block: 'nearest' }));
    if (e.key.toLowerCase() === 'a' && !e.repeat) act(() => decide(current.id, 'approve'))();
    if (e.key.toLowerCase() === 'r' && !e.repeat) act(() => decide(current.id, 'reject'))();
  };
  await load();
  setTimeout(() => addEventListener('keydown', keys));
  return page;
}
