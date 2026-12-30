// One controller for everybody in the valley. Whoever is on screen has exactly one thing deciding what they do:
//   routine -> walk -> activity -> conversation -> gesture, face and gaze, all handed to the same rig in figures.js.
// The story places people and takes them over while they talk; the village hands them back their day afterwards.
import * as THREE from 'three';
import { World } from './world.js';
import { UI } from './ui.js';
import { tr } from './lang.js';
import { U } from './materials.js';
import { Sound } from './audio.js';
import { VENT } from './eruption.js';
import { pathDist } from './layout.js';
import { animate, gesture } from './figures.js';
import { CUES } from './cues.js';
import { days, scenes } from './village.js';
import { clamp, damp, lerp, smooth, angDiff } from './util.js';

const SEAT = { sit: 1, mug: 1, mend: 1, swing: 1 }, V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;

// --- finding the way ------------------------------------------------------------------------------------------
const N = { x0: -232, z0: -96, s: .7, w: 540, h: 470 }; // the village, the river bank, the station and the road up to Loma Alta
export const Nav = {
  memo: new Map(), clear() { this.memo.clear(); }, id: (x, z) => Math.round((z - N.z0) / N.s) * N.w + Math.round((x - N.x0) / N.s), at: i => [N.x0 + (i % N.w) * N.s, N.z0 + Math.floor(i / N.w) * N.s],
  /** price of standing on this cell; 0 when nobody can */
  cost(i) {
    let c = this.memo.get(i); if (c !== undefined) return c; const [x, z] = this.at(i), y = World.support(x, z, 999).y, p = { x, y, z }; c = 0; const off = this.people; for (const o of off) o.off = true;
    if (World.waterY(x, z) - y < .12) { World.resolve(p, .3); if (hyp(p.x - x, p.z - z) < .05) { const d = pathDist(x, z), e = N.s, sl = Math.max(Math.abs(World.support(x + e, z, 999).y - y), Math.abs(World.support(x, z + e, 999).y - y)) / e; if (sl < .8) c = (d < 0 ? 1 : d < 1.5 ? 1.35 : 1.9) + sl * 2.4; } }
    for (const o of off) o.off = o.hid; this.memo.set(i, c); return c;
  },
  people: [],
  free(x, z) { const i = this.id(x, z); if (this.cost(i)) return i; const y = World.support(x, z, 999).y + 1.2; let b = -1, bd = 19; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { const j = i + a * N.w + c, d = hyp(a, c); if (d >= bd || !this.cost(j)) continue; const q = this.at(j), e = d + (World.sightline(x, y, z, q[0], y, q[1]) < 1 ? 9 : 0); /* not the far side of a wall */ if (e < bd) { bd = e; b = j; } } return b; },
  /** a generator: a long walk is worked out over several frames */
  *find(ax, az, bx, bz) {
    const s = this.free(ax, az), g = this.free(bx, bz); if (s < 0 || g < 0) return null; const gx = g % N.w, gz = Math.floor(g / N.w), H = i => hyp(i % N.w - gx, Math.floor(i / N.w) - gz), G = new Map([[s, 0]]), from = new Map(), heap = [[H(s), s]], shut = new Set();
    const push = q => { heap.push(q); let i = heap.length - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return r; };
    for (let n = 0; heap.length && n < 30000; n++) { if (n % 24 === 23) yield;
      const i = pop()[1]; if (shut.has(i)) continue; if (i === g) { const P = [g]; let k = g; while (from.has(k)) P.push(k = from.get(k)); return this.straight(P.reverse().map(this.at)); } shut.add(i); const g0 = G.get(i);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const j = i + b * N.w + a, c = shut.has(j) ? 0 : this.cost(j); if (!c) continue; if (a && b && (!this.cost(i + a) || !this.cost(i + b * N.w))) continue; const d = g0 + c * (a && b ? 1.414 : 1); if (d < (G.get(j) ?? 1e9)) { G.set(j, d); from.set(j, i); push([d + H(j) * 1.05, j]); } }
    } return null;
  },
  /** drops the corners of the grid wherever one can walk straight on, without leaving the road for the grass */
  straight(P) { const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); for (; j > i + 1; j--) { const [ax, az] = P[i], [bx, bz] = P[j], n = Math.ceil(hyp(bx - ax, bz - az) / .5), top = Math.max(this.cost(this.id(ax, az)), this.cost(this.id(bx, bz))) + .5; let ok = true; for (let k = 1; k < n && ok; k++) { const c = this.cost(this.id(lerp(ax, bx, k / n), lerp(az, bz, k / n))); if (!c || c > top) ok = false; } if (ok) break; } out.push(P[j]); i = j; } return out; },
};

