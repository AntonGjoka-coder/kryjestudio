import { api, h, toast } from './ui.js';
import { batches, generatePage, overview } from './pages-make.js';
import { review } from './pages-review.js';
import { explorer, feed, photos, queue, research, settings } from './pages-tools.js';

const PAGES = [
  ['overview', 'Overview', overview], ['generate', 'Generate', generatePage], ['review', 'Review', review], ['batches', 'Batches', batches],
  ['feed', 'Claude texts', feed], ['photos', 'Photos', photos], ['research', 'Research', research],
  ['queue', 'Queue', queue], ['explorer', 'API explorer', explorer], ['settings', 'Settings', settings],
];
const main = document.getElementById('main');
const nav = document.getElementById('nav');
nav.append(...PAGES.map(([key, label]) => h('a', { href: `#/${key}`, id: `nav-${key}` }, label)));

export const state = { meta: null };
let run = 0;

export async function refreshShell() {
  const [stats, settings] = await Promise.all([api('GET', '/api/stats'), api('GET', '/api/settings')]);
  const waiting = Object.values(stats.counts).reduce((n, c) => n + c.draft, 0);
  document.getElementById('nav-review').replaceChildren('Review', waiting ? h('span', { class: 'count' }, waiting > 999 ? '999+' : String(waiting)) : '');
  const env = document.getElementById('env');
  env.className = `env ${settings.environment}`;
  env.textContent = `${new URL(settings.baseUrl).host} · ${settings.environment === 'production' ? 'live site, read only' : 'development'}`;
}

async function route() {
  const mine = ++run;
  const [path, query] = location.hash.slice(2).split('?');
  const page = PAGES.find(([key]) => key === path) ?? PAGES[0];
  for (const a of nav.children) a.id === `nav-${page[0]}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.title = `${page[1]} · Kryje Studio`;
  try {
    state.meta ??= await api('GET', '/api/meta');
    const content = await page[2]({ meta: state.meta, query: Object.fromEntries(new URLSearchParams(query)), reload: route, shell: refreshShell });
    if (mine !== run) return;
    main.replaceChildren(content);
    await refreshShell();
  } catch (err) {
    if (mine !== run) return;
    main.replaceChildren(h('div', { class: 'empty' }, h('p', {}, err.message), h('button', { class: 'btn', onclick: route }, 'Try again')));
    toast(err.message, true);
  }
}
addEventListener('hashchange', () => { scrollTo(0, 0); route(); });
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
route();
