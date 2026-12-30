// The shape of the valley: every place, path, river bend and slope is decided here.
// Axes: -z is west (towards the volcano), +z east (downstream), +x north, -x south.
// The settlement lies east of the summit, so the prevailing westerlies carry ash over it.
import { clamp, smooth, lerp, noise, fbm, ridge, catmull, segDist } from './util.js';

export const NEAR = { x0: -272, x1: 252, z0: -344, z1: 252, cell: 2 };
/** the same ground goes on past the edge of the playable valley, on a coarser grid */
export const MID = { x0: -512, x1: 492, z0: -464, z1: 492, cell: 4 };
export const VOLC = { x: 40, z: -1050 };

export const PLACES = {
  busStop: [-128, 214], village: [-62, 135], school: [-104, 112], elba: [-20, 108], nico: [-52, 166],
  bridge: [25, 78], station: [106, 42], outcrop: [-9, -41], elder: [-112, -78], fumaroles: [-12, -212],
  mirador: [-98, -254], cone: [178, -215], lagoon: [170, -26], lavaFront: [100, -62], logBridge: [33, -178],
  loma: [-216, -6],
};

// --- radial profile of the volcano and its apron (metres above datum at distance r from the vent) ---
const PROF = [[600, 164.5], [690, 128], [750, 104], [850, 72], [950, 48], [1050, 31], [1140, 21], [1220, 15.5], [1300, 11], [1600, 5], [2600, 0], [9000, -4]];
export function profile(r) {
  if (r < 300) return 576 - .8 * r;
  if (r < 600) return 336 * Math.exp(-(r - 300) / 420);
  let i = 0; while (i < PROF.length - 2 && r > PROF[i + 1][0]) i++;
  const a = PROF[i], b = PROF[i + 1], h = b[0] - a[0], t = clamp((r - a[0]) / h);
  const p = PROF[i - 1], n = PROF[i + 2];
  const s = (b[1] - a[1]) / h;
  const m0 = p ? ((a[1] - p[1]) / (a[0] - p[0]) + s) / 2 : -.39, m1 = n ? ((n[1] - b[1]) / (n[0] - b[0]) + s) / 2 : s;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * m1;
}
const rVent = (x, z) => Math.hypot(x - VOLC.x, z - VOLC.z);

// --- river ---
const RIVER = catmull([[60, 1400], [90, 900], [20, 560], [62, 380], [46, 290], [40, 230], [36, 170], [29, 120], [25, 78], [36, 30], [28, -8], [8, -42], [10, -90], [34, -140], [33, -178], [24, -225], [8, -275], [18, -340], [34, -420], [30, -520], [36, -640]], 10);
export function riverX(z) {
  let lo = 0, hi = RIVER.length - 1; // z decreasing along the list
  if (z >= RIVER[0][1]) return RIVER[0][0];
  if (z <= RIVER[hi][1]) return RIVER[hi][0];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RIVER[m][1] > z) lo = m; else hi = m; }
  const a = RIVER[lo], b = RIVER[hi]; return lerp(a[0], b[0], (z - a[1]) / (b[1] - a[1]));
}
export function riverDist(x, z) { const s = (riverX(z + 4) - riverX(z - 4)) / 8; return Math.abs(x - riverX(z)) / Math.sqrt(1 + s * s); }
export const riverBed = z => profile(rVent(riverX(z), z)) - 7.5;
export const WATER = .95;            // water depth above the bed
export const DEPOSIT = 2.5;          // thickness of lahar sediment left in the channel afterwards

