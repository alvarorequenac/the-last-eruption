// Third-person controller and camera.
import * as THREE from 'three';
import { World } from './world.js';
import { NEAR } from './layout.js';
import { clamp, damp, lerp, angDiff, smooth } from './util.js';
import { animate } from './figures.js';

export const keys = {};
export class Player {
  constructor(fig) { this.f = fig; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.yaw = 0; this.vy = 0; this.ground = true; this.frozen = true; this.speed = 0; this.slow = 1; this.step = 0; this.coy = 0; this.auto = null; }
  place(x, z, yaw = 0) { this.p.set(x, World.support(x, z, 999, 0).y, z); this.yaw = yaw; this.v.set(0, 0, 0); this.vy = 0; this.f.root.position.copy(this.p); this.f.root.rotation.y = yaw; }
  update(dt, cam, hooks) {
    let ix = 0, iz = 0; const live = !this.frozen;
    if (live) { ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0); }
    const st = live && keys.stick; if (st) { ix = st.x; iz = -st.y; }
    let tx = 0, tz = 0, L = Math.hypot(ix, iz), fast = keys.ShiftLeft || keys.ShiftRight || st && st.m > 1.35, top = (fast ? 5.6 : st ? 2.05 * clamp(st.m, .45, 1) : 2.05) * this.slow * (this.dev ? 3 : this.ground && this.f.tread ? this.f.tread[2] : 1);
    if (this.dev && this.fly) { this.soar(dt, cam, ix, iz, live, fast); return; }
    if (L) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); tx = (-s * iz + c * ix) / L * top; tz = (-c * iz - s * ix) / L * top; }
    if (this.auto) { const dx = this.auto.x - this.p.x, dz = this.auto.z - this.p.z, d = Math.hypot(dx, dz); if (d < .25) { this.auto = null; } else { tx = dx / d * 1.8; tz = dz / d * 1.8; } }
    // steep ground resists: up a hill the pace drops with the slope
    if (this.ground && !this.on && (tx || tz)) { const l = Math.hypot(tx, tz), up = (World.ground(this.p.x + tx / l * .8, this.p.z + tz / l * .8) - World.ground(this.p.x, this.p.z)) / .8, k = this.dev ? 1 : 1 - .5 * smooth(.22, 1, up); tx *= k; tz *= k; }
    const acc = this.ground ? 11 : 3; this.v.x = damp(this.v.x, tx, acc, dt); this.v.z = damp(this.v.z, tz, acc, dt);
    const old = this.p.clone(), q = { x: this.p.x + this.v.x * dt, y: this.p.y, z: this.p.z + this.v.z * dt }, seat = this.f.pose === 'sit';
    if (!seat) { World.resolve(q, .3); if (!this.auto && !this.dev) this.dogs?.forEach(D => this.meet(D, q, old, dt)); } q.x = clamp(q.x, NEAR.x0 + 14, NEAR.x1 - 14); q.z = clamp(q.z, NEAR.z0 + 26, NEAR.z1 - 14); if (!this.dev) hooks.bounds?.(q, old);
    let deep = false; const tryAt = (x, z) => { const g = seat ? { y: World.ground(x, z), on: null } : World.support(x, z, this.p.y), d = Math.hypot(x - old.x, z - old.z); if (d > 1e-5 && !g.on && this.ground) { const e = .5, ux = (x - old.x) / d, uz = (z - old.z) / d; const rise = (World.ground(old.x + ux * e, old.z + uz * e) - Math.max(World.ground(old.x, old.z), this.p.y)) / e; if (rise > 1.12) return null; } if (!this.ground && g.y > this.p.y + .45) return null; const w = World.waterY(x, z); if (!g.on && w - g.y > .82 && w > this.p.y - .2 && w - g.y > World.waterY(old.x, old.z) - World.ground(old.x, old.z)) { deep = true; return null; } return g; };
    let g = tryAt(q.x, q.z); if (!g) { g = tryAt(q.x, old.z); if (g) q.z = old.z; else { g = tryAt(old.x, q.z); if (g) q.x = old.x; else { g = World.support(old.x, old.z, this.p.y); q.x = old.x; q.z = old.z; } } }
    if (deep && live && L) hooks.deep?.(this.p); this.p.x = q.x; this.p.z = q.z;
    const real = Math.hypot(this.p.x - old.x, this.p.z - old.z) / Math.max(dt, 1e-4); this.speed = damp(this.speed, Math.min(real, 8), 14, dt);
    this.coy = this.ground ? .12 : this.coy - dt;
    if (live && this.jumpQ > 0 && this.coy > 0 && !(this.wind > 0)) { this.wind = this.speed > 2.6 ? .05 : .11; this.jumpQ = 0; } this.f.crouch = this.wind > 0 ? (this.speed > 2.6 ? .4 : 1) : 0;
    if (this.wind > 0 && (this.wind -= dt) <= 0 && live) { this.vy = 4.5; this.ground = false; this.coy = 0; this.jumpQ = 0; hooks.jump?.(); } this.jumpQ = Math.max(0, (this.jumpQ || 0) - dt);
    if (this.ground) { if (g.y < this.p.y - .6) { this.ground = false; this.vy = 0; } else { const dy = g.y - this.p.y; this.p.y = Math.abs(dy) < Math.max(real, this.speed) * dt * 1.7 + .012 ? g.y : damp(this.p.y, g.y, 20, dt); } } // slopes are followed exactly, steps are eased
    if (!this.ground) { this.vy -= (this.vy > 0 ? 15 : 20) * dt; if (this.vy > 0 && !this.dev && World.ceiling(this.p.x, this.p.z, this.p.y + 1.4, this.p.y + 1.74 + this.vy * dt)) this.vy = 0; /* mind the roof */ this.p.y += this.vy * dt; if (this.p.y <= g.y && this.vy < 2.5) { this.p.y = g.y; this.ground = true; hooks.land?.(-this.vy, World.surface(this.p.x, this.p.z, g.on)); this.vy = 0; } else if (this.p.y < g.y) this.p.y = g.y; }
    this.on = g.on; if (L || this.auto) { const a = Math.atan2(this.v.x, this.v.z); if (Math.hypot(this.v.x, this.v.z) > .3) this.yaw += angDiff(this.yaw, a) * Math.min(1, dt * 11); } else if (this.face !== undefined && this.face !== null) this.yaw += angDiff(this.yaw, this.face) * Math.min(1, dt * 6);
    const R = this.f.root; R.position.copy(this.p); R.rotation.y = this.yaw; const ph = this.f.ph; animate(this.f, dt, this.speed, this.ground ? null : this.vy);
    if (this.ground && this.speed > .6 && Math.floor(ph / Math.PI) !== Math.floor(this.f.ph / Math.PI)) hooks.foot?.(World.surface(this.p.x, this.p.z, g.on), this.speed);
  }

  /** a dog has a body: head, chest and rump. She cannot be walked through; pushed, she steps aside */
  meet(D, q, old, dt) {
    D.press = Math.max(0, (D.press ?? 0) - dt * .5); if (!D.root.visible && !D.here || q.y > D.y + .62 || q.y < D.y - 1.3) return; const s = Math.sin(D.yaw), c = Math.cos(D.yaw); let px = 0, pz = 0, hit = false;
    for (const [k, r] of [[.36, .13], [.08, .19], [-.24, .18]]) { const dx = q.x + px - D.x - s * k, dz = q.z + pz - D.z - c * k, l = Math.hypot(dx, dz), m = r + .27; if (l < m) { hit = true; if (l > 1e-4) { px += dx / l * (m - l); pz += dz / l * (m - l); } else px += .02; } }
    if (!hit) { D.ghost = false; return; } if (D.ghost) return;
    const vx = this.v.x, vz = this.v.z, v = Math.hypot(vx, vz); if (v > .5) { const ux = vx / v, uz = vz / v, wx = D.x - q.x, wz = D.z - q.z, side = ux * wz - uz * wx < 0 ? -1 : 1; D.sa = Math.atan2(-uz * side + ux * .5, ux * side + uz * .5); D.shove = .35; if (this.speed < .5 && (D.press += dt * 1.5) > 3) { D.ghost = true; D.press = 0; return; } } // nobody stays shut in behind a dog in a narrow place
    const l = Math.hypot(px, pz), top = Math.hypot(q.x - old.x, q.z - old.z) + 2.2 * dt, k = l > top ? top / l : 1; q.x += px * k; q.z += pz * k; World.resolve(q, .3);
  }
  /** developer mode: over the valley, through anything */
  soar(dt, cam, ix, iz, live, fast) {
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), up = live ? (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0) : 0, top = fast ? 60 : 18, l = Math.hypot(ix, iz) || 1; this.jumpQ = 0; this.ground = false; this.on = null;
    this.v.x = damp(this.v.x, (-s * iz + c * ix) / l * top, 7, dt); this.v.z = damp(this.v.z, (-c * iz - s * ix) / l * top, 7, dt); this.vy = damp(this.vy, up * top * .6, 7, dt);
    this.p.x = clamp(this.p.x + this.v.x * dt, NEAR.x0 + 14, NEAR.x1 - 14); this.p.z = clamp(this.p.z + this.v.z * dt, NEAR.z0 + 26, NEAR.z1 - 14); this.p.y = clamp(this.p.y + this.vy * dt, World.ground(this.p.x, this.p.z) + .4, 420); this.speed = 0;
    if (ix || iz) this.yaw += angDiff(this.yaw, Math.atan2(this.v.x, this.v.z)) * Math.min(1, dt * 9); const R = this.f.root; R.position.copy(this.p); R.rotation.y = this.yaw; animate(this.f, dt, 0, 0);
  }
  /** back on foot: onto whatever is below */
  land() { this.fly = false; this.vy = 0; const q = { x: this.p.x, y: this.p.y, z: this.p.z }; q.y = World.support(q.x, q.z, q.y, 0).y; this.p.y = Math.min(this.p.y, q.y + 3); World.resolve(q, .3); this.p.x = q.x; this.p.z = q.z; }
}

