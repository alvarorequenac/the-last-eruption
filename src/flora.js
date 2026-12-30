// Vegetation of the Andean south: araucaria, coihue, lenga and ñirre in autumn, álamos around the houses.
import * as THREE from 'three';
import { Clay, rng, TAU, smooth, clamp, lerp, noise, fbm, mixc, shade, col } from './util.js';
import { NEAR, MID, VOLC, PLACES, height, riverX, riverDist, pathDist, lavaDist, forest, LAGOON } from './layout.js';
import { World } from './world.js';
import { araucaria, youngAraucaria, beech, alamo, shrub, LEAF, leafMat } from './trees.js';
import { mat, FOLIAGE, GRASS, STONE } from './materials.js';

function quila(seed, lod) {
  const c = new Clay(seed), r = c.r, [k, kb] = ['#8f9a4e', '#4a5529'];
  for (let i = 0; i < (lod ? 6 : 16); i++) { const a = r() * TAU, l = r.range(1.4, 2.5), b = r.range(.3, 1.1), p = [Math.cos(a) * b * .5, l * .7, Math.sin(a) * b * .5], q = [Math.cos(a) * b * 1.6, l * .92, Math.sin(a) * b * 1.6]; c.tube([[Math.cos(a) * .15, 0, Math.sin(a) * .15], p, q], [.03, .025, .01], 3, '#a39a57'); for (let j = 0; j < (lod ? 2 : 6); j++) { const t = r.range(.2, 1), m = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]; const e = r() * TAU, s = lod ? .7 : .38; c.tri(m, [m[0] + Math.cos(e) * s, m[1] - .16, m[2] + Math.sin(e) * s], [m[0] + Math.cos(e + .3) * s * .6, m[1] + .03, m[2] + Math.sin(e + .3) * s * .6], mixc(k, kb, r() * .7)); } }
  return c;
}
export function nalca(seed) { const c = new Clay(seed), r = c.r; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r() * .5, l = r.range(.6, 1), h = r.range(.5, 1), q = [Math.cos(a) * l * .7, h, Math.sin(a) * l * .7]; c.limb([0, 0, 0], q, .05, .035, 4, '#8b4a3a', '#7a8a45', false); const n = 7, R = r.range(.5, .75); for (let j = 0; j < n; j++) { const b = j / n * TAU, d = (j + 1) / n * TAU, e = R * (j % 2 ? .75 : 1), f = R * (j % 2 ? 1 : .75), T = Math.cos(b - a) * .16, T2 = Math.cos(d - a) * .16; c.tri([q[0], q[1] - .08, q[2]], [q[0] + Math.cos(d) * f, q[1] + .1 - T2, q[2] + Math.sin(d) * f], [q[0] + Math.cos(b) * e, q[1] + .1 - T, q[2] + Math.sin(b) * e], '#6d8a42', '#4c6a30', '#557535'); } } return c; }
export function tuft(seed, n, h, spread) { const c = new Clay(seed), r = c.r; for (let i = 0; i < n; i++) { const a = r() * TAU, l = h * r.range(.6, 1.15), s = spread * r.range(.4, 1), w = .013, x = Math.cos(a) * .06, z = Math.sin(a) * .06, m = [x + Math.cos(a) * s * .35, l * .6, z + Math.sin(a) * s * .35], t = [x + Math.cos(a) * s, l, z + Math.sin(a) * s], px = -Math.sin(a) * w, pz = Math.cos(a) * w; c.quad([x - px, 0, z - pz], [x + px, 0, z + pz], [m[0] + px * .8, m[1], m[2] + pz * .8], [m[0] - px * .8, m[1], m[2] - pz * .8], [.34, .34, .34], [.72, .72, .72]); c.tri([m[0] - px * .8, m[1], m[2] - pz * .8], [m[0] + px * .8, m[1], m[2] + pz * .8], t, [.72, .72, .72], [.72, .72, .72], [1.15, 1.15, 1.1]); } return c; }
function flower(seed) { const c = new Clay(seed), r = c.r; for (let i = 0; i < 5; i++) { const x = r.range(-.25, .25), z = r.range(-.25, .25), h = r.range(.2, .42); c.limb([x * .6, 0, z * .6], [x, h, z], .012, .01, 3, '#5d6b33', undefined, false); for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; c.tri([x, h, z], [x + Math.cos(a + .5) * .06, h + .02, z + Math.sin(a + .5) * .06], [x + Math.cos(a - .5) * .06, h + .02, z + Math.sin(a - .5) * .06], [1, 1, 1]); } } return c; }
function rock(seed, d) { const c = new Clay(seed); c.blob(0, .18, 0, .6, .46, .7, '#8d847a', '#5b524c', d, .42); return c; }
function blocky(seed) { const c = new Clay(seed), r = c.r; for (let i = 0; i < 3; i++) c.at(r.range(-.5, .5), r.range(0, .3), r.range(-.5, .5), r() * 6, 1, r.range(-.5, .5), r.range(-.5, .5)).box(0, -.3, 0, r.range(.5, 1.1), r.range(.5, 1), r.range(.5, .9), shade('#4b4442', r.range(.75, 1.25)), r.range(.6, .9)); return c; }

