// Small helpers shared by the pages. Text is always set as text, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list' && k !== 'form' && k !== 'type') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export async function api(method, path, body, raw = false) {
  let res;
  try {
    res = await fetch(path, { method, headers: { 'x-studio': '1', ...(body && !raw ? { 'content-type': 'application/json' } : {}) }, body: raw ? body : body && JSON.stringify(body) });
  } catch {
    throw new Error('Studio is not answering. Is it still running in the terminal?');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

let timer;
export function toast(message, bad = false) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.className = bad ? 'show bad' : 'show';
  clearTimeout(timer);
  timer = setTimeout(() => (box.className = ''), bad ? 9000 : 4000);
}

/** Runs an action from a button: disables it meanwhile and shows errors. */
export const act = (fn) => async (event) => {
  event?.preventDefault?.();
  const target = event?.submitter ?? (event?.currentTarget?.tagName === 'FORM' ? event.currentTarget.querySelector('button:not([type=button])') : event?.currentTarget);
  if (target?.disabled) return;
  if (target && 'disabled' in target) target.disabled = true;
  target?.setAttribute?.('aria-busy', 'true');
  try {
    await fn(event);
  } catch (err) {
    toast(err.message, true);
  } finally {
    if (target && 'disabled' in target) target.disabled = false;
    target?.removeAttribute?.('aria-busy');
  }
};

export const button = (label, fn, cls = '', props = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick: act(fn), ...props }, label);
export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));
export const input = (name, value = '', props = {}) => h('input', { name, value: value ?? '', ...props, ...(props.type ? { type: props.type } : {}) });
export const select = (name, options, value, props = {}) => {
  const el = h('select', { name, ...props }, options.map(([v, label]) => h('option', { value: v }, label)));
  el.value = value ?? '';
  return el;
};
export const formData = (form) => Object.fromEntries(new FormData(form));
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const euro = (n) => `${n.toLocaleString('en')} €`;
export const pill = (status) => h('span', { class: `pill ${status}` }, { draft: 'To review', approved: 'Approved', rejected: 'Rejected', queued: 'In queue', published: 'Sent' }[status]);
export const pageHead = (title, sub, ...actions) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), sub && h('p', {}, sub)), actions.length > 0 && h('div', { class: 'actions' }, actions));
export const empty = (text, ...actions) => h('div', { class: 'empty' }, h('p', {}, text), actions);

export function confirmBox(title, text, label, bad = true) {
  return new Promise((resolve) => {
    let ok = false;
    const box = h('dialog', { class: 'confirm', onclose: () => { box.remove(); resolve(ok); } },
      h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'actions' }, button('Cancel', () => box.close(), 'quiet'), button(label, () => { ok = true; box.close(); }, bad ? 'danger' : 'primary')));
    document.body.append(box);
    box.showModal();
  });
}
export const initials = (name) => name.split(' ').map((w) => w[0]).join('').slice(0, 2);
export const avatar = (item) => {
  const photo = item.data.fullName && item.images[0];
  return photo ? h('img', { class: 'avatar', src: `/media/${photo}`, alt: '' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(item.data.fullName ?? '?'));
};
