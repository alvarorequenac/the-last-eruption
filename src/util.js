// Maths, noise and a small "clay" geometry builder that every model in the game is made with.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}

function hash2(ix, iy) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) { // value noise, -1..1
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}
export function fbm(x, y, o = 4) {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) { s += a * noise(x, y); const nx = x * 1.6 + y * 1.2 + 17.3; y = y * 1.6 - x * 1.2 + 9.1; x = nx; a *= .5; }
  return s;
}
export const ridge = (x, y, o = 4) => {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x, y)); s += a * n * n; x = x * 2.03 + 31.7; y = y * 2.03 + 11.9; a *= .5; }
  return s;
};

export function catmull(pts, per = 8) { // [[x,z],...] -> dense polyline
  const out = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, k) => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[n - 1].slice());
  return out;
}
export function segDist(line, x, z) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz + 1e-9));
    const ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// sRGB hex -> linear [r,g,b]
const _c = new THREE.Color(), hexCache = new Map();
export function col(hex) {
  if (Array.isArray(hex)) return hex;
  let v = hexCache.get(hex);
  if (!v) { _c.set(hex); v = [_c.r, _c.g, _c.b]; hexCache.set(hex, v); }
  return v;
}
export const mixc = (a, b, t) => { a = col(a); b = col(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
export const shade = (a, k) => { a = col(a); return [a[0] * k, a[1] * k, a[2] * k]; };

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _n = V();

/** Collects flat-coloured triangles. Everything handmade in the world goes through here. */
export class Clay {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.m = null; this.r = rng(seed); }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
    return this;
  }
  mat(m) { this.m = m; return this; }
  tri(a, b, c, k, kb, kc) {
    const q = [a, b, c].map(v => { const w = V(v[0], v[1], v[2]); return this.m ? w.applyMatrix4(this.m) : w; });
    _n.crossVectors(_a.subVectors(q[1], q[0]), _b.subVectors(q[2], q[0])).normalize();
    const cs = [col(k), col(kb ?? k), col(kc ?? k)];
    for (let i = 0; i < 3; i++) { this.p.push(q[i].x, q[i].y, q[i].z); this.n.push(_n.x, _n.y, _n.z); this.c.push(...cs[i]); }
  }
  quad(a, b, c, d, k, ktop) { this.tri(a, b, c, k, k, ktop ?? k); this.tri(a, c, d, k, ktop ?? k, ktop ?? k); }
  /** box centred on x,z with its base at y */
  box(x, y, z, w, h, d, k, taper = 1) {
    const a = w / 2, b = d / 2, A = a * taper, B = b * taper, t = y + h;
    const P = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [x - A, t, z - B], [x + A, t, z - B], [x + A, t, z + B], [x - A, t, z + B]];
    const q = (i, j, l, m) => this.quad(P[i], P[j], P[l], P[m], k);
    q(1, 0, 4, 5); q(3, 2, 6, 7); q(0, 3, 7, 4); q(2, 1, 5, 6); q(7, 6, 5, 4); q(0, 1, 2, 3);
  }
  /** tapered tube between two points */
  limb(p0, p1, r0, r1, sides, k, k1, cap = true) {
    const d = V(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
    const u = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), s = V().crossVectors(d, u).normalize(), t = V().crossVectors(s, d);
    const ring = (p, r) => Array.from({ length: sides }, (_, i) => { const a = i / sides * TAU, c = Math.cos(a) * r, e = Math.sin(a) * r; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e]; });
    const A = ring(p0, r0), B = ring(p1, r1);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (r1 > .001) this.quad(A[j], A[i], B[i], B[j], k, k1); else this.tri(A[j], A[i], p1, k, k, k1 ?? k);
      if (cap && r1 > .001) this.tri(B[j], B[i], p1, k1 ?? k);
    }
  }
  tube(pts, rs, sides, k, k1) {
    for (let i = 0; i < pts.length - 1; i++) { const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1); this.limb(pts[i], pts[i + 1], rs[i], rs[i + 1], sides, k1 ? mixc(k, k1, t0) : k, k1 ? mixc(k, k1, t1) : k, i === pts.length - 2); }
  }
  /** stacked ellipses: [y, rx, rz, colour, ox, oz] - used for bodies, clothes, pots */
  loft(rings, sides, flip = false) {
    const pts = rings.map(([y, rx, rz, , ox = 0, oz = 0]) => Array.from({ length: sides }, (_, i) => { const a = (i + .5) / sides * TAU; return [ox + Math.cos(a) * rx, y, oz + Math.sin(a) * rz]; }));
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.quad(pts[r][j], pts[r][i], pts[r + 1][i], pts[r + 1][j], rings[r][3]); }
    const top = rings[rings.length - 1], bot = rings[0];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri(pts[rings.length - 1][j], pts[rings.length - 1][i], [top[4] || 0, top[0], top[5] || 0], top[3]);
      this.tri(pts[0][i], pts[0][j], [bot[4] || 0, bot[0], bot[5] || 0], bot[3]);
    }
  }
  /** jittered icosphere. k = top colour, kb = underside colour */
  blob(x, y, z, rx, ry, rz, k, kb, detail = 1, jit = .16) {
    const g = icoTris(detail), sd = this.r() * 99;
    const cache = new Map(), f = v => {
      const key = v.join(); let o = cache.get(key);
      if (!o) { const j = 1 + jit * noise(v[0] * 2.1 + sd, v[1] * 2.1 + v[2] * 3.3 + sd * 1.7) * 1.3; o = [x + v[0] * rx * j, y + v[1] * ry * j, z + v[2] * rz * j]; cache.set(key, o); }
      return o;
    };
    kb = kb ?? k;
    for (const [a, b, c] of g) this.tri(f(a), f(b), f(c), mixc(kb, k, smooth(-.7, .8, a[1])), mixc(kb, k, smooth(-.7, .8, b[1])), mixc(kb, k, smooth(-.7, .8, c[1])));
  }
  /** loose leaf triangles over an ellipsoid so foliage has a broken silhouette */
  leaves(x, y, z, rx, ry, rz, n, size, k, kb) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s], e = .92 + r() * .22;
      const p = [x + d[0] * rx * e, y + d[1] * ry * e, z + d[2] * rz * e], q = size * (.6 + r() * .8);
      const o = () => (r() - .5) * 2 * q;
      const c = mixc(kb, k, clamp(u * .5 + .5 + (r() - .5) * .3));
      this.tri([p[0] + o(), p[1] + o() * .6, p[2] + o()], [p[0] + o(), p[1] + o() * .6, p[2] + o()], [p[0] + d[0] * q * 1.2, p[1] + d[1] * q + o() * .3, p[2] + d[2] * q * 1.2], c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
  get tris() { return this.p.length / 9; }
}

const icoCache = [];
export function icoTris(d) {
  if (icoCache[d]) return icoCache[d];
  const g = new THREE.IcosahedronGeometry(1, d === 0 ? 0 : d), p = g.attributes.position, o = [];
  const rd = v => Math.round(v * 1e4) / 1e4;
  for (let i = 0; i < p.count; i += 3) o.push([0, 1, 2].map(k => [rd(p.getX(i + k)), rd(p.getY(i + k)), rd(p.getZ(i + k))]));
  return icoCache[d] = o;
}
