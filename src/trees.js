// Trees and shrubs: painted leaf sprays on modelled branches, shaded as one soft crown.
import * as THREE from 'three';
import { rng, TAU, clamp, lerp, smooth, mixc, shade, col } from './util.js';
import { mat } from './materials.js';

// --- the painted sheet: leaf spray | araucaria branch / araucaria bark | beech bark ----------------------------
const N = 1024, H = N / 2;
function paint() {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }), r = rng(77);
  const leaf = (x, y, a, l, w, v) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, -w, 0, w), c = k => `rgb(${k * 255 | 0},${k * 250 | 0},${k * 236 | 0})`; q.addColorStop(0, c(v)); q.addColorStop(.5, c(v * .97)); q.addColorStop(.52, c(v * .8)); q.addColorStop(1, c(v * .86)); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .25, -w * 1.2, l * .8, -w * .9, l, 0); g.bezierCurveTo(l * .8, w * .9, l * .25, w * 1.2, 0, 0); g.fill(); g.restore(); };
  // leaf spray, 0..H, 0..H: twigs radiate, small leaves in layers, light ones on top
  g.save(); g.beginPath(); g.rect(4, 4, H - 8, H - 8); g.clip(); g.strokeStyle = 'rgb(95,80,68)'; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r() * .4, l = H * r.range(.24, .4); g.lineWidth = 4; g.beginPath(); g.moveTo(H / 2, H / 2); g.quadraticCurveTo(H / 2 + Math.cos(a + .3) * l * .5, H / 2 + Math.sin(a + .3) * l * .5, H / 2 + Math.cos(a) * l, H / 2 + Math.sin(a) * l); g.stroke(); }
  for (let p = 0; p < 3; p++) for (let i = 0; i < 150; i++) { const a = r() * TAU, R = Math.sqrt(r()) * H * (.40 + .055 * Math.sin(a * 5 + 1) + .03 * Math.sin(a * 9)), x = H / 2 + Math.cos(a) * R, y = H / 2 + Math.sin(a) * R; leaf(x, y, a + r.range(-1, 1), r.range(24, 38), r.range(7, 11), [.55, .76, .96][p] * r.range(.88, 1.06)); } g.restore();
  // araucaria branch, H..N, 0..H: the stem runs left to right, clothed in overlapping scale leaves, with side ropes
  g.save(); g.beginPath(); g.rect(H + 3, 3, H - 6, H - 6); g.clip(); const rope = (x0, y0, x1, y1, bend, w0, w1) => { const n = 46, L = Math.hypot(x1 - x0, y1 - y0), P = t => [lerp(x0, x1, t) + bend * Math.sin(t * Math.PI) * -(y1 - y0) / L, lerp(y0, y1, t) + bend * Math.sin(t * Math.PI) * (x1 - x0) / L]; for (let i = 0; i < n; i++) { const t = i / n, a = P(t), b = P(t + .02), d = Math.atan2(b[1] - a[1], b[0] - a[0]), w = lerp(w0, w1, t); for (const s of [-1, 1, -.45, .45, 0]) leaf(a[0], a[1], d + s * .85, w * 1.5, w * .34, (.62 + .3 * t) * (Math.abs(s) === 1 ? .8 : s === 0 ? 1.08 : .98) * r.range(.9, 1.1)); } };
  for (const [t, s, l] of [[.3, 1, .3], [.36, -1, .3], [.52, 1, .3], [.58, -1, .28], [.72, 1, .22], [.77, -1, .2]]) { const x = H + H * t, y = H / 2; rope(x, y, x + H * l * .8, y + s * H * l * .85, -s * 18, 23, 15); } rope(H + 6, H / 2, N - 46, H / 2, 0, 25, 21); g.restore();
  // barks: horizontal plates; and vertical furrows
  const im = g.createImageData(H, H); for (let k = 0; k < 2; k++) { for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const u = x / H * TAU, v = y / H * TAU, w = Math.sin(u * 3 + Math.sin(v * 2) * 1.2) * .6 + Math.sin(u * 7 + v * 3) * .25; let s; if (k === 0) { const row = v * 9 / TAU * 2 + w * .32, ri = Math.floor(row), f = row - ri, c = u * 5 / TAU + ((ri % 18 + 18) % 18) * .37 + .12 * Math.sin(v * 5), cf = c - Math.floor(c); s = .86 - .4 * smooth(.16, 0, Math.min(f, 1 - f)) - .3 * smooth(.08, 0, Math.min(cf, 1 - cf)); } else s = .82 - .26 * smooth(.35, .95, Math.sin(u * 9 + Math.sin(v * 3 + u * 2) * 1.4)) + .08 * Math.sin(v * 21 + u * 6); s += (r() - .5) * .1; const q = (y * H + x) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = clamp(s) * 255; im.data[q + 3] = 255; } g.putImageData(im, k * H, H); }
  const d = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4); for (let i = 0; i < N * N * 4; i += 4) { const a = d[i + 3]; out[i] = a > 8 ? d[i] : 178; out[i + 1] = a > 8 ? d[i + 1] : 174; out[i + 2] = a > 8 ? d[i + 2] : 160; out[i + 3] = a; }
  const t = new THREE.DataTexture(out, N, N); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}
