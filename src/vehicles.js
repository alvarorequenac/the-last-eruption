// The country bus and Nico's pickup. Bodies are cut from their side view, with real wheel arches and window openings,
// and rounded along every edge. The front looks towards +x; the ground is at y = 0.
import * as THREE from 'three';
import { Clay, TAU, lerp, shade } from './util.js';

const RUB = '#262423', DARK = '#1d1f20', CHROME = '#c6c5be', STEEL = '#8d9090', LAMP = '#fbf0cb', AMBER = '#e08a2c', RED = '#a82a20', GL0 = '#27343a', GL1 = '#7d959b';
const arc = (x, y, r, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** a window opening with its corners taken off */
const pane = (P, e = .05) => P.flatMap((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], q = o => { const l = Math.hypot(o[0] - p[0], o[1] - p[1]); return [p[0] + (o[0] - p[0]) / l * e, p[1] + (o[1] - p[1]) / l * e]; }; return [q(a), q(b)]; });

class Shop {
  constructor(seed) { this.c = new Clay(seed); this.c.at(); this.warp = () => 1; }
  /** a side view given a width: hw to each side of z0, edges rounded by b */
  cut(P, holes, hw, b, k, z0 = 0) {
    const s = new THREE.Shape(P.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p))));
    const g = new THREE.ExtrudeGeometry(s, { depth: 2 * (hw - b), steps: 1, curveSegments: 1, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 }), a = g.attributes.position, I = g.index, n = I ? I.count : a.count;
    const v = i => { const j = I ? I.getX(i) : i, y = a.getY(j); return [a.getX(j), y, (a.getZ(j) - hw + b) * this.warp(y) + z0]; }; for (let i = 0; i < n; i += 3) this.c.tri(v(i), v(i + 1), v(i + 2), k); g.dispose();
  }
  box(x, y, z, w, h, d, k, b = .03) { const W = this.warp; this.warp = () => 1; this.cut([[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]], [], d / 2, Math.min(b, w / 2.2, h / 2.2, d / 2.2), k, z); this.warp = W; }
  /** glass behind an opening, on both sides, paler towards the top where it holds the sky */
  glass(P, z) { for (const s of [1, -1]) { const q = P.map(([x, y]) => [x, y, s * z * this.warp(y)]); if (s > 0) this.c.quad(q[0], q[1], q[2], q[3], GL0, GL1); else this.c.quad(q[1], q[0], q[3], q[2], GL0, GL1); } }
  /** a pane lying on a front (or rear) slope from [x, y] up to [x, y] */
  screen([x0, y0], [x1, y1], z0, z1, w0, w1, out, k = GL0, kt = GL1) { const l = Math.hypot(x1 - x0, y1 - y0), f = Math.sign(out), nx = (y1 - y0) / l * out, ny = -(x1 - x0) / l * out, A = [x0 + nx, y0 + ny, z0], B = [x0 + nx, y0 + ny, z1], C = [x1 + nx, y1 + ny, w1], D = [x1 + nx, y1 + ny, w0]; if (f > 0) this.c.quad(B, A, D, C, k, kt); else this.c.quad(A, B, C, D, k, kt); }
  disc(x, y, z, dir, r, d, k, r1 = r * .94, n = 14) { this.c.limb([x, y, z], [x + dir[0] * d, y + dir[1] * d, z + dir[2] * d], r, r1, n, k); }
  lamp(x, y, z, f, r, k) { this.disc(x, y, z, [f, 0, 0], r * 1.25, .03, CHROME); this.disc(x + f * .028, y, z, [f, 0, 0], r, .025, k, r * .7); }
  wheel(x, z, R, rim, w = .13) {
    const s = Math.sign(z), o = [0, 0, s]; this.disc(x, R, z - s * w, [0, 0, -s], R * .9, .02, RUB, R * .8, 20); this.disc(x, R, z - s * w, o, R * .93, .03, RUB, R, 20); this.disc(x, R, z - s * (w - .03), o, R, 2 * w - .07, RUB, R, 20); this.disc(x, R, z + s * (w - .04), o, R, .035, RUB, R * .9, 20);
    this.disc(x, R, z + s * (w - .008), o, R * .62, .012, rim, R * .58, 18); this.disc(x, R, z + s * (w + .002), o, R * .44, .006, shade(rim, .62), R * .42, 16); this.disc(x, R, z + s * (w + .006), o, R * .27, .03, CHROME, R * .17, 12);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.disc(x + Math.cos(a) * R * .35, R + Math.sin(a) * R * .35, z + s * (w + .006), o, R * .05, .014, STEEL, R * .04, 6); }
  }
  /** the rolled edge of a wheel arch */
  lip(x, y, r, z, k) { const P = arc(x, y, r, 14); for (const s of [1, -1]) this.c.tube(P.map(p => [p[0], p[1], s * z]), P.map(() => .024), 6, k); }
  line(L, r, k) { this.c.tube(L, L.map(() => r), 6, k); }
}