/** Picks a level of detail per plant a few times a second and refills instanced meshes. Levels overlap and dissolve into each other in the shader,
    and the last one thins out with distance, so nothing ever appears or disappears at once. */
class Grove {
  constructor(scene, geos, look, dists, cast = true, grow = 0) {
    const w = dists.map((d, i) => i === dists.length - 1 ? (grow ? d * .45 : d * .16) : Math.min(12, d * .22)); this.items = []; this.scene = scene; this.geos = dists.map((_, i) => geos[Math.min(i, geos.length - 1)]); this.cast = cast; this.reach = dists;
    this.lo = dists.map((_, i) => i ? Math.max(0, dists[i - 1] - w[i - 1] - 3) ** 2 : -1); this.hi = dists.map(d => (d + 3) ** 2);
    this.mats = dists.map((d, i) => mat({ ...look, fade: [i ? dists[i - 1] - w[i - 1] : -2, i ? dists[i - 1] : -1, d - w[i], d], grow: grow && i === dists.length - 1 ? 1 : 0 }));
  }
  add(x, y, z, ry, s, tint, sy = s) { this.items.push({ x, y, z, ry, s, sy, c: tint, rad: 9 * s }); }
  finish() {
    const n = this.items.length, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const o of this.items) { o.m = new Float32Array(m.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(up, o.ry), s.set(o.s, o.sy, o.s)).elements); }
    this.meshes = this.geos.map((g, i) => { const M = new THREE.InstancedMesh(g, this.mats[i], Math.max(1, n)); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(M.count * 3), 3).setUsage(THREE.DynamicDrawUsage); M.cap = M.count; M.frustumCulled = false; M.castShadow = this.cast && this.reach[i] <= 135; M.receiveShadow = true; this.scene.add(M); return M; });
  }
  update(cx, cy, cz, fx, fz) {
    const n = this.meshes.map(() => 0), L = this.meshes.length, far = this.hi[L - 1];
    for (const o of this.items) {
      const dx = o.x - cx, dz = o.z - cz, d = dx * dx + dz * dz; if (d > far || dx * fx + dz * fz < -o.rad - 24) continue; // well behind the camera (margin keeps shadows)
      for (let l = 0; l < L; l++) { if (d < this.lo[l] || d > this.hi[l]) continue; const M = this.meshes[l]; M.instanceMatrix.array.set(o.m, n[l] * 16); M.instanceColor.array.set(o.c, n[l] * 3); n[l]++; }
    }
    this.meshes.forEach((M, i) => { M.count = n[i]; M.visible = n[i] > 0; for (const a of [M.instanceMatrix, M.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * a.itemSize); a.needsUpdate = true; } });
  }
}

/** keep-out zones: buildings and props register here before planting */
export const KEEP = [];
const blocked = (x, z, m = 0) => { for (const k of KEEP) { if (Math.hypot(x - k[0], z - k[1]) < k[2] + m) return true; } return false; };