// --- what a line of dialogue does to the body ------------------------------------------------------------------
/** a cue is 'mood/gesture'; lines without one get something modest from their punctuation */
const guess = (t, i) => /^(…|\.\.\.)/.test(t) ? ['unsure', 'chin'] : /\?$/.test(t) ? ['unsure', i % 2 ? 'open' : 'tilt'] : /!/.test(t) ? ['surprise', 'beat'] : t.length > 95 ? ['calm', i % 2 ? 'open' : 'beatL'] : t.length > 45 ? ['calm', ['beat', 'open', 'nod'][i % 3]] : ['calm', i % 3 ? null : 'nod'];
const LONG = { wide: 2.6, chin: 2.8, wring: 3.2, heart: 2.4, count: 2.6, open: 2.4, size: 2.2, point: 2.8, brow: 1.6, nod: 1, shake: 1.2, laugh: 1.6, down: 2, away: 1.8, up: 2, hip: 3, sigh: 1.9 };

const PACE = { amparo: 1.5, tito: 1.65, elba: .72, don: .95, rosa: 1.15, segundo: 1.12, profe: 1.12, nico: 1.25, carmen: 1.2 };

export class Life {
  constructor(G) { this.G = G; this.cast = G.cast; this.t = 0; this.stage = 0; this.queue = []; this.scene = null; this.cool = 12; this.heard = {}; this.rested = {}; this.line = 0; this.houses = {}; for (const d of G.ctx.doors) if (d.id) this.houses[d.id] = d; this.name = {}; for (const n in this.cast) { const P = this.cast[n]; this.name[P.name] = P; P.key = n; P.home = 0; P.a = { state: 'still', sp: 0, v: PACE[n] ?? 1.1, glance: rnd(3, 12) }; } this.days = days(G.ctx); this.scenes = scenes(G.ctx); this.tone = 'calm'; this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4(); }

  // --- orders from the story
  /** stands somebody somewhere and leaves them there until told otherwise */
  place(n, x, z, face, pose = 'stand') { const P = this.cast[n], A = P.a, y = World.support(x, z, 999, 0).y; this.leave(P); P.root.visible = true; P.root.position.set(x, y + (SEAT[pose] ? .05 : 0), z); P.pose = pose; P.home = this.yaw(face, x, z); P.root.rotation.set(0, P.home, 0); P.gaze = null; P.mood = 'calm'; Object.assign(A, { state: 'still', route: null, path: null, sp: 0, talk: null, react: 0 }); this.ring(P); }
  /** the same, on foot when that would be seen */
  send(n, x, z, face, pose, hard) { const P = this.cast[n], A = P.a, L = [{ at: [x, z], face, pose, t: [9, 9] }]; if (hard || !this.near(P)) { this.place(n, x, z, face, pose); A.route = L; A.i = 0; A.state = 'stay'; } else { if (A.house) this.threshed(P); this.leave(P); A.route = L; this.go(P, 0); } }
  near(P) { const p = P.root.position, q = this.G.player.p; return P.root.visible && P.a.state !== 'gone' && hyp(p.x - q.x, p.z - q.z) < 70; }
  threshed(P) { const d = this.houses[P.a.house]; P.root.visible = true; P.root.position.set(d.x, d.y - 1.15, d.z); P.a.house = null; P.pose = 'stand'; }
  /** a new part of the story: everybody gets the day that belongs to it */
  begin(s, hard) { this.stage = s; this.uneasy = s >= 2 && s <= 5; this.shut = s === 6 || s === 7; this.tone = this.uneasy || s === 6 ? 'worried' : 'calm'; this.hurry = [1, 1, 1.05, 1.05, 1.05, 1.3, 1.75, 1.2, .95, .95][s]; this.drop(); Nav.clear(); this.cool = 9; const D = this.days(s); for (const n in D) { const L = D[n], P = this.cast[n]; if (!L || P.a.route === L) continue; if (hard || !this.near(P)) this.routine(n, L, { from: n === 'amparo' || n === 'nico' || s === 5 ? 0 : Math.floor(Math.random() * L.length) }); else if (P.a.house) { P.a.route = L; P.a.i = L.length - 1; } else { this.leave(P); P.a.route = L; this.go(P, 0); } } }
  hush() { if (this.scene) this.drop(); this.cool = Math.max(this.cool, 12); }
  /** nobody decides anything for this person any more */
  endOf(n) { const A = this.cast[n].a; A.route = null; A.state = 'still'; A.mute = true; }
  /** somebody knocks: whoever is in says something, and comes out */
  knock(id) { for (const n in this.cast) { const A = this.cast[n].a; if (A.state === 'in' && A.house === id) { A.t = Math.min(A.t, 1.5); return this.cast[n].name; } } return null; }
  hide(n) { const P = this.cast[n]; this.leave(P); P.root.visible = false; P.a.route = null; P.a.state = 'gone'; if (P.col) P.col.off = P.col.hid = true; }
  yaw(face, x, z) { return Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face ?? 0; }
  /** the solid part of a person: it goes where they go */
  ring(P) { const p = P.root.position; if (!P.col) { P.col = World.circle(p.x, p.z, .3, 1.8); Nav.people.push(P.col); } World.shift(P.col, p.x, p.z, p.y + 1.8); P.col.off = P.col.hid = !P.root.visible; }
  /** a day, as a list of stops gone round and round: { at, face, pose, t:[min,max] } or { in: house, t } */
  routine(n, list, { from = 0, once = false } = {}) { const P = this.cast[n], A = P.a, q = list[from]; this.leave(P); A.route = list; A.i = from; A.once = once; A.path = null; A.talk = null; A.react = 0; if (q.in) { const d = this.houses[q.in]; P.root.visible = false; P.root.position.set(d.x, d.y - 1.15, d.z); A.state = 'in'; A.house = q.in; A.t = rnd(...q.t) * Math.random(); this.ring(P); } else { const [x, z] = q.at; this.place(n, x, z, q.face, q.pose); A.route = list; A.once = once; this.arrive(P, true); } }
  /** out of whatever they were in the middle of */
  leave(P) { const A = P.a; if (A.house) { A.house = null; } if (A.swing) this.off(P); if (this.scene?.who.includes(P.key)) this.drop(); }

