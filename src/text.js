// Randomness and the small template language used by src/content/trades.js.

/** Repeatable random numbers (mulberry32): the same seed gives the same batch. */
export function createRandom(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = (list) => list[Math.floor(next() * list.length)];
  return {
    next, int, pick,
    chance: (p) => next() < p,
    shuffle(list) {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    weighted(list, weightOf) {
      const total = list.reduce((sum, x) => sum + weightOf(x), 0);
      let left = next() * total;
      for (const x of list) if ((left -= weightOf(x)) < 0) return x;
      return list[list.length - 1];
    },
  };
}

/** Expands {a|b}, {name:1-9} and {name}. `vars` is filled with the numbers that were drawn. */
export function expand(template, rnd, vars = {}) {
  let pos = 0;
  const parse = (inside) => {
    const options = [''];
    while (pos < template.length) {
      const ch = template[pos++];
      if (ch === '{') options[options.length - 1] += parse(true);
      else if (inside && ch === '}') return choose(options);
      else if (inside && ch === '|') options.push('');
      else options[options.length - 1] += ch;
    }
    return options.join('|');
  };
  const choose = (options) => {
    if (options.length > 1) return rnd.pick(options);
    const range = /^(\w+):(\d+)-(\d+)$/.exec(options[0]);
    if (range) return String((vars[range[1]] ??= rnd.int(+range[2], +range[3])));
    return options[0] in vars ? String(vars[options[0]]) : options[0];
  };
  return parse(false).replace(/ {2,}/g, ' ').replace(/ ([.,])/g, '$1').trim();
}

export const plain = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FORBIDDEN = [
  [/[\w.+-]+@[\w-]+\.\w+/, 'an email address'],
  [/https?:\/\/|www\.|\b[\w-]+\.(com|net|org|al|xk|me)\b/i, 'a web address'],
  [/(?:\+|00)?\d(?:[\s\-/.()]?\d){7,}/, 'a phone number'],
  [/\b(demo|test|fake)\b/i, 'the word demo, test or fake'],
];

/** Why a public text can't be used, or null. */
export function textProblem(text, min, max, what) {
  if (typeof text !== 'string' || text.trim().length < min) return `${what} needs at least ${min} characters.`;
  if (text.length > max) return `${what} can have at most ${max} characters.`;
  const hit = FORBIDDEN.find(([re]) => re.test(text));
  return hit ? `${what} contains ${hit[1]}.` : null;
}
