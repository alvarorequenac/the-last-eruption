// Seven months later: what the neighbours mended and what came up by itself.
import * as THREE from 'three';
import { Clay, TAU, rng } from './util.js';
import { World } from './world.js';
import { clayMat2 } from './materials.js';
import { buildShoots } from './fx.js';

const loc = (x, z, ry, u, w) => [x + u * Math.cos(ry) + w * Math.sin(ry), z - u * Math.sin(ry) + w * Math.cos(ry)];
export const LADDER = loc(-30, 142, -1.35, 1.6, 4.3), GREEN = [-47, 60];
/** built the first time it is needed */
export function buildSpring(scene, ctx) {
  const g = new THREE.Group(), c = new Clay(58), r = rng(58), gh = (x, z) => World.gridHeight(x, z);
  for (const [id, x, z, ry, d, h, u0, u1] of [['rosa', -30, 142, -1.35, 4.4, 2.5, -.2, 2.3], ['segundo', -40, 98, 1.1, 3.8, 2.2, -1.9, .4]]) { // new zinc, still shining, over the half that came down
    const D = ctx.doors.find(q => q.id === id); if (!D) continue; const y = D.y - 1.15, b = d / 2, rise = 1.5, n = Math.round((u1 - u0) / .26), s = (u1 - u0) / n, at = (u, v, k) => [u, h + rise * (1 - v / b) + .1 + k, v]; c.at(x, y, z, ry);
    for (let i = 0; i < n; i++) { const a = u0 + i * s, m = a + s / 2, e = a + s, k = i % 4 < 2 ? '#c3cbcd' : '#b4bdc0'; c.quad(at(a, b + .47, 0), at(m, b + .47, .05), at(m, .06, .05), at(a, .06, 0), k); c.quad(at(m, b + .47, .05), at(e, b + .47, 0), at(e, .06, 0), at(m, .06, .05), '#a5afb3'); }
    if (id === 'rosa') { const p = loc(x, z, ry, 1.6, b + 1.35), y0 = gh(...p) - y; for (const q of [-.22, .22]) c.limb([1.6 + q, y0 - .05, b + 1.35], [1.6 + q, h + .35, b + .52], .035, .03, 5, '#b08a55'); for (let i = 1; i < 9; i++) { const k = i / 9; c.limb([1.36, y0 + (h + .3 - y0) * k, b + 1.35 - .83 * k], [1.84, y0 + (h + .3 - y0) * k, b + 1.35 - .83 * k], .022, .022, 5, '#c39c64'); } }
  }
  c.at(0, 0, 0, 0); // amancay, yellow, wherever the ash was thin
  for (const [x0, z0, R, n] of [[-47, 60, 4, 26], [-41, 34, 3, 16], [-88, 128, 2.2, 12], [-112, 206, 3, 18], [-20, 113, 3, 16], [-208, 6, 5, 26]]) for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, y = gh(x, z), h = r.range(.2, .42), k = r() < .75 ? '#f0b52e' : '#e98a2c'; c.limb([x, y - .04, z], [x, y + h, z], .009, .006, 4, '#6f9a3c'); for (let j = 0; j < 5; j++) { const b = j / 5 * TAU + a; c.tri([x, y + h - .01, z], [x + Math.cos(b - .4) * .06, y + h + .035, z + Math.sin(b - .4) * .06], [x + Math.cos(b + .4) * .06, y + h + .035, z + Math.sin(b + .4) * .06], k); } }
  const m = new THREE.Mesh(c.geometry(), clayMat2); m.castShadow = m.receiveShadow = true; g.add(m);
  for (const [x, z] of [[-47, 60], [-45.6, 58.2], [-49.4, 61.2], [-41, 34], [-39.4, 36], [-88, 128], [-112, 206], [-109, 208], [-20, 113], [-208, 6], [-211, 9]]) { buildShoots(scene, x, z); const q = scene.children[scene.children.length - 1]; q.visible = true; g.add(q); }
  scene.add(g); return g;
}
