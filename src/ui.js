// All 2D interface: dialogue, prompts, captions, paper panels.
import { tr } from './lang.js';
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
export const UI = {
  busy: 0, talking: false, onSpeak: null, _adv: null,
  init() {
    this.el = Object.fromEntries(['objective', 'prompt', 'caption', 'toast', 'dialog', 'who', 'line', 'choices', 'more', 'fade', 'title', 'menu', 'pause', 'panel', 'sheet', 'notebook', 'bars', 'focus', 'focusArc'].map(k => [k, $('#' + k)]));
    this.el.dialog.addEventListener('click', e => { if (!e.target.closest('button')) this.advance(); });
  },
  objective(t, sub = '', hold = 9) { const e = this.el.objective; e.textContent = tr(t); if (sub.length) { const s = document.createElement('small'); s.textContent = tr(sub); e.append(s); } this.obj = [t, sub]; e.classList.add('on'); clearTimeout(this._o); this._o = setTimeout(() => e.classList.remove('on'), hold * 1000); },
  reObjective() { if (this.obj && !this.el.objective.classList.contains('on')) this.objective(...this.obj, 6); },
  prompt(t, x, y) { const e = this.el.prompt; t = tr(t); if (t) { if (e.lastElementChild.textContent !== t) e.lastElementChild.textContent = t; e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`; } e.classList.toggle('on', !!t); },
  focus(t, k = 0) { this.el.focus.classList.toggle('on', !!t); if (t) { this.el.focus.lastElementChild.textContent = tr(t); this.el.focusArc.style.strokeDasharray = `${k * 100} 100`; } },
  caption(who, t, secs) { const e = this.el.caption; who = tr(who); t = tr(t); e.textContent = ''; if (who) { const b = document.createElement('b'); b.textContent = who; e.append(b); } e.append(t); e.classList.add('on'); clearTimeout(this._c); this._c = setTimeout(() => e.classList.remove('on'), (secs ?? 2.2 + t.length * .055) * 1000); },
  toast(t, sub) { (this._q ||= []).push([t, sub]); if (!this._tr) this._toast(); },
  async _toast() { this._tr = true; const e = this.el.toast; while (this._q.length) { const [t, s] = this._q.shift(); e.firstElementChild.textContent = tr(t); e.lastElementChild.textContent = tr(s); e.classList.add('on'); await wait(3400); e.classList.remove('on'); await wait(650); } this._tr = false; },
  advance() { if (this._adv) this._adv(); },
  /** one line of dialogue; resolves when the player moves on */
  async say(who, text) {
    const { dialog, who: w, line, more, choices } = this.el; dialog.classList.add('on'); choices.classList.remove('on'); more.classList.remove('on'); this.el.caption.classList.remove('on'); w.textContent = who || ''; w.style.display = who ? '' : 'none'; line.textContent = ''; { const o = text; text = tr(text); this.onSpeak?.(who, text, o); }
    let skip = false, done; const p = new Promise(r => done = r); this._adv = () => { skip = true; };
    const s = document.createElement('span'), h = document.createElement('span'); h.style.visibility = 'hidden'; line.append(s, h); h.textContent = text;
    for (let i = 0; i < text.length && !skip; i += 1) { s.textContent = text.slice(0, i + 1); h.textContent = text.slice(i + 1); await wait('.!?…'.includes(text[i]) && text[i + 1] === ' ' ? 190 : ',;:'.includes(text[i]) ? 80 : 21); }
    s.textContent = text; h.textContent = ''; more.classList.add('on'); await wait(90); this._adv = () => done(); await p; this._adv = null;
  },
  async choose(opts) {
    const c = this.el.choices; c.textContent = ''; this.el.more.classList.remove('on'); this.el.dialog.classList.add('on'); c.classList.add('on');
    return new Promise(res => { const B = opts.map((t, i) => { const b = document.createElement('button'); b.textContent = tr(t); b.dataset.n = i + 1; b.onclick = () => fin(i); b.onmouseenter = () => sel(i); c.append(b); return b; }); let cur = 0; const sel = i => { cur = (i + B.length) % B.length; B.forEach((b, j) => b.classList.toggle('sel', j === cur)); }; sel(0);
      const key = e => { if (this.el.pause.classList.contains('on')) return; const n = +e.key; if (n >= 1 && n <= B.length) fin(n - 1); else if (['ArrowDown', 'KeyS'].includes(e.code)) sel(cur + 1); else if (['ArrowUp', 'KeyW'].includes(e.code)) sel(cur - 1); else if (['KeyE', 'Enter', 'Space'].includes(e.code) && !e.repeat) { e.preventDefault(); fin(cur); } };
      const fin = i => { removeEventListener('keydown', key, true); c.classList.remove('on'); res(i); }; setTimeout(() => addEventListener('keydown', key, true), 120); });
  },
  endTalk() { this.el.dialog.classList.remove('on'); },
  async fade(on, text = '', hold = 0) { const f = this.el.fade, p = f.firstElementChild; f.classList.toggle('on', on); if (!on) { p.classList.remove('on'); await wait(1600); return; } await wait(1650); if (text) { p.textContent = tr(text); p.className = 'on'; await wait(hold * 1000 + 1400); p.classList.remove('on'); await wait(1300); } },
  bars(on) { this.el.bars.classList.toggle('on', on); },
  /** paper panel; build(sheet, close) fills it */
  panel(build) { return new Promise(res => { const { panel, sheet } = this.el; sheet.textContent = ''; panel.classList.add('on'); this.busy++; const close = v => { panel.classList.remove('on'); this.busy--; res(v); }; document.exitPointerLock?.(); build(sheet, close); sheet.scrollTop = 0; }); },
  wait,
};
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k === 'class' ? e.className = props[k] : k in e ? e[k] = k === 'textContent' ? tr(props[k]) : props[k] : e.setAttribute(k, props[k]); e.append(...kids.map(tr)); return e; };