export const LEAF = {
  vertexColors: true, flatShading: false, side: THREE.DoubleSide, wind: .03, ash: .9, key: 'leaf', map: paint(), alphaTest: .42, noflip: 1,
  vpars: 'varying vec3 vNW; varying float vLeaf;', vert: `{ mat3 q=mat3(1.);
    #ifdef USE_INSTANCING
      q=mat3(instanceMatrix);
    #endif
    vNW=normalize(q*normal); vLeaf=step(uv.y,.5); transformed+=vLeaf*uWind*.05*vec3(sin(uTime*3.1+position.x*3.+position.y*5.),sin(uTime*2.7+position.z*4.),cos(uTime*3.4+position.y*4.+position.x*2.)); }`,
  fpars: 'varying vec3 vNW; varying float vLeaf;',
  frag: `wN=normalize(vNW); { vec2 dx=dFdx(vMapUv)*1024., dy=dFdy(vMapUv)*1024.; float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); diffuseColor.a=vLeaf>.5?diffuseColor.a*(1.+lod*.28):1.; float cd=distance(vWP,cameraPosition); if(vLeaf>.5&&cd<5.5&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))>smoothstep(2.2,5.5,cd)) discard; }`,
  post: `{ vec3 V=normalize(vWP-cameraPosition); float b=pow(max(dot(V,uSunDir),0.),5.)*vLeaf; outgoingLight+=diffuseColor.rgb*uFogB*b*.55; }`,
};
export const leafMat = mat(LEAF);

