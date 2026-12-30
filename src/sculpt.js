// Sculpting: shapes are blended distance fields, turned into smooth skinned meshes once at load.
import * as THREE from 'three';
import { clamp, lerp, col } from './util.js';

// --- shapes: each returns a function (x,y,z) -> signed distance ----------------------------------------------
const { sqrt, abs, min, max } = Math, len2 = (a, b) => sqrt(a * a + b * b), len3 = (a, b, c) => sqrt(a * a + b * b + c * c), bound = (f, x, y, z, r) => { f.b = [x, y, z, r]; return f; }; // b: a sphere that holds the shape
export const ell = (cx, cy, cz, rx, ry = rx, rz = rx) => bound((x, y, z) => {
  x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz; const a = len3(x, y, z); if (a < 1e-6) return -min(rx, ry, rz);
  return a * (a - 1) / len3(x / rx, y / ry, z / rz);
}, cx, cy, cz, max(rx, ry, rz));
/** tapered capsule; fz < 1 flattens it front to back */
export const cone = (a, b, ra, rb = ra, fz = 1) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = (b[2] - a[2]) / fz, L = bx * bx + by * by + bz * bz || 1e-9;
  return bound((x, y, z) => { x -= a[0]; y -= a[1]; z = (z - a[2]) / fz; let t = (x * bx + y * by + z * bz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; return (len3(x - bx * t, y - by * t, z - bz * t) - ra - (rb - ra) * t) * (fz < 1 ? fz + (1 - fz) * .5 : 1); }, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + max(ra, rb));
};
export const box = (c, h, r = .01, ry = 0, rx = 0) => {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
  return bound((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let u = x * cy - z * sy, w = x * sy + z * cy; const v = y * cx + w * sx; w = -y * sx + w * cx; const a = Math.abs(u) - h[0] + r, b = Math.abs(v) - h[1] + r, d = Math.abs(w) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }, ...c, Math.hypot(...h));
};
/** a run of tapered capsules: pts [[x,y,z,r],...] */
export const rope = (pts, fz = 1) => { const s = []; for (let i = 0; i < pts.length - 1; i++) s.push(cone(pts[i], pts[i + 1], pts[i][3], pts[i + 1][3], fz)); let c = [0, 0, 0], R = 0; for (const p of pts) for (let i = 0; i < 3; i++) c[i] += p[i] / pts.length; for (const p of pts) R = max(R, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + p[3]); return bound((x, y, z) => { let d = 9; for (const f of s) d = min(d, f(x, y, z)); return d; }, ...c, R); };
/** stacked ellipses with a smooth profile: rings [y, rx, rz, oz, ox] from bottom to top */
export const turned = (rings, r = .012) => {
  const n = rings.length, y0 = rings[0][0] + r, y1 = rings[n - 1][0] - r;
  return (x, y, z) => {
    const v = clamp(y, y0, y1); let i = 0; while (i < n - 2 && v > rings[i + 1][0]) i++; const A = rings[i], B = rings[i + 1]; let t = clamp((v - A[0]) / (B[0] - A[0])); t = t * .45 + t * t * (3 - 2 * t) * .55;
    const rx = lerp(A[1], B[1], t) - r, rz = lerp(A[2], B[2], t) - r, u = x - lerp(A[4] || 0, B[4] || 0, t), w = z - lerp(A[3] || 0, B[3] || 0, t);
    const a = Math.hypot(u / rx, w / rz), d = a < 1e-6 ? -Math.min(rx, rz) : a * (a - 1) / Math.hypot(u / (rx * rx), w / (rz * rz)), e = Math.max(y0 - y, y - y1);
    return (e > 0 ? Math.hypot(Math.max(d, 0), e) : Math.max(d, Math.max(y0 - y, y - y1))) - r;
  };
};
export const ring = (c, R, r, fz = 1, tilt = 0) => { const k = Math.cos(tilt), s = Math.sin(tilt); return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const v = y * k + z * s, w = (-y * s + z * k) / fz; return Math.hypot(Math.hypot(x, w) - R, v) - r; }; };

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