// --- roads and trails ---
const c = (pts, w, kind) => ({ line: catmull(pts, 6), w, kind });
export const PATHS = [
  c([[-430, 474], [-352, 412], [-290, 352], [-236, 304], [-190, 262], [-150, 232], [-122, 206], [-100, 176], [-80, 150], [-62, 135]], 2.7, 'road'),
  c([[-62, 135], [-36, 118], [-6, 96], [14, 82], [25, 78], [36, 74], [58, 66], [84, 58], [100, 50]], 2.3, 'road'),
  c([[-62, 135], [-80, 126], [-98, 121]], 1.9, 'road'),
  c([[-62, 135], [-56, 152], [-50, 160]], 1.7, 'road'),
  c([[-46, 124], [-44, 90], [-38, 50], [-34, 14], [-40, -12], [-62, -40], [-92, -62], [-108, -72]], 1.2, 'trail'),
  c([[-35, 12], [-26, -4], [-14, -14], [-6, -24], [-7, -41], [-6, -56]], .95, 'trail'),
  c([[-108, -72], [-112, -98], [-94, -130], [-66, -156], [-40, -182], [-18, -204]], 1.1, 'trail'),
  c([[-66, -156], [-84, -186], [-78, -216], [-94, -234], [-98, -250]], .85, 'trail'),
  c([[-18, -204], [6, -190], [24, -180], [33, -178], [44, -174], [66, -160], [84, -134], [76, -104], [82, -78], [92, -48], [100, -16], [102, 16], [104, 34]], 1, 'trail'),
  c([[92, -48], [116, -34], [138, -24]], .8, 'trail'),
  c([[84, -134], [106, -152], [132, -176], [150, -196]], .7, 'trail'),
  c([[-98, 121], [-117, 120], [-135, 110], [-153, 94], [-172, 74], [-170, 52], [-188, 40], [-206, 30], [-202, 12], [-214, -2]], 1.3, 'trail'),
];
export const EVAC = PATHS[11].line;
const pathBoxes = PATHS.map(p => { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const q of p.line) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); d = Math.min(d, q[1]); e = Math.max(e, q[1]); } return [a, b, d, e]; });
/** signed-ish distance: 0 on the edge of the nearest path, negative inside; also reports kind */
export function pathDist(x, z) {
  let best = 99, kind = '';
  for (let i = 0; i < PATHS.length; i++) {
    const B = pathBoxes[i]; if (x < B[0] - 14 || x > B[1] + 14 || z < B[2] - 14 || z > B[3] + 14) continue;
    const d = segDist(PATHS[i].line, x, z) - PATHS[i].w; if (d < best) { best = d; kind = PATHS[i].kind; }
  }
  pathDist.kind = kind; return best;
}

// --- the 1957 lava flow (from the parasitic cone down to its snout) ---
export const LAVA57 = catmull([[176, -196], [158, -172], [134, -150], [118, -120], [112, -92], [118, -66], [126, -50]], 6);
export const lavaDist = (x, z) => (x < 70 || x > 215 || z < -225 || z > -20) ? 99 : segDist(LAVA57, x, z);
const lavaH = (x, z) => { const d = lavaDist(x, z); if (d > 24) return 0; const n = noise(x * .3, z * .3); return smooth(20 + n * 1.5, 13.5, d) * (4.6 + n * .8 + 1.1 * Math.abs(noise(x * .17 + 4, z * .17))) - .9 * smooth(6, 0, d); };

export const LAGOON = { x: 172, z: -24, r: 25, y: 0 };
/** rings around the laguna: the shoreline is at 26 */
export const lagoonQ = (x, z) => Math.hypot((x - LAGOON.x) * .92, z - LAGOON.z) + noise(x * .09, z * .09) * 4;

function volcanoDetail(x, z, r) {
  const dx = x - VOLC.x, dz = z - VOLC.z, ux = dx / (r + .001), uz = dz / (r + .001);
  const a = Math.atan2(dx, dz); // 0 = towards the player
  let h = 0;
  const warp = noise(x * .006, z * .006) * .5;
  const g = 1 - Math.abs(noise(ux * 5.2 + warp + r * .0011, uz * 5.2 + 7)), g2 = 1 - Math.abs(noise(ux * 12 + warp * 2, uz * 12 + r * .002 + 3));
  const amt = smooth(55, 230, r) * smooth(800, 470, r);
  h -= (Math.pow(g, 3) * 26 + Math.pow(g2, 3) * 9 - 11) * amt;                       // radial barrancos
  const lb = (s, w, r0, r1, H) => H * Math.exp(-Math.pow((a - s) / w, 2)) * smooth(r0, r0 + 60, r) * smooth(r1, r1 - 90, r);
  h += lb(.55, .09, 90, 560, 13) + lb(-.35, .07, 200, 620, 11) + lb(1.3, .1, 120, 500, 12); // old lava lobes
  h += 62 * Math.exp(-(Math.pow(x - VOLC.x - 172, 2) + Math.pow(z - VOLC.z - 70, 2)) / 5200); // shoulder peak
  h += fbm(x * .03, z * .03, 3) * 7 * smooth(60, 200, r) * smooth(900, 600, r);
  return h;
}
const ventRim = a => 47 + 5 * noise(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7);