  off(P) { const A = P.a; A.swing.rider = null; A.swing = null; P.flat = false; P.pump = 0; P.root.rotation.x = 0; }

  // --- conversation with the player
  hold(n, yaw, gaze) { const P = this.cast[n], A = P.a; if (this.scene?.who.includes(n)) this.drop(true); A.talk = { yaw, was: P.pose, sat: SEAT[P.pose] }; A.eye = gaze; A.sp = 0; A.react = 0; this.listener = this.G.player.f; P.gaze = gaze; if (!A.talk.sat) P.pose = P.pose === 'stick' ? 'stick' : 'stand'; else P.pose = A.swing ? 'swing' : 'sit'; }
  release(n) { const P = this.cast[n], A = P.a, T = A.talk; if (!T) return; A.talk = null; this.listener = null; A.avert = undefined; A.averted = 0; P.gaze = null; P.pose = P.poseNext ?? T.was; P.poseNext = undefined; A.after = 2.5; if (A.state === 'stay') A.t = Math.max(A.t, rnd(4, 9)); }
  /** everything that is said, by anybody, passes through here */
  speak(who, text, line, cue = CUES[line], secs) {
    const P = this.name[who]; if (!P) return; const [m, g] = cue ? cue.split('/') : guess(text, this.line++), T = secs ?? .5 + text.length * .03; P.talk = T; P.mood = m || 'calm'; P.a.after = T + 2.6; P.a.averted = 0;
    if (g) { P.a.next = [.18 + Math.random() * .25, g, Math.min(LONG[g] ?? 1.6, 2.1)]; if (g === 'point') P.aim = this.aim; } P.a.avert = /remember|sad|unsure/.test(m) || text.length > 110 ? rnd(.35, .6) * T : 0;
    const L = this.listener; if (L && L !== P && Math.random() < .4) this.nodIn = T * .8;
  }
  /** the player's own answer: she says it with her hands */
  reply(text) { const p = this.G.player.f; p.talk = .5 + text.length * .028; p.mood = /\?$/.test(text) ? 'unsure' : 'warm'; gesture(p, /\?$/.test(text) ? 'open' : text.length > 34 ? 'beat' : 'nod', 1.7); this.pm = 3; }
  get aim() { return V(VENT.x, VENT.y - 40, VENT.z); }