/** one material-coloured piece of a figure. Shapes blend inside a layer, and simply overlap between layers. */
export class Layer {
  constructor(o) { this.ops = []; this.M = null; Object.assign(this, { cell: .014, soft: .022, pat: 0, bones: ['chest'] }, o); }
  /** following shapes are given in the space of this matrix (a bone's rest pose) */
  in(M, s = 1) { this.M = M ? M.clone().invert().elements : null; this.S = s; return this; }
  _b(f) { if (!f.b) return null; if (!this.M) return f.b; const v = new THREE.Vector3(f.b[0], f.b[1], f.b[2]).applyMatrix4(new THREE.Matrix4().fromArray(this.M).invert()); return [v.x, v.y, v.z, f.b[3] * this.S]; }
  _f(f) { const e = this.M, S = this.S; return e ? (x, y, z) => S * f(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]) : f; }
  add(f, k = .02) { this.ops.push([0, this._f(f), k, this._b(f)]); return this; }
  cut(f, k = .01) { this.ops.push([1, this._f(f), k]); return this; }
  keep(f, k = .01) { this.ops.push([2, this._f(f), k]); return this; }
  /** fine relief: f returns metres to add to the surface */
  relief(f) { this.ops.push([3, this._f(f), 0]); return this; }
  sd(x, y, z) { let d = 9; for (const [t, f, k, b] of this.ops) { if (t === 0 && b && d < 9) { const r = d + k + b[3], p = x - b[0], q = y - b[1], s = z - b[2]; if (r > 0 && p * p + q * q + s * s > r * r) continue; } if (t === 3) { if (d < .06 && d > -.06) d -= f(x, y, z); continue; } const v = f(x, y, z); d = t === 0 ? (k > 0 ? smin(d, v, k) : Math.min(d, v)) : -smin(-d, t === 1 ? v : -v, k); } return d; }
}

/** surface nets over the blocks that touch the surface */
function polygonise(L, lo, hi) {
  const c = L.cell, B = 6, bs = c * B; let a = [9, 9, 9], b = [-9, -9, -9]; const act = [];
  for (let z = lo[2]; z < hi[2]; z += bs) for (let y = lo[1]; y < hi[1]; y += bs) for (let x = lo[0]; x < hi[0]; x += bs) if (Math.abs(L.sd(x + bs / 2, y + bs / 2, z + bs / 2)) < bs * 1.5) { act.push([x, y, z]); a = [Math.min(a[0], x), Math.min(a[1], y), Math.min(a[2], z)]; b = [Math.max(b[0], x + bs), Math.max(b[1], y + bs), Math.max(b[2], z + bs)]; }
  if (!act.length) return { P: [], I: [] };
  const n = [0, 1, 2].map(i => Math.round((b[i] - a[i]) / c) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(NaN), id = (i, j, k) => i + nx * (j + ny * k);
  for (const q of act) { const [i0, j0, k0] = [0, 1, 2].map(i => Math.round((q[i] - a[i]) / c)); for (let k = k0; k <= k0 + B; k++) for (let j = j0; j <= j0 + B; j++) for (let i = i0; i <= i0 + B; i++) { const m = id(i, j, k); if (D[m] !== D[m]) D[m] = L.sd(a[0] + i * c, a[1] + j * c, a[2] + k * c); } }
  const V = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], e = c * .35;
  const grad = (x, y, z) => { const g = [L.sd(x + e, y, z) - L.sd(x - e, y, z), L.sd(x, y + e, z) - L.sd(x, y - e, z), L.sd(x, y, z + e) - L.sd(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
  const co = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], ed = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], d = new Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0, bad = false; for (let q = 0; q < 8; q++) { d[q] = D[id(i + co[q][0], j + co[q][1], k + co[q][2])]; if (d[q] !== d[q]) { bad = true; break; } if (d[q] < 0) s++; } if (bad || s === 0 || s === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [p, q] of ed) if (d[p] < 0 !== d[q] < 0) { const t = d[p] / (d[p] - d[q]); x += lerp(co[p][0], co[q][0], t); y += lerp(co[p][1], co[q][1], t); z += lerp(co[p][2], co[q][2], t); m++; }
    x = a[0] + (i + x / m) * c; y = a[1] + (j + y / m) * c; z = a[2] + (k + z / m) * c; let g; for (let it = 0; it < 2; it++) { g = grad(x, y, z); const v = clamp(L.sd(x, y, z) / Math.max(g[3], .4), -c * .6, c * .6); x -= g[0] * v; y -= g[1] * v; z -= g[2] * v; } g = grad(x, y, z);
    V[id(i, j, k)] = P.length; P.push([x, y, z, g[0], g[1], g[2]]);
  }
  const quad = (p, q, r, s, f) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; if (f) I.push(p, q, r, p, r, s); else I.push(p, r, q, p, s, r); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = D[id(i, j, k)]; if (v !== v) continue; const w = v < 0;
    const X = D[id(i + 1, j, k)], Y = D[id(i, j + 1, k)], Z = D[id(i, j, k + 1)];
    if (X === X && X < 0 !== w) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], w);
    if (Y === Y && Y < 0 !== w) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], w);
    if (Z === Z && Z < 0 !== w) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], w);
  }
  return { P, I };
}

