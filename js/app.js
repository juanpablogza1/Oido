import { NAMES, ALL, DO, isBlack, midi, pcOf, octOf, nameOf, colorOf, colorOfMidi } from './music.js';
import { CHAPTERS, LEVELS, ENDLESS, levelById, endlessById, poolOf, goals } from './levels.js';
import { Round } from './engine.js';
import { Store } from './store.js';
import { Piano } from './audio.js';
import { Plate, paintFigure } from './sand.js';
import { Keyboard } from './keyboard.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const box = (() => { try { return window.localStorage; } catch { return null; } })();
const store = new Store(box);
const piano = new Piano();
const set = () => store.d.set;
const nm = (m) => nameOf(m, set().names);
const pcn = (pc) => NAMES[set().names][pc];
const tx = (s) => s.replace(/\{(\d+)\}/g, (_, pc) => pcn(+pc));
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a.at(-1)}`);
const day = (t) => new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
const wide = (o) => ({ 2: 150, 3: 136, 4: 118, 5: 96, 6: 74 })[o]; // la octava cambia el ancho de la letra
const phone = matchMedia('(pointer: coarse)').matches;
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let tab = 'niveles', game = null, free = null, installEvent = null, refreshLater = false;

/* ---------- piezas ---------- */

/** Color de una tecla colgante: una octava = plano; varias = degradado, o franjas si la octava cuenta. */
function tint(pc, octs, split) {
  if (octs.length === 1) return colorOf(pc, octs[0]).bg;
  const c = [...octs].reverse().map((o) => colorOf(pc, o).bg), n = c.length;
  return `linear-gradient(${split ? c.map((x, i) => `${x} ${(i * 100) / n}% ${((i + 1) * 100) / n}%`).join(',') : c.join(',')})`;
}
const hang = ({ pcs, octs, ask }) => `<span class="hang${pcs.length > 7 ? ' dense' : ''}">${pcs.map((pc) => `<i class="${isBlack(pc) ? 's' : ''}" style="--bar:${tint(pc, octs, ask === 'octava')}"></i>`).join('')}</span>`;
const giant = ({ pcs, octs, ask }) => `<div class="hang giant n${pcs.length}" data-octs="${octs}">${pcs.map((pc) =>
  `<button data-pc="${pc}" class="${isBlack(pc) ? 's' : ''}" aria-label="Oír ${pcn(pc)}" style="--bar:${tint(pc, octs, ask === 'octava')};--on:${colorOf(pc, octs[0]).on}"><b>${pcn(pc)}</b></button>`).join('')}</div>`;
const stars = (n) => `<span class="stars" aria-label="${many(n, 'estrella', 'estrellas')}">${[1, 2, 3].map((i) => icon('star', i <= n ? '' : 'no')).join('')}</span>`;
const chip = (m, oct) => { const c = colorOfMidi(m); return `<button class="chip" data-play="${m}" style="--c:${c.bg};--on:${c.on}" aria-label="Oír ${nm(m)}">${icon('play')}${nm(m)}${oct ? ` ${octOf(m)}` : ''}</button>`; };

function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }
function buzz(kind) {
  if (!set().haptics) return;
  if (navigator.vibrate) { try { navigator.vibrate(kind === 'no' ? [16, 60, 26] : 11); } catch { /* sin gesto */ } return; }
  const t = $('#tick'); t.click(); if (kind === 'no') setTimeout(() => t.click(), 110); // iOS: el interruptor nativo vibra
}
const pop = (el, cls = 'pop') => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

/* ---------- niveles ---------- */

function drawLevels() {
  const next = store.nextLevel, l = levelById(next), c = CHAPTERS[l.chapter], el = $('#s-niveles'), top = el.scrollTop;
  el.innerHTML = `
    <header class="cover">${giant(l)}
      <button class="round" data-do="ajustes" aria-label="Ajustes">${icon('gear')}</button>
      <div class="cover-foot"><div><h1>Nivel ${l.id}</h1><p>${tx(`${l.name}. ${c.about}`)}</p></div>
        <button class="go" data-do="jugar" data-id="${l.id}" aria-label="Jugar nivel ${l.id}">${icon('play')}</button></div>
    </header>
    ${!installed() && phone && !store.d.seen.install ? `<button class="strip-row" data-do="instalar">${icon('phone')}<span>Instálala antes de jugar: ahí se guarda tu récord</span>${icon('chev', 'chev')}</button>` : ''}
    ${CHAPTERS.map((ch) => `<section class="ch"><div class="ch-h">${icon(ch.icon)}<h2>${ch.name}</h2><span class="count">${icon('star')}${ch.levels.reduce((s, x) => s + store.stars(x.id), 0)}/18</span></div>
      <p>${tx(ch.about)}</p><div class="grid">${ch.levels.map((x) => tile(x, next)).join('')}</div></section>`).join('')}`;
  el.scrollTop = top;
}
function tile(l, next) {
  const open = store.unlocked(l.id), n = store.stars(l.id), now = open && l.id === next;
  return `<button class="lv${now ? ' now' : ''}${open ? '' : ' shut'}" data-do="nivel" data-id="${l.id}" aria-label="Nivel ${l.id}, ${tx(l.name)}${open ? '' : ', cerrado'}">
    ${hang(l)}<span class="lv-f"><b>${l.id}</b>${!open ? icon('lock') : n ? stars(n) : icon('play')}</span></button>`;
}

function openLevel(id) {
  const l = levelById(id), open = store.unlocked(id), best = store.d.levels[id], [one] = goals(l.q), go = open ? id : store.nextLevel;
  sheet(`${giant(l)}<div class="card-b">
    <div class="card-t"><div><h1>Nivel ${l.id}</h1><p>${tx(l.name)}. Toca las teclas de arriba para oírlas.</p></div><button class="round" data-do="cerrar" aria-label="Cerrar">${icon('x')}</button></div>
    <div class="rules">
      ${l.ref === 'no' ? `<div class="rule">${icon('broom')}<span>${tx('Sin botón de {0}; un barrido borra la nota anterior')}</span></div>`
        : `<button class="rule sw-row" role="switch" data-flip="ref" data-level="${id}" aria-checked="${!!set().ref}">${icon('fork')}<span>${tx(l.ref === 'cada' ? 'Oír {0} antes de cada nota' : 'Oír {0} al empezar')}</span><span class="sw"></span></button>`}
      <div class="rule">${l.ask === 'octava' ? `${icon('stairs')}<span>Di la nota y su octava (de la ${l.octs[0]} a la ${l.octs.at(-1)})</span>` : l.octs.length > 1 ? `${icon('jump')}<span>Cambia de octava, pero solo cuenta el nombre</span>` : `${icon('piano')}<span>${many(l.pcs.length, 'nota', 'notas')} en una sola octava</span>`}</div>
      <div class="rule">${icon(open ? 'star' : 'lock')}<span>${open ? `${one} de ${l.q} ${id < LEVELS.length ? 'abre el siguiente nivel' : 'para ganar una estrella'}` : `Se abre al ganar una estrella en el nivel ${id - 1}`}</span></div>
      ${best ? `<div class="rule">${icon('trophy')}<span>Tu mejor: ${best.best} de ${best.q}, el ${day(best.at)}</span>${stars(best.stars)}</div>` : ''}
    </div>
    <button class="big" data-do="jugar" data-id="${go}">${icon('play')}${open ? 'Jugar' : `Jugar nivel ${go}`}</button></div>`);
}

/* ---------- sin fin ---------- */

function drawEndless() {
  $('#s-fin').innerHTML = `<header class="head"><h1>Sin fin</h1><p>Tres vidas. Suenan todas las notas desde el inicio.</p></header>
    ${ENDLESS.map((e) => { const r = store.d.endless[e.id]; return `<button class="run" data-do="fin" data-id="${e.id}" aria-label="Jugar sin fin: ${e.name}">${hang(e)}
      <span class="run-f">${icon(e.icon)}<div><h2>${e.name}</h2><p>${tx(e.about)}</p></div>
      <span class="mark">${r?.best ? `<b>${r.best}</b><span>${icon('trophy')}récord</span>` : icon('play')}</span></span></button>`; }).join('')}`;
}

/* ---------- piano libre ---------- */

function drawPiano() {
  const el = $('#s-piano');
  if (free) { free.kb(); return; }
  el.innerHTML = `<div class="plate"><canvas class="bg"></canvas><canvas class="grains"></canvas>
    <div class="say"><span></span><b></b></div>
    <div class="act"><button class="pill" data-do="grave">${icon('down')}Más grave</button><button class="pill" data-do="agudo">${icon('up')}Más agudo</button></div></div><div class="kb"></div>`;
  const plate = new Plate($('.plate', el), { level: () => piano.level() });
  free = {
    plate, base: 3,
    kb() {
      this.board = new Keyboard($('.kb', el), { octs: [this.base, this.base + 1, this.base + 2], names: set().names, labels: true, slide: true, onPress: (m, k) => {
        piano.play(m); buzz('ok');
        plate.reveal(m, { ...this.board.center(m, plate.root), kick: 0.9 });
        say(el, nm(m), `${icon('note')}Octava ${octOf(m)}${m === DO ? `, ${nm(DO)} central` : ''}`, m);
        pop(k, 'good'); clearTimeout(k.t); k.t = setTimeout(() => k.classList.remove('good'), 420);
      } });
      $('[data-do=grave]', el).disabled = this.base <= 2; $('[data-do=agudo]', el).disabled = this.base >= 4;
      $$('.act .pill', el).forEach((p) => { p.style.opacity = p.disabled ? 0.35 : 1; });
    },
    move(d) { this.base = Math.min(4, Math.max(2, this.base + d)); this.kb(); },
  };
  free.kb(); say(el, 'Toca', `${icon('tap')}Cada nota tiene su color y su figura`, null);
}

/** Texto grande de la placa: pregunta y respuesta en el mismo sitio. */
function say(root, big, small, m, color) {
  const s = $('.say', root); s.style.color = color || (m == null ? '#fff' : colorOfMidi(m).on);
  $('span', s).innerHTML = small || ''; const b = $('b', s); b.textContent = big;
  b.style.setProperty('--w', `${m == null ? 118 : wide(octOf(m))}%`); b.style.fontSize = '';
  // «Sol♯» en octava grave es más ancho que la pantalla: se ajusta antes de animar.
  b.style.transition = 'none'; const over = b.scrollWidth / s.clientWidth;
  if (over > 1) b.style.fontSize = `${parseFloat(getComputedStyle(b).fontSize) / over * 0.985}px`;
  void b.offsetWidth; b.style.transition = ''; pop(s, 'in');
}

/* ---------- récord ---------- */

function drawRecord() {
  const d = store.d, el = $('#s-record'), m = ALL.map((pc) => ({ pc, ...store.mastery(pc) }));
  const sure = [...m].sort((a, b) => b.value - a.value || b.n - a.n)[0], hero = sure.n ? sure.pc : 0, c = colorOf(hero);
  const fin = Math.max(0, ...Object.values(d.endless).map((e) => e.best)), mix = store.confusions(3), days = store.lastDays(14), most = Math.max(1, ...days.map((x) => x.n));
  const stat = (i, n, t) => `<div class="stat">${icon(i)}<b>${n}</b><span>${t}</span></div>`;
  el.innerHTML = `
    <header class="trophy" style="--c:${c.bg};--on:${c.on}"><canvas data-fig="${midi(hero, 4)}" data-clarity="1" data-color="${c.on}" data-big></canvas>
      <div><h1>${d.best.run}</h1><p>${icon('flame')}${d.best.run === 1 ? 'nota seguida' : 'notas seguidas'}, tu mejor racha</p>
      <small>${d.best.at ? `Lograda el ${day(d.best.at)}. Racha de ahora: ${d.run}` : 'Juega una partida y aquí queda tu récord'}</small></div></header>
    <div class="stats">
      ${stat('ear', d.n.toLocaleString('es-MX'), 'notas escuchadas')}${stat('target', d.n ? `${Math.round((100 * d.ok) / d.n)}%` : '0%', 'de aciertos')}${stat('timer', d.msn ? `${(d.ms / d.msn / 1000).toFixed(1)} s` : '0 s', 'para contestar')}
      ${stat('infinity', fin, 'récord sin fin')}${stat('star', `${store.totalStars}/90`, 'estrellas')}${stat('calendar', store.dayRun(), 'días seguidos')}</div>
    <section class="sec"><h2>${icon('notes')}Tus notas</h2><p>La figura se ve más nítida mientras mejor reconoces la nota.</p>
      <div class="figs">${m.map((x) => { const k = colorOf(x.pc); return `<button class="fig${x.n ? '' : ' no'}" data-play="${midi(x.pc, 4)}" style="--c:${k.bg};--on:${k.on}" aria-label="${pcn(x.pc)}: ${x.n ? `${Math.round(x.acc * 100)} por ciento` : 'sin jugar'}"><canvas data-fig="${midi(x.pc, 4)}" data-clarity="${x.value.toFixed(2)}" data-color="${x.n ? k.on : ''}"></canvas><b>${pcn(x.pc)}</b><span>${x.n ? `${Math.round(x.acc * 100)}%` : 'nueva'}</span></button>`; }).join('')}</div></section>
    ${mix.length ? `<section class="sec"><h2>${icon('swap')}Las que confundes</h2><p>Tócalas para comparar.</p>${mix.map((x) => `<div class="mix">${chip(midi(x.pcs[0], 4))}${icon('swap')}${chip(midi(x.pcs[1], 4))}<span>${many(x.times, 'vez', 'veces')}</span></div>`).join('')}</section>` : ''}
    <section class="sec"><h2>${icon('chart')}Últimos 14 días</h2><p>Notas contestadas por día.</p>
      <div class="days">${days.map((x, i) => `<button class="day${x.n ? '' : ' zero'}" data-day="${i}" aria-label="${day(x.date)}: ${many(x.n, 'nota', 'notas')}">${x.n && x.n === most ? `<em>${x.n}</em>` : ''}<i style="height:${x.n ? Math.max(5, (x.n / most) * 84) : 0}%"></i></button>`).join('')}</div>
      <div class="axis"><span>${day(days[0].date)}</span><span>hoy</span></div><p class="day-say"></p></section>
    <section class="sec"><h2>${icon('history')}Partidas</h2><p></p>${d.games.length ? d.games.slice(0, 15).map(row).join('') : `<div class="empty">${icon('play')}<span>Aún no hay partidas. Empieza por el nivel 1: son dos notas.</span></div>`}</section>`;
  const tell = (i) => { const x = days[i]; $$('.day', el).forEach((b, k) => b.classList.toggle('sel', k === i)); $('.day-say', el).textContent = `${i === 13 ? 'Hoy' : day(x.date)}: ${x.n ? `${many(x.n, 'nota', 'notas')}, ${Math.round((100 * x.ok) / x.n)}% de aciertos` : 'sin jugar'}`; };
  el.onpointerover = el.onpointerdown = (e) => { const b = e.target.closest('.day'); if (b) tell(+b.dataset.day); };
  requestAnimationFrame(() => $$('canvas[data-fig]', el).forEach((cv) => paintFigure(cv, +cv.dataset.fig, { clarity: +cv.dataset.clarity, color: cv.dataset.color || getComputedStyle(cv.parentElement).color, scale: cv.dataset.big === undefined ? 1 : 0.9, grains: cv.dataset.big === undefined ? 1100 : 7000 })));
}
function row(g) {
  const l = g.k === 'nivel' ? levelById(g.id) : endlessById(g.id); if (!l) return '';
  const when = new Date(g.t), hour = when.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  return `<div class="log">${icon(g.k === 'nivel' ? 'stairs' : 'infinity')}<div>${g.k === 'nivel' ? `Nivel ${g.id}` : 'Sin fin'}<small>${tx(l.name)}, ${day(g.t)}, ${hour}</small></div>${g.k === 'nivel' ? stars(g.stars) : ''}<b>${g.k === 'nivel' ? `${g.ok}/${g.n}` : g.ok}</b></div>`;
}

/* ---------- partida ---------- */

class Game {
  constructor(kind, spec) {
    this.kind = kind; this.spec = spec; this.el = $('#game'); this.alive = true; this.timers = new Set(); this.state = 'load';
    this.round = new Round(spec, { weight: store.weight }); this.byOct = spec.ask === 'octava';
    this.all = poolOf(spec);
    this.el.innerHTML = `<div class="plate"><canvas class="bg"></canvas><canvas class="grains"></canvas>
      <div class="bar"><button class="round" data-g="salir" aria-label="Salir">${icon('x')}</button><div class="mid"></div><div class="fire" aria-label="Racha"></div></div>
      <p class="coach off"></p><div class="say"><span></span><b></b></div><div class="act"></div></div><div class="kb"></div>`;
    this.el.hidden = false;
    this.plate = new Plate($('.plate', this.el), { level: () => piano.level() });
    this.kb = new Keyboard($('.kb', this.el), { octs: this.byOct ? spec.octs : [4], active: this.active(), names: set().names, labels: set().labels, onPress: (m) => this.press(m) });
    this.el.onclick = (e) => { const b = e.target.closest('[data-g]'); if (b) this.act(b.dataset.g); };
    $('.plate', this.el).onpointerdown = (e) => { if (!e.target.closest('button')) this.tapPlate(); };
    this.bar(); this.start();
  }
  active() { return this.byOct ? this.round.pool : this.spec.pcs.map((p) => midi(p, 4)); }
  keyFor(m) { return this.byOct ? m : midi(pcOf(m), 4); }
  label(m) { return this.byOct ? `${nm(m)} ${octOf(m)}` : nm(m); }
  wait(ms) { return new Promise((ok) => { const t = setTimeout(() => { this.timers.delete(t); if (this.alive) ok(); }, ms); this.timers.add(t); }); }

  async start() {
    say(this.el, '…', `${icon('fork')}Afinando`, null);
    await Promise.all([piano.unlock(), piano.ready([...this.all, DO]), this.wait(420)]);
    if (!this.alive) return;
    if (!store.d.seen.play) this.coach(this.spec.ref === 'no' ? 'Suena una nota: toca cuál fue.' : tx(set().ref ? 'Primero suena {0}. Después suena otra nota: toca cuál fue.' : 'Suena una nota: toca cuál fue. Si quieres comparar, usa el botón de {0}.'));
    this.ask(true);
  }
  coach(text) { const p = $('.coach', this.el); p.textContent = text || p.textContent; p.classList.toggle('off', !text); }

  async ask(first = false) {
    this.state = 'pre'; const { m } = this.round.next(); this.m = m;
    this.kb.clear(); piano.damp(0.1); if (!first) { this.plate.clear(); piano.sand(0.4); }
    this.bar(); this.acts('ask'); say(this.el, '¿?', '', null);
    if (this.round.count === 2 && !store.d.seen.play) { store.d.seen.play = 1; store.save(); this.coach(''); }
    const ref = this.spec.ref;
    if (ref === 'no') { if (!first) { piano.wipe(0.85); this.plate.strike(0.9); await this.wait(1080); } }
    else if (set().ref && (ref === 'cada' || first)) { await this.wait(first ? 120 : 360); await this.reference(); await this.wait(150); }
    else await this.wait(first ? 150 : 420);
    this.sound(); this.state = 'ask'; this.t0 = performance.now();
  }
  async reference() {
    const p = $('[data-g=do]', this.el), c = colorOf(0, 4);
    piano.play(DO, { len: 0.6 }); say(this.el, nm(DO), `${icon('fork')}Referencia`, null);
    if (p) { p.style.setProperty('--c', c.bg); p.style.setProperty('--on', c.on); p.classList.add('on'); }
    this.kb.mark(DO, 'ref'); await this.wait(760); this.kb.mark(DO, 'ref', false); p?.classList.remove('on');
  }
  sound() {
    piano.damp(0.05); piano.play(this.m); this.plate.strike(1);
    if (this.state !== 'wrong') say(this.el, '¿?', `${icon('ear')}${this.byOct ? '¿Qué nota y en qué octava?' : '¿Qué nota es?'}`, null);
  }

  press(k) {
    if (this.state === 'ask') this.answer(k);
    else if (this.state === 'wrong') { piano.damp(0.06); piano.play(this.byOct ? k : midi(pcOf(k), octOf(this.m))); }
  }
  async answer(k) {
    const ms = performance.now() - this.t0, m = this.m, a = this.byOct ? k : midi(pcOf(k), octOf(m)), had = store.d.best.run;
    const r = this.round.answer(a, ms), record = store.hit({ m, a, ok: r.ok, noteOk: r.noteOk, ms, ask: this.spec.ask });
    this.record = record && had >= 5; const at = this.kb.center(this.keyFor(m), this.plate.root); piano.damp(0.05); this.coach('');
    const where = this.byOct || this.spec.octs.length > 1 ? `Octava ${octOf(m)}` : '';
    if (r.ok) {
      this.state = 'right'; buzz('ok'); piano.play(m); this.kb.mark(this.keyFor(m), 'good'); this.plate.reveal(m, { ...at, lit: true });
      say(this.el, nm(m), `${icon('check')}${where || 'Correcto'}`, m); this.acts('none'); this.bar(true);
      const turn = this.round.count; await this.wait(1250); if (this.state === 'right' && this.round.count === turn) this.next();
    } else {
      this.state = 'miss'; buzz('no'); this.kb.mark(k, 'bad'); piano.knock(); piano.play(a); this.acts('none'); this.bar(true);
      say(this.el, nm(a), `${icon('x')}Tocaste ${this.label(a)}`, null, '#a9b5c0');
      await this.wait(820); this.state = 'wrong'; this.a = a; piano.damp(0.07); piano.play(m);
      this.kb.mark(this.keyFor(m), 'good'); this.plate.reveal(m, { lit: false });
      say(this.el, nm(m), r.noteOk ? `${icon('stairs')}La nota sí. Era la octava ${octOf(m)}` : `${icon('note')}${where ? `${where}. ` : ''}Era`, m, colorOfMidi(m).glow); this.acts('wrong');
    }
  }
  next() { if (this.state === 'done') return; if (this.round.over) this.finish(); else this.ask(); }
  tapPlate() {
    if (this.state === 'ask') this.sound(); else if (this.state === 'right') this.next();
    else if (this.state === 'wrong') { piano.damp(0.06); piano.play(this.m); }
  }
  async act(x) {
    if (x === 'salir') { if (this.kind === 'fin' && this.round.ok > 0) this.finish(); else this.close(); }
    else if (x === 'otra' && this.state === 'ask') this.sound();
    else if (x === 'do' && this.state === 'ask') { this.state = 'pre'; piano.damp(0.05); await this.reference(); say(this.el, '¿?', '', null); await this.wait(120); this.sound(); this.state = 'ask'; }
    else if (x === 'tuya') { piano.damp(0.06); piano.play(this.a); } else if (x === 'era') { piano.damp(0.06); piano.play(this.m); }
    else if (x === 'seguir' && this.state === 'wrong') this.next();
  }

  acts(mode) {
    const el = $('.act', this.el), key = (g, m) => { const c = colorOfMidi(m); return `<button class="pill" data-g="${g}" style="--c:${c.bg}" aria-label="Oír ${this.label(m)}">${icon('play')}<i></i>${this.label(m)}</button>`; };
    el.innerHTML = mode === 'ask' ? `${this.spec.ref === 'no' ? '' : `<button class="pill fit" data-g="do">${icon('fork')}Oír ${nm(DO)}</button>`}<button class="pill" data-g="otra">${icon('again')}Otra vez</button>`
      : mode === 'wrong' ? `${key('tuya', this.a)}${key('era', this.m)}<button class="pill solid" data-g="seguir">Seguir${icon('next')}</button>` : '';
  }
  bar(bump) {
    const r = this.round, mid = $('.mid', this.el), fire = $('.fire', this.el);
    if (this.kind === 'nivel') mid.innerHTML = `<span class="steps">${Array.from({ length: r.total }, (_, i) => { const l = r.log[i]; return `<i class="${l ? (l.ok ? 'hit' : 'miss') : i === r.count ? 'now' : ''}"${l?.ok ? ` style="--c:${colorOfMidi(l.m).bg}"` : ''}></i>`; }).join('')}</span>`;
    else { const best = store.d.endless[this.spec.id]?.best || 0; mid.innerHTML = `<span class="hearts" aria-label="${many(r.lives, 'vida', 'vidas')}">${[1, 2, 3].map((i) => icon('heart', i <= r.lives ? '' : 'gone')).join('')}</span><span class="tally">${r.ok}${best ? `<small>récord ${Math.max(best, r.ok)}</small>` : ''}</span>`; }
    fire.innerHTML = `${icon(this.record ? 'crown' : 'flame')}${store.d.run}`;
    if (bump && r.log.at(-1)?.ok) { pop(fire); if (this.kind === 'fin') pop($('.tally', mid)); }
  }

  finish() {
    if (this.state === 'done') return; this.state = 'done';
    const r = this.round, out = store.finish({ kind: this.kind, id: this.spec.id, ok: r.ok, n: r.count });
    this.close(true); showResult(this, out);
  }
  close(quiet) {
    this.alive = false; this.timers.forEach(clearTimeout); this.plate.destroy(); piano.damp(0.15); this.el.hidden = true; this.el.innerHTML = ''; game = null;
    if (!quiet) { show(tab); if (refreshLater) location.reload(); }
  }
}
function play(kind, id) {
  piano.unlock(); sheet(null); $('#result').hidden = true; game?.close(true);
  game = new Game(kind, kind === 'nivel' ? levelById(id) : endlessById(id));
}

function showResult({ kind, spec, round }, out) {
  const el = $('#result'), log = round.log, level = kind === 'nivel', pcs = [...new Set(log.map((l) => pcOf(l.m)))].sort((a, b) => a - b);
  const per = pcs.map((pc) => { const x = log.filter((l) => pcOf(l.m) === pc); return { pc, share: x.filter((l) => l.ok).length / x.length }; });
  const good = log.filter((l) => l.ok && l.ms < 20000), miss = log.filter((l) => !l.ok).at(-1), byOct = spec.ask === 'octava', nextId = spec.id + 1;
  const [one] = level ? goals(spec.q) : [0], pass = level && out.stars > 0;
  el.innerHTML = `<div class="hang per n${pcs.length > 7 ? 12 : pcs.length}">${per.map((p, i) => { const c = colorOf(p.pc); return `<div style="--c:${c.bg};--on:${c.on};--i:${i};height:${30 + 70 * p.share}%"><b>${pcn(p.pc)}</b></div>`; }).join('')}</div>
    <div class="res-b">
      ${level ? `<div class="res-s" role="img" aria-label="${many(out.stars, 'estrella', 'estrellas')}">${[1, 2, 3].map((i) => icon('star', i <= out.stars ? 'yes' : 'no').replace('<svg', `<svg style="--i:${i}"`)).join('')}</div>` : ''}
      <div><h1>${level ? `${round.ok} de ${round.count}` : many(round.ok, 'nota', 'notas')}</h1><p class="dim">${level
        ? out.opens ? `Abriste el nivel ${nextId}.` : pass ? (out.stars === 3 ? 'Sin fallar una.' : `Con ${spec.q} de ${spec.q} ganas las tres estrellas.`) : `Con ${one} aciertos ${spec.id < LEVELS.length ? `abres el nivel ${nextId}` : 'ganas una estrella'}.`
        : out.record ? (out.prev ? `Nuevo récord. El anterior era ${out.prev}.` : 'Tu primer récord en este modo.') : `Tu récord es ${store.d.endless[spec.id].best}.`}</p></div>
      <div class="facts">
        <div class="fact">${icon('flame')}<span>${store.d.run === store.d.best.run && store.d.run > 0 ? `${store.d.run} seguidas: tu mejor racha` : store.d.run ? `Racha de ${store.d.run}. La mejor es ${store.d.best.run}` : `Tu mejor racha es ${store.d.best.run}`}</span></div>
        ${good.length ? `<div class="fact">${icon('timer')}<span>${(good.reduce((s, l) => s + l.ms, 0) / good.length / 1000).toFixed(1)} s por respuesta</span></div>` : ''}
        ${miss ? `<div class="fact">${icon('chart')}<span>Las teclas cortas son las que fallaste</span></div><div class="fact">${icon('swap')}<span>Compara</span>${chip(miss.a, byOct)}${chip(miss.m, byOct)}</div>` : ''}
      </div>
      <div class="res-a"><button class="big sq" data-do="inicio" aria-label="Volver">${icon(level ? 'stairs' : 'infinity')}</button>
        ${pass && spec.id < LEVELS.length ? `<button class="big sq" data-do="jugar" data-id="${spec.id}" aria-label="Repetir nivel">${icon('again')}</button><button class="big" data-do="jugar" data-id="${nextId}">Nivel ${nextId}${icon('next')}</button>`
          : `<button class="big" data-do="${level ? 'jugar' : 'fin'}" data-id="${spec.id}">${icon('again')}Otra vez</button>`}</div>
    </div>`;
  el.hidden = false; el.scrollTop = 0;
  const tune = level ? [60, 64, 67, 72].slice(0, out.stars ? out.stars + 1 : 0) : out.record ? [60, 64, 67, 72] : [];
  tune.forEach((m, i) => piano.play(m, { at: 0.35 + i * 0.2, vel: 0.75 }));
}

/* ---------- hojas ---------- */

function sheet(html) { const s = $('#sheet'); s.hidden = !html; s.innerHTML = html ? `<div class="card" role="dialog" aria-modal="true">${html}</div>` : ''; }

function openSettings() {
  const s = set(), seg = (k, opts) => `<span class="seg">${opts.map(([v, t]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${s[k] === v}">${t}</button>`).join('')}</span>`;
  const sw = (k, i, t, d) => `<button class="setg" role="switch" data-flip="${k}" aria-checked="${!!s[k]}">${icon(i)}<span>${t}<small>${d}</small></span><span class="sw"></span></button>`;
  sheet(`<div class="card-b"><div class="card-t"><div><h1>Ajustes</h1></div><button class="round" data-do="cerrar" aria-label="Cerrar">${icon('x')}</button></div><div>
    <div class="setg">${icon('names')}<span>Nombres</span>${seg('names', [['sol', 'Do Re Mi'], ['abc', 'C D E']])}</div>
    <div class="setg">${icon('theme')}<span>Tema</span>${seg('theme', [['auto', 'Auto'], ['light', icon('sun')], ['dark', icon('moon')]])}</div>
    ${sw('ref', 'fork', tx('{0} automático'), 'Referencia antes de la nota')}
    ${sw('labels', 'tag', 'Nombres en las teclas', 'Quítalos para tocar de memoria')}
    ${sw('haptics', 'vibrate', 'Vibración', 'Al contestar')}
    ${sw('open', 'unlock', 'Abrir todos los niveles', 'Para saltarte los fáciles')}
    ${installed() ? '' : `<button class="setg" data-do="instalar">${icon('phone')}<span>Instalar en el celular</span>${icon('chev')}</button>`}
    <button class="setg" data-do="respaldar">${icon('save')}<span>Guardar respaldo<small>Un archivo con todo tu récord</small></span></button>
    <button class="setg" data-do="restaurar">${icon('load')}<span>Restaurar respaldo</span></button>
    <button class="setg" data-do="borrar">${icon('trash')}<span>Borrar récord</span></button></div>
    <p class="credits">Piano: Salamander Grand Piano de Alexander Holm (CC BY 3.0), recortado y afinado. Letra: Anybody (OFL). Íconos: Phosphor (MIT).</p></div>`);
}
function openInstall() {
  store.d.seen.install = 1; store.save();
  if (installEvent) { installEvent.prompt(); installEvent = null; sheet(null); return; }
  sheet(`<div class="card-b"><div class="card-t"><div><h1>Instálala</h1><p>Se abre a pantalla completa, funciona sin internet y guarda tu récord.</p></div><button class="round" data-do="cerrar" aria-label="Cerrar">${icon('x')}</button></div>
    <div class="steps-i">${ios ? `<div class="rule">${icon('share')}<span>En Safari toca Compartir. Si no lo ves, está dentro del botón de los tres puntos.</span></div><div class="rule">${icon('add')}<span>Elige «Agregar a inicio»</span></div><div class="rule">${icon('tap')}<span>Ábrela desde tu pantalla de inicio y juega ahí</span></div>`
      : `<div class="rule">${icon('dots')}<span>En Chrome abre el menú de los tres puntos</span></div><div class="rule">${icon('add')}<span>Elige «Instalar app» o «Agregar a pantalla principal»</span></div><div class="rule">${icon('tap')}<span>Ábrela desde tu pantalla de inicio</span></div>`}</div>
    <button class="big" data-do="cerrar">Entendido</button></div>`);
}
async function backup() {
  const f = new File([store.export()], `oido-respaldo-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* cancelado */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function restore() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => { try { store.import(await i.files[0].text()); theme(); sheet(null); show(tab); toast('Récord restaurado'); } catch { toast('Ese archivo no es un respaldo de Oído'); } };
  i.click();
}
function wipeRecord() {
  sheet(`<div class="card-b"><div class="card-t"><div><h1>¿Borrar récord?</h1><p>Se van estrellas, rachas y las ${store.d.n} notas registradas. No se puede deshacer.</p></div></div>
    <button class="big" data-do="borrar-si">${icon('trash')}Borrar récord</button><button class="strip-row" style="margin:0;width:100%;justify-content:center" data-do="cerrar"><span style="text-align:center">Conservarlo</span></button></div>`);
}
const theme = () => { const t = set().theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; };

/* ---------- navegación ---------- */

const TABS = [['niveles', 'stairs', 'Niveles', drawLevels], ['fin', 'infinity', 'Sin fin', drawEndless], ['piano', 'piano', 'Piano', drawPiano], ['record', 'trophy', 'Récord', drawRecord]];
function show(name) {
  tab = name; for (const [n] of TABS) $(`#s-${n}`).hidden = n !== name;
  $('#tabs').innerHTML = TABS.map(([n, i, t]) => `<button data-tab="${n}"${n === name ? ' aria-current="page"' : ''}>${icon(i)}${t}</button>`).join('');
  TABS.find(([n]) => n === name)[3](); cap();
}
/** Al desplazar, la barra de estado (texto blanco) necesita acero detrás. */
function cap() { const s = $(`#s-${tab}`), g = $('.cover .giant, .trophy, .head', s); $('#app').classList.toggle('capped', !!g && s.scrollTop > g.offsetHeight - 60); }

const DO_IT = {
  ajustes: openSettings, cerrar: () => sheet(null), nivel: (id) => openLevel(+id), jugar: (id) => play('nivel', +id), fin: (id) => play('fin', id),
  grave: () => free.move(-1), agudo: () => free.move(1), instalar: openInstall, respaldar: backup, restaurar: restore, borrar: wipeRecord,
  'borrar-si': () => { store.reset(); sheet(null); show(tab); toast('Récord borrado'); },
  inicio: () => { $('#result').hidden = true; show(tab); if (refreshLater) location.reload(); },
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-do],[data-play],[data-set],[data-flip]');
  if (e.target.id === 'sheet') return sheet(null);
  if (!t) return;
  const d = t.dataset;
  if (d.tab) show(d.tab);
  else if (d.play) { piano.ready([+d.play]).then(() => { piano.damp(0.08); piano.play(+d.play); }); }
  else if (d.set) { set()[d.set] = d.v; store.save(); theme(); show(tab); openSettings(); }
  else if (d.flip) { set()[d.flip] = !set()[d.flip]; store.save(); show(tab); if (d.level) openLevel(+d.level); else openSettings(); }
  else DO_IT[d.do]?.(d.id);
});
document.addEventListener('pointerdown', (e) => { // las teclas de la portada y de la hoja suenan
  const b = e.target.closest('.giant button'); if (!b) return;
  const octs = b.parentElement.dataset.octs.split(',').map(Number), r = b.getBoundingClientRect(), k = Math.min(octs.length - 1, Math.max(0, Math.floor((1 - (e.clientY - r.top) / r.height) * octs.length)));
  const m = midi(+b.dataset.pc, octs[k]); piano.unlock(); piano.ready([m]).then(() => piano.play(m)); buzz('ok'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 150);
});
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => piano.unlock(), { capture: true, passive: true });
$('#screens').addEventListener('scroll', cap, { capture: true, passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) piano.damp(0.05); });
addEventListener('keydown', (e) => { // en computadora: fila A–J como en un secuenciador
  if (e.key === 'Escape') { if (!$('#sheet').hidden) sheet(null); return; }
  if (!game || e.repeat || e.metaKey || e.ctrlKey) return;
  const pc = 'awsedftgyhuj'.indexOf(e.key.toLowerCase());
  if (pc >= 0 && !game.byOct) { const m = midi(pc, 4), k = game.kb.keys.get(m); if (k && !k.disabled) game.kb.press(k); }
  else if (e.key === ' ') { e.preventDefault(); game.tapPlate(); } else if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') game.act('seguir');
});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; toast('Instalada'); });

/* ---------- arranque ---------- */

// iPhone instalado: iOS mide la página sin la barra de estado (sobra una franja abajo) y difumina el borde de arriba.
function fitPhone() {
  const root = document.documentElement, app = ios && installed(), gap = screen.height - innerHeight;
  root.classList.toggle('iphone', app);
  if (app && innerHeight > innerWidth && gap > 0 && gap < 80) root.style.setProperty('--full', `${screen.height}px`); else root.style.removeProperty('--full');
}
fitPhone(); addEventListener('resize', fitPhone); addEventListener('pageshow', fitPhone);
$('#turn span').innerHTML = icon('rotate');
theme(); show('niveles'); piano.prepare(); navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; if (game || !$('#result').hidden) refreshLater = true; else location.reload(); });
}
if (new URLSearchParams(location.search).has('prueba')) window.oido = { store, piano, get game() { return game; }, get free() { return free; }, show, play };