  // --- things overheard: { id, who, at:[[x,z],...], L:[[name, line, cue],...] }
  drop(done) { const s = this.scene; if (!s) return; this.scene = null; this.cool = rnd(14, 26); this.rested[s.id] = this.t + 150; if (done && s.i > s.L.length / 2) this.heard[s.id] = 1; for (const n of s.who) { const P = this.cast[n], A = P.a; if (A.guest) { A.guest = null; P.gaze = null; P.mood = 'calm'; if (A.route) this.go(P, A.i); } } }
  tryScene(dt) {
    const { player, story } = this.G, s = this.scene; if (!s) {
      if ((this.cool -= dt) > 0 || !this.scenes) return; this.cool = 4; const p = player.p, c = this.scenes.filter(q => !this.heard[q.id] && !(this.rested[q.id] > this.t) && q.when(this.stage, story.f) && hyp(q.at[0][0] - p.x, q.at[0][1] - p.z) < 75 && q.who.every(n => { const P = this.cast[n], A = P.a; return P.root.visible && !A.talk && !A.house && !A.guest && (A.state === 'stay' || A.state === 'walk' || A.state === 'still' && q.fixed) && hyp(P.root.position.x - q.at[0][0], P.root.position.z - q.at[0][1]) < 70; }));
      if (!c.length) return; const q = c[Math.floor(Math.random() * Math.min(3, c.length))]; this.scene = { ...q, i: -1, t: 0, wait: 0 }; q.who.forEach((n, i) => { const A = this.cast[n].a; A.guest = true; if (q.fixed) return; if (A.swing) this.off(this.cast[n]); const [x, z] = q.at[i]; this.walk(this.cast[n], x, z); }); return; }
    s.wait += dt; const P = s.who.map(n => this.cast[n]), mid = P.reduce((m, q) => m.add(q.root.position), V(0, 0, 0)).divideScalar(P.length), d = hyp(mid.x - player.p.x, mid.z - player.p.z), here = P.every(q => q.a.state !== 'walk');
    if (!here) { if (s.wait > 90) this.drop(); return; } const say = s.L[s.i], sp = say && this.name[say[0]];
    for (const q of P) if (!q.a.talk) { const o = sp && sp !== q ? sp : P.reduce((b, r) => r === q ? b : !b || r.root.position.distanceTo(q.root.position) < b.root.position.distanceTo(q.root.position) ? r : b, null), e = o.root.position; if (!s.fixed) q.home = Math.atan2(e.x - q.root.position.x, e.z - q.root.position.z); q.a.eye = V(e.x, e.y + 1.5 * o.S, e.z); if (!s.fixed && q.pose !== 'stick') q.pose = s.pose?.[q.key] ?? 'stand'; }
    if ((s.t -= dt) > 0) return; const near = d < 11 && !story.busy && !UI.talking && !UI.busy && !UI.el.caption.classList.contains('on');
    if (s.i < 0 && !near) { s.t = rnd(2, 3.5); const q = P[Math.floor(Math.random() * P.length)]; q.talk = rnd(1, 2.4); q.mood = this.stage > 1 && this.stage < 6 ? 'worried' : 'warm'; gesture(q, ['open', 'beat', 'nod', 'wide', 'laugh', 'shrug'][Math.floor(Math.random() * (this.stage > 1 ? 4 : 6))]); if (d < 32) Sound.murmur(q.name, q.root.position); if (s.wait > 75) this.drop(); return; } // seen from far away they simply talk
    if (s.i >= 0 && d > 17 && !story.busy) { this.drop(true); return; } if (!near) { s.t = .4; return; }
    if (s.i < 0 && s.tender) Sound.tender(); if (++s.i >= s.L.length) { if (s.tender) Sound.release(12); this.heard[s.id] = 1; s.end?.call(story); this.drop(); return; } const [n, text, cue] = s.L[s.i], q = this.name[n], T = 2 + tr(text).length * .054; UI.caption(q.name, text, T); Sound.voice(q.name, tr(text), .55); this.speak(q.name, tr(text), text, cue, T * .72); s.t = T + rnd(.25, .8);
  }