/**
 * layers -> one skinned geometry. bones: name -> {i, seg:[a,b], r}. A vertex follows the nearest of its layer's bones,
 * with a soft hand-over at the joints. Creases where pieces meet are darkened from the field itself.
 */
export const tap = { log: null, play: null }; // lets other threads do the work: see workshop.js
export function sculpt(layers, bones, lo = [-.85, -.03, -.55], hi = [.85, 2.05, .55]) {
  if (tap.play?.length) return dressed(tap.play.shift());
  const pos = [], nor = [], colr = [], si = [], sw = [], pat = [], idx = [];
  const built = layers.map(L => { const m = polygonise(L, lo, hi), b = [9, 9, 9, -9, -9, -9]; for (const p of m.P) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], p[i]); b[i + 3] = Math.max(b[i + 3], p[i]); } return { L, m, b }; });
  const near = (x, y, z, skip) => { let d = .2; for (const q of built) { if (q === skip) continue; const b = q.b; if (x < b[0] - .1 || y < b[1] - .1 || z < b[2] - .1 || x > b[3] + .1 || y > b[4] + .1 || z > b[5] + .1) continue; d = Math.min(d, q.L.sd(x, y, z)); } return d; };
  for (const q of built) {
    const { L, m } = q, base = pos.length / 3, bs = L.bones.map(n => bones[n]), hid = [];
    m.P.forEach((p, vi) => {
      const [x, y, z, nx, ny, nz] = p; pos.push(x, y, z); nor.push(nx, ny, nz); hid[vi] = L.see ? false : near(x, y, z, q) < -.03;
      let o = 0; for (const [h, w] of [[.03, 9], [.1, 3.4]]) o += Math.max(0, h - near(x + nx * h, y + ny * h, z + nz * h, null)) * w; o = clamp(1 - o * (L.pat === 3 ? .5 : .85), .38, 1); o *= .9 + .1 * ny;
      const k = col(typeof L.color === 'function' ? L.color(x, y, z) : L.color); colr.push(k[0] * o, k[1] * lerp(o, 1, .0), k[2] * o); pat.push(L.pat);
      const ds = bs.map(b => { const [a, e] = b.seg, dx = e[0] - a[0], dy = e[1] - a[1], dz = e[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9)); return [b.i, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - b.r]; }).sort((a, b) => a[1] - b[1]).slice(0, 4);
      const w = ds.map(v => Math.exp(-(v[1] - ds[0][1]) / L.soft)), W = w.reduce((a, b) => a + b, 0); for (let i = 0; i < 4; i++) { si.push(ds[i]?.[0] ?? 0); sw.push((w[i] ?? 0) / W); }
    });
    for (let i = 0; i < m.I.length; i += 3) { const [a, b, c] = [m.I[i], m.I[i + 1], m.I[i + 2]]; if (hid[a] && hid[b] && hid[c]) continue; idx.push(base + a, base + b, base + c); }
  }
  const f = a => Float32Array.from(a), d = { pos: f(pos), nor: f(nor), col: f(colr), pat: f(pat), sw: f(sw), si: Uint16Array.from(si), idx: Uint32Array.from(idx) }; tap.log?.push(d); return dressed(d);
}
function dressed(d) { const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(a, s)); F('position', d.pos, 3); F('normal', d.nor, 3); F('color', d.col, 3); F('aRest', d.pos.slice(), 3); F('aPat', d.pat, 1); F('skinWeight', d.sw, 4); F('skinIndex', d.si, 4); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); return g; }
