// Runtime ground: cached height grid, trail grading, walkable platforms and colliders.
import { NEAR, MID, lagoonQ, PATHS, height, riverDist, riverBed, riverX, WATER, DEPOSIT, LAGOON, pathDist, lavaDist } from './layout.js';
import { clamp, smooth, lerp } from './util.js';

const C = NEAR.cell, NX = (NEAR.x1 - NEAR.x0) / C + 1, NZ = (NEAR.z1 - NEAR.z0) / C + 1;
const K = MID.cell, MX = (MID.x1 - MID.x0) / K + 1, MZ = (MID.z1 - MID.z0) / K + 1, inside = (x, z, m = 0) => x > NEAR.x0 + m && x < NEAR.x1 - m && z > NEAR.z0 + m && z < NEAR.z1 - m;
const S = .25, PROP = { kind: 'wood' }, STONE = { kind: 'gravel' };
export const World = {
  NX, NZ, H: new Float32Array(NX * NZ), MX, MZ, M: new Float32Array(MX * MZ), inside, circles: [], boxes: [], platforms: [], after: false, cells: new Map(), vox: [new Set(), new Set()], tops: [new Map(), new Map()], mounds: [new Map(), new Map()], eye: new Set(), wall: new Set(),

  build() {
    const H = this.H;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = height(NEAR.x0 + i * C, NEAR.z0 + j * C);
    const M = this.M; for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const x = MID.x0 + i * K, z = MID.z0 + j * K; if (!inside(x, z, K)) M[j * MX + i] = height(x, z); }
    // Trails are cut and filled the way people make them: a smooth long profile with worn shoulders.
    for (const p of PATHS) {
      const L = p.line; let y = L.map(q => this.gridHeight(q[0], q[1]));
      const wet = L.map(q => riverDist(q[0], q[1]) < 13);
      for (let k = 0; k < 220; k++) y = y.map((v, i) => i === 0 || i === y.length - 1 || wet[i] ? v : (y[i - 1] + v * 2 + y[i + 1]) / 4);
      p.y = y; p.wet = wet;
      const minX = Math.min(...L.map(q => q[0])) - 12, maxX = Math.max(...L.map(q => q[0])) + 12, minZ = Math.min(...L.map(q => q[1])) - 12, maxZ = Math.max(...L.map(q => q[1])) + 12;
      for (const [H, B, C, NX, NZ] of [[this.H, NEAR, NEAR.cell, this.NX, this.NZ], [M, MID, K, MX, MZ]]) for (let j = Math.max(0, Math.floor((minZ - B.z0) / C)); j < Math.min(NZ, (maxZ - B.z0) / C); j++) for (let i = Math.max(0, Math.floor((minX - B.x0) / C)); i < Math.min(NX, (maxX - B.x0) / C); i++) {
        const x = B.x0 + i * C, z = B.z0 + j * C; if (B === MID && inside(x, z, K)) continue; let bd = 1e9, by = 0;
        for (let s = 0; s < L.length - 1; s++) {
          const a = L[s], b = L[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
          const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < bd) { bd = d; by = lerp(y[s], y[s + 1], t); }
        }
        const reach = p.w + 8; if (bd > reach) continue;
        const rd = riverDist(x, z), k = smooth(reach, p.w + 1.2, bd) * smooth(11.5, 16, rd);
        H[j * NX + i] = lerp(H[j * NX + i], by, k);
      }
    }
    // sew the two grids together: they share every other point along the edge, and the points between lie on the line
    for (let i = 0; i < NX; i++) for (const j of [0, NZ - 1]) if (i & 1) H[j * NX + i] = (H[j * NX + i - 1] + H[j * NX + i + 1]) / 2; for (let j = 0; j < NZ; j++) for (const i of [0, NX - 1]) if (j & 1) H[j * NX + i] = (H[(j - 1) * NX + i] + H[(j + 1) * NX + i]) / 2;
    const a = (NEAR.x0 - MID.x0) / K, b = (NEAR.z0 - MID.z0) / K; for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) if (!i || !j || i === NX - 1 || j === NZ - 1) M[(b + j / 2) * MX + a + i / 2] = H[j * NX + i];
  },
  /** digs the ground level where people have built something; the edge runs out softly into the slope */
  level(px, pz, ry, hw, hd, soft = 3, y = this.gridHeight(px, pz)) {
    const H = this.H; {
      const R = Math.hypot(hw, hd) + soft + C, co = Math.cos(ry), si = Math.sin(ry);
      for (let j = Math.ceil((pz - R - NEAR.z0) / C); j <= (pz + R - NEAR.z0) / C; j++) for (let i = Math.ceil((px - R - NEAR.x0) / C); i <= (px + R - NEAR.x0) / C; i++) { const dx = NEAR.x0 + i * C - px, dz = NEAR.z0 + j * C - pz, d = Math.hypot(Math.max(0, Math.abs(dx * co - dz * si) - hw - 1.5), Math.max(0, Math.abs(dx * si + dz * co) - hd - 1.5)); if (d < soft) H[j * NX + i] = lerp(y, H[j * NX + i], smooth(0, soft, d)); }
    }
  },
  gridHeight(x, z) {
    if (!inside(x, z)) return this.midHeight(x, z);
    const u = clamp((x - NEAR.x0) / C, 0, NX - 1.001), v = clamp((z - NEAR.z0) / C, 0, NZ - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, H = this.H;
    const a = H[j * NX + i], b = H[j * NX + i + 1], c = H[(j + 1) * NX + i], d = H[(j + 1) * NX + i + 1];
    if ((i + j) & 1) return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz); // diagonal b-c
    return fx > fz ? a + (b - a) * fx + (d - b) * fz : a + (d - c) * fx + (c - a) * fz;                                    // diagonal a-d
  },
  midHeight(x, z) {
    const u = clamp((x - MID.x0) / K, 0, MX - 1.001), v = clamp((z - MID.z0) / K, 0, MZ - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, H = this.M, a = H[j * MX + i], b = H[j * MX + i + 1], c = H[(j + 1) * MX + i], d = H[(j + 1) * MX + i + 1];
    if ((i + j) & 1) return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz); return fx > fz ? a + (b - a) * fx + (d - b) * fz : a + (d - c) * fx + (c - a) * fz;
  },
  /** ground including the lahar deposit once the eruption has passed */
  ground(x, z) {
    const h = this.gridHeight(x, z);
    if (this.after) { const d = riverDist(x, z); if (d < 26) return Math.max(h, depositY(x, z, d)); }
    return h;
  },
  /** surface under the feet, considering decks and steps no higher than `reach` above y */
  support(x, z, y, reach = .55) {
    let g = this.ground(x, z), on = null;
    for (const p of this.platforms) {
      if (p.off) continue; const dx = x - p.x, dz = z - p.z, c = Math.cos(p.r), s = Math.sin(p.r), u = dx * c - dz * s, w = dx * s + dz * c;
      if (Math.abs(u) > p.hw || Math.abs(w) > p.hd) continue;
      const t = p.y0 !== undefined ? lerp(p.y0, p.y, (w / p.hd + 1) / 2) : p.y; if (t <= y + reach && t > g) { g = t; on = p; }
    }
    if (y < 900) for (let l = 0; l < (this.after ? 2 : 1); l++) { // rocks, logs, steps: whatever stands here and is low enough to step on
      const T = this.tops[l].get(this.col(x, z)); if (T) for (const t of T) if (t <= y + reach && t > g + .03) { g = t; on = PROP; }
      this.eachMound(l, x, z, o => { const q = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.r * o.r); if (q >= 1) return; const t = o.y0 + o.h * Math.sqrt(1 - q); if (t <= y + reach && t > g) { g = t; on = STONE; } });
    }
    return { y: g, on };
  },
  waterY(x, z) {
    const d = riverDist(x, z);
    if (d < 12) return this.after ? (d < 5.5 ? riverBed(z) + DEPOSIT - .1 : -99) : riverBed(z) + WATER;
    if (Math.abs(x - LAGOON.x) < 36 && lagoonQ(x, z) < 30) return LAGOON.y;
    return -99;
  },
  /** as low as a camera may go: never into the ground, never under water */
  lowest(x, z) { return Math.max(this.ground(x, z) + .28, this.waterY(x, z) + .3); },
  slope(x, z) { const e = 1, a = this.ground(x + e, z) - this.ground(x - e, z), b = this.ground(x, z + e) - this.ground(x, z - e); return Math.hypot(a, b) / (2 * e); },
  key(x, z) { return ((x + 400) >> 4) * 1000 + ((z + 400) >> 4); },
  col(x, z) { return (Math.floor(x / S) + 2048) * 4096 + Math.floor(z / S) + 2048; },
  eachMound(l, x, z, f) { const i = Math.floor(x / 4) + 128, j = Math.floor(z / 4) + 128, M = this.mounds[l]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const L = M.get((i + a) * 512 + j + b); if (L) for (const o of L) f(o); } },
  /** a boulder: a dome you can step onto if it is low, and must walk round if it is not */
  mound(x, z, r, y0, h, l = 0) { const k = (Math.floor(x / 4) + 128) * 512 + Math.floor(z / 4) + 128, M = this.mounds[l]; (M.get(k) || M.set(k, []).get(k)).push({ x, z, r, y0, h }); },
  /** makes everything in a drawn mesh solid, by sampling its triangles into a 25 cm grid. l = 1: only after the eruption; eye: the camera must stay out of it too */
  solidify(mesh, l = 0, eye = false) {
    mesh.updateMatrixWorld(true); const e = mesh.matrixWorld.elements, g = mesh.geometry, P = g.attributes.position.array, I = g.index?.array, n = I ? I.length : P.length / 3, V = this.vox[l], T = this.tops[l], q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) { const a = (I ? I[i + k] : i + k) * 3, x = P[a], y = P[a + 1], z = P[a + 2]; q[k][0] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[k][1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[k][2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      const [A, B, D] = q, ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2], ny = uz * vx - ux * vz, up = Math.abs(ny) / (Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) + 1e-9) > .5;
      const m = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / .17));
      for (let a = 0; a <= m; a++) for (let b = 0; b <= m - a; b++) { const s = a / m, t = b / m, x = A[0] + ux * s + vx * t, y = A[1] + uy * s + vy * t, z = A[2] + uz * s + vz * t, c = this.col(x, z), gy = this.gridHeight(x, z); if (y < gy + .04 || y > gy + 14) continue; V.add(c * 1024 + Math.floor(y / S) + 64); if (eye) this.eye.add(c * 1024 + Math.floor(y / S) + 64); if (up && y > gy + .08) { const L = T.get(c); if (!L) T.set(c, [y]); else { const k = L.findIndex(h => Math.abs(h - y) < .12); if (k < 0) L.push(y); else if (y > L[k]) L[k] = y; } } }
    }
  },
  /** what the camera may not enter: walls, roofs and rock, but not rails, wires and posts */
  thicken() { for (const k of this.eye) { let n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) if (this.eye.has(k + (a * 4096 + b) * 1024 + d)) n++; if (n >= 9) this.wall.add(k); } this.eye.clear(); },
  walled(x, y, z) { return this.wall.has(this.col(x, z) * 1024 + Math.floor(y / S) + 64); },
  /** carries a small ball along a line; returns the fraction it covers before touching a building or the cliff */
  sweep(ax, ay, az, bx, by, bz, R = .3) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < .01) return 1; const h = Math.hypot(dx, dz) || 1, sx = -dz / h, sz = dx / h, n = Math.ceil(L / .11); let ok = 0;
    for (let i = 1; i <= n; i++) { const t = i / n, x = ax + dx * t, y = ay + dy * t, z = az + dz * t, r = Math.min(R, t * L * .4); if (this.walled(x, y, z) || this.walled(x + sx * r, y, z + sz * r) || this.walled(x - sx * r, y, z - sz * r) || this.walled(x, y + r * .8, z) || this.walled(x, y - r * .8, z)) return Math.max(0, ok - .1 / L); ok = t; }
    return 1;
  },
  /** how much of a line of sight is free of anything built */
  clear(ax, ay, az, bx, by, bz) { return Math.min(this.sightline(ax, ay, az, bx, by, bz), this.sweep(ax, ay, az, bx, by, bz)); },
  /** is a camera here inside something? */
  buried(x, y, z) { if (y < this.ground(x, z) + .25) return true; for (const [a, b, c] of [[0, 0, 0], [.22, 0, 0], [-.22, 0, 0], [0, 0, .22], [0, 0, -.22], [0, .2, 0], [0, -.2, 0]]) if (this.walled(x + a, y + b, z + c)) return true; for (const o of this.boxes) { if (o.off || (o.y1 - o.y0 < 1.6 && !o.cam) || y < o.y0 || y > o.y1) continue; const dx = x - o.x, dz = z - o.z, c = Math.cos(o.r), s = Math.sin(o.r); if (Math.abs(dx * c - dz * s) < o.hw + .2 && Math.abs(dx * s + dz * c) < o.hd + .2) return true; } return false; },
  /** is this column of the grid filled anywhere between the knees and the head? */
  filled(c, y) { const a = Math.floor((y + .5) / S) + 65, b = Math.floor((y + 1.55) / S) + 64; for (let l = 0; l < (this.after ? 2 : 1); l++) for (let k = a; k <= b; k++) if (this.vox[l].has(c * 1024 + k)) return true; return false; },
  /** is there a roof, a floor or a beam between these two heights, over a head at x, z? */
  ceiling(x, z, y0, y1) {
    for (const [a, b] of [[0, 0], [.16, 0], [-.16, 0], [0, .16], [0, -.16]]) { const c = this.col(x + a, z + b); for (let l = 0; l < (this.after ? 2 : 1); l++) for (let k = Math.floor(y0 / S) + 65; k <= Math.floor(y1 / S) + 64; k++) if (this.vox[l].has(c * 1024 + k)) return true; }
    const over = (o, hw, hd) => { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.r), s = Math.sin(o.r); return Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hd; };
    for (const o of this.boxes) if (!o.off && o.y0 > y0 && o.y0 < y1 && over(o, o.hw, o.hd)) return true;
    for (const p of this.platforms) if (!p.off && over(p, p.hw, p.hd)) { const t = this.deck(p, x, z) - .14; if (t > y0 && t < y1) return true; }
    return false;
  },
  /** height of a platform, sloping or not, at this point */
  deck(p, x, z) { if (p.y0 === undefined) return p.y; const w = (x - p.x) * Math.sin(p.r) + (z - p.z) * Math.cos(p.r); return lerp(p.y0, p.y, clamp((w / p.hd + 1) / 2)); },
  circle(x, z, r, h = 3) { const y = this.gridHeight(x, z), o = { x, z, r, y1: y + h }; const k = this.key(x, z); (this.cells.get(k) || this.cells.set(k, []).get(k)).push(o); return o; },
  /** a circle that belongs to somebody who moves */
  shift(o, x, z, y1) { const a = this.key(o.x, o.z), b = this.key(x, z); o.x = x; o.z = z; o.y1 = y1; const L = this.cells.get(a); if (a === b && L?.includes(o)) return; if (L) { const i = L.indexOf(o); if (i >= 0) L.splice(i, 1); } (this.cells.get(b) || this.cells.set(b, []).get(b)).push(o); },
  box(x, z, hw, hd, r, y0, y1) { const o = { x, z, hw, hd, r, y0, y1 }; this.boxes.push(o); return o; },
  platform(x, z, hw, hd, r, y, y0) { const o = { x, z, hw, hd, r, y, y0 }; this.platforms.push(o); return o; },
  /** push a moving cylinder out of obstacles; p = {x,y,z} mutated */
  resolve(p, rad) {
    for (let l = 0; l < (this.after ? 2 : 1); l++) this.eachMound(l, p.x, p.z, o => { const c = (p.y + .5 - o.y0) / o.h; if (c >= 1) return; const m = o.r * Math.sqrt(1 - Math.max(0, c) ** 2) + rad * .75, dx = p.x - o.x, dz = p.z - o.z, q = Math.hypot(dx, dz); if (q < m && q > 1e-4) { p.x = o.x + dx / q * m; p.z = o.z + dz / q * m; } });
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = this.cells.get(this.key(p.x + a * 16, p.z + b * 16)); if (!L) continue;
      for (const o of L) { if (o.off || p.y > o.y1) continue; const dx = p.x - o.x, dz = p.z - o.z, q = Math.hypot(dx, dz), m = o.r + rad; if (q < m && q > 1e-4) { p.x = o.x + dx / q * m; p.z = o.z + dz / q * m; } }
    }
    for (const o of this.boxes) {
      if (o.off || p.y > o.y1 - .15 || p.y + 1.5 < o.y0) continue;
      const dx = p.x - o.x, dz = p.z - o.z; if (dx * dx + dz * dz > (o.hw + o.hd + 2) ** 2) continue;
      const c = Math.cos(o.r), s = Math.sin(o.r); let u = dx * c - dz * s, w = dx * s + dz * c;
      const X = o.hw + rad, Z = o.hd + rad; if (Math.abs(u) >= X || Math.abs(w) >= Z) continue;
      if (X - Math.abs(u) < Z - Math.abs(w)) u = Math.sign(u || 1) * X; else w = Math.sign(w || 1) * Z;
      p.x = o.x + u * c + w * s; p.z = o.z - u * s + w * c;
    }
    for (const o of this.platforms) { // steps and landings: too high to step onto, too low to walk under
      if (o.off) continue; const dx = p.x - o.x, dz = p.z - o.z, X = o.hw + .2, Z = o.hd + .2; if (dx * dx + dz * dz > X * X + Z * Z) continue;
      const c = Math.cos(o.r), s = Math.sin(o.r); let u = dx * c - dz * s, w = dx * s + dz * c; if (Math.abs(u) >= X || Math.abs(w) >= Z) continue; const t = this.deck(o, p.x, p.z); if (t <= p.y + .55 || t - .14 > p.y + 1.7) continue;
      if (X - Math.abs(u) < Z - Math.abs(w)) u = Math.sign(u || 1) * X; else w = Math.sign(w || 1) * Z; p.x = o.x + u * c + w * s; p.z = o.z - u * s + w * c;
    }
    for (let it = 0; it < 4; it++) { // props on the fine grid: leave by the deepest overlap first
      const i = Math.floor(p.x / S), j = Math.floor(p.z / S), n = Math.ceil(rad / S); let best = 1e-4, bx = 0, bz = 0;
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const x0 = (i + a) * S, z0 = (j + b) * S, nx = clamp(p.x, x0, x0 + S), nz = clamp(p.z, z0, z0 + S); let dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz); if (rad - d <= best || !this.filled((i + a + 2048) * 4096 + j + b + 2048, p.y)) continue; let o = rad - d; if (d < 1e-5) { dx = p.x - x0 - S / 2; dz = p.z - z0 - S / 2; d = Math.hypot(dx, dz) || 1; o = rad; } best = o; bx = dx / d * o; bz = dz / d * o; }
      if (best <= 1e-4) break; p.x += bx; p.z += bz;
    }
    // a bank too steep to climb is a wall as well
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, ux = Math.sin(a), uz = Math.cos(a), h = this.ground(p.x + ux * .42, p.z + uz * .42) - Math.max(p.y, this.ground(p.x, p.z)); if (h > .7) { p.x -= ux * Math.min(.12, (h - .7) * .4); p.z -= uz * Math.min(.12, (h - .7) * .4); } }
  },
  /** does the segment pass through a building? returns fraction 0..1 */
  sightline(ax, ay, az, bx, by, bz) {
    let best = 1;
    for (const o of this.boxes) {
      if (o.off || (o.y1 - o.y0 < 1.6 && !o.cam)) continue; const c = Math.cos(o.r), s = Math.sin(o.r);
      const L = (x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; };
      const a = L(ax, az), b = L(bx, bz); let t0 = 0, t1 = 1, ok = true;
      for (const [p, q, lo, hi] of [[a[0], b[0], -o.hw - .25, o.hw + .25], [a[1], b[1], -o.hd - .25, o.hd + .25], [ay, by, o.y0, o.y1]]) {
        const d = q - p; if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { ok = false; break; } continue; }
        let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 > 0 && t0 < best) best = t0;
    }
    return best;
  },
  wind: .5, dust: 0,
  /** how the ground asks to be walked on: [care, lift of the feet, share of the pace that is left] */
  footing(x, z, y) {
    const w = this.waterY(x, z) - y; if (w > .03) { const k = smooth(.03, .7, w); return [.45 + .55 * k, .5 + 1.1 * k, 1 - .5 * k]; }
    const on = this.support(x, z, y).on; if (on) return [0, 0, 1]; const s = this.surface(x, z), d = this.dust;
    return s === 'ash' ? [.6, .85, .88] : s === 'scoria' ? [.85, .55, .86] : s === 'gravel' ? pathDist(x, z) < .4 ? [.1, .05, 1] : [.5, .3, .94] : [d * .5, d * .6, 1];
  },
  /** what is underfoot, for footsteps */
  surface(x, z, on) {
    if (on) return on.kind || 'wood'; const w = this.waterY(x, z), g = this.ground(x, z); if (w > g + .06) return 'water';
    if (this.after) return 'ash'; if (lavaDist(x, z) < 17 || Math.hypot(x - 178, z + 215) < 46) return 'scoria';
    if (riverDist(x, z) < 13 || Math.abs(x - LAGOON.x) < 40 && lagoonQ(x, z) < 32) return 'gravel'; const d = pathDist(x, z); if (d < .4) return pathDist.kind === 'road' ? 'gravel' : 'dirt';
    return Math.hypot(x + 12, z + 212) < 20 ? 'gravel' : 'grass';
  },
};
export function depositY(x, z, d = riverDist(x, z)) { // braided lahar terrace
  const b = riverBed(z) + DEPOSIT; return b - .62 * smooth(5.2, 2.6, d) + .42 * smooth(4.4, 6.4, d) + .35 * Math.sin(z * .21 + x * .3) * smooth(5, 9, d) - smooth(17, 26, d) * 3;
}