/** Raw terrain function, metres. Expensive: use World.heightAt for gameplay. */
export function height(x, z) {
  const r = rVent(x, z);
  let h = profile(r);
  if (r < 820) h += volcanoDetail(x, z, r);
  if (r < 90) { // summit crater, breached on the side facing the valley
    const a = Math.atan2(x - VOLC.x, z - VOLC.z), rim = ventRim(a), notch = 24 * Math.exp(-Math.pow((a - .16) / .42, 2));
    const top = 576 - .8 * rim - notch * smooth(90, 40, r) + 4 * noise(a * 3, 2);
    if (r < rim) h = lerp(top - 46, top, Math.pow(r / rim, 2.2)); else h = Math.min(h, lerp(top, h, smooth(rim, 90, r)));
  }
  const inland = smooth(620, 800, r);
  const rx = riverX(z), d = riverDist(x, z), dx = x - rx;
  if (inland > 0) {
    let L = 0;
    L += 40 * smooth(105, 262, -dx) + 34 * smooth(110, 250, dx);
    L += (fbm(x * .013 + 5, z * .013, 4) * 17 + 2) * smooth(26, 95, d);
    L += fbm(x * .06, z * .06, 3) * 2.2 * smooth(10, 30, d);
    L += ridge(x * .009, z * .009, 3) * 12 * smooth(110, 200, d);
    h += L * inland;
  }
  const G = (cx, cz, H, R) => H * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (R * R));
  h += G(-216, -6, 27, 62) + G(-98, -254, 15, 44) + G(106, 42, 9, 34) + G(-40, -44, 9, 26);
  const pad = (cx, cz, H, r0, r1) => { const q = Math.hypot(x - cx, z - cz); if (q < r1) h = lerp(H, h, smooth(r0, r1, q)); };
  if (Math.abs(x + 62) < 105 && Math.abs(z - 135) < 105) {
    const q = Math.hypot((x + 64) / 1.12, z - 136);
    if (q < 94) h = lerp(20.5 + (136 - z) * .035 - (x + 62) * .012 + fbm(x * .05, z * .05, 2) * .7, h, smooth(56, 94, q));
  }
  pad(106, 42, 36.5, 13, 30); pad(-216, -6, 84, 9, 26); pad(-98, -254, 105, 6, 20); pad(-12, -212, 73.6, 14, 36); pad(-112, -78, 42, 7, 20);
  pad(-130, 210, 32.6, 9, 32); pad(-107, 105, 22.6, 12, 27);
  // parasitic scoria cone at the angle of repose
  { const q = Math.hypot(x - 178, z + 215); if (q < 62) { const H = 30 - .62 * Math.max(q, 9) + (q < 9 ? -(9 - q) * .7 : 0); if (H > 0) h += H * smooth(0, 3, H); } }
  h += lavaH(x, z);
  // laguna, dammed by the lava flow
  { const q = lagoonQ(x, z); if (q < 72) { const y = LAGOON.y, bank = q < 26 ? y - 3.8 * smooth(27, 7, q) + .05 * noise(x * .5, z * .5) : y + .13 * (q - 26) + .5 * smooth(28, 40, q); h = lerp(bank, h, smooth(28, 66, q)); if (q > 26) h = Math.max(h, q < 36 ? bank : y + 1.8 - (q - 36) * .42); } }
  // paths are worn slightly into the ground and cut across the steeper bumps
  // river valley
  if (z > -640 && d < 30) {
    const bed = riverBed(z), fade = smooth(-640, -560, z);
    const ch = d < 4.5 ? bed + .12 * d / 4.5 : bed + .12 + 1.9 * smooth(4.5, 11.5, d);
    h = lerp(h, lerp(ch, lerp(Math.max(h, bed + 3), h, smooth(17, 29, d)), smooth(10.5, 25, d)), fade);
  }
  // cutbank exposing the section (outer side of the bend)
  if (x < 14 && x > -66 && z > -100 && z < 18) {
    const w = x > -15 ? smooth(-78, -65, z) * smooth(-4, -17, z) : smooth(-98, -64, z) * smooth(18, -17, z), bed = riverBed(z);
    if (w > 0) { const cut = x > -15 ? Math.min(h, bed + 1.25 + .5 * smooth(-4, -14, x)) : Math.max(h, bed + 12.4 + noise(x * .2, z * .2) * .5); h = lerp(h, cut, w * smooth(-66, -22, x)); }
  }
  // encircling cordillera
  const R = Math.hypot(x, z + 80);
  if (R > 330) {
    const open = z > 0 ? 1 - Math.exp(-Math.pow((x - rx) / 210, 2)) : 1;
    const m = smooth(330, 1500, R) * smooth(520, 1050, r) * open;
    h += m * (ridge(x * .0016 + 3.1, z * .0016 + 8.8, 5) * 420 - 60 + 70 * fbm(x * .004, z * .004, 3));
  }
  return h;
}
LAGOON.y = 40.5;

/** 0..1 density of old forest */
export function forest(x, z) {
  const d = riverDist(x, z);
  let f = smooth(-30, -85, x) * smooth(30, -20, z) * smooth(-235, -170, z) + smooth(-150, -190, x) * smooth(130, 60, z) * .8;
  f += smooth(60, 130, x) * smooth(150, 80, z) * smooth(-110, -40, z) * .55 + smooth(90, 160, x) * smooth(60, 120, z) * .8 + smooth(-150, -200, x) * smooth(140, 190, z) * .7;
  return clamp(f) * smooth(16, 34, d);
}