  // --- walking
  walk(P, x, z, run) { const A = P.a; A.goal = [x, z]; A.run = run; A.path = null; A.state = 'walk'; A.stuck = 0; if (!this.queue.includes(P)) this.queue.push(P); }
  go(P, i) { const A = P.a, q = A.route[A.i = i % A.route.length]; A.fail ??= 0; if (q.in) { const d = this.houses[q.in]; this.walk(P, d.x, d.z); } else if (q.via) { A.via = q.via.slice(1); this.walk(P, ...q.via[0], q.run); } else this.walk(P, ...q.at, q.run); P.pose = q.carry ? 'carry' : P.o.stick ? 'stick' : 'stand'; P.gaze = null; }
  /** at the stop: turn round and get on with it */
  arrive(P, first) {
    const A = P.a, q = A.route[A.i]; A.sp = 0; if (q.in) { A.house = q.in; A.state = 'enter'; A.t = 0; A.mid = false; Sound.door(this.houses[q.in], true); return; }
    A.state = 'stay'; A.t = rnd(...(q.t ?? [8, 16])) * (first ? rnd(.3, 1) : 1); P.pose = q.pose ?? 'stand'; P.home = this.yaw(q.face, ...q.at); if (q.swing !== undefined) { const s = this.G.ctx.swings[q.swing]; if (s.rider) { A.t = 0; return; } s.rider = P; A.swing = s; A.on = 0; P.flat = true; P.pose = 'swing'; }
    A.work = q.sound;
  }
  step(P, dt) {
    const A = P.a, R = P.root, p = R.position, pl = this.G.player.p; if (P.pose !== 'carry' && P.pose !== 'stand' && P.pose !== 'stick') P.pose = P.o.stick ? 'stick' : 'stand'; /* nobody walks sitting down, whatever they were doing before a chat or a tremor */ if (A.pause > 0) { A.pause -= dt; A.sp = damp(A.sp, 0, 8, dt); return; } if (!A.path) { A.sp = damp(A.sp, 0, 6, dt); return; }
    let [tx, tz] = A.path[A.k]; let dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz); const last = A.k === A.path.length - 1; if (d < (last ? .16 : .5) || (last && d < .45 && (A.near = (A.near ?? 0) + dt) > .6)) { A.near = 0; if (last) { if (A.via?.length) { const v = A.via.shift(); A.path = null; this.walk(P, ...v, A.run); return; } A.path = null; P.home = R.rotation.y; if (A.guest) { A.state = 'stay'; A.t = 99; A.sp = 0; } else if (A.route) this.arrive(P); else { A.state = 'still'; A.done?.(); } return; } A.k++; return; }
    // give way: the player first, then whoever comes the other way
    let ax = 0, az = 0, slow = 1; const see = (x, z, r, stop) => { const ex = p.x - x, ez = p.z - z, e = hyp(ex, ez); if (e > r || e < 1e-3) return; const f = -(ex * dx + ez * dz) / (e * d); if (f > .1) { const k = (1 - e / r) * 1.5; ax += -ez / e * k * (stop ? 1 : 1); az += ex / e * k; } ax += ex / e * (1 - e / r); az += ez / e * (1 - e / r); if (f > .75 && e < .75) slow = .15; };
    see(pl.x, pl.z, 1.5, true); for (const n in this.cast) { const O = this.cast[n]; if (O !== P && O.root.visible) see(O.root.position.x, O.root.position.z, 1.05); }
    const want = Math.atan2(dx / d + ax, dz / d + az), da = angDiff(R.rotation.y, want), top = (A.run ? 2.9 : A.v) * (this.hurry ?? 1); R.rotation.y += clamp(da, -1, 1) * Math.min(1, dt * 5.5); A.sp = damp(A.sp, top * clamp(1.25 - Math.abs(da)) * slow * (last ? clamp(d / .7, .3, 1) : 1), 5, dt);
    let nx = p.x + Math.sin(R.rotation.y) * A.sp * dt, nz = p.z + Math.cos(R.rotation.y) * A.sp * dt; const s0 = A.path[0], ox = p.x, oz = p.z;
    // walls are walls; only the last steps to a seat, or the first ones away from it, may brush past the furniture
    if (!(A.loose?.[0] && (A.k <= A.lead || hyp(p.x - s0[0], p.z - s0[1]) < 1.5)) && !(A.loose?.[1] && (A.k > A.tail || A.k === A.tail && d < 1.5))) { const q = { x: nx, y: p.y, z: nz }; for (const o of Nav.people) o.off = true; World.resolve(q, .27); for (const o of Nav.people) o.off = o.hid; nx = q.x; nz = q.z; }
    p.x = nx; p.z = nz; const gone = hyp(nx - ox, nz - oz); const seat = last && d < 1.1 && !A.guest && SEAT[A.route?.[A.i]?.pose], y = seat ? World.support(nx, nz, 999, 0).y : World.support(nx, nz, p.y + .25, .7).y; p.y = Math.abs(y - p.y) > 2 ? y : damp(p.y, y, 13, dt); this.ring(P);
    A.stuck = gone < Math.max(.15, A.sp * .3) * dt ? A.stuck + dt : Math.max(0, A.stuck - dt * 2); if (A.stuck > 3) { A.stuck = 0; A.path = null; if (!this.queue.includes(P)) this.queue.push(P); }
  }
  /** over the threshold and out of sight, and back again */
  threshold(P, dt) {
    const A = P.a, d = this.houses[A.house], R = P.root, p = R.position, out = [Math.sin(d.ry), Math.cos(d.ry)], fy = d.y - 1.15, along = (k, sp) => { const x = d.x + out[0] * k, z = d.z + out[1] * k, dx = x - p.x, dz = z - p.z, l = hyp(dx, dz); if (l < .08) { A.sp = 0; return true; } R.rotation.y += angDiff(R.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 7); A.sp = damp(A.sp, sp, 7, dt); const s = Math.min(l, A.sp * dt); p.x += dx / l * s; p.z += dz / l * s; p.y = damp(p.y, fy, 10, dt); return false; };
    A.t += A.state === 'in' ? -dt : dt; if (A.state === 'enter') { if (!A.mid) A.mid = along(0, .8); else if (d.k > .7) { P.pose = 'stand'; if (along(-1.5, .9)) { R.visible = false; this.ring(P); A.state = 'in'; A.t = rnd(...A.route[A.i].t); } } }
    else if (A.state === 'in') { if (A.t < 0 && !this.shut) { const pl = this.G.player.p; if (hyp(pl.x - d.x, pl.z - d.z) < 1.3) { A.t = 2; return; } if (A.route.length < 2) { A.t = 20; return; } Sound.door(d, true); A.state = 'exit'; A.t = 0; p.set(d.x - out[0] * 1.5, fy, d.z - out[1] * 1.5); R.rotation.y = d.ry; } }
    else if (d.k > .8) { R.visible = true; if (along(.25, .9)) { A.house = null; this.ring(P); this.go(P, A.i + 1); } }
  }

  /** the ground moved */
  quake(k = 1) { for (const n in this.cast) { const P = this.cast[n], A = P.a; if (!P.root.visible || A.talk || A.house) continue; A.react = 2 + k * 2 + Math.random(); A.jolt = 1.1 * k + .5; P.mood = 'surprise'; } }

  update(dt) {
    this.t += dt; const { player, story } = this.G, pl = player.p, S = this.stage, cast = this.cast; if (this.nodIn > 0 && (this.nodIn -= dt) <= 0 && this.listener) gesture(this.listener, 'nod', 1); if (this.pm > 0 && (this.pm -= dt) <= 0) player.f.mood = 'calm';
    if (!this.job && this.queue.length) { const P = this.queue.shift(); if (P.a.goal && P.a.state === 'walk') { const p = P.root.position, A = P.a, out = A.inner ?? [], inn = !A.guest && !A.via?.length && A.route?.[A.i].inner || [], a = out[0] ?? [p.x, p.z], b = inn[0] ?? A.goal; this.job = { P, goal: A.goal, out, inn, it: Nav.find(...a, ...b) }; } }
    if (this.job) { const { P, goal, out, inn, it } = this.job, A = P.a, p = P.root.position, end = performance.now() + 1.2; let r; do r = it.next(); while (!r.done && performance.now() < end); if (r.done) { this.job = null; const w = r.value; if (A.state !== 'walk' || A.goal !== goal) { /* they have changed their mind */ } else if (w && w.length) { w.splice(0, 1, [p.x, p.z], ...[...out].reverse()); w.push(...inn, A.goal); A.path = w; A.inner = inn.length ? inn : null; A.k = 1; A.lead = out.length; A.tail = w.length - 1 - inn.length; A.loose = [out.length || !Nav.cost(Nav.id(p.x, p.z)), inn.length || !Nav.cost(Nav.id(...goal))]; A.fail = 0; } else { A.fail = (A.fail ?? 0) + 1; if (A.guest) this.drop(); else if (A.route && A.fail < 6) { A.state = 'stay'; A.t = 2; } else A.state = 'still'; } } }
    this.tryScene(dt);
    for (const n in cast) {
      const P = cast[n], A = P.a, R = P.root; if (A.state === 'gone') continue; if (A.house) { this.threshold(P, dt); if (!R.visible) continue; }
      if (!R.visible) continue; const p = R.position, d = hyp(p.x - pl.x, p.z - pl.z);
      if (A.next && (A.next[0] -= dt) < 0) { gesture(P, A.next[1], A.next[2]); A.next = null; } if (A.after > 0 && !A.talk && !A.guest && (A.after -= dt) <= 0) P.mood = this.tone;
      if (A.talk) { if (A.swing) { A.swing.rest = 1; p.set(...A.swing.seat); R.rotation.set(-A.swing.a, A.swing.ry, 0, 'YXZ'); P.pump = 0; } R.rotation.y += A.talk.sat ? 0 : angDiff(R.rotation.y, A.talk.yaw) * Math.min(1, dt * 5); A.sp = 0; if (A.avert > 0) A.avert -= dt; const off = A.avert !== undefined && A.avert <= 0 && A.avert > -9 && !A.averted; if (off) { A.averted = 1.1 + Math.random() * .7; const s = Math.random() < .5 ? -1 : 1, y = R.rotation.y + s * .75; A.off = V(p.x + Math.sin(y) * 5, p.y + rnd(.7, 1.9), p.z + Math.cos(y) * 5); A.avert = -99; } if (A.averted > 0) A.averted -= dt; P.gaze = A.averted > 0 ? A.off : A.eye; P.slowHead = A.averted > 0; continue; }
      P.slowHead = false;
      if (A.react > 0) { // stop, find your feet, look at the mountain
        A.react -= dt; A.jolt -= dt; A.sp = damp(A.sp, 0, 9, dt); A.kept ??= P.pose; const low = ['sit', 'swing', 'mug', 'mend', 'kneel', 'draw'].includes(A.kept); P.pose = low ? A.kept : A.jolt > 0 ? 'brace' : P.o.stick ? 'stick' : 'stand'; P.gaze = A.jolt > 0 ? null : this.aim; if (A.jolt < 0) P.mood = 'worried'; if (A.react <= 0) { P.pose = A.kept; A.kept = null; P.gaze = null; A.after = 4; } continue; }
      if (A.state === 'walk') { this.step(P, dt); if (A.state === 'walk') { P.gaze = d < 5 ? V(pl.x, pl.y + 1.4, pl.z) : A.peek > 0 ? this.aim : null; if (A.peek > 0) A.peek -= dt; else if (this.uneasy && Math.random() < dt * .06) { A.peek = 2.4; if (Math.random() < .4) A.pause = 2.2; } } continue; }
      if (A.swing) { const s = A.swing; if (s.seat) { const k = Math.min(1, dt * 7 + (A.on = (A.on ?? 0) + dt) * .5); p.lerp(V(...s.seat), A.on > 1.2 ? 1 : k); } R.rotation.set(-s.a, s.ry, 0, 'YXZ'); P.pump = s.push; s.rest = this.uneasy ? 1 : 0; } else { R.rotation.y += angDiff(R.rotation.y, P.home) * Math.min(1, dt * 3); if (SEAT[P.pose]) p.y = damp(p.y, World.support(p.x, p.z, 999, 0).y + .05 + (A.route?.[A.i]?.up ?? 0), 6, dt); }
      // where the eyes go when nobody is asking for them
      if (A.mute) P.gaze = null; else if (A.guest) P.gaze = this.scene ? A.eye : null; else if (S === 7 && d > 3) P.gaze = A.look2 > 0 ? A.spot : V(VENT.x, VENT.y + 80, VENT.z); else if (d < 6.5 && !['tap', 'hoe', 'mend', 'draw', 'work'].includes(P.pose)) { P.gaze = V(pl.x, pl.y + 1.45, pl.z); if (A.state === 'stay' && !A.met && d < 5 && !story.busy) { A.met = 60; P.mood = 'warm'; A.after = 3; gesture(P, P.o.stick || P.pose !== 'stand' ? 'nod' : 'hello', P.pose === 'stand' && !P.o.stick ? 1.7 : 1); } }
      else { if (A.look > 0) A.look -= dt; else if ((A.glance -= dt) < 0) { A.glance = rnd(6, 18) * (this.uneasy ? .55 : 1); A.look = rnd(1.4, 3); A.spot = this.uneasy ? this.aim : this.interest(P); } P.gaze = A.look > 0 ? A.spot : null; } if (A.met > 0 && (A.met -= dt) <= 0) A.met = 0;
      if (A.work && d < 36) { const w = { sweep: 3.1, hoe: 2.7, mallet: 7.4 }[A.work], c = w ? Math.floor((P.t * w - (A.work === 'sweep' ? 0 : 1.2)) / 6.2832) : Math.floor(this.t * 1.3); if (c !== A.beat) { A.beat = c; if (A.work === 'mallet' ? Math.sin(P.t * .8) > -.3 : A.work !== 'spanner' || Math.random() < .5) Sound.work(A.work, p); } }
      if (A.route && !A.guest && (A.t -= dt) < 0 && !(A.route.length === 1 && !A.route[0].in)) { if (A.once && A.i === A.route.length - 1) { A.t = 1e6; continue; } if (A.swing) this.off(P); this.go(P, A.i + 1); }
    }
    this.village(dt);
  }
  /** something worth a look: a neighbour, the dog, the flag, the weather */
  interest(P) { const p = P.root.position, o = Object.values(this.cast).filter(q => q !== P && q.root.visible && q.root.position.distanceTo(p) < 22), D = this.G.dog; if (o.length && Math.random() < .55) { const q = o[Math.floor(Math.random() * o.length)]; return V(q.root.position.x, q.root.position.y + 1.4 * q.S, q.root.position.z); } if (hyp(D.x - p.x, D.z - p.z) < 14 && Math.random() < .5) return V(D.x, D.y + .5, D.z); const a = P.root.rotation.y + rnd(-1, 1); return V(p.x + Math.sin(a) * 12, p.y + rnd(1, 4), p.z + Math.cos(a) * 12); }

  /** hands the frame to the rig; people far away or behind the camera are posed less often */
  pose(dt) {
    const { cam } = this.G; this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.m); this.tick = (this.tick ?? 0) + 1; let i = 0;
    for (const n in this.cast) { const P = this.cast[n]; i++; if (!P.root.visible) continue; const d = P.root.position.distanceTo(cam.position); P.mesh.boundingSphere.radius = 1.5; const c = V(P.root.position.x, P.root.position.y + .9, P.root.position.z), seen = this.frustum.intersectsSphere(new THREE.Sphere(c, 3)); const every = seen ? d < 38 ? 1 : d < 80 ? 2 : 4 : d < 12 ? 2 : 8; P.skip = (P.skip ?? 0) + dt; if (every > 1 && (this.tick + i) % every) continue; animate(P, Math.min(P.skip, .15), P.a.swing ? 0 : P.a.sp); P.skip = 0; }
  }

  // --- the houses: doors, lamps, stoves, swings, washing
  village(dt) {
    const { ctx, sky } = this.G, t = this.t, S = this.stage, busy = {}; for (const n in this.cast) { const A = this.cast[n].a; if (A.house && A.state !== 'in') busy[A.house] = 1; } for (const id in this.houses) { const d = this.houses[id], o = busy[id] ? 1 : 0, was = d.k; d.k = o ? Math.min(1, d.k + dt * 1.5) : Math.max(0, d.k - dt * 1.3); if (d.panel) d.panel.rotation.y = d.ry + smooth(0, 1, d.k) * 1.75; if (was > 0 && d.k === 0) Sound.door(d, false); }
    const inside = {}; for (const n in this.cast) { const A = this.cast[n].a; if (A.state === 'in') inside[A.house] = (inside[A.house] ?? 0) + 1; }
    const L = ctx.lamps, night = sky.cur.lit; for (const h of ctx.windows) { let k; if (S === 6 || S === 7) k = .05; else if (S >= 8) k = h.id === 'station' ? .9 : inside[h.id] ? .9 : .3; else k = inside[h.id] ? 1.15 : .35 + .55 * smooth(-.2, .5, Math.sin(t * h.rate + h.ph)) * (.4 + night); if (inside[h.id] && Math.sin(t * h.rate * 9 + h.ph * 3) > .86) k *= .6; /* somebody crossing the room */ h.now = damp(h.now ?? k, k * (.97 + .03 * Math.sin(t * 7 + h.ph)), S === 6 ? .5 : 1.6, dt); L[h.i] = h.now; }
    const ch = this.G.steam.u.uCh.value; ctx.chimneys.forEach((c, i) => { let k = S === 6 ? .35 : S === 7 ? .1 : S >= 8 ? .55 : .55 + .5 * Math.sin(t * .031 + i * 2.1) + (inside[c.id] ? .25 : 0); if (c.id === 'elba' && S < 5) k *= .35; ch[i] = damp(ch[i], clamp(k, 0, 1.3), .12, dt); });
    for (const s of ctx.swings) { const amp = s.rider && !s.rest ? .5 : .03 + U.uWind.value * .05; s.amp = damp(s.amp ?? .04, amp, .5, dt); { const n = Math.floor((t * 2.3 + s.ph) / Math.PI); if (n !== s.n) { s.n = n; if (s.amp > .2) Sound.work('swing', { x: s.top[0], z: s.top[2] }); } } s.a = Math.sin(t * 2.3 + s.ph) * s.amp; s.push = clamp(Math.cos(t * 2.3 + s.ph) * s.amp * 2, -1, 1); s.g.rotation.x = -s.a; /* ropes, plank and child turn as one about the bar */ const l = 2.07, y = s.top[1] - Math.cos(s.a) * l - Math.sin(s.a) * .05, k = Math.sin(s.a) * l - Math.cos(s.a) * .05; s.seat = [s.top[0] + Math.sin(s.ry) * k, y, s.top[2] + Math.cos(s.ry) * k]; }
    for (const b of ctx.boats) { if (!b.float) continue; const k = b.float ? 1 : 0; b.m.position.y = b.y + k * Math.sin(t * .9 + b.ph) * .03; b.m.rotation.set(k * Math.sin(t * .7 + b.ph) * .025, b.ry + k * Math.sin(t * .23) * .05, k * Math.sin(t * 1.1 + b.ph) * .035); }
  }
}