export class Rig { // camera
  constructor(cam) { this.cam = cam; this.yaw = 0; this.pitch = -.12; this.dist = 5; this.want = 5; this.t = new THREE.Vector3(); this.k = 0; this.cineOn = false; this.cPos = new THREE.Vector3(); this.cLook = new THREE.Vector3(); this.look = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.trauma = 0; this.fov = 52; this.time = 0; this.rate = 2.2; this.tilt = 0; }
  turn(dx, dy) { if (this.cineOn || this.k > .35) return; // a composed shot is not the player's to move
    this.yaw -= dx * .0024; this.pitch = clamp(this.pitch - dy * .0021, -1.05, .85); }
  zoom(d) { this.want = clamp(this.want + d * .004, 2.6, 9); }
  /** hold a composed shot; call release() to hand the camera back */
  shot(pos, look, { cut = false, rate = 2.2, fov = 46 } = {}) { this.cineOn = true; this.cPos.copy(pos); this.cLook.copy(look); this.rate = rate; this.cFov = fov; this.cPos.copy(pos = this.free(pos, look)); if (cut) { this.k = 1; this.sp = pos.clone(); this.sl = look.clone(); } else if (this.k < .01) { this.sp = this.pos.clone(); this.sl = this.look.clone(); } }
  release(cut) { this.cineOn = false; this.rate = Math.max(this.rate, 2.2); if (cut) this.k = 0; }
  /** a composed shot that would sit inside a wall moves in along its own line until it is out */
  free(pos, look) { if (!World.buried(pos.x, pos.y, pos.z)) return pos; for (let i = 1; i < 14; i++) { const q = pos.clone().lerp(look, i * .05); if (!World.buried(q.x, q.y, q.z)) return q; } const q = pos.clone(); for (let i = 0; i < 12; i++) { q.y += .3; if (!World.buried(q.x, q.y, q.z)) return q; } return pos; }
  update(dt, pl) {
    this.time += dt; this.dist = damp(this.dist, this.want, 6, dt); const run = clamp((pl.speed - 3.6) / 3), h = 1.42 * (pl.f.pose === 'sit' ? .72 : 1);
    const T = new THREE.Vector3(pl.p.x, pl.p.y + h, pl.p.z); if (!this.t.lengthSq() || this.t.distanceTo(T) > 12) this.t.copy(T); this.t.x = damp(this.t.x, T.x, 16, dt); this.t.z = damp(this.t.z, T.z, 16, dt); this.t.y = damp(this.t.y, T.y, 9, dt);
    const cp = Math.cos(this.pitch), dir = new THREE.Vector3(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp), side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); // from target back to the camera
    const T0 = this.t, so = .42 + 1.0 * smooth(.02, .4, this.pitch), o1 = T0.clone().addScaledVector(side, so + .1), o = T0.clone().addScaledVector(side, Math.min(so, (so + .1) * World.clear(T0.x, T0.y, T0.z, o1.x, o1.y, o1.z) - .06)); let d = this.dist * lerp(1, 1.1, run); const e = o.clone().addScaledVector(dir, d); const open = World.clear(o.x, o.y, o.z, e.x, e.y, e.z); d = Math.max(.12, d * open - (open < 1 ? .06 : 0)); const wallD = open < 1 ? d : 1e9;
    for (let i = 1; i <= 20; i++) { const q = o.clone().addScaledVector(dir, d * i / 20); if (q.y < World.lowest(q.x, q.z)) { d *= Math.max(.2, (i - .9) / 20); break; } }
    this.dc = d < (this.dc ?? d) ? damp(this.dc, d, 30, dt) : damp(this.dc ?? d, d, 4, dt); this.dc = Math.min(this.dc, wallD); pl.f.body.visible = this.k > .3 || this.dc > .75; this.pos.copy(o).addScaledVector(dir, this.dc); this.pos.y = Math.max(this.pos.y, World.lowest(this.pos.x, this.pos.z) + .02); this.look.copy(o);
    this.k = damp(this.k, this.cineOn ? 1 : 0, this.rate, dt); if (!this.cineOn && this.k < .004) this.k = 0; if (this.cineOn && this.k > .997) this.k = 1;
    const C = this.cam; let P = this.pos, L = this.look, f = this.fov + run * 5;
    if (this.k > 0) { this.sp.x = damp(this.sp.x, this.cPos.x, this.rate, dt); this.sp.y = damp(this.sp.y, this.cPos.y, this.rate, dt); this.sp.z = damp(this.sp.z, this.cPos.z, this.rate, dt); this.sl.lerp(this.cLook, 1 - Math.exp(-this.rate * dt)); if (this.cineOn) { P = this.sp; L = this.sl; if (this.k < .999) { P = this.pos.clone().lerp(this.sp, smooth(0, 1, this.k)); L = this.look.clone().lerp(this.sl, smooth(0, 1, this.k)); } } else { P = this.pos.clone().lerp(this.sp, smooth(0, 1, this.k)); const l2 = this.pos.clone().sub(dir.clone().multiplyScalar(8)); L = l2.lerp(this.sl, smooth(0, 1, this.k)); } f = lerp(f, this.cFov, smooth(0, 1, this.k)); }
    C.position.copy(P); C.position.y = Math.max(P.y, World.waterY(P.x, P.z) + .3); if (this.k > .3) pl.f.body.visible = Math.hypot(P.x - pl.p.x, P.z - pl.p.z) > .75 || P.y > pl.p.y + 2.2; this.trauma = Math.max(0, this.trauma - dt * .28); const s = this.trauma * this.trauma, n = (a, b) => Math.sin(this.time * a + b) * Math.sin(this.time * a * .37 + b * 2.1);
    C.position.x += n(41, 1) * s * .22; C.position.y += n(47, 2) * s * .26; if (L === this.look) C.lookAt(P.x - dir.x, P.y - dir.y, P.z - dir.z); else C.lookAt(L); C.rotateZ(n(29, 4) * s * .02 + this.tilt); C.fov = f; C.updateProjectionMatrix(); C.updateMatrixWorld();
  }
}
