// The river cut: the one place in the valley where the volcano's past can be read like a page.
// Every bed is built the way it weathers: columns of lava, soft soils, a crumbling pale fall, a massive pink flow, a wall of boulders.
import * as THREE from 'three';
import { riverBed, NEAR } from './layout.js';
import { World } from './world.js';
import { mat, clayMat, clayMat2, GRASS } from './materials.js';
import { Clay, clamp, smooth, lerp, noise, mixc, shade, TAU } from './util.js';
import { nalca, tuft, plant } from './flora.js';
import { nearSign } from './signs.js';

// Heights above the gravel bar, oldest at the bottom. out: how far the bed stands proud of the cliff. n: rows of facets
export const STRATA = [
  { id: 'lavaflow', top: 2.7, c: ['#5d5a5c', '#48474b'], out: .1, n: 3 },
  { id: 'soil1', top: 3.25, c: ['#95503a', '#7d402d'], out: .2, n: 2 },
  { id: 'pumice', top: 4.55, c: ['#efe0b6', '#dcc592'], out: -.3, n: 6 },
  { id: 'pdc', top: 7.5, c: ['#d99c7c', '#c88468'], out: .3, n: 9 },
  { id: 'lahar', top: 8.9, c: ['#94897a', '#7c7265'], out: .08, n: 5 },
  { id: 'soil2', top: 9.35, c: ['#5d4330', '#4e3827'], out: -.34, n: 2 },
  { id: 'scoria57', top: 9.85, c: ['#2f2b2c', '#262324'], out: -.2, n: 2 },
  { id: 'soil3', top: 11.3, c: ['#77563a', '#644730'], out: -.12, n: 5 },
];
const Z0 = -69, Z1 = -13, FAULT = -51.3;