/** a rural bus of the seventies, with everybody's luggage on the roof */
export function busShape() {
  const S = new Shop(12), c = S.c, red = '#b8462f', cream = '#efe3c6', teal = '#3d7477', hw = 1.05, R = .43, W = [-2.05, 1.72], low = .44, belt = 1.3;
  S.cut([[-3.3, .56], [-3.18, low], [W[0] - .54, low], ...arc(W[0], low, .54).slice(1), [W[1] - .54, low], ...arc(W[1], low, .54).slice(1), [3.2, low], [3.34, .56], [3.34, belt], [-3.3, belt]], [], hw, .05, red);
  S.warp = y => 1 - .085 * Math.max(0, y - belt); const F0 = [3.34, belt], F1 = [3.16, 2.24], at = y => lerp(F0[0], F1[0], (y - belt) / (F1[1] - belt));
  const win = []; for (let i = 0; i < 5; i++) { const x = -3.02 + i * 1.03; win.push([[x, 1.46], [x + .92, 1.46], [x + .92, 2.12], [x, 2.12]]); } win.push([[2.36, 1.46], [3.12, 1.46], [3.02, 2.12], [2.36, 2.12]]);
  S.cut([[-3.3, belt], F0, F1, [3.08, 2.42], [2.9, 2.53], [2.6, 2.58], [-2.85, 2.58], [-3.12, 2.52], [-3.27, 2.38], [-3.3, 2.2]], win.map(p => pane(p, .08)), hw, .05, cream);
  for (const p of win) S.glass([[p[0][0] - .03, 1.42], [p[1][0] + .03, 1.42], [p[2][0] + .03, 2.16], [p[3][0] - .03, 2.16]], hw - .04);
  for (const p of win.slice(0, 5)) { const y = 1.86, m = (p[0][0] + p[1][0]) / 2; for (const s of [1, -1]) S.box(m, y, s * (hw - .035) * S.warp(y), .9, .025, .02, CHROME, .005); } // the sliding half of each window
  // paint: a teal band under the windows, a cream line on the red
  S.warp = () => 1; for (const s of [1, -1]) { S.box(0, 1.24, s * hw, 6.5, .1, .02, teal, .006); S.box(0, 1.19, s * hw, 6.5, .03, .024, CHROME, .006); S.box(-.16, .5, s * hw, 2.6, .05, .02, cream, .006); }
  // the door, on the kerb side, ahead of the front wheel
  { const z = hw + .004; S.box(2.76, .5, z, .82, 1.68, .02, DARK, .006); for (const e of [-1, 1]) { const x = 2.76 + e * .195; S.box(x, .54, z + .015, .36, 1.6, .02, teal, .008); c.quad([x - .12, 1.0, z + .028], [x + .12, 1.0, z + .028], [x + .12, 2.04, z + .028], [x - .12, 2.04, z + .028], GL0, GL1); } S.line([[2.72, 1.0, z + .05], [2.72, 1.5, z + .05]], .013, CHROME); S.box(2.76, .36, hw - .06, .74, .05, .3, STEEL, .01); }
  // face
  for (const s of [-1, 1]) { const a = s > 0 ? .035 : -.93, b = s > 0 ? .93 : -.035; S.screen([at(1.42), 1.42], [at(2.14), 2.14], a - .025, b + .025, a * .97 - .025, b * .97 + .025, .008, DARK, DARK); S.screen([at(1.45), 1.45], [at(2.11), 2.11], a, b, a * .97, b * .97, .014); S.line([[at(1.42) + .03, 1.42, s * .2], [at(1.85) + .035, 1.85, s * .5]], .009, DARK); }
  S.box(3.12, 2.26, 0, .16, .24, 1.36, DARK, .03);
  S.box(3.345, .74, 0, .03, .34, 1.02, DARK, .01); for (let i = 0; i < 5; i++) S.box(3.36, .775 + i * .062, 0, .03, .02, .98, CHROME, .006); S.box(3.35, 1.13, 0, .02, .05, 1.7, cream, .006);
  for (const s of [-1, 1]) { S.lamp(3.335, .9, s * .74, 1, .115, LAMP); S.box(3.35, .7, s * .76, .03, .06, .18, AMBER, .01); S.line([[3.2, 2.05, s * .97], [3.42, 2.02, s * 1.2], [3.42, 1.9, s * 1.24]], .014, DARK); S.box(3.42, 1.6, s * 1.24, .05, .32, .17, DARK, .02); }
  S.box(3.42, .46, 0, .13, .17, 2.14, CHROME, .04); S.box(3.49, .485, 0, .01, .11, .4, '#efeee6', .003);
  // back
  S.screen([-3.3, 1.5], [-3.3, 2.1], -.78, .78, -.75, .75, -.012); S.box(-3.36, .46, 0, .12, .16, 2.12, CHROME, .04); S.box(-3.31, .72, .0, .02, .4, .9, shade(red, .82), .006); for (const s of [-1, 1]) { S.box(-3.31, .84, s * .86, .03, .24, .13, RED, .01); S.box(-3.31, .74, s * .86, .03, .08, .13, AMBER, .01); }
  for (const z of [.42, .74]) S.line([[-3.44, .75, z], [-3.44, 2.62, z], [-3.2, 2.76, z]], .018, STEEL); for (let i = 0; i < 6; i++) S.line([[-3.44, .92 + i * .3, .42], [-3.44, .92 + i * .3, .74]], .014, STEEL);
  // running gear
  S.box(-.1, .3, 0, 6, .26, 1.3, DARK, .02); for (const x of W) { S.box(x, .44, 0, 1.06, .56, 1.56, DARK, .01); S.lip(x, low, .54, hw, shade(red, .8)); for (const s of [-1, 1]) { S.wheel(x, s * .9, R, cream); S.box(x - .6, .2, s * .88, .02, .32, .3, RUB, .004); } } S.line([[-2.7, .32, -.6], [-3.42, .3, -.6]], .035, STEEL);
  // roof rack and what is tied on it
  for (const s of [-1, 1]) { for (const h of [2.7, 2.86]) S.line([[-2.75, h, s * .74], [1.55, h, s * .74]], .017, STEEL); for (let i = 0; i < 7; i++) S.line([[-2.75 + i * .716, 2.55, s * .74], [-2.75 + i * .716, 2.86, s * .74]], .015, STEEL); } for (const x of [-2.75, 1.55]) for (const h of [2.7, 2.86]) S.line([[x, h, -.74], [x, h, .74]], .017, STEEL); for (let i = 0; i < 12; i++) S.box(-2.6 + i * .365, 2.62, 0, .1, .03, 1.44, '#8a6a4c', .006);
  const bag = (x, z, w, h, d, k, y = 2.65) => { S.box(x, y, z, w, h, d, k, .04); for (const e of [-.28, .28]) S.box(x + e * w, y - .004, z, .035, h + .012, d + .012, shade(k, .6), .008); }; bag(.95, .28, .72, .26, .5, '#7b4a2f'); bag(1.0, -.36, .6, .34, .44, '#3f5f66'); bag(.92, .26, .56, .2, .42, '#a8823f', 2.91); bag(.1, -.3, .7, .42, .66, '#b08a55'); bag(-2.3, .2, .6, .36, .8, '#8f6a45');
  c.blob(.12, 2.84, .36, .36, .22, .28, '#cbbd98', '#94866a', 1, .12); c.blob(-.5, 2.82, .38, .3, .2, .27, '#d6caa8', '#94866a', 1, .12); c.blob(-1.25, 2.84, -.02, .62, .32, .6, '#5f7f83', '#3c5458', 2, .1); for (const x of [-1.55, -1.0]) S.line([-.72, -.45, 0, .45, .72].map(z => [x, 2.72 + .47 * Math.sqrt(Math.max(0, 1 - (z / .73) ** 2)), z]), .012, '#d8cba6'); c.at(); return c;
}