/** builds one plant: smooth tubes for wood and two-sided cards for leaves */
class Plant {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.c = []; this.u = []; }
  v(p, n, c, u, w) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.u.push(u, w); }
  wood(pts, sides, k, k1, bark = 1, rep = 1) {
    const R = []; let len = 0; k = col(k); k1 = col(k1 ?? k); for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), t = new THREE.Vector3().crossVectors(s, d); if (i) len += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
      R.push(Array.from({ length: sides + 1 }, (_, j) => { const q = j / sides * TAU, x = Math.cos(q), y = Math.sin(q), n = [s.x * x + t.x * y, s.y * x + t.y * y, s.z * x + t.z * y]; return { p: [p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, u: j / sides * rep, w: len }; })); }
    const c = pts.map((_, i) => mixc(k, k1, i / (pts.length - 1))), f = (q, i, u, w) => this.v(q.p, q.n, c[i], bark * .5 + .004 + clamp(u) * .492, .504 + clamp(w) * .492);
    for (let i = 0; i < pts.length - 1; i++) { const span = clamp((R[i + 1][0].w - R[i][0].w) / 2.2, .1, 1); for (let j = 0; j < sides; j++) { const A = R[i][j], B = R[i][j + 1], C = R[i + 1][j + 1], D = R[i + 1][j]; f(B, i, B.u, 0); f(A, i, A.u, 0); f(D, i + 1, D.u, span); f(B, i, B.u, 0); f(D, i + 1, D.u, span); f(C, i + 1, C.u, span); } }
  }
  /** a square of leaves; n is the crown's own outward direction, so the whole tree is lit as one volume */
  spray(p, s, n, k, face = .5) {
    const r = this.r, d = new THREE.Vector3(n[0] * face + r.range(-1, 1) * .8, n[1] * face + r.range(-.5, 1) * .8, n[2] * face + r.range(-1, 1) * .8).normalize(), a = new THREE.Vector3(r() - .5, r() - .5, r() - .5).cross(d).normalize().multiplyScalar(s / 2), b = new THREE.Vector3().crossVectors(d, a), f = r() < .5 ? 0 : .5, q = (x, y) => [p[0] + a.x * x + b.x * y, p[1] + a.y * x + b.y * y, p[2] + a.z * x + b.z * y], e = .006; k = col(k);
    const V = (x, y) => this.v(q(x, y), n, k, f ? .5 - e - (x + 1) / 2 * (.5 - 2 * e) : e + (x + 1) / 2 * (.5 - 2 * e), e + (y + 1) / 2 * (.5 - 2 * e)); V(-1, -1); V(1, -1); V(1, 1); V(-1, -1); V(1, 1); V(-1, 1);
  }
  /** a ribbon carrying the painted branch, bent along pts; roll turns it about its own length */
  frond(pts, w, roll, n, k0, k1) {
    const P = pts.map(p => new THREE.Vector3(...p)), S = P.map((p, i) => { const d = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(); return s.applyAxisAngle(d, roll).multiplyScalar(w / 2); }); k0 = col(k0); k1 = col(k1);
    const m = P.length - 1, V = (i, s) => { const p = P[i], q = S[i], t = i / m; this.v([p.x + q.x * s, p.y + q.y * s, p.z + q.z * s], n(t), mixc(k0, k1, t), .505 + t * .49, .25 + s * .243); }; for (let i = 0; i < m; i++) { V(i, -1); V(i, 1); V(i + 1, 1); V(i, -1); V(i + 1, 1); V(i + 1, -1); }
  }
  /** leaves over a set of soft masses [x,y,z,rx,ry] around a crown centre */
  crown(masses, per, size, k, kb, mid, tall) {
    const r = this.r, lo = Math.min(...masses.map(m => m[1] - m[4])), hi = Math.max(...masses.map(m => m[1] + m[4])); for (const [x, y, z, a, b] of masses) for (let i = 0; i < per; i++) {
      const u = r.range(-.75, 1), t = r() * TAU, s = Math.sqrt(Math.max(0, 1 - u * u)), e = i % 4 === 0 ? .45 : r.range(.72, .98), d = [Math.cos(t) * s, u, Math.sin(t) * s], p = [x + d[0] * a * e, y + d[1] * b * e, z + d[2] * a * e], o = [p[0], (p[1] - mid) / tall, p[2]], l = Math.hypot(...o) || 1, n = [o[0] / l * .55 + d[0] * .45, o[1] / l * .55 + d[1] * .5 + .22, o[2] / l * .55 + d[2] * .45], L = Math.hypot(...n) || 1;
      const light = clamp(.12 + .5 * smooth(-.7, .9, d[1]) + .32 * (p[1] - lo) / (hi - lo) + (e < .5 ? -.3 : .1) + r.range(-.14, .14)); this.spray(p, size * r.range(.8, 1.2), n.map(v => v / L), mixc(kb, k, light)); }
  }
  geometry() { const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', this.p, 3); F('normal', this.n, 3); F('color', this.c, 3); F('uv', this.u, 2); return g; }
}
const NEEDLE = '#2f4a30', TIP = '#7c9a55';

