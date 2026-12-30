// Characters: small jointed clay figures animated procedurally.
import * as THREE from 'three';
import { Clay, TAU, clamp, damp, lerp, shade, mixc, angDiff } from './util.js';
import { mat } from './materials.js';
const clayMat = mat({ vertexColors: true, ash: .22, key: 'people' });
import { World } from './world.js';

const grp = (x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };
const mesh = (c, parent) => { const m = new THREE.Mesh(c.geometry(), clayMat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

export function person(o) {
  const root = new THREE.Group(), body = grp(0, 0, 0, root), S = o.h ?? 1; body.scale.setScalar(S);
  const hips = grp(0, .88, 0, body), torso = grp(0, 0, 0, hips), neck = grp(0, .53, 0, torso), w = o.wide ?? 1, coat = o.coat, dark = shade(coat, .72);
  const skin = o.skin, trim = o.trim ?? shade(coat, .82);
  // Torso / clothing
  {
    const c = new Clay(3);
    if (o.skirt) {
      c.loft([[-.54, .3 * w, .27 * w, shade(o.skirt, .78)], [-.46, .3 * w, .27 * w, o.skirt], [-.12, .22 * w, .19 * w, o.skirt], [.08, .18 * w, .15 * w, o.skirt]], 11);
      c.loft([[-.02, .19 * w, .16 * w, shade(o.skirt, .9)], [.03, .19 * w, .16 * w, shade(o.skirt, .95)]], 10); // waistband
    }
    // jacket/shirt body with a bit of shoulder/chest shaping
    c.loft([[-.12, .205 * w, .155 * w, dark], [-.06, .21 * w, .16 * w, coat], [.12, .2 * w, .155 * w, coat], [.34, .225 * w, .155 * w, coat], [.5, .205 * w, .14 * w, coat], [.585, .095, .09, dark]], 11);
    // collar / neckline
    c.loft([[.5, .115, .105, o.scarf ?? dark], [.585, .12, .11, o.scarf ?? dark], [.625, .085, .085, o.scarf ?? dark]], 10);
    if (o.scarf && !o.poncho) { // scarf knot / tails
      c.blob(.02, .5, .145, .055, .04, .035, o.scarf, shade(o.scarf, .75), 0, .08);
      c.limb([-.02, .48, .14], [-.04, .34, .16], .028, .018, 5, shade(o.scarf, .9), shade(o.scarf, .75));
      c.limb([.03, .48, .14], [.05, .36, .155], .024, .016, 5, shade(o.scarf, .85), shade(o.scarf, .72));
    }
    // front placket/buttons/pockets
    for (let i = 0; i < 4; i++) c.blob(0, .04 + i * .115, .145 * w, .018, .018, .01, o.button ?? dark, shade(o.button ?? dark, .7), 0, 0);
    c.limb([0, -.02, .145 * w], [0, .47, .12 * w], .012, .01, 4, shade(coat, .82), shade(coat, .82), false);
    if (!o.skirt) { // jacket hem/pockets
      for (const s of [-1, 1]) {
        c.quad([s * .06, .02, .155 * w], [s * .165, .02, .145 * w], [s * .16, .2, .15 * w], [s * .06, .2, .16 * w], shade(coat, .93));
        c.limb([s * .06, .11, .162 * w], [s * .16, .11, .152 * w], .01, .01, 3, dark, dark, false);
      }
    }
    if (o.belt) c.loft([[-.04, .2 * w, .16 * w, o.belt], [.03, .2 * w, .16 * w, o.belt]], 10);
    if (o.buckle) c.box(0, -.01, .17 * w, .06, .05, .025, o.buckle);
    if (o.apron) { c.quad([-.14, -.42, .29], [.14, -.42, .29], [.12, .28, .16], [-.12, .28, .16], o.apron); c.limb([-.1, .28, .15], [-.08, .5, .02], .018, .018, 4, shade(o.apron, .88)); c.limb([.1, .28, .15], [.08, .5, .02], .018, .018, 4, shade(o.apron, .88)); }
    if (o.pack) {
      c.loft([[.0, .16, .1, shade(o.pack, .75), 0, -.23], [.04, .185, .125, o.pack, 0, -.245], [.36, .18, .12, o.pack, 0, -.235], [.48, .13, .09, shade(o.pack, .8), 0, -.21]], 8);
      c.limb([-.2, .5, -.23], [.2, .5, -.23], .07, .07, 7, '#6f8a5c'); // bedroll
      c.blob(0, .32, -.28, .09, .05, .04, shade(o.pack, .7), shade(o.pack, .55), 0, .12); // pocket
      for (const s of [-1, 1]) {
        c.tube([[s * .12, .52, -.08], [s * .13, .5, .06], [s * .14, .28, .16], [s * .145, .03, .02]], [.022, .022, .022, .022], 4, shade(o.pack, .65));
        c.blob(s * .14, .28, .16, .02, .03, .02, '#8a6a4a', '#6a4f35', 0, 0);
      }
      c.limb([.2, .02, -.21], [.24, .4, -.21], .018, .018, 5, '#b58a55'); // side tool
      c.box(.2, -.07, -.21, .18, .065, .05, '#6d7578');
      c.box(.2, -.005, -.185, .05, .02, .01, '#8a9094'); // clasp
    }
    if (o.poncho) c.loft([[-.14, .35, .29, shade(o.poncho, .68)], [-.1, .35, .29, o.poncho], [.1, .31, .25, o.poncho2 ?? o.poncho], [.18, .29, .24, o.poncho], [.44, .24, .18, o.poncho], [.58, .1, .1, o.poncho]], 11);
    mesh(c, torso);
  }

  const head = grp(0, .075, 0, neck); head.scale.setScalar(1.24);
  {
    const c = new Clay(5), k = o.skin, R = .145, darkSkin = shade(k, .84);
    // neck
    c.limb([0, -.11, 0], [0, .05, 0], .06, .052, 8, darkSkin, k);
    // head base / cranium
    c.loft([[.0, .05, .065, darkSkin, 0, .01], [.04, .1, .105, k, 0, .01], [.12, R * .92, R * .94, k], [.22, R * .96, R, k], [.31, R * .8, R * .84, k], [.36, .06, .06, k]], 12);
    // jaw/chin
    c.loft([[.07, -.01, .02, darkSkin, 0, .06], [.1, .03, .07, k, 0, .075], [.15, .03, .06, k, 0, .06]], 8);
    // nose
    c.limb([0, .16, R - .01], [0, .11, R + .035], .018, .012, 5, shade(k, .96), mixc(k, '#b06a58', .25));
    c.blob(0, .11, R + .03, .018, .012, .012, mixc(k, '#b06a58', .18), darkSkin, 0, 0);
    // mouth
    c.limb([-.028, .085, R - .015], [.028, .085, R - .015], .007, .006, 4, mixc(k, '#7a3a32', .55), mixc(k, '#7a3a32', .55), false);
    c.limb([-.018, .078, R - .018], [.018, .078, R - .018], .004, .004, 4, mixc(k, '#8a4a3e', .35), mixc(k, '#8a4a3e', .35), false);
    // eyes, ears, cheeks
    for (const s of [-1, 1]) {
      c.blob(s * .052, .19, R - .018, .022, .018, .012, '#f3eee8', '#ddd6cc', 1, 0); // eye white
      c.blob(s * .054, .188, R + .002, .011, .013, .008, '#2a201c', '#14100e', 1, 0); // iris/pupil
      c.blob(s * .058, .193, R + .01, .004, .004, .003, '#f8f4ef', '#f8f4ef', 0, 0); // highlight
      c.limb([s * .028, .224, R - .01], [s * .078, .222 - (o.kind ? .006 : 0), R - .03], .008, .005, 4, o.brow ?? o.hair);
      c.blob(s * .082, .125, R - .055, .028, .022, .022, mixc(k, '#c4513a', .24), k, 1, 0); // cheek
      c.blob(s * R * .98, .165, -.01, .024, .038, .03, shade(k, .94), shade(k, .82), 0, 0); // ear
      c.blob(s * R * .99, .165, -.005, .012, .022, .014, shade(k, .86), shade(k, .8), 0, 0); // ear inner
    }
    // hair / hats
    const H = o.hair;
    const cap = (lo, k2 = 1.06, back = -.02) => { c.loft([[lo, R * 1.0, R * .98, shade(H, .82), 0, -.03], [.24, R * k2, R * k2, H, 0, back], [.31, R * .94, R * .96, H, 0, -.01], [.38, .06, .06, H, 0, -.01]], 11); };
    if (o.style === 'bun') { cap(.16, 1.05, -.03); c.blob(0, .31, -.16, .07, .065, .065, H, shade(H, .78), 1, .1); c.limb([-.04, .3, -.15], [.04, .3, -.15], .018, .018, 5, shade(H, .7)); }
    else if (o.style === 'braid') { cap(.1, 1.04, -.02); c.tube([[.04, .14, -.13], [.09, .0, -.14], [.11, -.2, -.08], [.12, -.34, -.02]], [.055, .05, .04, .022], 6, H, shade(H, .78)); c.blob(.12, -.35, -.01, .02, .025, .02, shade(o.scarf ?? H, .9), shade(o.scarf ?? H, .7), 0, 0); }
    else if (o.style === 'pigtails') { cap(.13, 1.05, -.02); for (const s of [-1, 1]) { c.tube([[s * .13, .2, -.03], [s * .22, .1, -.03], [s * .2, -.04, 0]], [.034, .05, .014], 6, H, shade(H, .82)); c.blob(s * .2, -.05, 0, .018, .02, .018, o.hatc ?? shade(H, .9), shade(o.hatc ?? H, .7), 0, 0); } }
    else if (o.style === 'short') { cap(.15, 1.09, -.01); for (let i = 0; i < 10; i++) c.blob(-.1 + (i % 4) * .07, .33 + (i % 2) * .018, .06 - Math.floor(i / 4) * .07, .052, .038, .052, H, shade(H, .84), 0, .32); }
    else if (o.style === 'bob') { cap(.05, 1.13, -.01); c.loft([[.1, R * .95, R * .95, shade(H, .88), 0, -.01], [.16, .12, .13, H, 0, -.01], [.18, .02, .03, shade(H, .85), 0, -.01]], 10); }
    if (o.beard) { c.loft([[-.04, .03, .04, o.beard, 0, .08], [.04, .1, .095, o.beard, 0, .06], [.11, .13, .095, o.beard, 0, .05]], 9); c.blob(0, .06, .11, .05, .04, .04, o.beard, shade(o.beard, .8), 0, .15); }
    if (o.hat === 'chupalla') { c.loft([[.27, .3, .3, '#d9b873'], [.29, .31, .31, '#e4c684'], [.305, .16, .16, '#3a2a22'], [.34, .155, .155, '#dcbc77'], [.43, .135, .135, '#e4c684'], [.435, .02, .02, '#dcbc77']], 14); c.limb([-.1, .31, .05], [.1, .31, .05], .012, .012, 4, '#6a4a30'); }
    else if (o.hat === 'beanie') { c.loft([[.215, R * 1.1, R * 1.1, shade(o.hatc, .78), 0, -.012], [.262, R * 1.13, R * 1.13, shade(o.hatc, .9), 0, -.012], [.272, R * 1.06, R * 1.07, o.hatc, 0, -.012], [.35, R * .82, R * .84, o.hatc, 0, -.015], [.405, .035, .035, o.hatc, 0, -.02]], 12); c.limb([-.12, .27, -.01], [.12, .27, -.01], .025, .025, 5, shade(o.hatc, .65)); if (o.pom) c.blob(0, .43, -.02, .048, .048, .048, '#efe6d2', '#cfc4ac', 1, .2); }
    else if (o.hat === 'cap') { c.loft([[.23, R * 1.09, R * 1.09, o.hatc], [.33, R * .94, R * .97, o.hatc], [.38, .045, .045, o.hatc]], 12); c.quad([-.09, .24, .13], [.09, .24, .13], [.075, .224, .26], [-.075, .224, .26], shade(o.hatc, .8)); c.quad([.09, .236, .13], [-.09, .236, .13], [-.075, .22, .26], [.075, .22, .26], shade(o.hatc, .6)); c.blob(0, .385, 0, .03, .02, .03, o.hatc, shade(o.hatc, .8), 0, 0); }
    mesh(c, head);
  }

  const arm = s => {
    const u = grp(s * .22 * w, .49, 0, torso), l = grp(0, -.27, 0, u);
    let c = new Clay(1);
    c.loft([[-.3, .058, .058, dark], [-.14, .07, .07, coat], [.04, .072, .072, coat]], 8); // upper sleeve
    c.blob(0, .02, 0, .055, .045, .055, coat, dark, 0, .08); // shoulder pad
    mesh(c, u);
    c = new Clay(1);
    c.loft([[-.22, .048, .048, shade(coat, .72)], [-.18, .052, .052, coat], [.02, .056, .056, coat]], 8); // forearm sleeve
    c.loft([[-.22, .052, .052, trim], [-.19, .052, .052, trim]], 8); // cuff
    c.blob(0, -.255, .01, .042, .06, .048, o.skin, shade(o.skin, .82), 1, .06); // hand
    c.blob(s * .012, -.31, .02, .018, .03, .04, o.skin, shade(o.skin, .8), 0, .05); // thumb
    mesh(c, l);
    return [u, l];
  };
  const leg = s => {
    const u = grp(s * .092 * w, -.04, 0, hips), l = grp(0, -.41, 0, u), p = o.pants;
    let c = new Clay(1);
    c.loft([[-.44, .068, .072, shade(p, .9)], [-.2, .086, .092, p], [.05, .1, .108, p]], 8); // thigh
    mesh(c, u);
    c = new Clay(1);
    c.loft([[-.31, .064, .066, shade(p, .82)], [-.12, .068, .072, p], [.04, .068, .072, p]], 8); // shin
    const b = o.boots;
    c.loft([[-.44, .068, .135, shade(b, .55), 0, .05], [-.41, .068, .135, b, 0, .05], [-.34, .06, .088, b, 0, .018], [-.24, .07, .075, b]], 9); // boot
    c.limb([-.41, -.02, .16], [-.41, .05, .16], .012, .012, 4, shade(b, .7), shade(b, .7), false); // lace hint
    mesh(c, l);
    return [u, l];
  };
  const [aL, fL] = arm(1), [aR, fR] = arm(-1), [lL, sL] = leg(1), [lR, sR] = leg(-1);
  const P = { root, body, hips, torso, neck, head, aL, fL, aR, fR, lL, sL, lR, sR, S, ph: Math.random() * 9, t: Math.random() * 9, cur: {}, pose: 'stand', talk: 0, name: o.name, gaze: null };
  if (o.stick) { const c = new Clay(1); c.tube([[0, -.72, .06], [0, .1, 0], [.02, .16, .02]], [.016, .02, .024], 6, '#7a5b3c'); const m = mesh(c, fR); m.position.set(0, -.25, .03); P.stick = m; }
  if (o.notebook) { const c = new Clay(1); c.box(0, -.28, .07, .12, .16, .04, '#7a5a44'); c.box(0, -.28, .09, .1, .14, .01, '#d8cfb8'); const m = mesh(c, fL); m.rotation.x = -.3; P.notebook = m; }
  return P;
}

const set = (P, k, v, dt, r = 12) => { P.cur[k] = damp(P.cur[k] ?? v, v, r, dt); return P.cur[k]; };
/** speed in m/s, air: vertical velocity or null */
export function animate(P, dt, speed = 0, air = null) {
  P.t += dt; const run = clamp((speed - 3.6) / 2.6), mv = clamp(speed / 1.6), stride = lerp(1.45, 2.35, run) * P.S; P.ph += speed * dt / stride * Math.PI;
  const s = Math.sin(P.ph), c = Math.cos(P.ph), A = mv * lerp(.52, .95, run), br = Math.sin(P.t * 1.6) * .012;
  let lL = s * A, lR = -s * A, kL = mv * (Math.max(0, c) * lerp(.75, 1.7, run) + .1), kR = mv * (Math.max(0, -c) * lerp(.75, 1.7, run) + .1);
  let aL = -s * A * .85, aR = s * A * .85, eL = -.12 - mv * lerp(.25, 1.35, run), eR = eL, spL = .09, spR = .09, lean = mv * lerp(.04, .2, run), y = 0, tw = s * mv * .1, hipY = Math.abs(c) * mv * lerp(.025, .06, run) - mv * .02;
  if (air !== null) { lL = -.7; lR = .25; kL = 1; kR = .6; aL = -.6 + clamp(-air * .1) * -1.4; aR = aL; spL = spR = .5; eL = eR = -.5; lean = .1; }
  if (P.pose === 'sit') { lL = lR = -1.5; kL = kR = 1.45; hipY = -.4; aL = aR = -.45; eL = eR = -.7; lean = .08; } else if (P.pose === 'kneel') { lL = -1.35; kL = 1.6; lR = .25; kR = 1.6; hipY = -.42; lean = .45; aL = aR = -.7 + Math.sin(P.t * 1.3) * .16; eL = eR = -.6; } else if (P.pose === 'lean') { lean = -.05; aL = aR = .12; eL = eR = -.75; spL = spR = .24; lR = -.25; kR = .3; } else if (P.pose === 'write') { aL = -.6; eL = -1.3; aR = -.65; eR = -1.35 + Math.sin(P.t * 7) * .06; lean = .08; } else if (P.pose === 'hips') { aL = aR = .25; spL = spR = .75; eL = eR = -1.35; } else if (P.pose === 'wave') { aR = -2.7; spR = .3; eR = -.4 + Math.sin(P.t * 9) * .4; } else if (P.pose === 'work') { lean = .5; aL = -1.15 + Math.sin(P.t * 5) * .15; aR = -1.1; eL = eR = -.6 + Math.sin(P.t * 5) * .2; } else if (P.pose === 'stick') { aR = -.45; eR = -.35; }
  if (P.talk > 0) { P.talk -= dt; if (P.pose === 'stand' || P.pose === 'stick') { aL += -.35 + Math.sin(P.t * 3.1) * .25; eL += -.9 + Math.sin(P.t * 4.3) * .3; } y = Math.sin(P.t * 7.5) * .035; }
  const q = (k, v) => set(P, k, v, dt);
  P.lL.rotation.x = q('lL', lL); P.lR.rotation.x = q('lR', lR); P.sL.rotation.x = q('kL', kL); P.sR.rotation.x = q('kR', kR);
  P.aL.rotation.set(q('aL', aL), 0, q('spL', spL)); P.aR.rotation.set(q('aR', aR), 0, -q('spR', spR)); P.fL.rotation.x = q('eL', eL); P.fR.rotation.x = q('eR', eR);
  P.torso.rotation.set(q('lean', lean) + br, q('tw', tw), 0); P.hips.position.y = .88 + q('hy', hipY); P.torso.scale.set(1, 1 + br * .6, 1);
  let hy = 0, hx = y - lean * .7; if (P.gaze) { const g = P.gaze, r = P.root, d = angDiff(r.rotation.y, Math.atan2(g.x - r.position.x, g.z - r.position.z)); const L = Math.hypot(g.x - r.position.x, g.z - r.position.z); if (Math.abs(d) < 1.9) { hy = clamp(d, -1.1, 1.1); hx -= clamp(Math.atan2(g.y - r.position.y - 1.55 * P.S, L), -.5, .6); } } else hy = Math.sin(P.t * .37) * .28 * (1 - mv);
  P.neck.rotation.set(set(P, 'hx', hx, dt, 6), set(P, 'hyaw', hy, dt, 5), 0);
}

export const CAST = {
  player: { coat: '#cf7f2a', pants: '#4a5a4a', boots: '#5a3d2b', skin: '#c98f6b', hair: '#33231c', style: 'braid', hat: 'beanie', hatc: '#8f3a2e', pack: '#4f6b6e', scarf: '#b85a3a', belt: '#6a4a34', buckle: '#caa45a', h: 1 },
  amparo: { name: 'Amparo', h: .72, coat: '#c8452f', pants: '#3f5a78', boots: '#e0b33e', skin: '#c48b66', hair: '#2a1d18', style: 'pigtails', hat: 'beanie', hatc: '#e6d8b4', pom: true, kind: true, scarf: '#f0e2bf' },
  elba: { name: 'Doña Elba', h: .9, wide: 1.1, coat: '#6b4a6e', skirt: '#3d4a5a', pants: '#3a3330', boots: '#4a3528', skin: '#b87f5c', hair: '#d6d1c8', brow: '#a39d94', style: 'bun', apron: '#d9cba8', scarf: '#b8573a', hat: 'chupalla', kind: true, stick: true },
  nico: { name: 'Nico', h: 1.04, wide: .95, coat: '#4c6e63', pants: '#2f3540', boots: '#6a5a4a', skin: '#bf8761', hair: '#1f1714', style: 'short', scarf: '#2f3540', belt: '#5a4638' },
  carmen: { name: 'Carmen', h: 1, coat: '#e2dccb', pants: '#5b4c3f', boots: '#4d3a2c', skin: '#d3a07c', hair: '#6e3424', style: 'bob', glasses: true, belt: '#8a5a3c', scarf: '#4f7384', notebook: true },
  don: { name: 'Don Hernán', h: .97, wide: 1.12, coat: '#58626b', pants: '#4a4036', boots: '#33271f', skin: '#b97f5b', hair: '#8d8880', style: 'short', hat: 'cap', hatc: '#6a5a46', beard: '#b3ada4', poncho: '#7a3f33', poncho2: '#d6c49c', belt: '#4a3a2c' },
  profe: { name: 'Profesora Inés', h: .97, coat: '#8a9a6b', skirt: '#6b3f38', pants: '#463a36', boots: '#3c2a22', skin: '#cb9670', hair: '#3d2a22', style: 'bun', kind: true, scarf: '#d8caa8', belt: '#6a4a3a' },
};

export function makeDog() {
  const root = new THREE.Group(), k = '#b98552', k2 = '#efe3cb', d = '#4d3a2c', b = grp(0, .36, 0, root); let c = new Clay(4);
  c.m = new THREE.Matrix4().makeRotationX(Math.PI / 2); c.loft([[-.3, .07, .08, k], [-.24, .115, .12, k], [0, .105, .115, k], [.18, .125, .14, k], [.28, .09, .1, k2]], 9); c.at(); c.blob(0, .03, .22, .1, .12, .1, k2, k2, 1, .1); c.limb([0, .0, .17], [0, .2, .3], .1, .07, 7, k, k); c.limb([0, -.02, .23], [0, .15, .33], .07, .045, 6, k2, k2); mesh(c, b);
  const head = grp(0, .17, .3, b); c = new Clay(4); c.blob(0, .05, .02, .1, .095, .11, k, k, 1, .05); c.m = new THREE.Matrix4().makeRotationX(Math.PI / 2); c.loft([[.08, .06, .055, k2, 0, -.01], [.2, .035, .035, k2, 0, 0]], 7); c.at(); c.blob(0, .035, .2, .02, .017, .015, '#1f1815', '#1f1815', 0, 0); for (const s of [-1, 1]) { c.blob(s * .045, .085, .1, .014, .017, .01, '#1f1815', '#1f1815', 0, 0); c.tri([s * .04, .13, .02], [s * .1, .1, .0], [s * .1, .21, -.02], d); c.tri([s * .1, .1, .0], [s * .04, .13, .02], [s * .1, .21, -.02], d); } mesh(c, head);
  const legs = [[.07, .2], [-.07, .2], [.07, -.22], [-.07, -.22]].map(([x, z]) => { const g = grp(x, -.02, z, b), e = new Clay(1); e.loft([[-.34, .028, .04, k2, 0, .012], [-.3, .026, .03, k2], [-.05, .045, .05, k], [.03, .05, .06, k]], 6); mesh(e, g); return g; });
  const tail = grp(0, .08, -.28, b); c = new Clay(1); c.tube([[0, 0, 0], [0, .12, -.1], [.02, .22, -.08], [.03, .24, 0]], [.035, .035, .03, .01], 5, k, k2); mesh(c, tail);
  return { root, b, head, legs, tail, ph: 0, x: 0, z: 0, y: 0, yaw: 0, sp: 0, sit: 0, t: 0, mode: 'follow', bark: 3 };
}
export function updateDog(D, dt, target, tSpeed, onBark) {
  D.t += dt; const dx = target.x - D.x, dz = target.z - D.z, d = Math.hypot(dx, dz), near = D.mode === 'stay' ? .5 : 2.6;
  const want = d > near + (D.sp < .1 ? 1.4 : 0) ? Math.min(7.6, 1.2 + (d - near) * 1.5) : 0; D.sp = damp(D.sp, want, 5, dt);
  if (d > 45 && D.mode !== 'stay') { D.x = target.x - dx / d * 14; D.z = target.z - dz / d * 14; }
  if (D.sp > .15) { const a = Math.atan2(dx, dz) + Math.sin(D.t * .7) * .25; D.yaw += angDiff(D.yaw, a) * Math.min(1, dt * 6); const p = { x: D.x + Math.sin(D.yaw) * D.sp * dt, y: D.y, z: D.z + Math.cos(D.yaw) * D.sp * dt }; World.resolve(p, .28); D.x = p.x; D.z = p.z; D.idle = 0; } else D.idle = (D.idle || 0) + dt;
  const S = World.support(D.x, D.z, D.y + .3, .9), w = World.waterY(D.x, D.z); D.y = damp(D.y, Math.max(S.y, w - .25), 14, dt); if (Math.abs(D.y - S.y) > 3) D.y = S.y;
  D.root.position.set(D.x, D.y, D.z); D.root.rotation.y = D.yaw; D.ph += D.sp * dt * 4.2; const m = clamp(D.sp / 2), g = D.sp > 4;
  D.sit = damp(D.sit, D.idle > 2.2 ? 1 : 0, 4, dt); D.b.rotation.x = -D.sit * .55 + (g ? Math.sin(D.ph) * .1 : 0); D.b.position.y = .36 - D.sit * .07 + Math.abs(Math.sin(D.ph)) * m * .035;
  D.legs.forEach((l, i) => { l.rotation.x = Math.sin(D.ph + (g ? (i < 2 ? 0 : 2.4) : (i === 0 || i === 3 ? 0 : Math.PI))) * m * .75 + D.sit * (i < 2 ? .55 : -1.1); });
  D.tail.rotation.set(-.2, 0, Math.sin(D.t * (D.scared ? 2 : 11)) * (D.scared ? .1 : .5) * (1 - m * .5)); if (D.scared) D.tail.rotation.x = -1.6;
  D.head.rotation.set(D.sit * .5 - .05 + Math.sin(D.t * 1.1) * .06, Math.sin(D.t * .6) * .35 * (1 - m), Math.sin(D.t * .43) * .14 * D.sit);
  if (onBark && (D.bark -= dt) < 0) { D.bark = 9 + Math.random() * 22; onBark(D); }
}

export function makeSheep() { const root = new THREE.Group(), c = new Clay(8); c.blob(0, .62, 0, .33, .3, .5, '#ece3cf', '#a99f8b', 1, .24); c.leaves(0, .62, 0, .34, .3, .5, 60, .08, '#f3ebd9', '#b9ae98'); for (const x of [-.15, .15]) for (const z of [-.28, .28]) c.limb([x, 0, z], [x, .45, z], .04, .05, 5, '#4a3f38'); mesh(c, root); const h = grp(0, .72, .46, root), e = new Clay(2); e.blob(0, 0, .1, .1, .11, .17, '#4a3f38', '#3a302a', 1, .06); e.blob(0, .1, .02, .11, .07, .1, '#ece3cf', '#c9bea8', 1, .2); for (const s of [-1, 1]) e.blob(s * .13, .03, .02, .07, .025, .035, '#5a4c42', '#4a3f38', 0, 0); mesh(e, h); return { root, h, t: Math.random() * 20 }; }
export function makeHen(k = '#a0522f') { const root = new THREE.Group(), c = new Clay(2); c.blob(0, .2, 0, .1, .1, .15, k, shade(k, .6), 1, .1); c.limb([0, .24, -.1], [0, .36, -.2], .06, .02, 5, shade(k, .7)); c.limb([0, .22, .1], [0, .36, .15], .055, .04, 6, k); c.blob(0, .37, .16, .042, .042, .045, k, k, 1, 0); c.tri([-.012, .4, .16], [.012, .4, .16], [0, .45, .15], '#c03324'); c.tri([.012, .4, .16], [-.012, .4, .16], [0, .45, .15], '#c03324'); c.limb([0, .365, .2], [0, .355, .235], .012, .002, 4, '#dba33d'); for (const s of [-1, 1]) c.limb([s * .04, 0, .02], [s * .04, .13, 0], .01, .01, 3, '#dba33d'); mesh(c, root); return { root, t: Math.random() * 10, x: 0, z: 0, a: 0 }; }
