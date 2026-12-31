// Reglas de una partida: qué nota toca, si acertaste, vidas y racha. Sin DOM ni audio.
import { pcOf, octOf } from './music.js';
import { poolOf } from './levels.js';

const shuffle = (a, rnd) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
export function weighted(items, weight, rnd) {
  const w = items.map(weight), sum = w.reduce((a, b) => a + b, 0);
  let x = rnd() * sum;
  for (let i = 0; i < items.length; i++) { x -= w[i]; if (x <= 0) return items[i]; }
  return items.at(-1);
}
/** Ninguna respuesta puede salir tres veces seguidas; dos sí, para que no se pueda descartar. */
const tooMany = (seq, key) => seq.length >= 2 && seq.at(-1) === key && seq.at(-2) === key;

/** Mazo de un nivel: todas las respuestas posibles al menos una vez (si caben) y el resto según lo que más fallas. */
export function buildDeck({ pcs, octs, ask, q }, { weight = () => 1, rnd = Math.random } = {}) {
  const pool = poolOf({ pcs, octs });
  const keys = ask === 'octava' ? pool : pcs;
  const w = (k) => weight(ask === 'octava' ? pcOf(k) : k);
  let bag = [];
  if (keys.length <= q) bag = [...keys];
  else { let rest = [...keys]; while (bag.length < q) { const k = weighted(rest, w, rnd); bag.push(k); rest = rest.filter((x) => x !== k); } }
  while (bag.length < q) bag.push(weighted(keys, w, rnd));

  // Con pocas teclas el azar puede cargarse a una sola: se limita a la mitad más uno.
  const cap = Math.ceil(q / 2) + 1;
  if (keys.length > 1) for (const k of keys) while (bag.filter((x) => x === k).length > cap) bag[bag.lastIndexOf(k)] = keys.find((x) => x !== k);

  let order = shuffle(bag, rnd);
  for (let t = 0; t < 60 && keys.length > 1; t++) {
    const bad = order.findIndex((k, i) => i > 1 && k === order[i - 1] && k === order[i - 2]);
    if (bad < 0) break;
    const j = Math.floor(rnd() * order.length); [order[bad], order[j]] = [order[j], order[bad]];
  }
  if (ask === 'octava') return order;

  // Solo se pide el nombre: la octava se reparte parejo.
  let octBag = [];
  return order.map((pc) => { if (!octBag.length) octBag = shuffle(octs, rnd); return (octBag.pop() + 1) * 12 + pc; });
}

export class Round {
  constructor(spec, { weight = () => 1, rnd = Math.random } = {}) {
    this.spec = spec; this.weight = weight; this.rnd = rnd;
    this.endless = !!spec.stages;
    this.lives = this.endless ? 3 : Infinity;
    this.log = []; this.ok = 0; this.current = null; this.stage = 0; this.seq = [];
    if (!this.endless) this.deck = buildDeck(spec, { weight, rnd });
  }
  get total() { return this.endless ? Infinity : this.spec.q; }
  get count() { return this.log.length; }
  get over() { return this.lives <= 0 || this.log.length >= this.total; }
  get set() { return this.endless ? this.spec.stages[this.stage] : this.spec; }
  get pool() { return poolOf(this.set); }

  /** Siguiente nota. `added` trae las notas que se acaban de sumar en el modo sin fin. */
  next() {
    if (!this.endless) { this.current = this.deck[this.log.length]; return { m: this.current, added: [] }; }
    const before = this.pool;
    this.stage = Math.min(this.spec.stages.length - 1, Math.floor(this.ok / this.spec.every));
    const pool = this.pool, added = pool.filter((m) => !before.includes(m));
    let pick;
    if (added.length && this.log.length) pick = added[Math.floor(this.rnd() * added.length)]; // la nueva se presenta de inmediato
    else {
      const free = pool.filter((m) => !tooMany(this.seq, m));
      pick = weighted(free, (m) => this.weight(pcOf(m)) * (m === this.seq.at(-1) ? 0.5 : 1), this.rnd);
    }
    this.seq.push(pick); this.current = pick;
    return { m: pick, added };
  }
  answer(m, ms = 0) {
    const q = this.current;
    const noteOk = pcOf(m) === pcOf(q);
    const octOk = octOf(m) === octOf(q);
    const ok = this.spec.ask === 'octava' ? noteOk && octOk : noteOk;
    this.log.push({ m: q, a: m, ok, noteOk, octOk, ms });
    if (ok) this.ok++; else this.lives--;
    return { ok, noteOk, octOk, over: this.over };
  }
}
