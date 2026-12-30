// The director of the score. The pieces are recordings in stems (tools/score.py); what plays, how much of it and when
// it gives way is decided here from where she is, who she is with and what the mountain is doing.
import { clamp, lerp, smooth } from './util.js';

/** name: [stems, loops, level] */
const BOOK = { walk1: [['bed', 'lead'], 0, .9], walk2: [['bed', 'lead'], 0, .9], town: [['guitar', 'hands', 'piano'], 0, .82], fire: [['deep', 'pulse', 'strings', 'full'], 1, 1.4], heart: [['all'], 0, 1], after: [['bed', 'lead'], 0, .95], end: [['all'], 0, 1.05] };
const rnd = (a, b) => a + Math.random() * (b - a);

/** where the recordings come from: the page itself once it is packed, files next to it while working on it */
async function bytes(name) { const e = document.getElementById('snd-' + name); if (!e) return (await fetch(`./music/score/${name}.ogg`)).arrayBuffer(); const s = e.textContent.trim(); if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s).buffer; return (await fetch('data:application/octet-stream;base64,' + s)).arrayBuffer(); }

export class Score {
  constructor(C, out) { this.C = C; this.out = out; this.store = new Map(); this.now = null; this.rest = 5; this.want = 'walk'; this.t = 0; this.tension = 0; this.kick = 0; this.last = ''; this.back = {}; this.fire = null; this.over = null; this.duck = 1; this.bus = C.createGain(); const up = C.createGain(); up.gain.value = 1.5; this.bus.connect(up); up.connect(out); }
  /** decoded at 32 kHz: nothing in these mixes lives above 12, and it keeps a third of the memory free */
  get(name) { let e = this.store.get(name); if (!e) { e = { at: 0, p: bytes(name).then(b => new OfflineAudioContext(2, 1, 32000).decodeAudioData(b)).catch(x => { console.info('music unavailable: ' + name + ' ' + x.message); return null; }) }; this.store.set(name, e); } e.at = this.t; return e.p; }
  /** starts all the stems of a piece on the same sample; mix sets how loud each one is */
  async take(id, { mix = {}, fade = 3, from = 0, soft = 1 } = {}) {
    const [stems, loop, level] = BOOK[id], C = this.C, k = { id, g: C.createGain(), stems: {}, loop, from, alive: true, len: 0 }; k.g.gain.value = 0; k.g.connect(this.bus); const use = stems.filter(s => mix[s] !== 0), B = await Promise.all(use.map(s => this.get(id + '-' + s))); if (!k.alive || k.dead) return k; k.t0 = C.currentTime + .06; B.forEach((b, i) => { if (!b) return; const s = C.createBufferSource(), g = C.createGain(); s.buffer = b; s.loop = !!loop; g.gain.value = mix[use[i]] ?? 1; s.connect(g); g.connect(k.g); s.start(k.t0, loop ? from % b.duration : from); k.stems[use[i]] = { s, g }; k.len = Math.max(k.len, b.duration); }); if (!k.len) k.alive = false; k.v = level * soft; k.g.gain.setTargetAtTime(k.v, k.t0, fade / 3); return k;
  }
  fade(k, secs) { if (!k || k.dead) return; k.dead = true; const T = this.C.currentTime; k.g.gain.cancelScheduledValues(T); k.g.gain.setTargetAtTime(0, T, secs / 4); for (const n in k.stems) try { k.stems[n].s.stop(T + secs * 1.6); } catch { /* it never started */ } }
  pos(k) { return k.t0 ? k.from + this.C.currentTime - k.t0 : 0; }
  set(o) { Object.assign(this, o); }
  /** an intimate moment: everything else steps back until it is over */
  async tender(id = 'heart') { if (this.over?.id === id && !this.over.dead) return; this.fade(this.over, 3); const o = this.over = { id, dead: false }; const k = await this.take(id, { fade: 1.5 }); if (o.dead || this.over !== o) { this.fade(k, 1); return; } this.over = k; }
  release(secs = 7) { if (this.over) { this.fade(this.over, secs); this.over.dead = true; this.over = null; this.rest = Math.max(this.rest, secs + 12); } }
  jolt(v) { this.kick = Math.max(this.kick, v); }
  async begin(kind) {
    const list = { walk: ['walk1', 'walk2'], town: ['town'], after: ['after', 'walk1'], home: ['after', 'town'] }[kind], b = this.back[kind], id = b && this.t - b.t < 70 ? b.id : list.filter(q => q !== this.last)[0] ?? list[0], mix = {}, r = Math.random(); this.back[kind] = null; this.last = id; // never the same arrangement twice running
    if (id === 'town') { mix.hands = this.tension > .12 || r < .3 ? 0 : 1; mix.piano = r > .3 && r < .5 ? 0 : .9; } else if (r < .22 && !b) mix.lead = 0; else if (r > .9) mix.bed = .5; const me = this.now = { id, kind, loadingFor: 1 }; const k = await this.take(id, { mix, from: b?.id === id ? b.pos : 0, fade: b?.id === id ? 5 : .6, soft: lerp(1, .42, smooth(.1, .5, clamp(this.tension + this.kick))) }); if (this.now !== me) { this.fade(k, 1); return; } k.kind = kind; this.now = k;
  }
  update(dt) {
    this.t += dt; const T = this.C.currentTime, set = (p, v, tc) => p.setTargetAtTime(v, T, tc); this.kick = Math.max(0, this.kick - dt * .035); const x = this.hush ? 0 : clamp(this.tension + this.kick), over = this.over && !this.over.dead; set(this.bus.gain, this.hush ? 0 : lerp(1, .72, this.talk ? 1 : 0), this.hush ? .25 : .7);
    if (over && this.over.len && !this.over.loop && this.pos(this.over) > this.over.len - .3) { this.over = null; this.rest = rnd(14, 24); }
    // the mountain
    if (x > .02 && !this.fire) { const f = this.fire = { pending: 1 }; this.take('fire', { mix: { pulse: 0, strings: 0, full: 0, deep: .0001 }, fade: 4 }).then(k => { if (this.fire === f) this.fire = k; else this.fade(k, 1); }); }
    if (this.fire?.g) { const F = this.fire, need = { deep: smooth(0, .14, x) * (.62 + .38 * x), pulse: smooth(.3, .52, x) * 2, strings: smooth(.48, .72, x) * 1.3, full: smooth(.74, .95, x) }; for (const n in need) { const s = F.stems[n]; if (s) set(s.g.gain, need[n] * (over ? .16 : 1), over ? 1.6 : 2.6); else if (need[n] > .01 && !F.asked?.[n]) { (F.asked ??= {})[n] = 1; this.get('fire-' + n).then(b => { if (!b || F.dead) return; const C = this.C, q = C.createBufferSource(), g = C.createGain(), at = C.currentTime + .05; q.buffer = b; q.loop = true; g.gain.value = 0; q.connect(g); g.connect(F.g); q.start(at, (at - F.t0 + F.from) % b.duration); F.stems[n] = { s: q, g }; }); } } if (x < .01 && (this.calm = (this.calm ?? 0) + dt) > 14) { this.fade(F, 6); this.fire = null; } else if (x >= .01) this.calm = 0; }
    // the walk and the village: a piece, then a good while of only birds
    const kind = this.want, k = this.now, mute = over || this.hush || x > .38; if (k?.g && !k.dead) {
      const p = this.pos(k), end = k.len && p > k.len - .4; if (end || !k.len) { this.now = null; this.rest = kind === 'town' || kind === 'home' ? rnd(16, 34) : rnd(24, 55); }
      else if (mute || k.kind !== kind) { this.off = (this.off ?? 0) + dt; if (mute || this.off > 5 && p < k.len * .82) { this.back[k.kind] = { id: k.id, pos: p, t: this.t }; this.fade(k, over ? 3 : 7); this.now = null; this.off = 0; this.rest = 4.5; } } else { this.off = 0; const v = BOOK[k.id][2] * lerp(1, .42, smooth(.1, .5, x)); if (Math.abs(v - k.v) > .02 && T > k.t0 + 2) { k.v = v; set(k.g.gain, v, 3); } }
    } else if (!k && !mute && (this.rest -= dt * (kind !== this.kindWas && this.rest > 12 ? 3 : 1)) < 0) { this.kindWas = kind; this.begin(kind); }
    // what has not been heard for two minutes is let go
    if ((this.sweep = (this.sweep ?? 0) + dt) > 20) { this.sweep = 0; const busy = new Set([this.now?.id, this.over?.id, this.fire && 'fire']); for (const [n, e] of this.store) if (this.t - e.at > 120 && !busy.has(n.split('-')[0])) this.store.delete(n); }
  }
}
