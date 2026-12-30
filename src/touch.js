// Phones and tablets: a stick under the left thumb, the view under the right one, and a few buttons.
import { keys } from './player.js';
import { clamp } from './util.js';
const $ = s => document.querySelector(s);
export const Touch = {
  on: false,
  /** o: { canvas, playing, talking, advance, turn, zoom, act, jump, pause, book, photo, shot, photoOn, look } */
  init(o) {
    this.o = o; const root = document.documentElement, set = v => { if (this.on === v) return; this.on = v; root.classList.toggle('touch', v); if (!v) this.drop(); }; this.set = set;
    try { if (matchMedia('(hover: none) and (pointer: coarse)').matches) set(true); } catch { /* an old browser */ }
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') set(true); }, true); addEventListener('keydown', e => { if (e.isTrusted && /^(Key|Arrow)/.test(e.code)) set(false); });
    const S = $('#stick'), K = S.firstElementChild, eyes = new Map(); let id = null, x0 = 0, y0 = 0, gap = 0; this.drop = () => { id = null; keys.stick = false; eyes.clear(); S.classList.remove('on'); };
    o.canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !o.playing() || o.talking()) return; e.preventDefault(); try { o.canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ } if (e.clientX < innerWidth * .42 && id === null) { id = e.pointerId; x0 = clamp(e.clientX, 62, innerWidth); y0 = clamp(e.clientY, 62, innerHeight - 62); S.style.transform = `translate(${x0}px,${y0}px)`; K.style.transform = ''; S.classList.add('on'); keys.stick = false; } else { eyes.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; } });
    addEventListener('pointermove', e => { if (e.pointerType !== 'touch') return; if (e.pointerId === id) { const dx = e.clientX - x0, dy = e.clientY - y0, l = Math.hypot(dx, dy), R = 52, k = l > R ? R / l : 1; K.style.transform = `translate(${dx * k}px,${dy * k}px)`; keys.stick = l < 7 ? false : { x: dx / l, y: dy / l, m: l / R }; S.classList.toggle('run', l > R * 1.35); return; }
      const q = eyes.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; if (eyes.size > 1) { const [a, b] = [...eyes.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) o.zoom((gap - d) * 3); gap = d; } else o.turn(clamp(dx * 2.1, -160, 160), clamp(dy * 2.1, -160, 160)); });
    const up = e => { if (e.pointerId === id) { id = null; keys.stick = false; S.classList.remove('on', 'run'); } eyes.delete(e.pointerId); gap = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    const tap = (q, f) => { const b = $(q); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType === 'touch') set(true); f(b); }); b.addEventListener('contextmenu', e => e.preventDefault()); }, hold = (q, k) => { const b = $(q); b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { keys[k] = false; }); };
    tap('#t-act', o.act); tap('#prompt', o.act); tap('#t-jump', o.jump); tap('#t-pause', o.pause); tap('#t-book', o.book); tap('#t-photo', o.photo); tap('#t-shot', o.shot); tap('#t-back', o.photo); hold('#t-up', 'Space'); hold('#t-down', 'KeyC');
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => { if (this.on) e.preventDefault(); });
  },
  /** called every frame: only what can be used is on the screen */
  sync(play, near, jump, photo) { if (!this.on) return; const s = (photo ? 'p' : play ? 'g' : '') + (near ? 'n' : '') + (jump ? 'j' : ''); if (s === this.was) return; this.was = s; const c = $('#touch').classList; c.toggle('play', play && !photo); c.toggle('near', !!near); c.toggle('jump', !!jump); c.toggle('cam', photo); if (!play && !photo) this.drop(); },
  /** a phone gives the game its whole screen only when asked during a tap */
  full() { if (!this.on) return; try { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); p?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* not every phone allows it */ } },
};
