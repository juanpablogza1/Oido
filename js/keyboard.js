// Teclado doblado: una fila por octava, la aguda arriba. Un solo toque da nota y octava.
import { WHITES, NAMES, isBlack, midi, pcOf, octOf, colorOf, spoken } from './music.js';

const W = 100 / 7;
const BLACK_AT = { 1: 1 - 0.06, 3: 2 + 0.06, 6: 4 - 0.08, 8: 5, 10: 6 + 0.08 };

export class Keyboard {
  /** octs: octavas visibles; active: notas (midi) que se pueden tocar; onPress(m, tecla). */
  constructor(root, { octs, active, names = 'sol', labels = true, tags = octs.length > 1, onPress, slide = false }) {
    this.root = root; this.onPress = onPress; this.slide = slide; this.held = new Map(); this.names = names;
    root.className = `kb rows-${octs.length}${tags ? ' tags' : ''}${labels ? '' : ' bare'}`;
    root.innerHTML = [...octs].reverse().map((o) => `<div class="oct">${tags ? `<span class="oct-n">${o}</span>` : ''}<div class="keys">${
      [...WHITES, 1, 3, 6, 8, 10].map((pc) => this.key(pc, o)).join('')}</div></div>`).join('');
    this.keys = new Map([...root.querySelectorAll('.k')].map((k) => [+k.dataset.m, k]));
    this.setActive(active);
    root.onpointerdown = this.down; root.onpointermove = slide ? this.move : null;
    root.onpointerup = root.onpointercancel = this.up;
    root.onclick = (e) => { const k = e.target.closest('.k'); if (k && e.detail === 0) this.press(k); }; // lectores de pantalla y teclado
    root.oncontextmenu = (e) => e.preventDefault();
  }
  key(pc, o) {
    const m = midi(pc, o), c = colorOf(pc, o), b = isBlack(pc);
    return `<button class="k ${b ? 'b' : 'w'}" data-m="${m}" aria-label="${spoken(m, this.names, true)}" style="--c:${c.bg};--on:${c.on};--lip:${c.lip};${b ? `left:${BLACK_AT[pc] * W}%` : ''}"><b>${NAMES[this.names][pc]}</b></button>`;
  }
  setActive(active) {
    const set = active && new Set(active);
    for (const [m, k] of this.keys) { const on = !set || set.has(m); k.classList.toggle('off', !on); k.disabled = !on; }
  }
  down = (e) => {
    const k = e.target.closest('.k'); if (!k || k.disabled) return;
    e.preventDefault(); this.held.set(e.pointerId, k); if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
    this.press(k);
  };
  move = (e) => {
    if (!this.held.has(e.pointerId)) return;
    const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.k'), old = this.held.get(e.pointerId);
    if (k && k !== old && !k.disabled && this.root.contains(k)) { old.classList.remove('down'); this.held.set(e.pointerId, k); this.press(k); }
  };
  up = (e) => { this.held.get(e.pointerId)?.classList.remove('down'); this.held.delete(e.pointerId); };
  press(k) { k.classList.add('down'); setTimeout(() => { if (![...this.held.values()].includes(k)) k.classList.remove('down'); }, 130); this.onPress?.(+k.dataset.m, k); }

  /** Centro de una tecla relativo a otro elemento. */
  center(m, rel) { const k = this.keys.get(m); if (!k) return null; const a = k.getBoundingClientRect(), b = rel.getBoundingClientRect(); return { x: a.left + a.width / 2 - b.left, y: a.top + a.height * 0.4 - b.top }; }
  mark(m, cls, on = true) { this.keys.get(m)?.classList.toggle(cls, on); }
  clear() { for (const k of this.keys.values()) k.classList.remove('good', 'bad', 'ref', 'fresh'); }
}
export { pcOf, octOf };