export function buildOutcrop(scene, near) {
  const c = new Clay(9), f = new Clay(4), r = c.r, base = z => riverBed(z) + 1.3, end = z => Math.max(smooth(-63, -68.5, z), smooth(-20, -14.5, z)), /* 1 at both ends, where the section goes back under the hill */ top = z => World.gridHeight(-16.2, z) - base(z) + .15 - .8 * end(z);
  let tufts = null;
  // the small normal fault leans; s runs along the cliff and is straight where the fault is not
  const lean = (s, y) => .42 * (y - 4) * smooth(7, 0, Math.abs(s - FAULT)) * smooth(9.4, 7, y), zOf = (s, y) => s + lean(s, y), sOf = (z, y) => { let s = z; for (let i = 0; i < 9; i++) s = z - lean(s, y); return s; };
  const wave = s => -noise(s * .09, 3) * .32 - (s + 40) * .012, down = (i, s, west) => i < 4 && west ? -1.15 : 0;
  const edge = (i, s, west) => i < 0 ? -.8 : Math.min(top(s), i === 7 ? 99 : STRATA[i].top + wave(s) + down(i, s, west));
  const back = s => -12.9 + .55 * noise(s * .13, 1) - 1.9 * smooth(-60, -69, s) - 1.9 * smooth(-22, -13, s) - 2 * end(s);
  // gullies cut by rain: deep in the massive beds, hardly there in the hard lava
  const rib = s => 1 - Math.abs(noise(s * .36, 8)), depth = [.05, .2, .32, .75, .4, .25, .2, .3];
  const X = (i, t, s, y) => back(s) + STRATA[i].out - y * .13 - depth[i] * Math.pow(rib(s), 5) + (i === 2 ? .5 * (1 - t) * (1 - t) - .07 * (Math.floor(t * 6) % 2) : i === 3 ? .16 * Math.sin(t * 2.6) + .1 * smooth(.9, 1, t) : i === 1 ? -.12 * t : i === 7 ? -.3 * Math.sin(t * 2.6) + .28 * smooth(.6, 1, t) : 0);
  const rough = [.12, .06, .07, .17, .12, .05, .05, .1], column = (s, west) => { const L = []; STRATA.forEach((b, i) => { const y0 = edge(i - 1, s, west), y1 = Math.max(y0, edge(i, s, west)); for (let j = 0; j <= b.n; j++) { const t = j / b.n, inner = j > 0 && j < b.n, k = L.length, y = lerp(y0, y1, t) + (inner ? noise(s * 2.3, k * 5.1) * .28 * (y1 - y0) / b.n : 0); L.push({ i, t, y, s, x: X(i, t, s, y) + noise(s * 1.7 + 3, k * 3.7) * rough[i] * (y1 - y0 > .05 ? 1 : 0), z: zOf(s, y) + (inner ? noise(k * 9.1, s * 2.9) * .13 : 0) }); } }); return L; };
  const paint = (a, d) => { // one colour per facet, inside a clear band
    const b = STRATA[a.i], q = clamp(.5 + noise(a.s * .5, a.y * 1.1) * .8 + (d - .5) * .5); let k = mixc(b.c[0], b.c[1], q); if (a.i === 2) k = mixc(k, Math.round(a.t * 6) % 2 ? '#cbb07c' : '#f6ebc8', .38); if (a.i === 3) k = mixc(mixc(k, '#b9a497', .55 * (1 - a.t)), '#e3a07a', .4 * a.t);
    if (a.i === 1) k = mixc('#6d3a2a', k, a.t * .8 + .2); const g = Math.abs(a.s - FAULT); if (g < .3 && a.y < 8) k = mixc(k, '#4b372e', .6); return shade(k, (.93 + d * .14) * (1 - .25 * Math.pow(rib(a.s), 9))); };
  const P = v => [v.x, base(v.s) + v.y, v.z], S = []; for (let s = Z0; s < Z1; s += r.range(.4, .66)) if (Math.abs(s - FAULT) > .35) S.push(s); S.push(FAULT - .16, FAULT - .001, FAULT + .001, FAULT + .16, Z1); S.sort((a, b) => a - b);
  const C = S.map(s => column(s, s < FAULT)); for (let i = 0; i < C.length - 1; i++) { if (Math.abs(S[i + 1] - S[i]) < .01) continue; const A = C[i], B = C[i + 1]; if (top(S[i]) < .4 && top(S[i + 1]) < .4) continue; for (let j = 0; j < A.length - 1; j++) { if (A[j + 1].y - A[j].y + B[j + 1].y - B[j].y + Math.abs(A[j + 1].x - A[j].x) < .002) continue; const a = P(A[j]), b = P(A[j + 1]), d = P(B[j + 1]), e = P(B[j]), u = A[j + 1], k1 = paint(u, r()), k2 = paint(B[j + 1], r()); if ((i + j) & 1) { f.tri(a, b, d, k1); f.tri(a, d, e, k2); } else { f.tri(a, b, e, k1); f.tri(b, d, e, k2); } } }
  // the step along the fault plane, where one side stands further out than the other
  { const i = S.indexOf(FAULT - .001), at = (L, y) => { let j = 0; while (j < L.length - 2 && L[j + 1].y < y) j++; const a = L[j], b = L[j + 1]; return lerp(a.x, b.x, clamp((y - a.y) / Math.max(.001, b.y - a.y))); }; for (let y = -.6; y < 7.6; y += .2) { const p = (L, h) => [at(L, h), base(FAULT) + h, zOf(FAULT, h)], a = p(C[i], y), b = p(C[i + 1], y), d = p(C[i + 1], y + .2), e = p(C[i], y + .2), k = shade('#55392c', .85 + r() * .3); f.quad(a, b, d, e, k); f.quad(e, d, b, a, k); } }
  const fm = new THREE.Mesh(f.geometry(), mat({ vertexColors: true, key: 'cliff', frag: 'diffuseColor.rgb*=.92+.1*vn(vWP.zy*vec2(2.6,11.))+.06*vn(vWP.zy*vec2(17.,23.));' })); fm.castShadow = fm.receiveShadow = true; scene.add(fm);

  const spot = (z, y) => { const s = sOf(z, y), w = s < FAULT; let i = 0; while (i < 7 && edge(i, s, w) < y) i++; const a = edge(i - 1, s, w), b = edge(i, s, w); return [X(i, clamp((y - a) / Math.max(.01, b - a)), s, y) + (i ? 0 : .5), base(z) + y, z]; }, bed = (z, y) => { const s = sOf(z, y); let i = 0; while (i < 7 && edge(i, s, s < FAULT) < y) i++; return i; };
  // columns: lava shrinks as it cools and splits from the cold surfaces inward
  for (let s = Z0 + .5; s < Z1 - .3;) {
    const w = r.range(.34, .5), z = s + w, west = z < FAULT, Y = edge(0, z, west), b = base(z), x = X(0, .5, z, 1) + .1; s += w * 1.72; if (Y < .5 || end(z) > .45) continue;
    for (const [ox, tall] of [[r.range(.0, .16), Y - r() * .1], r() < .55 ? [r.range(.55, .8), r.range(.25, .72) * Y] : [0, 0]]) { if (!tall) continue; const a0 = r() * 1.05, n = tall > 1.6 ? 3 : 2, kk = shade(mixc('#67646a', '#4b4a50', r()), r.range(.9, 1.12)); let y0 = -.8; for (let q = 0; q < n; q++) { const y1 = lerp(-.8, tall, (q + 1) / n) + (q < n - 1 ? r.range(-.2, .2) : 0), jx = r.range(-.03, .03), jz = r.range(-.03, .03), R = w * r.range(.95, 1.06), ring = y => Array.from({ length: 6 }, (_, i) => { const a = a0 + i / 6 * TAU; return [x + ox + jx + Math.cos(a) * R, b + y, z + jz + Math.sin(a) * R]; }), A = ring(y0), B = ring(y1 - .025), T = [x + ox + jx, b + y1 + .015, z + jz]; c.at(); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, k = shade(kk, r.range(.9, 1.08)); c.quad(A[j], A[i], B[i], B[j], shade(k, .86), k); c.tri(B[j], B[i], T, shade(kk, 1.3)); } y0 = y1; } }
  }
  for (let i = 0; i < 230; i++) { // stones held in the two unsorted beds
    const z = r.range(-67, -15), y = r.range(4, 9), L = bed(z, y); if (L !== 3 && L !== 4 || L === 3 && r() < .55) continue; const p = spot(z, y), s = L === 4 ? r.range(.14, .5) : r.range(.06, .24); if (y + s * .6 > edge(L, z, z < FAULT) || y - s * .6 < edge(L - 1, z, z < FAULT)) continue;
    if (L === 4) c.at(p[0] - s * .25, p[1], p[2], r() * 6).blob(0, 0, 0, s, s * .8, s * 1.1, r.pick(['#a69c8e', '#7f7a78', '#8d7f70', '#b0a08a', '#6d6765']), '#5d554d', s > .22 ? 1 : 0, .1); else c.at(...p, r() * 6).blob(0, 0, 0, s, s * .8, s, r() < .5 ? '#f0e0bd' : '#6a5a58', '#8a6352', 0, .3);
  }
  // charred wood carried by the flow: it lies in the bed, flush with the face, and only its worn side shows
  for (const [z0, y0, a, L, R] of [[-36, 5.6, .16, 1.1, .15], [-45.5, 5.2, -.2, .75, .12], [-30, 6.3, .1, .9, .13], [-39.4, 6.5, -.12, .5, .09], [-26.2, 5.3, .22, .45, .08]]) {
    const pts = Array.from({ length: 7 }, (_, i) => { const u = (i / 6 - .5) * L, p = spot(z0 + u, y0 + u * a); return [p[0] - R * .62, p[1], p[2]]; }); c.at(); c.tube(pts, [.35, .85, 1, .96, 1, .8, .3].map(k => k * R), 8, '#2b2523', '#3a3230');
  }
  // the hill runs out to the edge: the same ground, with its own colours and grass, rounds over the lip; roots hang below it
  { const W = NEAR.x1 - NEAR.x0, D = NEAR.z1 - NEAR.z0, src = x => -37.6 - x, uvOf = (x, z) => [((x > -18.8 ? src(x) : x) - NEAR.x0) / W, (z - NEAR.z0) / D], pos = [], uv = [], rows = [], put = (x, y, z) => { pos.push(x, y, z); uv.push(...uvOf(x, z)); return pos.length / 3 - 1; };
    for (const L of C) { const e = L[L.length - 1], p = P(e), z = p[2], sink = .7 * end(z), g = World.gridHeight(-16.5, z) - sink, w = noise(z * 1.1, 6), v = noise(z * 2.7, 2); if (e.y < .5) { rows.push(null); continue; }
      rows.push([put(-18.8, World.gridHeight(-18.8, z) - .04 - sink, z), put(-18.2, World.gridHeight(-18.2, z) + .05 - sink, z), put(-17.4, World.gridHeight(-17.4, z) + .06 - sink, z), put(-16.5, g + .06, z), put(lerp(-16.5, p[0], .5), lerp(g + .1, p[1] + .1, .6) + v * .06, z), put(p[0] - .3, p[1] + .1 + w * .05, z), put(p[0] + .06 + w * .1, p[1] - .02, z), put(p[0] + .15 + w * .12, p[1] - .2 + v * .05, z), put(p[0] + .02, p[1] - .4 - Math.abs(v) * .3, z)]); }
    const idx = []; for (let i = 0; i < rows.length - 1; i++) { const A = rows[i], B = rows[i + 1]; if (!A || !B || Math.abs(pos[A[0] * 3 + 2] - pos[B[0] * 3 + 2]) < .005) continue; for (let j = 0; j < A.length - 1; j++) idx.push(A[j], B[j], A[j + 1], A[j + 1], B[j], B[j + 1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const cap = new THREE.Mesh(g, near.material); cap.castShadow = cap.receiveShadow = true; scene.add(cap); World.solidify(cap, 0, true);
    for (let i = 0; i < C.length - 1; i += 2) { const A = C[i][C[i].length - 1]; if (A.y < .5) continue; const p = P(A); for (let j = 0; j < 2; j++) { const z = p[2] + r.range(-.3, .3), l = r.range(.2, .8), x = p[0] + .1; c.at(); c.tube([[x, p[1] - .3, z], [x + r.range(0, .08), p[1] - .3 - l * .5, z + r.range(-.12, .12)], [x - .08, p[1] - .3 - l, z + r.range(-.2, .2)]], [.018, .012, .004], 3, '#8a6d4c'); } }
    // grass of the hill, as thick at the edge as behind it
    const A = plant.albedo, spots = []; for (let x = -18.6; x < -12.2; x += .42) for (let z = Z0; z < Z1; z += .42) { const X0 = x + r.range(-.2, .2), z0 = z + r.range(-.2, .2), H = top(z0); if (H < 1) continue; const lip = X(7, 1, z0, H); if (X0 > lip + .05 || X0 > lip - .5 && r() < .35) continue; const u = Math.floor((src(X0) - NEAR.x0) / W * A.w), v = Math.floor((z0 - NEAR.z0) / D * A.h), k = (v * A.w + u) * 4; if (r() > A.px[k + 3] / 255) continue; spots.push([X0, X0 < -16.5 ? World.gridHeight(X0, z0) + .05 : lerp(World.gridHeight(-16.5, z0) + .04, base(z0) + H + .04, clamp((X0 + 16.5) / (lip + 16.5) * 1.1)), z0, k]); }
    spots.sort(() => r() - .5); const M = tufts = new THREE.InstancedMesh(tuft(30, 15, .3, .24).geometry(), mat({ ...GRASS, fade: [-2, -1, 60, 95], grow: 1 }), spots.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), k3 = new THREE.Color(); spots.forEach(([x, y, z, k], i) => { const s = r.range(.65, 1.35); M.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y - .03, z), q.setFromAxisAngle(up, r() * TAU), new THREE.Vector3(s, s * r.range(.8, 1.3), s))); const b = r.range(1.05, 1.55); M.setColorAt(i, k3.setRGB(A.lin[A.px[k]] * b, A.lin[A.px[k + 1]] * b, A.lin[A.px[k + 2]] * b)); }); M.receiveShadow = true; M.frustumCulled = false; scene.add(M); }
  // what has fallen: aprons of loose material, then blocks
  for (let i = 0; i < 15; i++) { const z = -66 + i * 3.45 + r.range(-1, 1), s = r.range(.9, 1.6), x = X(0, .5, z, 0) + r.range(.7, 1.1), k = r.pick(['#d9c79c', '#c79079', '#8a7a68', '#b9855f']); if (end(z) > .05) continue; c.at(x, World.gridHeight(x, z) - .12, z, r() * 6).blob(0, 0, 0, s, s * .42, s * 1.2, k, shade(k, .6), 1, .35); }
  for (let i = 0; i < 74; i++) { const z = r.range(-67, -15), x = -11.7 + r() * r() * 5.2, s = r.range(.12, .7) * (x < -9.8 ? 1 : .5); if (nearSign(x, z, 1.7)) continue; c.at(x, World.gridHeight(x, z) + s * .02, z, r() * 6, 1, r.range(-.4, .4)); if (r() < .4) { const q = s * .8, k = shade('#5f5c62', r.range(.85, 1.15)); c.loft([[-s, q, q, k], [s, q, q, k]], 6); } else c.blob(0, 0, 0, s, s * .75, s * 1.15, r.pick(['#6b6664', '#c08d74', '#9a8f81', '#dccda4']), '#574f49', s > .4 ? 1 : 0, .25); }
  c.at(); const m = new THREE.Mesh(c.geometry(), clayMat); m.castShadow = m.receiveShadow = true; scene.add(m); World.solidify(fm, 0, true); World.solidify(m, 0, true);
  { const g = nalca(15).geometry(); for (const [z, x, s] of [[-19, -11.2, 1.1], [-27.6, -11.7, .8], [-58, -11.3, 1.2], [-63, -11.4, .9], [-47, -11.9, .7]]) { const q = new THREE.Mesh(g, clayMat2); q.position.set(x, World.gridHeight(x, z) - .05, z); q.scale.setScalar(s); q.rotation.y = z; q.castShadow = q.receiveShadow = true; scene.add(q); } }
  // fresh ash on the very top, for the last page
  const a = new Clay(3), ashRow = L => { const p = P(L[L.length - 1]), z = p[2], g = World.gridHeight(-16.5, z), w = noise(z * 1.1, 6); return [[p[0] + .16 + w * .1, p[1] - .06, z], [p[0] + .06 + w * .1, p[1] + .13, z], [p[0] - .35, p[1] + .22 + w * .05, z], [-16.5, g + .19, z], [-17.6, World.gridHeight(-17.6, z) + .15, z], [-18.9, World.gridHeight(-18.9, z) - .05, z]].map(q => [q[0], q[1] - .8 * end(z), z]); };
  for (let i = 0; i < C.length - 1; i++) { const A = C[i][C[i].length - 1], B = C[i + 1][C[i + 1].length - 1]; if (Math.min(A.y, B.y) < .5 || B.s - A.s < .01) continue; const p = ashRow(C[i]), q = ashRow(C[i + 1]); for (let j = 0; j < 5; j++) a.quad(q[j], p[j], p[j + 1], q[j + 1], shade(j ? '#9c9a97' : '#b9b5b1', .95 + r() * .1)); }
  const am = new THREE.Mesh(a.geometry(), clayMat2); am.visible = false; scene.add(am);
  for (let z = -64; z < -16; z += 4) { const y = Math.min(...[-2, 0, 2].map(k => World.gridHeight(-18.4, z + k)), ...[-2, 0, 2].map(k => World.gridHeight(-16.5, z + k))) - .5; if (y > 21) World.box(-17, z, 1.6, 2, 0, 20, y); } // keeps the camera out of the hill, and stays under the grass so that nobody walks into it on top
  return { mesh: m, ash: am, spot, thin: () => { if (tufts) tufts.count = Math.floor(tufts.count * .3); tufts = null; } };
}
