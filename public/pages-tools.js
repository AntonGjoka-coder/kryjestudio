import { act, api, button, confirmBox, dateTime, empty, field, formData, h, input, pageHead, plural, select, toast } from './ui.js';

const tradeOptions = (meta, first) => [['', first], ...meta.trades.map((t) => [t.key, t.label])];

export async function feed({ meta, reload }) {
  const pool = await api('GET', '/api/pool');
  const label = (k) => meta.trades.find((t) => t.key === k)?.label ?? 'All';
  const kinds = { request: 'Requests with offers', masterBio: 'Master profiles', clientBio: 'Client profiles' };
  const report = h('div', { 'aria-live': 'polite' });
  const show = (r) => report.replaceChildren(h('div', { class: r.added ? 'panel done' : 'panel' }, h('p', {}, h('b', {}, `${plural(r.added, 'text')} added.`), r.added ? ' The next batch uses them first.' : ''), r.skipped.length > 0 && h('details', { open: !r.added }, h('summary', {}, `${r.skipped.length} skipped`), h('ul', { class: 'notes' }, r.skipped.map((s) => h('li', {}, s))))));
  const options = () => { const f = new FormData(form); return { trades: f.getAll('trades'), perTrade: f.get('perTrade'), bios: f.get('bios') }; };
  const form = h('form', { class: 'panel', onsubmit: act(async () => { const r = await api('POST', '/api/pool/ask', options()); await reload(); toast(`${plural(r.added, 'text')} added, ${r.skipped.length} skipped.`); }) },
    h('h2', {}, '1. Choose what Claude writes'),
    h('div', { class: 'chips' }, meta.trades.map((t, i) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', name: 'trades', value: t.key, checked: i < 3 }), h('span', {}, t.label)))),
    h('div', { class: 'grid' }, field('Requests per trade', input('perTrade', 5, { type: 'number', min: 1, max: 12 })), field('Profiles per trade', input('bios', 2, { type: 'number', min: 0, max: 12 }))),
    h('div', { class: 'submit' }, meta.ai.hasKey && h('button', { class: 'btn primary' }, `Ask Claude (${meta.ai.model})`),
      button('Copy prompt', async () => { const { prompt } = await api('POST', '/api/pool/prompt', options()); await navigator.clipboard.writeText(prompt); toast('Copied. Paste it into a chat with Claude.'); }, meta.ai.hasKey ? '' : 'primary')),
    !meta.ai.hasKey && h('p', { class: 'hint' }, 'To let Studio ask Claude directly, set ANTHROPIC_API_KEY in the .env file and restart Studio.'));
  const paste = h('textarea', { name: 'json', rows: 8, required: true, placeholder: '{"requests": [ … ]}', 'aria-label': 'Answer from Claude' });
  return h('div', {}, pageHead('Claude texts', 'Feed Studio with new requests, offers and profiles written by Claude. They are mixed with random names, towns and prices, and you still review every record.'), report,
    h('div', { class: 'cols' }, h('div', {}, form,
      h('form', { class: 'panel', onsubmit: act(async () => { show(await api('POST', '/api/pool/import', { json: paste.value })); paste.value = ''; }) }, h('h2', {}, '2. Paste the answer here'), paste, h('div', { class: 'submit' }, h('button', { class: 'btn primary' }, 'Check and add')))),
      h('section', { class: 'panel' }, h('h2', {}, 'In stock'), pool.length ? h('table', { class: 'numbers' }, h('thead', {}, h('tr', {}, ['', 'Unused', 'Used'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, pool.map((p) => h('tr', {}, h('th', { scope: 'row' }, `${kinds[p.kind]}${p.trade ? `: ${label(p.trade)}` : ''}`), h('td', {}, String(p.free)), h('td', {}, String(p.used))))))
        : h('p', { class: 'hint' }, 'None yet. Until you add some, Studio uses its built-in Albanian texts.'))));
}

export async function photos({ meta, query, reload }) {
  const f = { kind: '', trade: '', free: '', page: '1', ...query };
  const data = await api('GET', `/api/images?${new URLSearchParams(f)}`);
  const go = (k, v) => { f[k] = v; if (k !== 'page') f.page = '1'; location.hash = `#/photos?${new URLSearchParams(Object.entries(f).filter(([, x]) => x))}`; };
  const name = { request: 'Request', portfolio: 'Portfolio', profile: 'Profile' };
  const label = (k) => meta.trades.find((t) => t.key === k)?.label;
  const tradeSelect = select('trade', tradeOptions(meta, 'Choose a trade'), '');
  const form = h('form', { class: 'panel', onsubmit: act(async () => {
    const files = [...form.elements.files.files];
    if (!files.length) throw new Error('Choose at least one photo.');
    const { kind, trade, source, license } = formData(form);
    let added = 0;
    const failed = [];
    for (const file of files) {
      try { await api('POST', `/api/images?${new URLSearchParams({ kind, trade, source, license })}`, file, true); added++; } catch (err) { failed.push(`${file.name}: ${err.message}`); }
    }
    if (added) await reload();
    toast(`${plural(added, 'photo')} added.${failed.length ? ` ${failed.join(' ')}` : ''}`, failed.length > 0);
  }) }, h('h2', {}, 'Add photos'), field('Files', h('input', { type: 'file', name: 'files', multiple: true, accept: 'image/jpeg,image/png,image/webp' }), 'JPG, PNG or WebP, at most 5 MB each'),
    field('For', select('kind', [['request', 'Requests'], ['portfolio', 'Master portfolios'], ['profile', 'Profile pictures']], 'request', { onchange: (e) => (tradeSelect.disabled = e.target.value === 'profile') })), field('Trade shown', tradeSelect),
    field('Where it comes from', input('source', '', { required: true, maxLength: 300, placeholder: 'Link to the page, or "made with AI"' })), field('Licence', input('license', '', { required: true, maxLength: 120, placeholder: 'Pexels License' })),
    h('p', { class: 'hint' }, 'Use only photos you may publish. No photos from private Facebook or Instagram posts.'), h('div', { class: 'submit' }, h('button', { class: 'btn primary' }, 'Add photos')));
  const pages = Math.max(1, Math.ceil(data.total / data.size));
  return h('div', {}, pageHead('Photos', 'Each photo is used on one record only. New batches take matching unused photos from here.'),
    h('div', { class: 'cols wide-right' }, form, h('div', {}, h('div', { class: 'filters' },
      select('kind', [['', 'All kinds'], ['request', 'Requests'], ['portfolio', 'Portfolios'], ['profile', 'Profiles']], f.kind, { 'aria-label': 'Kind', onchange: (e) => go('kind', e.target.value) }), select('trade', tradeOptions(meta, 'All trades'), f.trade, { 'aria-label': 'Trade', onchange: (e) => go('trade', e.target.value) }), select('free', [['', 'Used and unused'], ['1', 'Only unused']], f.free, { 'aria-label': 'Use', onchange: (e) => go('free', e.target.value) })),
      data.images.length ? h('div', { class: 'photos' }, data.images.map((p) => h('figure', {}, h('img', { src: `/media/${p.id}`, alt: `${name[p.kind]} photo${p.trade ? `, ${label(p.trade)}` : ''}`, loading: 'lazy' }), h('figcaption', {}, h('b', {}, [name[p.kind], label(p.trade)].filter(Boolean).join(' · ')), h('small', {}, `${p.license} · ${p.source}`), h('small', {}, p.itemId ? `Used on record ${p.itemId}` : 'Not used yet'),
        h('span', { class: 'actions' }, p.itemId && button('Take off', async () => { await api('PATCH', `/api/images/${p.id}`, { itemId: null }); toast('The photo is free again. Its record is back in "To review".'); await reload(); }, 'small'), button('Delete', async () => { if (await confirmBox('Delete this photo?', 'It is removed from the library and from the record that uses it.', 'Delete')) { await api('DELETE', `/api/images/${p.id}`); await reload(); } }, 'small quiet'))))))
        : empty('No photos here. Without photos, requests are generated as text only.'),
      pages > 1 && h('div', { class: 'pager' }, button('Previous', () => go('page', String(data.page - 1)), 'small', { disabled: data.page <= 1 }), h('span', {}, `Page ${data.page} of ${pages}`), button('Next', () => go('page', String(data.page + 1)), 'small', { disabled: data.page >= pages })))));
}

export async function research({ meta, reload }) {
  const list = await api('GET', '/api/research');
  const label = (k) => meta.trades.find((t) => t.key === k)?.label ?? 'All trades';
  const form = h('form', { class: 'panel', onsubmit: act(async () => { await api('POST', '/api/research', formData(form)); await reload(); toast('Note added.'); }) }, h('h2', {}, 'Add a note'),
    field('What you noticed', h('textarea', { name: 'note', rows: 4, required: true, maxLength: 600, placeholder: 'People often write the floor and whether there is a lift.' })), field('Trade', select('trade', tradeOptions(meta, 'All trades'), '')), field('Where', input('source', '', { maxLength: 300, placeholder: 'MerrJep, plumbing, December' })),
    h('p', { class: 'hint' }, 'Write observations in your own words. Phone numbers, emails and links are refused in the note.'), h('div', { class: 'submit' }, h('button', { class: 'btn primary' }, 'Add note')));
  return h('div', {}, pageHead('Research', 'What people really ask for and how they write. These notes go into every prompt for Claude as background.'),
    h('div', { class: 'cols' }, h('section', { class: 'panel' }, h('h2', {}, plural(list.length, 'note')), list.length ? h('ul', { class: 'research' }, list.map((r) => h('li', {}, h('p', {}, r.note), h('small', {}, `${label(r.trade)}${r.source ? ` · ${r.source}` : ''}`), button('Delete', async () => { await api('DELETE', `/api/research/${r.id}`); await reload(); }, 'small quiet')))) : h('p', { class: 'hint' }, 'No notes yet.')), form));
}

export async function queue({ reload }) {
  const [q, batches] = await Promise.all([api('GET', '/api/queue'), api('GET', '/api/batches')]);
  const types = [['client', 'Clients'], ['master', 'Masters'], ['request', 'Requests'], ['offer', 'Offers']];
  const queued = types.reduce((n, [t]) => n + q.counts[t].queued, 0);
  const approved = types.reduce((n, [t]) => n + q.counts[t].approved, 0);
  const host = new URL(q.publish.target).host;
  const progress = h('div', { 'aria-live': 'polite' });
  const show = ({ job }) => {
    if (!job) return;
    const meter = h('progress', { max: job.total, value: job.done, 'aria-label': 'Records sent' });
    progress.replaceChildren(h('div', { class: `panel ${job.running || job.error ? '' : 'done'}` }, h('h2', {}, job.running ? `Sending to ${new URL(job.target).host}` : job.error ? 'Sending stopped' : 'Everything was sent'), meter, h('p', {}, `${job.done.toLocaleString('en')} of ${plural(job.total, 'record')} sent.`),
      job.left > 0 && h('p', {}, `${plural(job.left, 'record')} stayed in the queue, because their people or requests were sent in another batch.`),
      job.error && h('p', { class: 'bad' }, job.error), job.problems.length > 0 && h('ul', { class: 'notes' }, job.problems.map((p) => h('li', {}, p.itemId ? h('a', { href: `#/review?type=${p.type}&q=${encodeURIComponent(p.name)}` }, p.name) : p.name, `: ${p.message}`))),
      job.error && h('p', { class: 'hint' }, 'What was sent stays sent. The rest is still in the queue, so you can correct it and send again.')));
  };
  const follow = async () => {
    for (;;) {
      const s = await api('GET', '/api/publish');
      if (!s.job?.running) return reload();
      show(s);
      await new Promise((r) => setTimeout(r, 400));
      if (!progress.isConnected) return;
    }
  };
  show(q.publish);
  const send = button(`Send ${plural(queued, 'record')}`, async () => {
    if (!(await confirmBox(`Send ${plural(queued, 'record')} to ${host}?`, 'Check that this copy of Kryje uses its own test database, not the real one. An address on this computer can still be connected to the real database.', 'Send', false))) return;
    show(await api('POST', '/api/publish', {}));
    await follow();
  }, 'primary', { disabled: !queued || q.publish.job?.running });
  if (q.publish.job?.running) setTimeout(() => follow().catch((err) => toast(err.message, true)), 400);
  const removeSent = (p, forget) => async () => {
    if (!(await confirmBox(forget ? `Forget "${p.name}"?` : `Delete "${p.name}" from ${new URL(p.target).host}?`, forget ? 'Use this only when that copy of Kryje no longer exists. Nothing is deleted there.' : `This deletes the whole batch there, with ${plural(p.records, 'record')} and their photos. The records stay in Studio as approved.`, forget ? 'Forget' : 'Delete'))) return;
    await api('POST', `/api/publications/${p.id}/delete`, { forget });
    await reload();
    toast(forget ? 'Forgotten.' : 'Kryje is deleting the batch. A large one can take a moment.');
  };
  const pick = select('batch', [['', 'All batches'], ...batches.map((b) => [String(b.id), b.name])], '', { 'aria-label': 'Batch' });
  const out = h('pre', { class: 'code', tabIndex: 0, hidden: true });
  return h('div', {}, pageHead('Queue', 'Approved records wait here in the right order: people first, then requests, then offers.'),
    q.publish.locked ? h('div', { class: 'panel lock' }, h('h2', {}, 'Publishing is locked'), h('ul', {}, q.publish.reasons.map((r) => h('li', {}, r))), h('p', {}, 'You can still fill the queue, check what would be sent, and download it.'))
      : h('div', { class: 'panel' }, h('h2', {}, `Send to ${host}`), h('p', {}, 'Creates one Kryje batch for each Studio batch. Photos are uploaded first. Emails, user names and skills are not sent, because the API has no place for them.'), h('div', { class: 'submit' }, send)),
    progress,
    h('div', { class: 'cols' }, h('section', { class: 'panel' }, h('h2', {}, plural(queued, 'record') + ' in the queue'),
      h('table', { class: 'numbers' }, h('thead', {}, h('tr', {}, ['', 'In queue', 'Approved, not queued'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, types.map(([t, l]) => h('tr', {}, h('th', { scope: 'row' }, l), h('td', {}, q.counts[t].queued.toLocaleString('en')), h('td', {}, q.counts[t].approved.toLocaleString('en')))))),
      h('div', { class: 'submit' }, pick, button('Add approved records', async () => { const r = await api('POST', '/api/queue', { batch: pick.value }); await reload(); toast(`${plural(r.queued, 'record')} added.${r.left ? ` ${plural(r.left, 'approved record')} stayed behind, because their client, master or request is not approved.` : ''}`); }, 'primary', { disabled: !approved }), queued > 0 && button('Empty the queue', async () => { const r = await api('POST', '/api/queue/clear', {}); await reload(); toast(`${plural(r.removed, 'record')} moved back to Approved.`); }, 'quiet'))),
      h('section', { class: 'panel' }, h('h2', {}, 'What would be sent'), queued ? [h('div', { class: 'submit' }, button('Show a sample', async () => { out.textContent = JSON.stringify(await api('GET', '/api/queue/preview'), null, 2); out.hidden = false; }), button('Download everything (JSON)', async () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(await api('GET', '/api/queue/document'), null, 2)], { type: 'application/json' }));
        h('a', { href: url, download: 'kryje-studio-queue.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      })), out] : h('p', { class: 'hint' }, 'The queue is empty.'))),
    q.sent.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Sent batches'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Batch', 'Where', 'Sent', 'Records', ''].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, q.sent.map((p) => h('tr', {}, h('td', {}, p.name), h('td', {}, new URL(p.target).host), h('td', {}, dateTime(p.createdAt)), h('td', {}, p.records.toLocaleString('en')), h('td', {}, h('span', { class: 'actions' }, button('Delete from Kryje', removeSent(p, false), 'small danger', { disabled: q.publish.locked }), button('Forget', removeSent(p, true), 'small quiet'))))))))));
}

const AUTH = { public: 'Public', login: 'Requires authorization', admin: 'Requires authorization: admin', 'role:MASTER': 'Requires authorization: master', 'role:USER': 'Requires authorization: client', unknown: 'Authorization not known' };
const authLabel = (a) => AUTH[a] ?? 'Requires authorization';

function schemaView(s, depth = 0) {
  if (!s) return h('span', { class: 'hint' }, 'No content described.');
  const type = (x) => (x.enum ? `${x.name ?? 'one of'} (${x.enum.length} values)` : x.type === 'array' ? `list of ${x.items?.name ?? x.items?.type ?? 'values'}` : (x.name && !x.properties ? x.name : (x.format ?? x.type ?? x.name ?? 'value')));
  const inner = s.type === 'array' ? s.items : s;
  if (!inner?.properties) return h('code', {}, type(s));
  return h('ul', { class: 'schema' }, s.type === 'array' && h('li', {}, h('small', {}, 'A list of:')), Object.entries(inner.properties).map(([k, v]) => {
    const child = v.type === 'array' ? v.items : v;
    const head = [h('code', {}, k), ' ', h('small', {}, `${type(v)}${inner.required?.includes(k) ? ', required' : ''}${v.maxLength ? `, at most ${v.maxLength}` : ''}`)];
    const more = depth < 2 && (child?.properties || child?.enum);
    return h('li', {}, more ? h('details', {}, h('summary', {}, head), child.enum ? h('p', { class: 'hint' }, child.enum.join(', ')) : schemaView(child, depth + 1)) : head);
  }));
}

export async function explorer({ query }) {
  const [{ endpoints, capabilities }, cfg] = await Promise.all([api('GET', '/api/explorer'), api('GET', '/api/settings')]);
  if (!endpoints.length) return h('div', {}, pageHead('API explorer'), empty('Studio has no description of the Kryje API yet. Load kryje-api.json, or read it from a local Kryje API.', h('a', { class: 'btn primary', href: '#/settings' }, 'Open Settings')));
  const tags = [...new Set(endpoints.map((e) => e.tag))].sort();
  const f = { q: query.q ?? '', tag: '', auth: '' };
  const list = h('div', { class: 'rows' });
  const count = h('p', { class: 'hint' });
  const detail = h('section', { class: 'detail', 'aria-label': 'Endpoint' });
  const live = cfg.environment === 'production';

  const open = async (e) => {
    const d = await api('GET', `/api/explorer/endpoint?${new URLSearchParams({ method: e.method, path: e.path })}`);
    for (const r of list.children) r.classList?.toggle('on', r.dataset.key === `${e.method} ${e.path}`);
    const answer = h('div', { 'aria-live': 'polite' });
    const blocked = e.method !== 'GET' && live;
    const upload = d.body?.type === 'multipart/form-data';
    const form = h('form', { onsubmit: act(async () => {
      const values = formData(form);
      let body;
      if (values.__body?.trim()) try { body = JSON.parse(values.__body); } catch { throw new Error('The body is not valid JSON.'); }
      if (e.method === 'DELETE' && !(await confirmBox('Send a DELETE request?', `${e.path} on ${cfg.baseUrl}`, 'Send'))) return;
      const r = await api('POST', '/api/explorer/call', { method: e.method, path: e.path, params: values, body });
      answer.replaceChildren(h('p', { class: r.status < 300 ? 'ok' : 'bad' }, h('b', {}, `Answer ${r.status}`), ` in ${r.ms} ms, ${r.bytes.toLocaleString('en')} bytes${r.cut ? ', cut to the first 1 MB' : ''}${r.status === 401 ? '. Paste a token in Settings.' : r.status === 403 ? '. This token does not have permission.' : ''}`), h('pre', { class: 'code', tabIndex: 0 }, r.body || '(empty)'));
    }) }, d.parameters.map((p) => field(`${p.name}${p.required || p.in === 'path' ? '' : ' (optional)'}`, p.schema?.enum ? select(p.name, [['', '–'], ...p.schema.enum.map((v) => [String(v), String(v)])], '') : input(p.name, '', { required: p.in === 'path' }), `${p.in}, ${p.schema?.format ?? p.schema?.type ?? 'text'}`)),
      e.method !== 'GET' && d.body && !upload && field('Body (JSON)', h('textarea', { name: '__body', rows: 6 }, '{}')),
      h('div', { class: 'submit' }, h('button', { class: 'btn primary', disabled: blocked || upload }, `Send to ${new URL(cfg.baseUrl).host}`)), blocked && h('p', { class: 'hint' }, 'Studio only reads from the live site. Set a development API in Settings to try this.'), upload && h('p', { class: 'hint' }, 'File uploads cannot be tried here.'));
    detail.replaceChildren(h('div', { class: 'body' }, h('h2', { class: 'path' }, h('span', { class: `verb ${e.method}` }, e.method), d.path), h('p', {}, h('span', { class: `pill ${d.auth === 'public' ? 'approved' : 'draft'}` }, authLabel(d.auth))), d.summary && h('p', { class: 'text', lang: 'sq' }, d.summary), d.description && h('p', { class: 'hint', lang: 'sq' }, d.description),
      d.body && [h('h3', {}, 'Request body'), h('p', { class: 'hint' }, d.body.type), schemaView(d.body.schema)], h('h3', {}, 'Answers'), d.responses.map((r) => h('details', { open: r.status.startsWith('2') }, h('summary', {}, `${r.status} ${r.description ?? ''}`), schemaView(r.schema))), h('h3', {}, 'Try it'), form, answer));
    detail.scrollTop = 0;
  };
  const paint = () => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = endpoints.filter((e) => (!f.tag || e.tag === f.tag) && (!f.auth || (f.auth === 'public') === (e.auth === 'public')) && words.every((w) => `${e.method} ${e.path} ${e.summary}`.toLowerCase().includes(w)));
    count.textContent = `${hits.length} of ${endpoints.length} endpoints`;
    list.replaceChildren(...hits.map((e) => h('div', { class: 'row', 'data-key': `${e.method} ${e.path}` }, h('button', { type: 'button', class: 'pick', onclick: act(() => open(e)) }, h('span', { class: `verb ${e.method}` }, e.method), h('span', { class: 'txt' }, h('code', {}, e.path), h('small', {}, authLabel(e.auth)))))));
  };
  paint();
  const groups = [...new Set(capabilities.map((c) => c.group))];
  detail.append(h('div', { class: 'body' }, h('h2', {}, 'What Studio needs from the API'), groups.map((g) => [h('h3', {}, g), h('ul', { class: 'needs' }, capabilities.filter((c) => c.group === g).map((c) => h('li', {}, h('span', { class: `pill ${!c.found ? 'rejected' : c.auth === 'public' ? 'approved' : 'draft'}` }, !c.found ? 'Not discovered' : c.auth === 'public' ? 'Public' : 'Requires authorization'), h('div', {}, h('b', {}, c.name), c.endpoint && c.found && h('button', { type: 'button', class: 'link', onclick: act(() => { const [method, path] = c.endpoint.split(' '); return open({ method, path }); }) }, h('code', {}, c.endpoint)), c.note && h('small', {}, c.note)))))])));
  return h('div', { class: 'review' }, pageHead('API explorer', `The Kryje API as its own specification describes it. Requests go to ${cfg.baseUrl}${cfg.hasToken ? ' with your token' : ' without a token'}.`),
    h('div', { class: 'filters' }, h('input', { type: 'search', placeholder: 'Search endpoints', 'aria-label': 'Search endpoints', value: f.q, oninput: (e) => { f.q = e.target.value; paint(); } }), select('tag', [['', 'All areas'], ...tags.map((t) => [t, t])], '', { 'aria-label': 'Area', onchange: (e) => { f.tag = e.target.value; paint(); } }), select('auth', [['', 'Any access'], ['public', 'Public'], ['private', 'Requires authorization']], '', { 'aria-label': 'Access', onchange: (e) => { f.auth = e.target.value; paint(); } })),
    h('div', { class: 'split open-both' }, h('div', { class: 'listside' }, count, list), detail));
}

export async function settings({ reload }) {
  const s = await api('GET', '/api/settings');
  const status = h('div', { 'aria-live': 'polite' });
  const base = input('baseUrl', s.baseUrl, { type: 'url', required: true });
  return h('div', {}, pageHead('Settings', 'The connection to the Kryje API.'), h('div', { class: 'cols' },
    h('div', {}, h('form', { class: 'panel', onsubmit: act(async () => { await api('PUT', '/api/settings', { baseUrl: base.value }); await reload(); toast('Address saved.'); }) }, h('h2', {}, 'API address'), field('Base URL', base, 'The live site is https://kryje.com. A local API is usually http://localhost:5091'),
      h('p', { class: 'hint' }, s.environment === 'production' ? 'This address counts as the live site, so Studio only reads from it.' : 'This address counts as development, so the explorer can also send changes.'),
      h('div', { class: 'submit' }, h('button', { class: 'btn primary' }, 'Save'), button('Check the connection', async () => { const r = await api('POST', '/api/settings/check', {}); status.replaceChildren(h('p', { class: r.api ? 'ok' : 'bad' }, r.api ? `The API answers. Site name: ${r.site}.` : `The API answered ${r.status}.`), r.token !== null && h('p', { class: r.token ? 'ok' : 'bad' }, r.token ? `The token works. Roles: ${r.roles.join(', ')}.` : 'The token was not accepted. It may have expired.')); })), status),
      h('section', { class: 'panel' }, h('h2', {}, 'Data from the API'), h('p', {}, s.categoriesAt ? `Categories updated ${dateTime(s.categoriesAt)}.` : 'Studio uses the categories of kryje.com from 22 December 2026.'), h('div', { class: 'submit' }, button('Update categories', async () => { const r = await api('POST', '/api/settings/categories', {}); await reload(); toast(`${plural(r.count, 'category', 'categories')} loaded.`); }), button('Read the specification from this API', async () => { const r = await api('POST', '/api/explorer/refresh', {}); await reload(); toast(`${r.paths} paths loaded.`); })),
        h('p', { class: 'hint' }, 'Kryje serves its specification only when the API runs in development.'),
        field(s.paths ? `API description: ${s.paths} paths loaded` : 'API description: none loaded', h('input', { type: 'file', accept: '.json,application/json', onchange: act(async (e) => {
          let doc;
          try { doc = JSON.parse(await e.target.files[0].text()); } catch { throw new Error('This file is not valid JSON.'); }
          const r = await api('POST', '/api/explorer/load', doc);
          await reload();
          toast(`${r.paths} paths loaded. The API explorer is ready.`);
        }) }), 'kryje-api.json or a swagger.json. It stays in the data folder on this computer'))),
    h('div', {}, h('section', { class: 'panel' }, h('h2', {}, 'Access token'), h('p', {}, s.hasToken ? `A token ending in ${s.tokenEnd} is in use.` : 'No token. Public endpoints work without one.'), h('p', { class: 'hint' }, 'The token stays in memory and is forgotten when Studio stops. It is never saved, shown again or logged.'), s.hasToken && button('Forget the token', async () => { await api('DELETE', '/api/settings/token'); await reload(); }, 'quiet')),
      h('form', { class: 'panel', onsubmit: act(async (e) => { const t = formData(e.currentTarget ?? e.target); await api('POST', '/api/settings/token', { token: t.token }); await reload(); toast('Token accepted. Check the connection to see if it works.'); }) }, h('h3', {}, 'Paste a token'), field('Bearer token', input('token', '', { type: 'password', autocomplete: 'off', required: true })), h('div', { class: 'submit' }, h('button', { class: 'btn' }, 'Use this token'))),
      h('form', { class: 'panel', onsubmit: act(async (e) => { const r = await api('POST', '/api/settings/sign-in', formData(e.currentTarget ?? e.target)); await reload(); toast(`Signed in. Roles: ${r.roles.join(', ')}.`); }) }, h('h3', {}, 'Or sign in with a Kryje account'), field('Email, user name or phone', input('identifier', '', { required: true, autocomplete: 'username' })), field('Password', input('password', '', { type: 'password', required: true, autocomplete: 'current-password' }), 'Sent once to the address on the left, and not kept'), h('div', { class: 'submit' }, h('button', { class: 'btn' }, 'Sign in'))))));
}