/** araucaria: a straight plated trunk and an umbrella of rope-like branches in whorls */
export function araucaria(seed, lod) {
  const c = new Plant(seed), r = c.r, T = 14, bx = r.range(-.4, .4), at = t => [bx * t * t, T * t, bx * .6 * Math.sin(t * 2)], tr = []; for (let i = 0, n = [9, 4, 2][lod]; i <= n; i++) { const t = i / n; tr.push([...at(t * .97), lerp(.46, .1, Math.pow(t, .9)) + (t < .02 ? .16 : 0)]); } c.wood(tr, [12, 6, 4][lod], '#a2948a', '#8a7a6c', 0);
  const wh = [8, 7, 4][lod], nb = [13, 10, 7][lod]; for (let w = 0; w < wh; w++) { const f = w / (wh - 1), y = lerp(.72, .985, f), R = lerp(3.3, 1.5, f * f) * (1 + .3 * Math.sin(f * Math.PI)) * r.range(.94, 1.06), up = lerp(-.75, .75, f), a0 = r() * TAU;
    for (let i = 0; i < nb; i++) { if (r() < .07) continue; const a = a0 + i / nb * TAU + r.range(-.14, .14), l = R * r.range(.82, 1.1), ca = Math.cos(a), sa = Math.sin(a), o = at(y), q = (t, u) => [o[0] + ca * l * t, o[1] + u, o[2] + sa * l * t], tint = r.range(.85, 1.18), n = t => { const v = new THREE.Vector3(ca * (.3 + t * .4), .75 + f * .35 - (1 - f) * .15, sa * (.3 + t * .4)).normalize(); return [v.x, v.y, v.z]; };
      const pts = lod === 2 ? [q(.0, 0), q(1.02, up * .5 + .35)] : [q(.02, 0), q(.4, up * .3 - .16), q(.75, up * .62 - .06), q(1.04, up + .5)], k0 = shade(NEEDLE, tint * lerp(.75, 1.05, f)), k1 = shade(TIP, tint * lerp(.8, 1.1, f)), W = [1.25, 1.6, 2.5][lod]; c.frond(pts, W, lod ? (i % 2 ? 1 : -1) * r.range(.4, .75) : r.range(-.25, .25), n, k0, k1); if (lod === 0) c.frond(pts, W * .72, 1.35 + r.range(-.2, .2), n, shade(k0, .92), shade(k1, .92)); } }
  return c;
}
export function youngAraucaria(seed, lod) {
  const c = new Plant(seed), r = c.r, T = 5.4; c.wood([[0, 0, 0, .17], [0, T * .5, 0, .1], [0, T, 0, .03]], lod ? 4 : 8, '#8a7a6c', '#5d6a42', 0); const wh = lod ? 6 : 11, nb = lod ? 6 : 9;
  for (let w = 0; w < wh; w++) { const f = w / (wh - 1), y = lerp(.55, T * .98, f), R = lerp(1.85, .35, Math.pow(f, 1.1)), a0 = r() * TAU; for (let i = 0; i < nb; i++) { const a = a0 + i / nb * TAU, l = R * r.range(.85, 1.12), ca = Math.cos(a), sa = Math.sin(a), k = r.range(.88, 1.2), n = () => { const v = new THREE.Vector3(ca * .7, .7, sa * .7).normalize(); return [v.x, v.y, v.z]; }, pts = lod ? [[0, y, 0], [ca * l, y + .3, sa * l]] : [[0, y, 0], [ca * l * .55, y - .02 + f * .2, sa * l * .55], [ca * l, y + .32 + f * .2, sa * l]]; c.frond(pts, lod ? 1.1 : .78, 0, n, shade(NEEDLE, k), shade(TIP, k * 1.05)); if (!lod) c.frond(pts, .55, 1.4, n, shade(NEEDLE, k), shade(TIP, k)); } }
  return c;
}
/** southern beeches: layered crowns on leaning, forked trunks */
export function beech(seed, lod, style) {
  const c = new Plant(seed), r = c.r, tab = style === 'coihue', T = tab ? 11.5 : 8, [k, kb] = tab ? ['#8ba04c', '#2b4024'] : style === 'red' ? ['#e07a38', '#7c2a1c'] : ['#eeb548', '#94521f'], lean = r.range(-.9, .9), at = t => [lean * t * t, T * t, Math.sin(t * 3) * .35];
  const tr = [], n = [7, 3, 2][lod]; for (let i = 0; i <= n; i++) { const t = i / n; tr.push([...at(t * .93), lerp(.33, .05, Math.pow(t, .85)) + (i ? 0 : .1)]); } c.wood(tr, [10, 6, 4][lod], '#8f857a', '#6d5d50'); const M = [], m = tab ? 9 : 10;
  for (let i = 0; i < m; i++) { const f = i / (m - 1), y = lerp(tab ? .4 : .38, .97, f), a = i * 2.4 + r() * .8, R = (tab ? lerp(2.7, .3, f) : 1.75 * Math.sin(lerp(.85, 2.95, f))) * r.range(.75, 1.15), o = at(y), s = (tab ? lerp(1.75, 1.05, f) : lerp(1.45, 1.0, f)) * r.range(.9, 1.15), p = [o[0] + Math.cos(a) * R, T * y, o[2] + Math.sin(a) * R]; M.push([...p, s, s * (tab ? .5 : .8)]); if (lod < 2) { const b = at(y * .78); c.wood([[...b, .1], [lerp(b[0], p[0], .55), lerp(b[1], p[1], .7), lerp(b[2], p[2], .55), .055], [...p, .02]], lod ? 3 : 5, '#85796d', '#6d5d50'); } }
  if (!tab) M.push([...at(.68), 1.35, 1.5]); c.crown(M, [46, 16, 6][lod], [.76, 1.2, 1.95][lod], k, kb, T * .68, tab ? .8 : 1.1); return c;
}
/** álamo: a feathered flame of small gold leaves on steep branches */
export function alamo(seed, lod) {
  const c = new Plant(seed), r = c.r, T = 13.5; c.wood([[0, 0, 0, .3], [.05, T * .3, 0, .2], [0, T * .92, 0, .03]], lod ? 5 : 9, '#a39a88', '#8a7a5c'); const n = [22, 14, 7][lod], M = [];
  for (let i = 0; i < n; i++) { const f = i / (n - 1), y = lerp(1.9, T - .9, f), w = .95 * Math.pow(Math.sin(lerp(.5, 2.98, Math.pow(f, .85))), .8), a = i * 2.4, R = w * .5; M.push([Math.cos(a) * R, y, Math.sin(a) * R, w * .75, [1.15, 1.35, 2][lod]]); if (!lod) c.wood([[0, y - 1.3, 0, .045], [Math.cos(a) * R * 1.3, y, Math.sin(a) * R * 1.3, .012]], 4, '#8a7a5c'); }
  c.crown(M, [34, 13, 6][lod], [.5, .85, 1.5][lod], '#efc25a', '#94651f', T * .5, 3.4); return c;
}
export function shrub(seed, lod, style) {
  const c = new Plant(seed), r = c.r, [k, kb, fl] = { nirre: ['#d0643a', '#6d2a1e'], michay: ['#6f8a4a', '#2a3a24', '#eeb93a'], chilco: ['#7a9a50', '#30452a', '#c8264e'] }[style], M = []; for (let i = 0; i < 5; i++) { const a = i * 2.4, R = i ? r.range(.3, .58) : 0, s = r.range(.42, .62), y = r.range(.5, .95); M.push([Math.cos(a) * R, y, Math.sin(a) * R, s, s * .85]); if (!lod) c.wood([[0, 0, 0, .035], [Math.cos(a) * R * .8, y, Math.sin(a) * R * .8, .01]], 4, '#6d5d50'); }
  c.crown(M, lod ? 5 : 17, lod ? .78 : .46, k, kb, .7, 1); if (fl && !lod) for (let i = 0; i < 26; i++) { const m = r.pick(M), a = r() * TAU, u = r.range(-.2, 1), s = Math.sqrt(1 - u * u); c.spray([m[0] + Math.cos(a) * s * m[3], m[1] + u * m[4], m[2] + Math.sin(a) * s * m[3]], .13, [Math.cos(a) * s, u, Math.sin(a) * s], fl); } return c;
}