/** Nico's pickup, older than he is */
export function pickupShape(paint = '#3f7a86') {
  const S = new Shop(6), c = S.c, cream = '#e6dcc2', dk = shade(paint, .72), hw = .78, R = .36, FW = 1.42, BW = -1.35, low = .43, belt = 1.12;
  S.warp = y => 1 - .24 * Math.max(0, y - belt); const A0 = [1.0, belt], A1 = [.6, 1.68], at = y => lerp(A0[0], A1[0], (y - belt) / (A1[1] - belt));
  const side = [[-.36, 1.17], [.87, 1.17], [.54, 1.61], [-.34, 1.61]];
  S.cut([[-.5, low], [FW - .45, low], ...arc(FW, low, .45).slice(1), [2.12, low], [2.2, .52], [2.22, .94], [2.12, 1.02], [1.7, 1.07], A0, A1, [.48, 1.74], [-.36, 1.74], [-.47, 1.67], [-.5, belt]], [pane(side, .05)], hw, .045, paint);
  S.glass([[-.4, 1.13], [.92, 1.13], [.55, 1.65], [-.38, 1.65]], hw - .035); for (const s of [1, -1]) S.line([[.5, 1.15, s * (hw - .02) * S.warp(1.15)], [.44, 1.63, s * (hw - .02) * S.warp(1.63)]], .014, dk);
  S.warp = () => 1; S.screen([at(1.17), 1.17], [at(1.65), 1.65], -.67, .67, -.6, .6, .008, DARK, DARK); S.screen([at(1.19), 1.19], [at(1.63), 1.63], -.645, .645, -.58, .58, .014); for (const z of [-.42, .12]) S.line([[at(1.17) + .03, 1.17, z], [at(1.42) + .03, 1.42, z + .3]], .008, DARK); S.screen([-.5, 1.2], [-.475, 1.58], -.55, .55, -.5, .5, -.014);
  // bonnet: a raised middle and a seam on each side
  S.cut([[1.12, 1.07], [2.06, 1.0], [2.02, 1.05], [1.7, 1.105], [1.14, 1.14]], [], .5, .015, paint); for (const s of [-1, 1]) S.line([[1.06, 1.125, s * .66], [1.7, 1.08, s * .66], [2.1, 1.035, s * .66]], .007, dk);
  // doors, handles, a cream band down the side
  for (const s of [-1, 1]) { const z = s * hw; for (const x of [-.4, .92]) S.box(x, .5, z, .014, .64, .012, dk, .003); S.box(.26, .5, z, 1.32, .014, .012, dk, .003); S.box(.22, .8, z, 1.38, .1, .014, cream, .004); S.box(1.55, .93, z, 1.16, .05, .014, cream, .004); S.box(-.24, .97, z + s * .02, .16, .03, .03, CHROME, .01); S.line([[.82, 1.12, z], [.86, 1.2, z + s * .13]], .012, DARK); S.box(.86, 1.17, s * (hw + .17), .05, .17, .13, DARK, .02); }
  // the bed
  { const L = -2.22, E = -.55, P = [[L, low], [BW - .45, low], ...arc(BW, low, .45).slice(1), [E, low], [E, 1.17], [L, 1.17]]; for (const s of [-1, 1]) { S.cut(P, [], .035, .012, paint, s * (hw - .035)); S.box((L + E) / 2, 1.16, s * (hw - .04), E - L, .045, .1, dk, .015); S.box((L + E) / 2, .95, s * hw, E - L - .04, .1, .014, cream, .004); S.box(BW, .85, s * .62, .86, .12, .24, '#3a3a38', .03); }
    S.box(E + .01, .8, 0, .05, .38, 1.5, paint, .012); S.box(L + .01, .62, 0, .055, .56, 1.46, paint, .015); S.box(L - .022, .78, 0, .012, .2, 1.0, shade(paint, 1.12), .004); S.box((L + E) / 2, .8, 0, E - L - .04, .05, 1.46, '#4c4840', .006); for (let i = 0; i < 7; i++) S.box((L + E) / 2, .848, -.42 + i * .14, E - L - .1, .012, .05, '#6a6355', .004); }
  // face
  S.box(2.215, .66, 0, .03, .25, 1.06, DARK, .008); for (let i = 0; i < 4; i++) S.box(2.232, .69 + i * .055, 0, .02, .016, 1.02, CHROME, .005); S.box(2.225, .905, 0, .02, .03, 1.42, CHROME, .006); for (const s of [-1, 1]) { S.lamp(2.21, .785, s * .63, 1, .09, LAMP); S.box(2.215, .6, s * .62, .025, .05, .16, AMBER, .008); S.box(-2.235, .66, s * .68, .03, .26, .1, RED, .01); }
  S.box(2.3, .43, 0, .11, .13, 1.62, CHROME, .035); S.box(2.358, .445, 0, .01, .1, .36, '#efeee6', .003); S.box(-2.32, .43, 0, .1, .12, 1.58, STEEL, .03); S.box(-2.375, .44, 0, .01, .1, .36, '#efeee6', .003);
  // running gear
  S.box(0, .32, 0, 4.1, .16, .9, DARK, .02); for (const x of [FW, BW]) { S.box(x, .4, 0, .89, .44, 1.12, DARK, .01); S.lip(x, low, .45, hw, dk); for (const s of [-1, 1]) { S.wheel(x, s * .68, R, cream, .1); S.box(x - .5, .18, s * .68, .02, .26, .22, RUB, .004); } } S.line([[-1.8, .3, .4], [-2.36, .28, .4]], .026, STEEL);
  c.at(); return c;
}