export function plant(scene) {
  const api = { sparse: 1 };
  const r = rng(2024), occ = [], lods = f => [0, 1, 2].map(l => f(l).geometry());
  const G = {
    arau: [1, 2, 3].map(s => new Grove(scene, lods(l => araucaria(s * 7, l)), LEAF, [46, 130, 900])),
    young: new Grove(scene, [0, 1].map(l => youngAraucaria(4, l).geometry()), LEAF, [40, 120, 620]),
    coihue: [5, 6].map(s => new Grove(scene, lods(l => beech(s, l, 'coihue')), LEAF, [44, 120, 900])),
    red: [7, 8].map(s => new Grove(scene, lods(l => beech(s, l, 'red')), LEAF, [44, 120, 900])),
    gold: new Grove(scene, lods(l => beech(9, l, 'gold')), LEAF, [44, 120, 900]),
    alamo: new Grove(scene, lods(l => alamo(10, l)), LEAF, [50, 130, 900]),
    nirre: new Grove(scene, [0, 1].map(l => shrub(11, l, 'nirre').geometry()), LEAF, [34, 95, 300]),
    michay: new Grove(scene, [0, 1].map(l => shrub(12, l, 'michay').geometry()), LEAF, [34, 95, 300]),
    chilco: new Grove(scene, [0, 1].map(l => shrub(13, l, 'chilco').geometry()), LEAF, [34, 95, 280]),
    quila: new Grove(scene, [0, 1].map(l => quila(14, l).geometry()), FOLIAGE, [34, 95, 260]),
    nalca: new Grove(scene, [nalca(15).geometry()], FOLIAGE, [90, 180]),
    grass: new Grove(scene, [tuft(16, 26, .5, .3).geometry(), tuft(17, 7, .5, .32).geometry()], GRASS, [24, 115], false, 1),
    coiron: new Grove(scene, [tuft(18, 52, .72, .42).geometry(), tuft(19, 18, .72, .45).geometry()], GRASS, [28, 170], false, 1),
    flower: new Grove(scene, [flower(20).geometry()], GRASS, [90], false, 1),
    rock: [21, 22].map(s => new Grove(scene, [rock(s, 1).geometry(), rock(s, 0).geometry()], STONE, [50, 110, 400])),
    block: [23, 24].map(s => new Grove(scene, [blocky(s).geometry()], STONE, [90, 400])),
  };
  const spots = new Map(), near = (x, z, d) => { const k = (a, b) => a * 4096 + b, i = x / 8 | 0, j = z / 8 | 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of spots.get(k(i + a, j + b)) || []) if (Math.hypot(q[0] - x, q[1] - z) < d) return true; const K = k(i, j); (spots.get(K) || spots.set(K, []).get(K)).push([x, z]); return false; };
  const tint = (v = .14) => { const k = 1 + r.range(-v, v); return [k * r.range(.95, 1.06), k, k * r.range(.93, 1.05)]; };
  const tree = (g, x, z, s, trunk, shadow) => { const y = World.gridHeight(x, z); g.add(x, y - .12, z, r() * TAU, s, tint(), s * r.range(.92, 1.12)); World.circle(x, z, trunk * s, 6); occ.push({ x, z, r: shadow * s, k: .5 }); };
  const rx = () => r.range(NEAR.x0 + 3, NEAR.x1 - 3), rz = () => r.range(NEAR.z0 + 3, NEAR.z1 - 3);
  // a clearing left open so that the valley floor can be seen from Loma Alta
  const outlook = (x, z) => { if (x < -204 || x > -20) return false; const t = (x + 204) / 200, zc = lerp(-8, -58, t); return Math.abs(z - zc) < 9 + t * 22 && World.gridHeight(x, z) + 15 > lerp(88, 40, t); };
  const bad = (x, z, p = 2.2) => outlook(x, z) || riverDist(x, z) < 15 || lavaDist(x, z) < 21 || pathDist(x, z) < p || Math.hypot(x - LAGOON.x, z - LAGOON.z) < 33 || Math.hypot(x + 12, z + 212) < 33 || Math.hypot(x - 178, z + 215) < 50 || blocked(x, z, p);
  // the elder araucaria
  G.arau[0].add(-119, World.gridHeight(-119, -83) - .2, -83, 1, 1.62, [1, 1, 1], 1.42); World.circle(-119, -83, 1.15, 8); occ.push({ x: -119, z: -83, r: 7, k: .6 }); near(-119, -83, 1);
  for (let i = 0; i < 11000; i++) {
    const x = rx(), z = rz(), f = forest(x, z), h = World.gridHeight(x, z); if (r() > f * .8 + .01 || bad(x, z) || World.slope(x, z) > 1) continue;
    if (Math.hypot(x + 216, z + 6) < 19 || Math.hypot(x + 98, z + 254) < 14 || Math.hypot(x + 112, z + 76) < 9) continue;
    if (x > -216 && x < -165 && z > -70 && z < -8 && r() < .8) continue;                 // a window through the trees, for the last act
    if (near(x, z, r.range(3.3, 5.6))) continue;
    const e = h + noise(x * .03, z * .03) * 14, q = r();                                  // species follow elevation
    if (e > 88) { if (q < .5) G.nirre.add(x, h, z, r() * 6, r.range(.8, 1.5), tint()); else if (q < .62) tree(G.arau[r() * 3 | 0], x, z, r.range(.5, .72), .42, 4); }
    else if (e > 40) { if (q < .56) tree(G.arau[r() * 3 | 0], x, z, r.range(.78, 1.2), .46, 4.4); else if (q < .70) tree(G.young, x, z, r.range(.6, 1.25), .2, 2); else if (q < .88) tree(r.pick(G.red), x, z, r.range(.7, 1.1), .3, 3); else tree(G.gold, x, z, r.range(.7, 1), .3, 3); }
    else { if (q < .48) tree(r.pick(G.coihue), x, z, r.range(.8, 1.2), .36, 3.8); else if (q < .62) tree(r.pick(G.red), x, z, r.range(.7, 1), .3, 3); else if (q < .74) tree(G.gold, x, z, r.range(.7, 1), .3, 3); else if (q < .84) tree(G.young, x, z, r.range(.6, 1.1), .2, 2); else tree(G.arau[r() * 3 | 0], x, z, r.range(.8, 1.05), .46, 4.4); }
  }
  // rows of álamos, planted by somebody's grandfather
  for (const [x0, z0, x1, z1, n] of [[-158, 226, -116, 190, 8], [-128, 160, -124, 122, 7], [-8, 128, -16, 176, 7], [-100, 202, -76, 194, 4]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), x = lerp(x0, x1, t) + r.range(-.6, .6), z = lerp(z0, z1, t) + r.range(-.6, .6); if (pathDist(x, z) > .8 && !blocked(x, z, 1.2)) tree(G.alamo, x, z, r.range(.85, 1.12), .3, 2.2); }
  const fill = (n, cond, f, m = 1.2) => { for (let i = 0; i < n; i++) { const x = rx(), z = rz(); if (bad(x, z, m)) continue; const k = cond(x, z); if (r() < k) f(x, World.gridHeight(x, z), z); } };
  fill(5200, (x, z) => forest(x, z) * .3 + .02, (x, y, z) => { const e = y + noise(x * .05, z * .05) * 10, q = r(); const g = e > 62 ? G.nirre : e > 34 ? (q < .45 ? G.michay : q < .75 ? G.nirre : G.quila) : (q < .55 ? G.quila : G.michay); g.add(x, y - .05, z, r() * TAU, r.range(.6, 1.35), tint()); occ.push({ x, z, r: 1.4, k: .3 }); });
  for (let i = 0; i < 700; i++) { const z = rz(), s = r() < .5 ? -1 : 1, x = riverX(z) + s * r.range(13.5, 24); if (blocked(x, z, 1) || pathDist(x, z) < 1 || lavaDist(x, z) < 21 || World.slope(x, z) > .9 || (x < 8 && z > -72 && z < -8)) continue; const y = World.gridHeight(x, z), q = r(); if (y > 66 && q < .6) continue; (q < .4 ? G.nalca : q < .8 ? G.chilco : G.quila).add(x, y - .05, z, r() * TAU, r.range(.7, 1.3), tint()); }
  // grasses: soft green below, golden coirón above
  fill(16000, (x, z) => clamp(1.05 - forest(x, z) * .85), (x, y, z) => { const n = fbm(x * .035, z * .035, 3), e = y + n * 22; if (World.slope(x, z) > .85) return; const hi = smooth(30, 60, e); if (e > 122) return; if (r() < hi * .75 + .06) { if (r() < .8) G.coiron.add(x, y - .04, z, r() * TAU, r.range(.7, 1.35), mixc('#c9ac5c', '#a88d48', r()).map(v => v * 1.15)); } else G.grass.add(x, y - .03, z, r() * TAU, r.range(.7, 1.5), mixc(mixc('#8f9a48', '#b0a653', clamp(.5 + n * 1.3)), '#6f8238', r() * .5).map(v => v * 1.2)); }, .35);
  fill(2600, (x, z) => (1 - forest(x, z)) * smooth(-.05, .25, noise(x * .05, z * .05)), (x, y, z) => { if (y < 60) G.flower.add(x, y, z, r() * TAU, r.range(.8, 1.3), col(r.pick(['#f2ead2', '#f0c23c', '#c98bc9', '#f2ead2']))); }, .5);
  fill(2400, (x, z) => .06 + smooth(60, 100, World.gridHeight(x, z)) * .4, (x, y, z) => { const s = .25 + Math.pow(r(), 3) * 1.9; r.pick(G.rock).add(x, y - .1 * s, z, r() * TAU, s, tint(.2)); if (s > .3) World.mound(x, z, s * .6, y - .1 * s, s * .6); if (s > .8) { occ.push({ x, z, r: s * 1.3, k: .4 }); } });
  for (let i = 0; i < 520; i++) { const z = rz(), s = r() < .5 ? -1 : 1, d = r.range(4.5, 12.5), x = riverX(z) + s * d; if (Math.abs(z - 78) < 5 && d > 8 || pathDist(x, z) < .6) continue; const k = .25 + Math.pow(r(), 3) * 1.7; if (k > .3) World.mound(x, z, k * .6, World.gridHeight(x, z) - .05, k * .6); r.pick(G.rock).add(x, World.gridHeight(x, z) - .05, z, r() * TAU, k, mixc('#a7a19a', '#7d7772', r()).map(v => v * 2.2)); }
  // the surface of an ʻaʻā flow is loose, angular rubble
  for (let i = 0; i < 9000; i++) { const x = r.range(82, 200), z = r.range(-215, -30), d = lavaDist(x, z); if (d > 20 || pathDist(x, z) < .5 || r() > .55) continue; const s = r.range(.45, 1.5) * (d > 14 ? 1.25 : 1); r.pick(G.block).add(x, World.gridHeight(x, z) + .05, z, r() * TAU, s, tint(.25)); World.mound(x, z, s * .72, World.gridHeight(x, z), s * .72); }
  // past the edge of the playable ground the same forest and the same meadow go on
  { const B = 118, out = (x, z) => Math.max(NEAR.x0 - x, x - NEAR.x1, NEAR.z0 - z, z - NEAR.z1), qx = () => r.range(NEAR.x0 - B, NEAR.x1 + B), qz = () => r.range(NEAR.z0 - B, NEAR.z1 + B), tend = (x, z, e) => lerp(forest(x, z), clamp(.45 + noise(x * .012, z * .012) * 1.3), smooth(10, 90, e)), steep = (x, z) => Math.hypot(World.gridHeight(x + 2, z) - World.gridHeight(x - 2, z), World.gridHeight(x, z + 2) - World.gridHeight(x, z - 2)) / 4, shut = (x, z, m) => riverDist(x, z) < 15 || pathDist(x, z) < m;
    for (let i = 0; i < 9500; i++) { const x = qx(), z = qz(), o = out(x, z); if (o < 0 || o > B || r() > tend(x, z, o) * .62 + .01 || shut(x, z, 2.2) || steep(x, z) > 1 || near(x, z, r.range(3.6, 6))) continue; const e = World.gridHeight(x, z) + noise(x * .03, z * .03) * 14, q = r(); if (e > 105) { if (q < .4) tree(G.arau[r() * 3 | 0], x, z, r.range(.5, .75), .42, 4); } else if (e > 40) { if (q < .58) tree(G.arau[r() * 3 | 0], x, z, r.range(.78, 1.2), .46, 4.4); else if (q < .86) tree(r.pick(G.red), x, z, r.range(.7, 1.1), .3, 3); else tree(G.gold, x, z, r.range(.7, 1), .3, 3); } else { if (q < .55) tree(r.pick(G.coihue), x, z, r.range(.8, 1.2), .36, 3.8); else if (q < .76) tree(r.pick(G.red), x, z, r.range(.7, 1), .3, 3); else if (q < .88) tree(G.gold, x, z, r.range(.7, 1), .3, 3); else tree(G.arau[r() * 3 | 0], x, z, r.range(.8, 1.05), .46, 4.4); } }
    for (let i = 0; i < 12000; i++) { const x = qx(), z = qz(), o = out(x, z); if (o < 0 || o > B || shut(x, z, .4) || steep(x, z) > .9) continue; const f = tend(x, z, o), y = World.gridHeight(x, z), n = fbm(x * .035, z * .035, 3), q = r(); if (y > 125) continue;
      if (q < .1) { if (r() < f * .8 + .05) (y > 60 ? G.nirre : r() < .5 ? G.michay : G.quila).add(x, y - .05, z, r() * TAU, r.range(.6, 1.35), tint()); } else if (r() > 1.05 - f * .85) continue; else if (r() < smooth(30, 60, y + n * 22) * .75 + .06) G.coiron.add(x, y - .04, z, r() * TAU, r.range(.7, 1.35), mixc('#c9ac5c', '#a88d48', r()).map(v => v * 1.15)); else G.grass.add(x, y - .03, z, r() * TAU, r.range(.7, 1.5), mixc(mixc('#8f9a48', '#b0a653', clamp(.5 + n * 1.3)), '#6f8238', r() * .5).map(v => v * 1.2)); }
  }
  // a carpet of short grass that follows the player and takes its colour from the ground
  const carpet = new THREE.InstancedMesh(tuft(30, 15, .3, .24).geometry(), mat({ ...GRASS, fade: [-2, -1, 14, 43], grow: 1 }), 17000); carpet.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(51000), 3); carpet.frustumCulled = false; carpet.receiveShadow = true; scene.add(carpet);
  const h01 = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // every cell of the lawn is worked out once, when it first comes within reach, and kept in a grid that wraps round
  const W = 256, cell = { i: new Int32Array(W * W).fill(1 << 30), j: new Int32Array(W * W), need: new Float32Array(W * W), m: new Float32Array(W * W * 16), c: new Float32Array(W * W * 3) };
  function sow(i, j, q) {
    const A = plant.albedo, S = .5, x = (i + h01(i, j, 1)) * S, z = (j + h01(i, j, 2)) * S; cell.i[q] = i; cell.j[q] = j; cell.need[q] = 9; const M = cell.m, K = cell.c, o = q * 16; M[o + 12] = x; M[o + 14] = z;
    const N = World.inside(x, z), E = N ? NEAR : MID, T = N ? A : A.mid, u = Math.floor((x - E.x0) / (E.x1 - E.x0) * T.w), v = Math.floor((z - E.z0) / (E.z1 - E.z0) * T.h); if (u < 0 || v < 0 || u >= T.w || v >= T.h) return; const k = (v * T.w + u) * 4, g = T.px[k + 3] / 255; if (g <= 0) return; if ((cell.need[q] = h01(i, j, 4) / g) > 1) return;
    const s = (.55 + h01(i, j, 5) * .8) * (.55 + g * .5) * 1, a = h01(i, j, 6) * TAU, c = Math.cos(a) * s, e = Math.sin(a) * s; M[o] = c; M[o + 2] = -e; M[o + 5] = s * (.8 + h01(i, j, 7) * .5); M[o + 8] = e; M[o + 10] = c; M[o + 13] = World.gridHeight(x, z) - .02; M[o + 15] = 1;
    const b = 1.05 + h01(i, j, 8) * .5; for (let t = 0; t < 3; t++) K[q * 3 + t] = A.lin[T.px[k + t]] * b;
  }
  function lay(cx, cz, fx, fz) {
    if (!plant.albedo) return; const M = carpet.instanceMatrix.array, K = carpet.instanceColor.array, m = cell.m, col = cell.c, S = .5, R = 44, i0 = Math.floor((cx - R) / S), i1 = Math.ceil((cx + R) / S), j0 = Math.floor((cz - R) / S), j1 = Math.ceil((cz + R) / S), thick = api.sparse; let n = 0;
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const q = (i & 255) * W + (j & 255); if (cell.i[q] !== i || cell.j[q] !== j) sow(i, j, q); if (cell.need[q] > thick) continue; const p = q * 16, dx = m[p + 12] - cx, dz = m[p + 14] - cz; if (dx * dx + dz * dz > R * R || dx * fx + dz * fz < -4) continue; if (n >= 17000) break;
      const o = n * 16; for (let t = 0; t < 16; t++) M[o + t] = m[p + t]; for (let t = 0; t < 3; t++) K[n * 3 + t] = col[q * 3 + t]; n++;
    }
    carpet.count = n; for (const a of [carpet.instanceMatrix, carpet.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  const all = Object.values(G).flat(); all.forEach(g => g.finish());
  // where a walker brushes against leaves
  const brush = new Map(); for (const [k, R] of [['nirre', .95], ['michay', .95], ['chilco', .95], ['quila', 1.05], ['nalca', .85], ['young', .8]]) for (const o of G[k].items) { const q = (Math.floor(o.x / 4) + 128) * 512 + Math.floor(o.z / 4) + 128; (brush.get(q) || brush.set(q, []).get(q)).push([o.x, o.z, R * o.s, o.y, k]); }
  api.bushAt = (x, y, z) => { const i = Math.floor(x / 4) + 128, j = Math.floor(z / 4) + 128; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of brush.get((i + a) * 512 + j + b) || []) if (Math.abs(y - q[3]) < 1.4 && Math.hypot(x - q[0], z - q[1]) < q[2]) return q; return null; };

  // far forests: silhouettes that give the mountains their scale
  const fg = [araucaria(7, 2).geometry(), beech(5, 2, 'coihue').geometry(), beech(7, 2, 'red').geometry()], pts = [[], [], []];
  for (let i = 0; i < 26000 && pts[0].length + pts[1].length + pts[2].length < 6200; i++) {
    const a = r() * TAU, R = 260 + Math.pow(r(), 1.5) * 1100, x = Math.cos(a) * R, z = Math.sin(a) * R - 60; if (x > NEAR.x0 - 116 && x < NEAR.x1 + 116 && z > NEAR.z0 - 116 && z < NEAR.z1 + 116) continue; if (riverDist(x, z) < 26) continue;
    const y = height(x, z); if (y > 190 + noise(x * .02, z * .02) * 40 || noise(x * .012, z * .012) < -.25) continue; if (Math.hypot(x - VOLC.x, z - VOLC.z) < 610) continue; if (Math.abs(height(x + 3, z) - y) > 3.2) continue;
    const e = y + noise(x * .03, z * .03) * 20; pts[e > 70 ? (r() < .62 ? 0 : 2) : r() < .6 ? 1 : r() < .5 ? 0 : 2].push([x, y, z]);
  }
  const m = new THREE.Matrix4(), c = new THREE.Color();
  fg.forEach((g, i) => { const M = new THREE.InstancedMesh(g, leafMat, pts[i].length); pts[i].forEach((p, j) => { const s = r.range(.8, 1.35); m.makeScale(s, s, s).setPosition(p[0], p[1] - .8, p[2]); M.setMatrixAt(j, m); const k = r.range(.8, 1.15); M.setColorAt(j, c.setRGB(k, k, k)); }); M.frustumCulled = false; scene.add(M); });
  let tick = 0, due = false; const last = [1e9, 0, 0, 0];
  return Object.assign(api, { carpet,
    occ, groves: G, all,
    /** the plants in one frame and the lawn in the next, so that neither falls on top of the other */
    update(cam, dir, dt) { tick -= dt; if (due) { due = false; lay(...last); return; } const L = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / L, fz = dir.z / L; const turned = fx * last[2] + fz * last[3] < .95 /* what is planted reaches well past the edges of the view */, far = Math.hypot(cam.x - last[0], cam.z - last[1]); if (!turned && (far < 1.5 || tick > 0)) return; tick = .09; last[0] = cam.x; last[1] = cam.z; last[2] = fx; last[3] = fz; for (const g of all) g.update(cam.x, cam.y, cam.z, fx, fz); if (far > 20) lay(...last); else due = true; },
  });
}
