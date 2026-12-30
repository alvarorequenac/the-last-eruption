// The people of the valley: sculpted once from blended shapes, rigged with one skeleton, moved by foot-planting legs.
import * as THREE from 'three';
import { Clay, TAU, clamp, damp, lerp, smooth, shade, mixc, col, angDiff } from './util.js';
import { mat, clayMat } from './materials.js';
import { World } from './world.js';
import { ell, cone, box, rope, turned, ring, Layer, sculpt } from './sculpt.js';

// --- surface -------------------------------------------------------------------------------------------------
// aRest is the position before posing, so patterns (knit, weave, strands) stay put on the cloth.
export const PAT = { cloth: 0, knit: 1, hair: 2, skin: 3, stripes: 4, leather: 5, denim: 6, steel: 7, fur: 8, straw: 9 };
export const figMat = mat({
  vertexColors: true, flatShading: false, ash: .18, key: 'fig',
  vpars: 'attribute vec3 aRest; attribute float aPat; varying vec3 vRest; varying float vPat;', vert: 'vRest=aRest; vPat=aPat;',
  fpars: 'varying vec3 vRest; varying float vPat;',
  frag: `{ float p=floor(vPat+.5), a=atan(vRest.x,vRest.z), k=1.; float far=smoothstep(9.,3.,length(vWP-cameraPosition));
    if(p<.5) k=.95+.1*vn(vRest.xy*42.+vRest.zx*31.);
    else if(p<1.5) k=mix(1.,.80+.24*smoothstep(-.5,.5,sin(a*46.))*(.9+.1*sin(vRest.y*520.)),far);
    else if(p<2.5) k=.80+.36*vn(vec2(a*13.+vRest.x*40.,vRest.y*7.+vRest.z*9.));
    else if(p<3.5) k=.985+.03*vn(vRest.xy*60.);
    else if(p<4.5){ float s=fract(vRest.y*7.4), b=smoothstep(.02,.05,s)-smoothstep(.2,.23,s), c=smoothstep(.30,.32,s)-smoothstep(.37,.39,s); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.50,.33)*dot(diffuseColor.rgb,vec3(1.6,1.6,1.6))*1.5+.02,b*.9); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.045,.06),c*.85); k=.92+.14*vn(vRest.xy*vec2(120.,30.)); }
    else if(p<5.5) k=.88+.2*vn(vRest.xy*26.+vRest.z*19.);
    else if(p<6.5) k=.93+.12*vn(vRest.xy*vec2(160.,40.));
    else if(p<7.5){ vec3 V=normalize(vWP-cameraPosition); k=.75+.7*pow(clamp(reflect(V,normalize(wN)).y*.5+.5,0.,1.),2.); }
    else if(p<8.5) k=.86+.26*vn(vec2(vRest.x*70.+vRest.y*50.,vRest.z*22.));
    else k=.86+.2*vn(vec2(a*30.,length(vRest.xz)*90.));
    diffuseColor.rgb*=k; }`,
  post: `{ float fr=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),3.2); outgoingLight+=(diffuseColor.rgb*.75+.04)*uFogA*fr*.42; }`,
});
const plain = mat({ vertexColors: true, flatShading: false, ash: .1, key: 'figbits' }), glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
const tintGeo = (g, k) => { const c = col(k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const bit = (g, k, parent, m = plain) => { const o = new THREE.Mesh(tintGeo(g, k), m); parent.add(o); return o; };

// --- skeleton ------------------------------------------------------------------------------------------------
const REST = .78; // arms are sculpted held out, then lowered
function skeleton(o) {
  const D = { hip: .9, thigh: .398, shin: .398, ank: .08, hw: .086, sh: .15, ua: .255, fa: .228, trunk: 1, head: 1.27, ...o.build }, B = {}, list = []; D.hip = D.thigh + D.shin + D.ank;
  const T = D.trunk, b = (n, parent, x, y, z) => { const q = new THREE.Bone(); q.name = n; q.position.set(x, y, z); if (parent) B[parent].add(q); B[n] = q; list.push(q); return q; };
  b('hips', null, 0, D.hip, 0); b('spine', 'hips', 0, .09 * T, -.005); b('chest', 'spine', 0, .15 * T, 0); b('neck', 'chest', 0, .23 * T, -.012); b('head', 'neck', 0, .075, .012);
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    b('sh' + n, 'chest', s * .035, .175 * T, 0); b('ua' + n, 'sh' + n, s * (D.sh - .035), 0, -.005); b('fa' + n, 'ua' + n, 0, -D.ua, 0); b('ha' + n, 'fa' + n, 0, -D.fa, 0); b('fi' + n, 'ha' + n, 0, -.084, 0);
    b('th' + n, 'hips', s * D.hw, 0, 0); b('si' + n, 'th' + n, 0, -D.thigh, 0); b('ft' + n, 'si' + n, 0, -D.shin, 0); b('to' + n, 'ft' + n, 0, -.055, .115); B['ua' + n].rotation.order = 'XZY';
  }
  for (const [n, x, y, z] of o.tails || []) { b(n + 1, 'head', x, y, z); b(n + 2, n + 1, 0, -.11, 0); }
  B.uaL.rotation.z = REST; B.uaR.rotation.z = -REST; B.hips.updateMatrixWorld(true);
  const at = n => B[n].getWorldPosition(new THREE.Vector3()).toArray(), end = (n, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(B[n].matrixWorld).toArray(), W = {}, seg = (n, a, e, r) => { W[n] = { i: list.indexOf(B[n]), seg: [a, e], r }; };
  seg('hips', at('hips'), end('hips', 0, .05, 0), .1); seg('spine', at('spine'), end('spine', 0, .08, 0), .1); seg('chest', at('chest'), end('chest', 0, .17, 0), .1); seg('neck', at('neck'), end('neck', 0, .04, 0), .05); seg('head', end('head', 0, .02, 0), end('head', 0, .2, 0), .07);
  for (const n of ['L', 'R']) { seg('sh' + n, at('sh' + n), at('ua' + n), .055); seg('ua' + n, at('ua' + n), at('fa' + n), .045); seg('fa' + n, at('fa' + n), at('ha' + n), .038); seg('ha' + n, at('ha' + n), at('fi' + n), .03); seg('fi' + n, end('fi' + n, 0, -.006, 0), end('fi' + n, 0, -.07, 0), .024); seg('th' + n, at('th' + n), at('si' + n), .07); seg('si' + n, at('si' + n), at('ft' + n), .05); seg('ft' + n, at('ft' + n), end('ft' + n, 0, -.05, .06), .04); seg('to' + n, end('to' + n, 0, 0, .02), end('to' + n, 0, 0, .09), .035); }
  for (const [n] of o.tails || []) { seg(n + 1, at(n + 1), at(n + 2), .03); seg(n + 2, at(n + 2), end(n + 2, 0, -.14, 0), .03); }
  return { D, B, W, list, at };
}

// --- wardrobe ------------------------------------------------------------------------------------------------
const TRUNK = ['hips', 'spine', 'chest'], ARMS = ['shL', 'uaL', 'faL', 'shR', 'uaR', 'faR'], SIDES = [['L', 1], ['R', -1]];
function dress(o, K) {
  const { D, B, at } = K, w = o.wide ?? 1, belly = o.belly ?? 0, y0 = D.hip, T = D.trunk, Y = v => y0 + v * T, L = [], add = q => { L.push(new Layer(q)); return L[L.length - 1]; }, M = n => B[n].matrixWorld;
  const HM = M('head').clone().scale(new THREE.Vector3(D.head, D.head, D.head)), hs = D.head, head = q => add({ bones: ['head'], ...q, cell: (q.cell ?? .0085) * hs }).in(HM, hs);
  const sk = o.skin, both = f => { for (const [n, s] of SIDES) f(n, s); };
  // skin: head, neck, hands
  { const q = add({ color: (x, y, z) => { const c = new THREE.Vector3(x, y, z).applyMatrix4(HM.clone().invert()); const ch = Math.max(0, 1 - Math.hypot((Math.abs(c.x) - .04) / .026, (c.y - .062) / .02)) * (c.z > .03 ? 1 : 0), no = Math.max(0, 1 - Math.hypot(c.x / .02, (c.y - .062) / .02, (c.z - .1) / .02)), li = smooth(1.15, .75, Math.hypot(c.x / .0165, (c.y - .035) / .0075)) * (c.z > .06 ? 1 : 0); let k = mixc(sk, '#c4472f', clamp(ch * .34 + no * .22)); k = mixc(k, '#9c4438', li * (o.lips ?? .42)); return k; }, pat: PAT.skin, bones: ['head', 'neck', 'chest'], cell: .006 * hs }).in(HM, hs), f = o.face ?? {}, j = f.jaw ?? 1, n = f.nose ?? 1;
    q.add(ell(0, .115, -.008, .077, .088, .093), 0).add(ell(0, .074, .018, .065 * lerp(1, j, .5), .08, .07), .03).add(ell(0, .017, .047, .034 * j, .024, .03), .045);
    both((_, s) => q.add(ell(s * .038, .06, .05, .024, .023, .022), .035)); q.add(cone([-.036, .114, .069], [.036, .114, .069], .013), .03);
    both((_, s) => q.cut(ell(s * .032, .092, .1, .021, .015, .02), .022)); q.add(cone([0, .102, .081], [0, .0655, .095 + .009 * n], .006, .0088 * n), .014); both((_, s) => q.add(ell(s * .0088 * n, .0635, .091, .0062, .0054, .0085), .009));
    q.add(ell(0, .0385, .0795, .0165, .0042, .0075), .008).add(ell(0, .0312, .0785, .0135, .0048, .0075), .008); both((_, s) => { q.add(ell(s * .078, .08, -.006, .010, .023, .0155), .008); q.cut(ell(s * .09, .081, -.002, .007, .013, .0085), .006); });
    q.add(cone([0, -.13, -.022], [0, .03, -.01], .05, .046), .03); }
  both((n, s) => { const q = add({ color: sk, pat: PAT.skin, bones: ['fa' + n, 'ha' + n, 'fi' + n], cell: .0076, soft: .009 }).in(M('ha' + n)), h = o.hand ?? 1; q.add(cone([0, .05, 0], [0, -.01, 0], .024, .023), 0).add(ell(0, -.048, .002, .0165 * h, .05, .037 * h), .02);
    for (const [z, l, y] of [[.028, .062, -.085], [.0095, .07, -.09], [-.0095, .066, -.088], [-.0275, .052, -.08]]) q.add(rope([[0, y + .02, z, .0098 * h], [-s * .004, y - l * .45, z * 1.02, .0092 * h], [-s * .017, y - l * .95, z, .0078 * h]]), .007);
    q.add(rope([[-s * .004, -.018, .026, .013 * h], [-s * .013, -.052, .047, .0112 * h], [-s * .019, -.082, .05, .0088 * h]]), .012); });
  // legs
  if (!o.skirt) { const q = add({ color: o.pants, pat: o.denim ? PAT.denim : PAT.cloth, bones: ['hips', 'thL', 'siL', 'thR', 'siR'], cell: .0145, soft: .024 }); q.add(turned([[y0 - .11, .1 * w, .1], [y0 - .03, .158 * w, .118], [y0 + .1 * T, .148 * w, .112 + belly * .5]], .03), 0);
    both((n, s) => { const h = at('th' + n), k = at('si' + n), f = at('ft' + n), e = o.loose ?? 1; q.add(cone([h[0] * .98, h[1] - .03, 0], [k[0], k[1], .004], .076 * w, .058 * e), .035).add(cone([k[0], k[1], .004], [f[0], f[1] + .045, -.006], .058 * e, .045 * e), .02); if (o.knee) q.add(box([k[0], k[1] + .0, .052], [.04, .055, .016], .012), .006); });
    q.relief((x, y, z) => .0028 * Math.sin(y * 92 + Math.sin(x * 50) * 1.4 + z * 18) * smooth(.13, .02, Math.abs(y - D.shin - D.ank + .01)) + .0032 * Math.sin(y * 105 + x * 24) * smooth(.12, .0, y - D.ank - .1)); }
  else { const h = D.ank + .15, q = add({ color: o.skirt, pat: PAT.cloth, bones: ['hips', 'thL', 'siL', 'thR', 'siR'], cell: .015, soft: .07 }); q.add(turned([[h, .215 * w, .19], [h + .1, .205 * w, .18], [y0 - .12, .182 * w, .148], [y0 + .02, .165 * w, .125], [y0 + .13 * T, .142 * w, .106]], .012), 0); q.relief((x, y, z) => { const a = Math.atan2(x, z); return (.0075 * Math.sin(a * 13 + Math.sin(y * 7) * .7) + .003 * Math.sin(a * 29)) * smooth(y0 + .02, h, y); });
    const l = add({ color: o.tights ?? '#3a302c', pat: PAT.cloth, bones: ['siL', 'siR'], cell: .012 }); both(n => { const k = at('si' + n), f = at('ft' + n); l.add(cone([k[0], k[1], 0], [f[0], f[1], -.004], .052, .036), .0); }); }
  // boots or shoes
  { const c = o.boots, tall = o.shaft ?? .15, bl = add({ color: c, pat: PAT.leather, bones: ['siL', 'ftL', 'toL', 'siR', 'ftR', 'toR'], cell: .0095, soft: .014 }), so = add({ color: o.sole ?? shade(c, .42), pat: PAT.leather, bones: ['ftL', 'toL', 'ftR', 'toR'], cell: .0085, soft: .014 });
    both((n, s) => { const f = at('ft' + n), x = f[0]; bl.add(cone([x, D.ank + tall, -.008], [x, D.ank - .02, -.006], .063, .047), 0).add(ell(x, .05, -.028, .041, .04, .046), .03).add(cone([x, .062, .02], [x + s * .004, .046, .108], .043, .037), .035).add(ell(x + s * .004, .04, .135, .041, .03, .042), .03); if (tall > .1) bl.add(ring([x, D.ank + tall, -.008], .052, .013), .008);
      so.add(box([x + s * .003, .013, -.02], [.042, .014, .062], .011), 0).add(box([x + s * .005, .013, .09], [.043, .013, .08], .011), .02).add(ell(x + s * .005, .014, .15, .042, .013, .032), .015); so.relief((x, y, z) => y < .008 ? 0 : 0); });
    if (o.laces) { const l = add({ color: o.laces, bones: ['siL', 'ftL', 'siR', 'ftR'], cell: .0055, soft: .014, see: 1 }); both(n => { const x = at('ft' + n)[0]; for (let i = 0; i < 5; i++) { const t = i / 4, y = lerp(.088, D.ank + tall - .03, t), z = lerp(.074, .043, smooth(0, .6, t)); l.add(cone([x - .02, y + (i % 2 ? .006 : -.006), z - .004], [x + .02, y - (i % 2 ? .006 : -.006), z - .004], .0042), 0); } }); } if (o.sock) { const l = add({ color: o.sock, pat: PAT.knit, bones: ['siL', 'siR'], cell: .009 }); both(n => { const x = at('ft' + n)[0]; l.add(cone([x, D.ank + tall - .01, -.008], [x, D.ank + tall + .035, -.008], .058, .06), 0); }); } }
  // coat: trunk and sleeves in one piece
  const coatLen = o.long ?? .1, sleeve = (q, r = 1, k = .045) => both(n => { const a = at('ua' + n), e = at('fa' + n), h = at('ha' + n), f = .035; q.add(cone([a[0] * .93, a[1] - .004, a[2]], e, .066 * r, .05 * r), k).add(cone(e, [lerp(e[0], h[0], 1 - f), lerp(e[1], h[1], 1 - f), lerp(e[2], h[2], 1 - f)], .05 * r, .038 * r), .02); });
  const trunk = (q, g = 0, len = coatLen, top = o.scarf ? .47 : .505) => q.add(turned([[y0 - len, .184 * w + g, .142 + g + belly * .8], [Y(.03), .176 * w + g, .134 + g + belly * 1.1, belly * .25], [Y(.17), .152 * w + g, .118 + g + belly, belly * .3], [Y(.33), .164 * w + g, .123 + g + belly * .25], [Y(.425), .132 * w + g, .1 + g, -.004], [Y(top), .066 + g, .062 + g, -.012]], .02), 0);
  const folds = q => q.relief((x, y, z) => { const X = Math.abs(x), t = (X - D.sh) * Math.sin(REST) - (y - Y(.415)) * Math.cos(REST), arm = smooth(.02, .06, X - D.sh); return arm * .0034 * Math.sin(t * 118 + z * 30) * (smooth(.09, .0, Math.abs(t - D.ua)) + .6 * smooth(D.ua + D.fa - .1, D.ua + D.fa - .02, t)) + (1 - arm) * .0026 * Math.sin(y * 78 + x * 26 + Math.sin(z * 20)) * smooth(.12, 0, Math.abs(y - Y(.13))); });
  const c = o.coat, coat = add({ color: c, pat: o.coatPat ?? PAT.cloth, bones: [...TRUNK, ...ARMS, ...(o.skirt ? [] : ['thL', 'thR'])], cell: .0135, soft: .026 }); trunk(coat); sleeve(coat, o.bulk ?? (o.poncho ? .82 : 1)); folds(coat);
  if (o.quilt) coat.relief((x, y) => Math.abs(x) < D.sh * .9 ? .0075 * Math.sqrt(Math.abs(Math.sin((y - y0) * 48))) - .004 : 0);
  if (o.vest) { const q = add({ color: o.vest, pat: PAT.cloth, bones: TRUNK, cell: .0098, soft: .026 }); trunk(q, .014, coatLen + .015, .46); both((n, s) => q.cut(ell(s * (D.sh + .02), Y(.37), 0, .05, .088, .1), .012)); q.cut(box([0, Y(.36), .16], [.022, .2, .1], .01), .012); both((_, s) => q.add(box([s * .088, Y(.09), .132 + belly], [.044, .045, .013], .009), .003).add(box([s * .085, Y(.29), .126], [.035, .032, .012], .008), .003)); }
  const trim = o.trim ?? shade(c, .62);
  { const q = add({ color: trim, bones: [...TRUNK, 'faL', 'faR'], cell: .0095 }); let any = false; if (!o.apron && !o.poncho && !o.vest) { any = true; const zf = y => { const p = [[y0 - coatLen, .142 + belly * .8], [Y(.03), .134 + belly * 1.35], [Y(.17), .118 + belly * 1.3], [Y(.33), .123 + belly * .25], [Y(.425), .096], [Y(.47), .073]]; for (let i = 0; i < 5; i++) if (y <= p[i + 1][0]) return lerp(p[i][1], p[i + 1][1], clamp((y - p[i][0]) / (p[i + 1][0] - p[i][0]))); return .073; }; const pts = []; for (let i = 0; i <= 9; i++) { const y = lerp(y0 - coatLen + .012, Y(.46), i / 9); pts.push([0, y, zf(y), .0075]); } q.add(rope(pts), 0); }
    if (!o.poncho) both(n => { any = true; q.in(M('ha' + n)).add(cone([0, .036, 0], [0, .012, 0], .0405 * (o.bulk ?? 1), .0385 * (o.bulk ?? 1)), 0); q.in(null); }); if (!any) L.pop(); }
  if (o.pockets) { const q = add({ color: shade(c, .86), bones: [...TRUNK, 'thL', 'thR'], cell: .009, soft: .026 }); both((_, s) => { q.add(box([s * .098, y0 - .012, .112 + belly], [.045, .05, .018], .01, s * .38), 0).add(box([s * .098, y0 + .036, .117 + belly], [.048, .015, .018], .007, s * .38), 0); q.add(box([s * .078, Y(.3), .108], [.034, .012, .018], .006, s * .22), 0); }); }
  if (o.hood) add({ color: shade(c, .9), bones: ['chest', 'neck'], cell: .012 }).add(ring([0, Y(.45), -.035], .078, .036, 1.05, -.34), 0).add(ell(0, Y(.4), -.112, .088, .07, .036), .05);
  if (o.collar) add({ color: o.collar, bones: ['chest', 'neck'], cell: .009 }).add(turned([[Y(.42), .085, .08, -.01], [Y(.475), .067, .066, -.006], [Y(.52), .064, .066, -.004]], .008), 0);
  if (o.scarf) { const q = add({ color: o.scarf, pat: PAT.knit, bones: ['chest', 'neck'], cell: .0095 }); q.add(ring([0, Y(.475), .0], .066, .025, 1.06, .16), 0).add(ring([0, Y(.508), .002], .06, .021, 1.06, -.08), .012); if (o.scarfTail !== false) q.add(ell(.022, Y(.445), .09, .024, .021, .018), .014).add(rope([[.03, Y(.44), .098, .018], [.044, Y(.38), .124, .021], [.05, Y(.29), .138, .023]], .5), .012).add(rope([[.008, Y(.44), .1, .015], [.0, Y(.39), .124, .018], [-.004, Y(.34), .134, .019]], .5), .012); }
  if (o.stripeArm) { const q = add({ color: o.stripeArm, bones: ['uaL', 'uaR'], cell: .009 }); both(n => q.in(M('ua' + n)).add(turned([[-.17, .0585, .0585], [-.135, .061, .061]], .005), 0)); }
  if (o.apron) { const q = add({ color: o.apron, bones: ['hips', 'spine', 'thL', 'siL', 'thR', 'siR'], cell: .0115, soft: .06 }); q.add(turned([[D.ank + .3, .222 * w, .21], [y0 - .12, .204 * w, .176 + belly], [y0 + .02, .188 * w, .156 + belly * 1.1], [Y(.15), .17 * w, .142 + belly]], .006), 0).keep((x, y, z) => .085 + Math.abs(x) * .35 - z, .01); q.add(ring([0, Y(.13), belly * .4], .162 * w, .009, .86), .004); q.relief((x, y) => .004 * Math.sin(x * 70) * smooth(y0, y0 - .3, y)); }
  if (o.shawl) { const q = add({ color: o.shawl, pat: PAT.knit, bones: ['chest', 'shL', 'shR', 'uaL', 'uaR', 'spine'], cell: .0125, soft: .05 }); q.add(turned([[Y(.2), .2 * w, .152, .004], [Y(.32), .196 * w, .146, -.002], [Y(.425), .152 * w, .112, -.008], [Y(.49), .08, .078, -.008]], .012), 0); both((n, s) => q.add(cone([s * D.sh * .8, Y(.4), 0], [s * (D.sh + .06), Y(.31), 0], .066, .07), .07)); q.cut((x, y, z) => (y - Y(.2) - Math.abs(x) * .75) * (z > 0 ? 1 : .6), .012); q.relief((x, y, z) => .003 * Math.sin((y - Math.abs(x) * .7) * 150)); add({ color: shade(o.shawl, .8), bones: ['chest'], cell: .008 }).add(ell(0, Y(.225), .15, .022, .024, .016), 0); }
  if (o.poncho) { const q = add({ color: o.poncho, pat: PAT.stripes, bones: [...TRUNK, 'shL', 'uaL', 'shR', 'uaR', 'faL', 'faR'], cell: .0145, soft: .06 }); q.add(turned([[y0 - .06, .27 * w, .215 + belly], [Y(.12), .25 * w, .196 + belly], [Y(.3), .215 * w, .162 + belly * .4], [Y(.42), .155 * w, .115], [Y(.5), .078, .078, -.006]], .012), 0); both((n, s) => q.add(cone([s * D.sh * .9, Y(.405), 0], [s * (D.sh + .15), Y(.26), 0], .078, .1), .06)); q.relief((x, y, z) => .008 * Math.sin(Math.atan2(x, z) * 9 + 1) * smooth(Y(.35), y0, y)); }
  if (o.lanyard) { const q = add({ color: o.lanyard, bones: ['chest', 'spine'], cell: .006, see: 1 }); both((_, s) => q.add(rope([[s * .06, Y(.47), .055, .0045], [s * .05, Y(.38), .148, .0045], [0, Y(.2), .164, .0045]]), 0)); add({ color: '#ece6d6', bones: ['chest', 'spine'], cell: .008 }).add(box([0, Y(.165), .163], [.026, .036, .006], .005), 0); }
  if (o.phones) { const q = add({ color: o.phones, bones: ['chest', 'neck'], cell: .0075 }); q.add(ring([0, Y(.468), .002], .088, .0085, 1.06, .42), 0); both((_, s) => q.add(ell(s * .066, Y(.428), .092, .027, .03, .017), .008)); }
  if (o.pack) { const p = o.pack, z = -.2, q = add({ color: p, bones: ['chest', 'spine'], cell: .0125, soft: .05 }); q.add(box([0, Y(.23), z], [.125, .19, .075], .055), 0).add(box([0, Y(.13), z - .07], [.085, .08, .04], .03), .012); q.relief((x, y) => .003 * Math.sin(y * 60 + x * 14));
    add({ color: shade(p, .72), bones: ['chest', 'spine'], cell: .011, soft: .05 }).add(box([0, Y(.4), z - .003], [.122, .04, .083], .034, 0, .08), 0).add(box([0, Y(.195), z - .092], [.078, .017, .024], .012), 0);
    const st = add({ color: shade(p, .5), bones: ['chest', 'spine', 'shL', 'shR'], cell: .0085, soft: .04 }); both((_, s) => st.add(rope([[s * .075, Y(.42), -.13, .014], [s * .088, Y(.478), -.05, .0155], [s * .096, Y(.462), .035, .0155], [s * .1, Y(.38), .112, .0155], [s * .108, Y(.26), .122, .014], [s * .146, Y(.14), .06, .012], [s * .13, Y(.1), -.12, .012]], .62), 0)); st.add(cone([-.1, Y(.31), .128], [.1, Y(.31), .128], .0075), .004); both((_, s) => st.add(box([s * .055, Y(.32), z - .078], [.009, .12, .012], .004), 0));
    add({ color: '#7f8d5f', bones: ['chest'], cell: .0115 }).add(cone([-.165, Y(.49), z + .005], [.165, Y(.49), z + .005], .05), 0).relief((x, y, zz) => { const a = Math.atan2(y - Y(.49), zz - z), r = Math.hypot(y - Y(.49), zz - z); return Math.abs(x) > .16 ? .004 * Math.sin(r * 420 + a) : 0; }); const u = add({ color: '#5a4030', bones: ['chest'], cell: .007 }); both((_, s) => u.add((f => (x, y, zz) => f(y - Y(.49), x - s * .085, zz - z - .005))(ring([0, 0, 0], .051, .0065)), 0));
    add({ color: '#b9b2a2', pat: PAT.steel, bones: ['chest', 'spine'], cell: .009 }).add(cone([0, Y(.165), z - .118], [0, Y(.29), z - .108], .03), 0).add(cone([0, Y(.31), z - .106], [0, Y(.335), z - .104], .016), .01); add({ color: shade(p, .8), bones: ['chest', 'spine'], cell: .009, soft: .05 }).add(box([0, Y(.165), z - .118], [.043, .05, .037], .02), 0); } // the bottle rides at the back, out of the way of the elbows
  // hair and hats, in head space
  const H = o.hair, S = o.style, hair = () => head({ color: H, pat: PAT.hair, cell: .0072, bones: ['head', ...(o.tails || []).flatMap(t => [t[0] + 1, t[0] + 2])], soft: .02 });
  if (S) { const q = hair(); q.add(ell(0, .119, -.015, .0865, .096, .1), 0); if (S !== 'short') q.add(ell(0, .07, -.045, .074, .07, .062), .03); q.cut(ell(0, .055, .1, S === 'bob' ? .062 : .07, .078, .1), .015);
    if (S === 'braid') { both((_, s) => q.add(rope([[s * .03, .185, .068, .012], [s * .066, .13, .062, .013], [s * .08, .07, .036, .0095], [s * .076, .03, .02, .004]]), .014)); q.add(rope([[0, .2, .062, .012], [-.045, .165, .077, .011], [-.07, .125, .06, .008]]), .014); const [, x, y, z] = o.tails[0]; q.add(rope([[0, .03, -.09, .034], [.045, .005, -.06, .03], [x, y, z, .026]]), .02); for (let i = 0; i < 8; i++) { const t = i / 7, s = i % 2 ? 1 : -1; q.add(ell(x + s * .007, y - .015 - i * .025, z + .012 * t, .021 - t * .006, .021, .018 - t * .004), .006); } q.add(rope([[x, y - .2, z + .014, .012], [x + .004, y - .245, z + .02, .003]]), .008); }
    if (S === 'pigtails') { both((_, s) => q.add(rope([[s * .0, .17, .066, .012], [s * .05, .14, .072, .012], [s * .077, .09, .045, .01]]), .014)); for (const [, x, y, z] of o.tails) { const s = Math.sign(x); q.add(rope([[x * .85, y + .012, z, .018], [x + s * .012, y - .03, z, .029], [x + s * .014, y - .085, z + .004, .027], [x + s * .006, y - .15, z + .01, .005]]), .012); } }
    if (S === 'bun') { q.add(ell(0, .185, -.095, .043, .04, .038), .012); both((_, s) => q.add(rope([[0, .205, .055, .013], [s * .045, .175, .066, .015], [s * .079, .11, .035, .013], [s * .078, .08, -.02, .012]]), .016)); }
    if (S === 'short') { for (const [x, y, z, a, b, r] of [[-.05, .19, .05, -.075, .155, .021], [-.02, .205, .06, -.035, .163, .021], [.012, .208, .06, .012, .163, .02], [.045, .198, .052, .058, .15, .02], [.07, .17, .02, .085, .12, .018], [-.072, .165, .02, -.086, .115, .018]]) q.add(rope([[x, y, z, r], [lerp(x, a, .6), lerp(y, b, .45), z + .024, r * .8], [a, b, z + .03 - Math.abs(a) * .3, .004]]), .008); for (const [x, y, z] of [[-.035, .215, -.01], [.03, .218, .0], [0, .212, -.05], [.05, .19, -.055], [-.055, .19, -.055]]) q.add(ell(x, y, z, .034, .024, .034), .01); }
    if (S === 'bob') { both((_, s) => q.add(rope([[s * .012, .208, .048, .018], [s * .052, .175, .062, .02], [s * .081, .11, .034, .021], [s * .083, .045, .022, .02], [s * .073, .008, .03, .011]]), .02)); q.add(ell(0, .045, -.055, .081, .062, .052), .03); }
    q.relief((x, y, z) => .0018 * Math.sin(Math.atan2(x, z) * 34 + y * 30) * smooth(.055, .0, z) ); if (o.hat) q.keep((x, y, z) => y - .15 - z * (o.hat === 'beanie' ? .16 : 0), .01); }
  if (o.tie) { const q = head({ color: o.tie, bones: o.tails.map(t => t[0] + (S === 'braid' ? 2 : 1)), cell: .006 }); for (const [, x, y, z] of o.tails) S === 'braid' ? q.add(ell(x, y - .2, z + .014, .0145, .009, .0145), 0) : q.add(ell(x * .93, y + .004, z, .02, .013, .02), 0); }
  if (o.beard) { const q = head({ color: o.beard, pat: PAT.hair }); q.add(ell(0, .022, .042, .058, .044, .05), 0).add(ell(0, -.012, .058, .036, .032, .032), .02); both((_, s) => q.add(rope([[s * .072, .09, .012, .01], [s * .066, .05, .03, .018], [s * .035, .012, .06, .02]]), .016)); q.cut(ell(0, .037, .1, .022, .0085, .03), .006); both((_, s) => q.add(rope([[s * .002, .049, .1, .0095], [s * .021, .046, .093, .0095], [s * .04, .034, .076, .004]]), .006)); q.relief((x, y, z) => .0016 * Math.sin(x * 260 + y * 60)); }
  if (o.hat === 'beanie') { const k = o.hatc, f = o.slouch ?? 1, q = head({ color: k, pat: PAT.knit, cell: .0095 }); q.add(ell(0, .138, -.018, .0955, .096 * f, .11), 0).keep((x, y, z) => .142 + z * .3 - y, .008); head({ color: o.hatb ?? shade(k, .82), pat: PAT.knit, cell: .0085 }).add(ring([0, .143, -.012], .0895, .0145, 1.12, -.3), 0).add(ring([0, .159, -.014], .0885, .014, 1.12, -.3), .012); if (o.pom) head({ color: o.pom, pat: PAT.hair }).add(ell(0, .245, -.02, .036), 0).relief((x, y, z) => .004 * Math.sin(x * 210) * Math.sin(y * 200) * Math.sin(z * 190)); }
  if (o.hat === 'chupalla' || o.hat === 'felt') { const st = o.hat === 'chupalla', q = head({ color: o.hatc, pat: st ? PAT.straw : PAT.cloth, cell: .0066 }); q.add((f => (x, y, z) => f(x, y - (x * x * .6 - z * z * (st ? .1 : .9)), z))(turned([[.146, .198, .198, -.01], [.158, .2, .2, -.01], [.164, .1, .112, -.01]], .0055)), 0).add(turned([[.15, .0945, .107, -.012], [.2, .09, .102, -.012], [st ? .235 : .262, st ? .084 : .078, st ? .096 : .09, -.012]], .016), .014); if (!st) q.cut(ell(0, .285, -.012, .02, .034, .075), .03); head({ color: o.band ?? '#3a2520', cell: .0075 }).add(turned([[.163, .0975, .11, -.012], [.186, .0955, .108, -.012]], .004), 0); }
  return L;
}

/** eyes, lids, brows, mouth and glasses ride on the head bone */
function face(o, K, skin) {
  const HM = K.B.head.matrixWorld, hv = new THREE.Vector3(), onFace = (x, y) => { let z = .13; for (let i = 0; i < 30; i++) { hv.set(x, y, z).multiplyScalar(K.D.head).applyMatrix4(HM); const d = skin.sd(hv.x, hv.y, hv.z) / K.D.head; if (d < .0002) break; z -= d * .8; } return z; }; // the skin itself says where a brow or a lip lies
  const g = new THREE.Group(), hs = K.D.head; g.scale.setScalar(hs); K.B.head.add(g); const sk = shade(o.skin, .9), F = { g, eyes: [], lids: [], brows: [], blink: 2, open: 0 };
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * .0315, .0925, .0655); g.add(e); const R = .0182 * (o.eyeSize ?? 1), ball = new THREE.Group(); e.add(ball); bit(new THREE.SphereGeometry(R, 16, 12), '#eee6da', ball); const cap = (t, r, k, m) => { const q = bit(new THREE.SphereGeometry(r, 16, 5, 0, TAU, 0, t), k, ball, m); q.rotation.x = Math.PI / 2; return q; }; cap(.5, R * 1.012, o.eye ?? '#4a2c1a'); cap(.27, R * 1.022, '#0d0908'); const gl = new THREE.Mesh(new THREE.SphereGeometry(.0016, 6, 5), glint); gl.position.set(.0045, .0052, R * .97); ball.add(gl);
    const lid = new THREE.Group(); e.add(lid); const U = bit(new THREE.SphereGeometry(R * 1.1, 18, 8, 0, TAU, 0, Math.PI / 2), sk, lid); U.material = plain; const rim = bit(new THREE.TorusGeometry(R * 1.1, .0013, 5, 24, Math.PI), '#2a1a14', lid); rim.rotation.x = Math.PI / 2; const lo = bit(new THREE.SphereGeometry(R * 1.08, 18, 6, 0, TAU, Math.PI / 2, Math.PI / 2), sk, e); lo.rotation.x = .46; lo.rotation.z = -s * .06; e.rotation.z = -s * .05; F.eyes.push(ball); F.lids.push(lid);
    const b = new THREE.Group(); b.position.set(s * .032, .1165, 0); g.add(b); const c = new THREE.CatmullRomCurve3([[-.0175, -.0022], [-.006, .0022], [.007, .0035], [.0215, -.002]].map(([a, h]) => new THREE.Vector3(s * a, h, onFace(s * (.032 + a), .1165 + h) + .0005))); const t = new THREE.TubeGeometry(c, 10, o.browW ?? .0029, 6); bit(t, o.brow ?? shade(o.hair, .8), b); F.brows.push(b);
  }
  const m = new THREE.Group(); m.position.set(0, .035, 0); g.add(m); const k = o.smile ?? .0022, line = new THREE.CatmullRomCurve3([[-.0175, k], [-.009, 0], [0, .0003], [.009, 0], [.0175, k]].map(p => new THREE.Vector3(p[0], p[1], onFace(p[0], .035 + p[1]) + .0002))); F.line = bit(new THREE.TubeGeometry(line, 12, .00115, 5), mixc(o.skin, '#3a1410', .78), m); { const a = F.line.geometry.attributes.position, y0 = a.array.slice(); F.bend = v => { if (Math.abs(v - (F.bent ?? 0)) < .00006) return; F.bent = v; for (let i = 0; i < a.count; i++) a.array[i * 3 + 1] = y0[i * 3 + 1] + v * (a.array[i * 3] / .0175) ** 2; a.needsUpdate = true; }; } F.mouth = bit(new THREE.SphereGeometry(1, 14, 10), '#3a1512', m); F.mouth.scale.set(.0125, .0005, .004); F.mouth.position.z = onFace(0, .035) - .0015;
  if (o.glasses) { const c = '#2b2523'; for (const s of [-1, 1]) { const q = bit(new THREE.TorusGeometry(.0225, .0015, 6, 26), c, g); q.position.set(s * .0325, .0905, .0925); q.rotation.y = s * .16; const a = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(s * .054, .093, .088), new THREE.Vector3(s * .081, .092, -.004)), 1, .0014, 5); bit(a, c, g); } bit(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-.0105, .094, .0955), new THREE.Vector3(0, .0975, .0975), new THREE.Vector3(.0105, .094, .0955)]), 6, .0014, 5), c, g); }
  return F;
}

const solo = { chest: { i: 0, seg: [[0, 0, 0], [0, .1, 0]], r: .1 } }, solid = L => { const m = new THREE.Mesh(sculpt(L, solo, [-.4, -.95, -.4], [.4, .5, .4]), figMat); m.castShadow = true; return m; };
/** a geologist's pick: square striking face, long point, one-piece steel shank, nylon grip */
export function hammer() {
  const S = { pat: PAT.steel, color: '#a3a9ad', cell: .0042 };
  return solid([new Layer(S).add(box([0, .19, 0], [.0052, .125, .0095], .0035), 0).add(box([0, .312, .002], [.012, .0155, .019], .005), .012).add(cone([0, .313, .02], [0, .313, .036], .0095, .0095), .008).add(box([0, .313, .05], [.0135, .0135, .0135], .0025), .003).add(rope([[0, .3135, -.012, .0125], [0, .3145, -.05, .0108], [0, .309, -.09, .0076], [0, .296, -.132, .0024]]), .008),
    new Layer({ color: '#2456a0', pat: PAT.cloth, cell: .0058 }).add(turned([[-.004, .0125, .0175], [.012, .0145, .0195], [.04, .0115, .016], [.075, .0135, .0185], [.12, .0115, .016], [.135, .0095, .014]], .006), 0).relief((x, y) => .0009 * Math.sin(y * 520))]);
}
const cane = () => solid([new Layer({ color: '#7a5433', pat: PAT.hair, cell: .007 }).add(rope([[0, -.8, 0, .0095], [.004, -.4, 0, .0115], [0, .02, 0, .0125], [0, .055, -.015, .013], [0, .068, -.045, .013], [0, .055, -.075, .0125]]), 0)]);
const book = () => solid([new Layer({ color: '#7c3b2c', pat: PAT.leather, cell: .006 }).add(box([0, 0, 0], [.062, .008, .085], .005), 0), new Layer({ color: '#efe6cf', cell: .006 }).add(box([.002, .008, 0], [.058, .006, .08], .003), 0)]);

export function person(o) {
  const root = new THREE.Group(), body = new THREE.Group(), S = o.h ?? 1; root.add(body); body.scale.setScalar(S); const K = skeleton(o), layers = dress(o, K), geo = sculpt(layers, K.W), m = new THREE.SkinnedMesh(geo, figMat); m.castShadow = m.receiveShadow = true;
  m.add(K.B.hips); m.bind(new THREE.Skeleton(K.list)); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .85, 0), 1.35); body.add(m); const F = face(o, K, layers[0]); F.g.traverse(q => { if (q.isMesh) q.castShadow = false; });
  // how thick the clothed trunk is at each height, so that sleeves can stay outside it: [height, half width, half depth, how far forward]
  const T = K.D.trunk, y0 = K.D.hip, ww = o.wide ?? 1, be = o.belly ?? 0, extra = o.vest ? .014 : o.apron ? .012 : 0, girth = [[y0 - (o.skirt ? .3 : o.long ?? .1) - .02, .188 * ww + extra, .148 + be * .8 + extra, 0], [y0 + .03 * T, .18 * ww + extra, .14 + be * 1.1 + extra, be * .25], [y0 + .17 * T, .155 * ww + extra, .122 + be + extra, be * .3], [y0 + .33 * T, .166 * ww + extra, .127 + be * .25 + extra, 0], [y0 + .43 * T, .13 * ww, .1, 0]];
  const P = { girth, root, body, S, B: K.B, D: K.D, F, o, mesh: m, ph: Math.random() * 6, t: Math.random() * 90, cur: {}, pose: 'stand', talk: 0, name: o.name, gaze: null, mv: 0, foot: { L: null, R: null }, gy: { L: 0, R: 0 }, tail: { x: 0, z: 0, vx: 0, vz: 0 }, sp: 0 };
  const hold = (q, n, s) => { q.rotation.set(Math.PI / 2, 0, 0); q.position.set(-s * .027, -.083, -.055); K.B['ha' + n].add(q); return q; };
  if (o.pack) { P.hammer = hold(hammer(), 'R', -1); P.hammer.visible = false; P.slung = hammer(); P.slung.position.set(-.1, -.12, -.292); P.slung.rotation.set(0, -Math.PI / 2, 0); K.B.chest.add(P.slung); }
  if (o.stick) { P.stick = cane(); K.B.haR.add(P.stick); P.stick.position.set(.02, -.085, .005); }
  if (o.pose === 'write' || o.book) { P.book = book(); K.B.haL.add(P.book); P.book.position.set(-.035, -.1, .02); P.book.rotation.set(0, 0, 1.35); P.book.visible = false; }
  P.tools = {}; return P;
}
const TOOLS = { // light props made of clay, built the first time somebody picks them up: [builder, position, rotation] in the hand
  cup: c => { c.loft([[-.035, .022, .022, '#6b4426'], [0, .036, .036, '#8a5a32'], [.035, .026, .026, '#6b4426']], 8); c.limb([0, .02, 0], [.012, .085, .02], .0035, .0035, 4, '#c9cfcc'); },
  mug: c => { c.loft([[-.045, .034, .034, '#d9dfe0'], [.045, .036, .036, '#eef1ef'], [.04, .029, .029, '#3a241a']], 10); },
  broom: c => { c.limb([0, -.82, 0], [0, .55, 0], .013, .012, 6, '#a07a4c'); c.loft([[-1.2, .11, .05, '#b98f45'], [-1.0, .075, .04, '#c79f55'], [-.82, .025, .025, '#8a5a32']], 8); },
  hoe: c => { c.limb([0, -.9, 0], [0, .5, 0], .014, .013, 6, '#8a6a45'); c.box(0, -.95, .07, .15, .1, .012, '#6d7376'); c.limb([0, -.88, 0], [0, -.88, .07], .01, .01, 5, '#6d7376'); },
  rod: c => { c.limb([0, -.25, 0], [0, .4, 0], .014, .011, 6, '#7a5433'); c.limb([0, .4, 0], [0, 2.4, .0], .009, .003, 5, '#8f6b43'); },
  mallet: c => { c.limb([0, -.06, 0], [0, .22, 0], .012, .012, 6, '#a07a4c'); c.box(0, .2, 0, .05, .06, .12, '#7a5433'); },
  box: c => { c.box(0, -.16, 0, .46, .28, .32, '#a9793f'); c.box(0, .12, 0, .48, .015, .34, '#b98a50'); c.limb([-.23, -.02, .165], [.23, -.02, .165], .006, .006, 4, '#d8caa6'); },
};
const HOLD = { cup: ['haR', [.0, -.085, .035], [0, 0, 0]], mug: ['haR', [0, -.085, .035], [0, 0, 0]], broom: ['haR', [.02, -.085, .01], null], hoe: ['haR', [.02, -.085, .01], null], rod: ['haR', [.02, -.085, .01], null], mallet: ['haR', [.027, -.083, -.03], [Math.PI / 2, 0, 0]], box: ['chest', [0, -.13, .36], [0, 0, 0]] };
function tool(P, k) { for (const n in P.tools) P.tools[n].visible = n === k; if (!k || P.tools[k]) return; const c = new Clay(5); TOOLS[k](c); const m = new THREE.Mesh(c.geometry(), clayMat), [b, p, r] = HOLD[k]; m.castShadow = true; m.position.set(...p); if (r) m.rotation.set(...r); m.free = !r; P.B[b].add(m); P.tools[k] = m; }

// --- movement ------------------------------------------------------------------------------------------------
const Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), m4 = new THREE.Matrix4(), qa = Q(), qb = Q(), qc = Q(), qf = Q(), E = new THREE.Euler();
/** one foot through a stride: u 0..1 from heel strike. Planted feet move back at exactly the walking speed. */
function stride(u, L, duty, run) {
  const R = L * duty, h = lerp(.075, .25, run), off = lerp(.95, 1.25, run), hit = lerp(-.36, -.08, run);
  if (u < duty) { const s = u / duty; return { z: R * (.5 - s), y: 0, p: hit * smooth(.16, 0, s) + off * smooth(lerp(.62, .45, run), 1, s) * .85, g: 1 }; }
  const s = (u - duty) / (1 - duty), sl = -L * (1 - duty), a = -R / 2, b = R / 2, s2 = s * s, s3 = s2 * s;
  const z = a * (2 * s3 - 3 * s2 + 1) + sl * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + sl * (s3 - s2);
  return { z: z + run * .1 * Math.sin(Math.PI * s), y: h * Math.pow(Math.sin(Math.PI * Math.pow(s, lerp(.85, .72, run))), 1.4), p: lerp(off * .85, hit, smooth(0, lerp(.62, .8, run), s)) + Math.sin(Math.PI * s) * lerp(-.1, .25, run), g: 0 };
}
/** ankle position for a foot that touches the ground with heel (p<0) or toe (p>0) at z */
const ankle = (z, y, p, h) => { const k = p > 0 ? .115 : -.055, c = Math.cos(p), s = Math.sin(p); return [z + k + h * s - k * c, y + h * c + k * s]; };
/** running is keyed at the ankle: plant under the body, push off long, heel up behind, knee through, reach and pull back */
const SWING = [[.17, -.53, .33, 1.6], [.36, -.33, .435, 1.72], [.56, .0, .335, .95], [.73, .27, .2, .22], [.89, .405, .125, -.2]];
function sprint(u, L, duty, h, k = 1) { // k < 1: shorter steps, for hills
  const R = L * duty, W = 1 - duty, OFF = 1.02, HIT = .3 * k;
  if (u < duty) { const s = u / duty, p = -.05 * smooth(.2, 0, s) + OFF * Math.pow(smooth(.36, 1.12, s), 1.15) / Math.pow(smooth(.36, 1.12, 1), 1.15), [z, y] = ankle(HIT - R * s, 0, p, h); return { z, y, p, g: 1 }; }
  const s = (u - duty) / W, a = ankle(HIT - R, 0, OFF, h), b = ankle(HIT, 0, -.05, h), K = [[0, ...a, OFF], ...SWING.map(q => [q[0], q[1] * k, q[2], q[3]]), [1, ...b, -.05]], n = K.length; let i = 0; while (i < n - 2 && s > K[i + 1][0]) i++;
  const v0 = [0, -L * W * 1.0, 1.9, 6], v1 = [0, -L * W * .8, -.35, .6], tan = j => j === 0 ? v0 : j === n - 1 ? v1 : K[j].map((_, c) => { const l = K[j - 1], m = K[j], r = K[j + 1], d0 = m[0] - l[0], d1 = r[0] - m[0]; return ((m[c] - l[c]) / d0 * d1 + (r[c] - m[c]) / d1 * d0) / (d0 + d1); });
  const A = K[i], B = K[i + 1], d = B[0] - A[0], t = (s - A[0]) / d, t2 = t * t, t3 = t2 * t, m0 = tan(i), m1 = tan(i + 1), H = c => A[c] * (2 * t3 - 3 * t2 + 1) + m0[c] * d * (t3 - 2 * t2 + t) + B[c] * (3 * t2 - 2 * t3) + m1[c] * d * (t3 - t2);
  return { z: H(1), y: H(2), p: H(3), g: 0 };
}
const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), vp = new THREE.Vector3(), vq = new THREE.Vector3();
/** how deep a sleeve sinks into the trunk: [upper arm and elbow, forearm and hand], metres */
function sunk(P, n, frames) {
  const { B, D, girth: G } = P, ua = B['ua' + n], fa = B['fa' + n], ha = B['ha' + n]; let up = 0, lo = 0; ua.updateMatrix(); fa.updateMatrix(); ha.updateMatrix(); M1.multiplyMatrices(frames.sh, ua.matrix); M2.multiplyMatrices(M1, fa.matrix); M3.multiplyMatrices(M2, ha.matrix);
  for (const [m, y, r, low] of [[M1, -D.ua * .72, .04, 0], [M2, 0, .042, 0], [M2, -D.fa * .33, .037, 1], [M2, -D.fa * .66, .034, 1], [M3, .02, .034, 1], [M3, -.05, .03, 1], [M3, -.105, .025, 1], [M3, -.15, .018, 1]]) {
    vp.set(0, y, 0).applyMatrix4(m); for (const [inv, rest, a, b] of frames.list) {
      vq.copy(vp).applyMatrix4(inv); vq.y += rest; if (vq.y < a || vq.y >= b || vq.y < G[0][0]) continue; let i = 0; while (i < 3 && vq.y > G[i + 1][0]) i++; const p = G[i], q = G[i + 1], t = clamp((vq.y - p[0]) / (q[0] - p[0])), w = lerp(p[1], q[1], t) + r, d = lerp(p[2], q[2], t) + r, z = vq.z - lerp(p[3], q[3], t), e = Math.hypot(vq.x / w, z / d); let s = Math.max(0, 1 - e) * Math.min(w, d);
      if (P.slung && vq.y > D.hip + .06) { const k = Math.min(.14 + r - Math.abs(vq.x), .1 + r - Math.abs(vq.z + .21)); s = Math.max(s, k); }
      if (low) lo = Math.max(lo, s); else up = Math.max(up, s);
    } }
  return [up, lo];
}
/** a plait lies on the chest, not in it: how deep its ends are */
function plaitSunk(P, n, fr) {
  const { B, girth: G } = P; let s = 0; B[n + 1].updateMatrix(); B[n + 2].updateMatrix(); M1.multiplyMatrices(fr.head, B[n + 1].matrix); M2.multiplyMatrices(M1, B[n + 2].matrix);
  for (const [m, y] of [[M1, -.06], [M2, 0], [M2, -.05], [M2, -.1], [M2, -.14]]) { vp.set(0, y, 0).applyMatrix4(m); for (const [inv, rest, a, b] of fr.list) { vq.copy(vp).applyMatrix4(inv); vq.y += rest; if (vq.y < a || vq.y >= b) continue; let i = 0; while (i < 3 && vq.y > G[i + 1][0]) i++; const p = G[i], q = G[i + 1], t = clamp((vq.y - p[0]) / (q[0] - p[0]), 0, 1), w = lerp(p[1], q[1], t) + .024, d = lerp(p[2], q[2], t) + .024; s = Math.max(s, (1 - Math.hypot(vq.x / w, (vq.z - lerp(p[3], q[3], t)) / d)) * d); } }
  return s;
}
const POSES = { // upper arm forward(-)/back, out, twist; elbow; then trunk
  stand: { ax: [.02, .02], az: [.05, .05], ay: [-.45, .45], e: [-.3, -.3], c: [.35, .35] },
  sit: { ax: [-.42, -.42], az: [.12, .12], ay: [-.35, .35], e: [-.75, -.75], c: [.2, .2], lean: .1, sit: 1 },
  swing: { ax: [.4, .4], az: [.5, .5], ay: [0, 0], e: [-2.2, -2.2], c: [1.2, 1.2], sit: 1 },
  kneel: { ax: [-.55, -.75], az: [.12, .1], ay: [-.2, .2], e: [-.75, -.55], c: [.5, .5], lean: .42, kneel: 1 },
  lean: { ax: [.18, .18], az: [.2, .2], ay: [-.75, .75], e: [-.62, -.62], c: [.6, .6], lean: -.05, hipx: .03 },
  write: { ax: [-.42, -.38], az: [.1, .16], ay: [-.5, .75], e: [-1.45, -1.5], c: [.5, .9], lean: .05, nod: .28 },
  hips: { ax: [.42, .42], az: [.72, .72], ay: [-1.25, 1.25], e: [-1.55, -1.55], c: [.6, .6], lean: -.03 },
  wave: { ax: [.05, -2.5], az: [.1, .42], ay: [-.25, .2], e: [-.22, -.5], c: [.35, .02] },
  work: { ax: [-.95, -1.0], az: [.1, .1], ay: [-.35, .35], e: [-.7, -.8], c: [.9, .9], lean: .5, drop: .06 },
  hammer: { ax: [-.25, -.9], az: [.18, .12], ay: [-.35, .25], e: [-.6, -1.15], c: [.4, 1.35], lean: .2, drop: .05 },
  stick: { ax: [.05, -.42], az: [.1, .13], ay: [-.35, .1], e: [-.45, -.42], c: [.35, 1.15], lean: .16 },
};
Object.assign(POSES, { // what people do with their day; tool: the thing in the right hand
  cross: { ax: [-.42, -.5], az: [.1, .1], ay: [-1.05, 1.05], e: [-1.62, -1.68], c: [.8, .8], lean: -.02, g: 1 },
  clasp: { ax: [-.2, -.2], az: [.12, .12], ay: [-.72, .72], e: [-1.02, -1.02], c: [.75, .75], g: 1 },
  mate: { ax: [-.1, -.42], az: [.08, .1], ay: [-.7, .62], e: [-.5, -1.55], c: [.5, 1], tool: 'cup', g: 1 },
  mug: { ax: [-.42, -.52], az: [.12, .12], ay: [-.35, .5], e: [-.75, -1.45], c: [.2, 1], lean: .06, sit: 1, tool: 'cup' },
  sweep: { ax: [-.72, -.6], az: [.14, .16], ay: [-.55, .4], e: [-.95, -.62], c: [1.2, 1.2], lean: .2, tool: 'broom' },
  hoe: { ax: [-.85, -.7], az: [.12, .14], ay: [-.5, .35], e: [-.72, -.45], c: [1.2, 1.2], lean: .34, drop: .03, tool: 'hoe' },
  fish: { ax: [-.35, -.62], az: [.1, .12], ay: [-.55, .3], e: [-1.2, -.95], c: [.9, 1.2], lean: .04, nod: .12, tool: 'rod' },
  hang: { ax: [-2.25, -2.3], az: [.16, .16], ay: [-.1, .1], e: [-.5, -.45], c: [.9, .9], lean: -.05, nod: -.3 },
  feed: { ax: [-.55, -.9], az: [.1, .25], ay: [-.75, .0], e: [-1.35, -.55], c: [.8, .5], lean: .14, nod: .2 },
  mend: { ax: [-.62, -.62], az: [.12, .12], ay: [-.4, .4], e: [-1.05, -1.05], c: [.9, .9], lean: .2, sit: 1, nod: .3 },
  tap: { ax: [-.6, -.85], az: [.12, .12], ay: [-.35, .2], e: [-.7, -1.0], c: [.5, 1.3], lean: .32, drop: .04, tool: 'mallet' },
  draw: { ax: [-.45, -.95], az: [.12, .08], ay: [-.3, .2], e: [-.9, -.5], c: [.5, .9], lean: .5, kneel: 1, nod: .2 },
  carry: { ax: [-.62, -.62], az: [.06, .06], ay: [-.12, .12], e: [-1.05, -1.05], c: [.6, .6], lean: -.05, tool: 'box', keep: 1 },
  shield: { ax: [-.05, -1.55], az: [.1, .12], ay: [-.35, .35], e: [-.4, -1.35], c: [.35, .3], lean: .02, nod: -.12, g: 1 },
  brace: { ax: [-.35, -.35], az: [.5, .5], ay: [-.1, .1], e: [-.65, -.65], c: [.05, .05], lean: .16, drop: .07 },
  gaze: { ax: [.16, .16], az: [.16, .16], ay: [-1.1, 1.1], e: [-.75, -.75], c: [.7, .7], lean: -.04, nod: -.06 },
});
/** things said with the body, laid over whatever pose is held. Each arm: [forward(-), out, twist inwards, elbow, curl]; null leaves it where it is */
const GEST = {
  open: (t, u) => ({ a: [null, [-.2 + .06 * wob(t * 2.4, 3), .2, -.3, -.92 + .1 * wob(t * 2.7, 0), .1]], hz: .03 }),
  beat: (t, u) => ({ a: [null, [-.26 + .09 * Math.sin(t * 5.2), .14, .1, -1 + .16 * Math.sin(t * 5.2 + .5), .5]], hx: .05 * Math.sin(t * 5.2) }),
  beatL: (t, u) => ({ a: [[-.26 + .09 * Math.sin(t * 5), .14, .1, -1 + .16 * Math.sin(t * 5 + .5), .5], null], hx: .05 * Math.sin(t * 5) }),
  shrug: (t, u) => ({ a: [[-.1, .3, -.6, -.95, 0], [-.1, .3, -.6, -.95, 0]], sh: .2, hz: .13, hx: -.03 }),
  heart: (t, u) => ({ a: [null, [-.62, .06, .98, -1.92, .25]], hx: .07, hz: -.04 }),
  chin: (t, u) => ({ a: [[-.3, .06, .95, -1.5, .7], [-.82, .02, .52, -2.2, .85]], hx: -.06, hy: .16, hz: .07 }),
  wring: (t, u) => ({ a: [[-.42 + .03 * Math.sin(t * 3), .08, .74, -1.32 + .05 * Math.sin(t * 3.4), .85], [-.42 + .03 * Math.sin(t * 3 + 2), .08, .74, -1.36 + .05 * Math.sin(t * 3.4 + 2), .85]], hx: .1 }),
  count: (t, u) => ({ a: [[-.55, .08, .4, -1.35, .15], [-.6 + .07 * Math.max(0, Math.sin(t * 6)), .06, .6, -1.5, .9]], hx: .12 }),
  size: (t, u) => { const k = .28 * Math.sin(Math.min(1, u * 2) * Math.PI * .5); return { a: [[-.34, .1, .32 - k, -1.05, .35], [-.34, .1, .32 - k, -1.05, .35]], hx: .06 }; },
  wide: (t, u) => { const k = smooth(.05, .75, u); return { a: [null, [-1.12, lerp(-.05, 1.05, k), -.1, -.32, .1]], hy: lerp(.12, -.42, k) }; },
  chop: (t, u) => ({ a: [null, [-.4 + .2 * Math.max(0, Math.sin(t * 7)), .08, .25, -1.28, .02]], hx: .06 * Math.sin(t * 7) }),
  stop: (t, u) => ({ a: [null, [-1.05, .12, -.05, -1.05, 0]], hz: 0 }),
  fists: (t, u) => ({ a: [[-.1, .14, .15, -.8, 1.2], [-.1, .14, .15, -.8, 1.2]], sh: .08 * Math.abs(Math.sin(t * 6)) }),
  hello: (t, u) => ({ a: [null, [-2.1, .3, -.2, -.85 + Math.sin(t * 9) * .3, 0]], hz: -.06 }),
  brow: (t, u) => ({ a: [null, [-1.9, .06, .62, -2.05, .4]], hx: .16 }),
  hip: (t, u) => ({ a: [[.4, .66, .85, -1.5, .6], null], hz: .05 }),
  point: (t, u, P) => { const d = P.aim ? clamp(angDiff(P.root.rotation.y, Math.atan2(P.aim.x - P.root.position.x, P.aim.z - P.root.position.z)), -1.9, 1.9) : -.35, up = P.aim ? clamp(Math.atan2(P.aim.y - P.root.position.y - 1.3, Math.hypot(P.aim.x - P.root.position.x, P.aim.z - P.root.position.z)), -.3, .5) : 0, q = [-1.42 - up, Math.min(1.35, Math.abs(d)), 0, -.12, .75]; return { a: d > 0 ? [q, null] : [null, q], hy: d * .35 }; },
  nod: (t, u) => ({ hx: .13 * Math.sin(u * TAU * 2) }), shake: (t, u) => ({ hy: .24 * Math.sin(u * TAU * 2.5) * (1 - u) }), tilt: () => ({ hz: .19, hx: .03 }), down: () => ({ hx: .34, hz: .04 }), away: () => ({ hy: .62, hx: .06 }), up: () => ({ hx: -.3, hy: -.12 }),
  laugh: (t, u) => ({ hx: -.14, bounce: .035 * Math.abs(Math.sin(t * 13)) * (1 - u), a: [null, [-.3, .1, .7, -1.35, .4]] }), sigh: (t, u) => ({ hx: .12, sh: -.05, breath: Math.sin(Math.min(1, u * 1.4) * Math.PI) }),
};
export const gesture = (P, name, dur = 1.9) => { if (GEST[name]) P.gest = { name, t: 0, d: dur }; };
/** faces: [inner brow up, brow height, asymmetry, corners of the mouth, lids, gaze drop] */
const MOOD = { calm: [0, 0, 0, 0, 0, 0], happy: [.03, .0016, 0, .0042, -.16, 0], warm: [.05, .0008, 0, .0024, -.08, 0], worried: [.24, .0016, 0, -.0022, .1, 0], sad: [.27, -.0002, 0, -.0026, -.16, .1], remember: [.11, .001, 0, .0009, -.12, 0], unsure: [.07, .0012, .0032, -.0008, 0, 0], surprise: [.06, .0052, 0, -.0005, .34, 0], stern: [-.2, -.0024, 0, -.0014, -.07, 0], tired: [.1, -.0006, 0, -.0011, -.24, .06], proud: [-.03, .0012, 0, .0026, -.1, -.05], joke: [0, .0008, .0036, .0026, -.1, 0] };
const wob = (t, a) => Math.sin(t) * .6 + Math.sin(t * 1.73 + a) * .4;

/** speed in m/s over the ground, air: vertical speed or null */
export function animate(P, dt, speed = 0, air = null) {
  const { B, D, S, F, o } = P, w = o.poncho && P.pose === 'hips' ? 'lean' : P.pose, N = POSES[w] ?? POSES.stand, C = P.cur; P.t += dt; const t = P.t, v = speed / S; P.sp = damp(P.sp, v, 14, dt); const mv = P.mv = damp(P.mv, clamp(v / .9), 12, dt), run = smooth(3, 4.5, P.sp);
  // the slope of the ground along the way being walked: hills are taken with shorter steps, a bent back and lighter heels
  const world = P.root.parent && !P.flat, ry = P.root.rotation.y, cy = Math.cos(ry), sy = Math.sin(ry), at = (lx, lz) => World.support(P.root.position.x + (lx * cy + lz * sy) * S, P.root.position.z + (-lx * sy + lz * cy) * S, P.root.position.y).y - P.root.position.y;
  P.gr = damp(P.gr ?? 0, world && air === null ? clamp((at(0, .36) - at(0, -.36)) / (.72 * S), -1, 1) : 0, 9, dt); const gr = P.gr * mv, hill = Math.abs(gr);
  // ash, loose stone and water are walked with short, high, wide steps and the eyes on the ground
  if (world && air === null && mv > .1 && (P.ft = (P.ft ?? Math.random() * .3) - dt) < 0) { P.ft = .28; P.tread = World.footing(P.root.position.x, P.root.position.z, P.root.position.y); } const FT = world && air === null ? P.tread : null, care = P.care = damp(P.care ?? 0, FT ? FT[0] * mv : 0, 5, dt), lift = P.lift = damp(P.lift ?? 0, FT ? FT[1] * mv : 0, 5, dt), kL = (1 - (gr > 0 ? .5 : .46) * Math.min(1, hill)) * (1 - .26 * care * (1 - .55 * run));
  // the wind: she leans into it, more on open high ground than among the houses
  const gust = world && !N.sit && !N.kneel ? smooth(.35, 1.3, World.wind) * (.3 + .7 * smooth(45, 115, P.root.position.y)) * (.75 + .25 * wob(t * .9, 3)) * (.35 + .65 * mv) : 0, wF = P.wF = damp(P.wF ?? 0, -(sy * .51 + cy * .86) * gust, 3, dt), wS = P.wS = damp(P.wS ?? 0, (cy * .51 - sy * .86) * gust, 3, dt);
  const L = kL * lerp(Math.min(1.9, .2 + 1.07 * Math.sqrt(P.sp)) * (1 - .16 * (o.age ?? 0)), lerp(2.3, 3.2, clamp((P.sp - 3.4) / 2)), run), duty = lerp(.6, .28, run); if (air === null) P.ph += v * dt / L * TAU; const f = ((P.ph / TAU) % 1 + 1) % 1, c1 = Math.cos(f * TAU), mid = duty / 2, c2 = Math.cos((f - mid) * 2 * TAU), sway = Math.cos((f - mid) * TAU);
  const q = (k, x, r = 7) => (C[k] = damp(C[k] ?? x, x, r, dt)), still = 1 - mv, br = Math.sin(t * 1.5), shift = wob(t * .33, 1.3) * still * (N.sit || N.kneel ? 0 : 1), fly = q('fly', air !== null ? 1 : 0, air !== null ? 20 : 14), talk = P.talk > 0 ? 1 : 0; if (talk) P.talk -= dt; const tk = q('tk', talk, 6);
  // the gesture being made: rises quickly, is held, and lets go slowly
  let ge = null; const GS = P.gest; if (GS) { GS.t += dt; if (GS.t > GS.d) P.gest = null; else { ge = GEST[GS.name](t, GS.t / GS.d, P); ge.k = Math.min(1, GS.t / .3, (GS.d - GS.t) / .45); } } const gw = q('gw', ge ? smooth(0, 1, ge.k) : 0, 16), gA = q('gL', ge?.a?.[0] ? 1 : 0, 9), gB = q('gR', ge?.a?.[1] ? 1 : 0, 9), M = P.mood = MOOD[P.mood] ? P.mood : 'calm', mo5 = MOOD[M];
  // in the air: push off, tuck, reach for the ground; then the knees take the landing
  const vk = clamp((air ?? 0) / 4.2, -1, 1), rise = q('rise', Math.max(0, vk), 22), fall = q('fall', Math.max(0, -vk), 16), dash = q('dash', smooth(1.2, 3.4, v), 10);
  if (air !== null && !P.up) { P.up = true; P.lead = f < .5 ? -1 : 1; } // the leg that was swinging goes first
  if (air === null && P.up) { P.up = false; P.dip = clamp(-P.air / 6) * (1 - .45 * dash); if (dash > .3) P.ph = P.lead > 0 ? 0 : Math.PI; } P.air = air ?? 0; P.dip = damp(P.dip ?? 0, 0, 7, dt); const dip = q('dip', Math.max(P.dip, P.crouch ?? 0), 24), lead = P.lead ?? 1;
  // pelvis
  const sit = q('sit', N.sit ? 1 : 0, 6), kn = q('kn', N.kneel ? 1 : 0, 6), age = o.age ?? 0, H = B.hips, lean = q('lean', (N.lean ?? 0) + (w === 'stand' ? 0 : 0)) + age * .3 * (1 - mv * .3) + dip * .42 + fly * (.06 - .1 * rise + .14 * fall) - (P.flat ? (P.pump ?? 0) * .22 : 0);
  const run1 = run * mv, bob = mv * lerp(.021 * c2, -.048 * c2, run); let drop = mv * lerp(.031, .062, run) + .006 + q('drop', N.drop ?? 0) + care * .016 - fly * rise * .05 + age * .03 + dip * .16;
  const G = P.gy, foot = {};
  for (const [n, s] of SIDES) {
    const u = (f + (s > 0 ? 0 : .5)) % 1, a = stride(u, L, duty, 0), J = sprint(u, L, duty, D.ank, kL), rw = run1 * (1 - fly) * (1 - sit) * (1 - kn), x = lerp(s * (D.hw + .012), s * lerp(D.hw * .6, D.hw * .42, run) + s * care * .022 * (1 - run), mv); let z = a.z * mv + still * (s > 0 ? .018 : -.022) + Math.max(0, -gr) * .1, y = a.y * mv * (1 - .6 * Math.max(0, -gr)) * (1 + lift), p = a.p * mv, out = s * lerp(.2, .06, mv);
    if (sit) { z = lerp(z, D.shin * .98 + s * .02, sit); if (P.flat) { const k = P.pump ?? 0; z = lerp(z, D.thigh * .9 + (k > 0 ? .24 : .16) * k, sit); y = lerp(y, Math.max(.02, .5 / S - D.shin - D.ank * .6) + Math.max(0, k) * .13, sit); } } if (kn) { z = lerp(z, s > 0 ? .3 : -.34, kn); p = lerp(p, s > 0 ? 0 : 1.15, kn); }
    if (fly) { const mix = (a, b, c) => b + (a - b) * rise + (c - b) * fall, o = s === lead; // each: leaving the ground, at the top, coming down
      z = lerp(z, lerp(mix(-.05, o ? .02 : -.1, o ? .09 : .02), o ? mix(.26, .34, .36) : mix(-.4, -.38, -.2), dash), fly); y = lerp(y, lerp(mix(-.13, o ? .15 : .11, .0), o ? mix(.26, .3, .06) : mix(-.06, .16, .2), dash), fly); p = lerp(p, lerp(mix(.8, .5, .12), o ? mix(.15, .05, -.18) : mix(.95, .9, .6), dash), fly); }
    p += Math.max(0, gr) * .34 * a.g * (1 - rw); const z0 = z; let g = 0, sl = 0; if (world && air === null) { if (rw > .5) z = J.z; const a1 = at(x, z + .09), a0 = at(x, z - .06); g = clamp(Math.max((a0 + a1) / 2, Math.min(a0, a1) + .02) / S, -.34, .36); sl = clamp(Math.atan2(a0 - a1, .15 * S), -.75, .75); if (Math.abs(a0 - a1) > .19 * S) sl = 0; z = z0; }
    G[n] = damp(G[n], g, mv > .3 ? 60 : 12, dt); let [kz, ky] = ankle(z, y, p, D.ank); kz = lerp(kz, J.z, rw); ky = lerp(ky, J.y, rw); p = lerp(p, J.p, rw); const SL = q('sl' + n, sl, 14); kz += D.ank * Math.sin(SL); ky -= D.ank * (1 - Math.cos(SL)); foot[n] = { x: x + Math.sin(out) * (kz - z), y: ky, z: kz, p, out, g: G[n], sl: SL, on: rw > .5 ? J.g : a.g };
  }
  const low = Math.min(foot.L.g, foot.R.g), gm = q('gm', lerp(lerp(low, (foot.L.g + foot.R.g) / 2, .25 * mv), 0, smooth(.06, .3, hill)), 11);
  // on a hill the hips come down only as far as the standing leg needs
  let need = 0; const hl = smooth(.08, .3, hill); if (hl > 0) for (const n of ['L', 'R']) { const a = foot[n]; if (a.on) need = Math.max(need, D.hip - drop + gm - (a.y + a.g + Math.sqrt(Math.max(.05, ((D.thigh + D.shin) * .985) ** 2 - a.z * a.z)))); } const sink = q('sink', Math.min(need, .16) * hl, 16), hipH = lerp(lerp(D.hip - drop + bob + br * .002 - Math.abs(shift) * .006, .5 / S * (o.seat ?? 1), sit), .47 * D.hip / .9, kn);
  H.position.set(shift * .028 + q('hipx', N.hipx ?? 0) + mv * sway * lerp(.026, .01, run), hipH + gm - sink, -lean * .1 - kn * .02 + run1 * .01 + gr * .05); const twist = -mv * c1 * lerp(.13, .16, run);
  H.rotation.set(lean * .22 + run1 * .13 - sit * .1, twist, mv * sway * lerp(.045, .06, run) - shift * .05); H.updateMatrix();
  // legs: solve hip and knee for where the foot has to be
  for (const [n, s] of SIDES) {
    const a = foot[n], th = B['th' + n], si = B['si' + n], ft = B['ft' + n], p = a.p; v1.set(a.x, a.y + a.g, a.z); // toe or heel stays on the ground while the foot rolls
    E.set(p + a.sl * (a.on || still > .5 ? 1 : .4), a.out, 0, 'YXZ'); qf.setFromEuler(E);
    v3.copy(th.position).applyMatrix4(H.matrix); v1.sub(v3); let d = v1.length(); const l1 = D.thigh, l2 = D.shin, m = Math.min(d, (l1 + l2) * .9985); if (d > m) v1.multiplyScalar(m / d); d = m; v1.normalize();
    const kn1 = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)); v2.copy(v1).negate(); v4.set(Math.sin(a.out * .8 + s * (.04 + sit * .06)), 0, Math.cos(a.out * .8)); v3.crossVectors(v2, v4).normalize(); v4.crossVectors(v3, v2); m4.makeBasis(v3, v2, v4); qa.setFromRotationMatrix(m4).multiply(qb.setFromAxisAngle(X, -al));
    th.quaternion.copy(qc.copy(H.quaternion).invert()).multiply(qa); si.rotation.set(kn1, 0, 0); qa.multiply(si.quaternion); ft.quaternion.copy(qa.invert()).multiply(qf); E.setFromQuaternion(ft.quaternion, 'XYZ'); if (E.x < -.62 || E.x > 1.02) { E.x = clamp(E.x, -.62, 1.02); ft.quaternion.setFromEuler(E); } // an ankle only bends so far
    B['to' + n].rotation.x = p > 0 ? -p * .82 * (a.on ? 1 : lerp(1, .15, run1)) : 0;
  }
  // trunk and head
  const g1 = wob(t * 1.9, 2) * tk, g2 = wob(t * 2.6, .4) * tk; let hy = 0, hx = 0; if (P.gaze) { const r = P.root, G2 = P.gaze, dd = angDiff(ry, Math.atan2(G2.x - r.position.x, G2.z - r.position.z)), l = Math.hypot(G2.x - r.position.x, G2.z - r.position.z); if (Math.abs(dd) < 1.75) { hy = clamp(dd, -.85, .85); hx = -clamp(Math.atan2(G2.y - r.position.y - 1.55 * S, l), -.5, .6); } } else { hy = wob(t * .29, 2.2) * .3 * still; hx = wob(t * .23, .6) * .05 * still; }
  const want = hy; hy = q('hy', hy, P.slowHead ? 2.2 : 5); hx = q('hx', hx + (P.gaze ? 0 : (N.nod ?? 0) + care * .16 + Math.max(0, wF) * .12) + mo5[5], 5); const ghx = q('ghx', (ge?.hx ?? 0), 9), ghy = clamp(q('ghy', (ge?.hy ?? 0), 7), -.9 - hy, .9 - hy), ghz = q('ghz', (ge?.hz ?? 0) + (M === 'unsure' ? .07 : 0), 6); const ht = -twist * lerp(1.5, 2.3, run), fwd = lean + mv * lerp(.045, .2, run) + (gr > 0 ? gr * lerp(.42, .3, run) : gr * lerp(.16, .22, run)) + (wF > 0 ? wF * .2 : wF * .07) + care * .05 * (1 - run);
  B.spine.rotation.set(fwd * .42 + br * .006, ht * .4 + hy * .14, -H.rotation.z * .55 + wS * .06); B.chest.rotation.set(fwd * .4 + br * .012 + tk * g2 * .02, ht * .6 + hy * .2 + g1 * .05, -H.rotation.z * .5 + shift * .02);
  const back = -(H.rotation.x + B.spine.rotation.x + B.chest.rotation.x) * .82, yaw = -(twist + ht) * .9; B.neck.rotation.set(back * .18 + hx * .3 + ghx * .3, hy * .24 + yaw * .4 + ghy * .4, g1 * .02 + ghz * .35); B.head.rotation.set(back * .82 + hx * .7 + tk * (.035 * Math.sin(t * 5.3) + g2 * .04) + mv * c2 * .012, hy * .42 + yaw * .6 + g1 * .05 + ghy * .6, wob(t * .41, 3) * .035 * still + g1 * .045 + ghz * .65); B.head.rotation.x += ghx * .7; if (ge?.bounce) { B.chest.rotation.x -= ge.bounce; B.head.rotation.x += ge.bounce * .6; } if (ge?.breath) B.chest.rotation.x -= ge.breath * .05;
  // arms: pose, then swing, then talk
  const strike = w === 'hammer' ? ((P.hit = (P.hit ?? 0) + dt) % .72) / .72 : (P.hit = 0), blow = w === 'hammer' && P.hit < 2.16 ? (strike < .62 ? smooth(0, .62, strike) : 1 - smooth(.62, .76, strike)) : 0;
  const guard = !o.poncho && (N === POSES.stand || w === 'stick' || w === 'wave' || !!N.g || gw > .02 && !N.sit); let fr = null; if (guard || o.tails) { H.updateMatrix(); const a = H.matrix.clone(), b = (B.spine.updateMatrix(), a.clone().multiply(B.spine.matrix)), c = (B.chest.updateMatrix(), b.clone().multiply(B.chest.matrix)), T = D.trunk; fr = { chest: c, list: [[a.clone().invert(), D.hip, -9, D.hip + .07 * T], [b.clone().invert(), D.hip + .09 * T, D.hip + .07 * T, D.hip + .22 * T], [c.clone().invert(), D.hip + .24 * T, D.hip + .22 * T, D.hip + .42 * T]] }; }
  [['L', 1], ['R', -1]].forEach(([n, s], i) => {
    const sw = -s * Math.cos((f + .035) * TAU) * -1, A = mv * lerp(.2 + .13 * clamp(P.sp), .72, run), gest = (P.pose === 'stand' || (P.pose === 'stick' && s > 0) || P.pose === 'lean') ? tk * .16 * (1 - gw) * (s > 0 ? .55 + .45 * Math.sin(t * .8) : .5 - .5 * Math.sin(t * .8 + .6)) : 0;
    let ax = q('ax' + n, N.ax[i]) * (1 - (N.keep ? 0 : mv * .6)), az = q('az' + n, N.az[i]), ay = q('ay' + n, N.ay[i]) * (N.keep ? 1 : 1 - .65 * mv), e = q('e' + n, N.e[i]), c = q('c' + n, N.c[i]);
    const sa = N.keep ? .12 : 1; ax += (sw * A + mv * lerp(.02, .3, run)) * sa; e += -mv * sa * lerp(.02 + .22 * Math.max(0, -sw), 1.38 + .26 * -sw, run); ay += -s * run1 * (.3 - .3 * sw); az += run1 * .1 + mv * .02 + (N.keep ? 0 : care * .1); c = lerp(c, .9, run1);
    if (gest) { ax += gest * (-.42 + .16 * wob(t * 2.3, i * 2)); e += gest * (-1.0 + .35 * wob(t * 2.9, i + 1)); ay += -s * gest * (.15 + .3 * wob(t * 1.7, i)); c = lerp(c, .12, gest); }
    if (dip > .01) { ax += dip * (P.crouch ? .75 : -.3) * (1 - dash); e -= dip * .35 * (1 - dash); } // arms go back to gather, and forward to steady the landing
    if (fly) { const o = s === lead; ax = lerp(ax, lerp(-.3 - .75 * rise + .1 * fall, o ? .5 - .1 * fall : -.75 + .15 * fall, dash), fly); az = lerp(az, .12 + .28 * fall + .1 * dash, fly); e = lerp(e, lerp(-.6 - .25 * rise, -1.2, dash), fly); } if (w === 'wave' && s < 0) e += Math.sin(t * 8) * .38; if (w === 'write' && s < 0) { e += Math.sin(t * 8.5) * .035; ay += Math.sin(t * 1.1) * .08; } if (w === 'work') { ax += Math.sin(t * 4.2 + i * .5) * .12; e += Math.sin(t * 4.2 + i) * .16; } if (w === 'kneel') { ax += Math.sin(t * 1.4 + i * 1.7) * .12; e += Math.sin(t * 1.4 + i) * .1; }
    if (still > .5) {
      if (w === 'sweep') { const k = Math.sin(t * 3.1); ay += k * .3; ax += k * .1 * s; e += .1 * Math.cos(t * 3.1); } else if (w === 'hoe') { const k = Math.pow(Math.max(0, Math.sin(t * 2.7)), 2); ax -= k * .42; e -= k * .25; } else if (w === 'tap' && s < 0) { const k = Math.max(0, Math.sin(t * 7.4)) * (Math.sin(t * .8) > -.3 ? 1 : 0); ax -= k * .22; e -= k * .4; }
      else if (w === 'hang') { ax += .16 * wob(t * 1.6, i * 2); e += .2 * wob(t * 1.9, i); } else if (w === 'feed' && s < 0) { const k = smooth(.2, .9, Math.sin(t * 2.2)); ay += -k * .7; e += k * .35; az += k * .25; } else if (w === 'mend') { ax += .06 * Math.sin(t * 2.6 + i * 2); e += .16 * Math.sin(t * 2.6 + i * 2.4); ay += -s * .12 * Math.sin(t * 1.3 + i); } else if (w === 'draw' && s < 0) { ay += .22 * wob(t * 2.4, 1); e += .12 * wob(t * 3.1, 2); }
      else if ((w === 'mate' || w === 'mug') && s < 0) { const k = smooth(.55, .9, Math.sin(t * .62 + 1)); ax -= k * .28; e -= k * .55; } else if (w === 'fish') { e += .05 * wob(t * .9, i); if (s < 0) { const k = Math.pow(Math.max(0, Math.sin(t * .37)), 14); ax -= k * .35; } }
    }
    { const T5 = ge?.a?.[i], key = 'G' + n; if (T5) { const W5 = P[key] ??= [ax, az, 0, e, c]; for (let j = 0; j < 5; j++) W5[j] = damp(W5[j], T5[j], 13, dt); } const W5 = P[key]; if (W5) { const k = gw * (i ? gB : gA) * (1 - run1); if (k > .004) { ax = lerp(ax, W5[0], k); az = lerp(az, W5[1], k); ay = lerp(ay, -s * W5[2], k); e = lerp(e, W5[3], k); c = lerp(c, W5[4], k); } else if (!T5) P[key] = null; } }
    if (w === 'hammer' && s < 0) { ax += lerp(.12, -.62, blow); e += lerp(.55, -.35, blow); az += .34 * blow; }
    B['sh' + n].rotation.z = s * (br * .012 + q('sg' + n, (ge?.sh ?? 0) + (M === 'worried' ? .05 : 0), 9) + run1 * .04 + blow * (s < 0 ? .15 : 0)); const U = B['ua' + n]; B['ha' + n].rotation.set(gest * .25 * Math.sin(t * 2.1 + i) + (w === 'hammer' && s < 0 ? lerp(-.25, .3, blow) : 0), 0, -s * .05 - s * gest * .2); U.rotation.set(ax, ay, s * az); B['fa' + n].rotation.set(Math.min(e, 0), 0, 0);
    // sleeves lie against the coat, never inside it: the elbow moves out, the forearm turns out
    if (guard) { const S0 = B['sh' + n]; S0.updateMatrix(); fr.sh = M5.multiplyMatrices(fr.chest, S0.matrix); let oz = 0, oy = 0; for (let k = 0; k < 22; k++) { U.rotation.set(ax, ay + s * oy, s * (az + oz)); const [u, l] = sunk(P, n, fr); if (u < .002 && l < .002) break; if (l > u && oy < .9 && k % 3) oy += Math.min(.09, .02 + l * 1.6); else oz += Math.min(.06, .012 + Math.max(u, l * .6) * 1.4); } const cz = q('gz' + n, Math.min(oz, .42), 22), cy = q('gy' + n, Math.min(oy, .5), 22); U.rotation.set(ax, ay + s * cy, s * (az + cz)); }
    B['fi' + n].rotation.z = -s * c;
  });
  if (P.stick) { qa.copy(B.spine.quaternion).premultiply(H.quaternion).multiply(B.chest.quaternion).multiply(B.shR.quaternion).multiply(B.uaR.quaternion).multiply(B.faR.quaternion).multiply(B.haR.quaternion).invert(); P.stick.quaternion.copy(qa); P.stick.visible = !N.sit; }
  { const k = N.tool && still > .3 | !!N.keep ? N.tool : null; if (k !== P.tk) { P.tk = k; tool(P, k); } const m = P.tools[k]; if (m?.free) { qa.copy(H.quaternion).multiply(B.spine.quaternion).multiply(B.chest.quaternion).multiply(B.shR.quaternion).multiply(B.uaR.quaternion).multiply(B.faR.quaternion).multiply(B.haR.quaternion).invert(); m.quaternion.copy(qa).multiply(qb.setFromEuler(k === 'rod' ? E.set(.95 + .05 * Math.sin(t * .9), 0, 0) : k === 'broom' ? E.set(-.42 + .12 * Math.cos(t * 3.1), 0, .3 * Math.sin(t * 3.1)) : E.set(-.62 - .5 * Math.pow(Math.max(0, Math.sin(t * 2.7)), 2), 0, 0))); } else if (m && (k === 'cup' || k === 'mug')) { qa.copy(H.quaternion).multiply(B.spine.quaternion).multiply(B.chest.quaternion).multiply(B.shR.quaternion).multiply(B.uaR.quaternion).multiply(B.faR.quaternion).multiply(B.haR.quaternion).invert(); m.quaternion.copy(qa); } }
  if (P.hammer) { P.hammer.visible = w === 'hammer'; P.slung.visible = !P.hammer.visible; } if (P.book) P.book.visible = w === 'write';
  // plaits hang from the head and lag behind it
  if (o.tails) { const T = P.tail, dx = angDiff(P.py ?? ry, ry) / Math.max(dt, .001); P.py = ry; T.vx += (-T.x * 46 - T.vx * 5.5 - (v - (P.pv ?? v)) / Math.max(dt, .004) * .55 + mv * c2 * lerp(1.2, 7, run) - run1 * 9) * dt; T.vz += (-T.z * 46 - T.vz * 5.5 - clamp(dx, -6, 6) * 1.6 + mv * sway * 1.5) * dt; T.x = clamp(T.x + T.vx * dt, -.7, .7); T.z = clamp(T.z + T.vz * dt, -.6, .6); P.pv = v; const px = H.rotation.x + B.spine.rotation.x + B.chest.rotation.x + B.neck.rotation.x + B.head.rotation.x; for (const [n] of o.tails) { B[n + 1].rotation.set(clamp(-px, -.5, .12) * .8 + T.x * .6, 0, T.z * .6 - B.head.rotation.z); B[n + 2].rotation.set(T.x * .8, 0, T.z * .8); if (fr) { B.neck.updateMatrix(); B.head.updateMatrix(); fr.head = (fr.head ?? new THREE.Matrix4()).multiplyMatrices(fr.chest, B.neck.matrix).multiply(B.head.matrix); const r0 = B[n + 1].rotation.x; let k = 0, off = 0; for (; k < 14; k++) { B[n + 1].rotation.x = r0 - off; B[n + 2].rotation.x = T.x * .8 + off * .95; const s = plaitSunk(P, n, fr); if (s < .003) break; off += .02 + s * 2.2; } const o1 = q('pl' + n, off, 24); B[n + 1].rotation.x = r0 - o1; B[n + 2].rotation.x = T.x * .8 + o1 * .95; } } }
  // face
  if ((F.blink -= dt) < -.13) F.blink = 1.6 + Math.random() * 4.2; const shut = F.blink < 0 ? 1 - Math.abs(F.blink + .065) / .065 : 0, fc = mo5.map((x, i) => q('f' + i, x, 5)), smile = q('smile', gesSmile(GS), 6), open = clamp((o.eyeOpen ?? .52) + fc[4] - smile * .12, .16, 1.05); F.lids.forEach((l, i) => { l.rotation.x = lerp(-open, .42, shut) + (o.sleepy ?? 0); });
  // the eyes get there before the head does
  const ey = clamp(P.gaze ? (want - hy) * .55 + ghy * -.2 : wob(t * .7, i0) * .2, -.42, .42), jx = P.gaze ? .035 * Math.sign(Math.sin(t * 1.9)) * (Math.sin(t * .73) > .3 ? 1 : 0) : 0; F.eyes.forEach(b => { b.rotation.y = damp(b.rotation.y, ey + jx, 20, dt); b.rotation.x = damp(b.rotation.x, .04 + fc[5] * .6 + clamp(ghx, -.2, .2) * -.3, 14, dt); });
  const mo = tk * clamp(.35 + .65 * Math.sin(t * 13.5) * Math.sin(t * 5.1 + 1)); F.open = damp(F.open, Math.max(mo, M === 'surprise' ? .3 : 0, smile * .35), 22, dt); F.mouth.scale.set(.0125 - F.open * .002 + smile * .003, .0004 + F.open * .0072, .0045); F.mouth.position.y = -F.open * .0035; F.line.visible = F.open < .12; F.bend(fc[3] + smile * .003);
  F.brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = .1165 + (o.browUp ?? 0) + fc[1] + (i ? fc[2] : 0) + tk * .0028 * Math.max(0, wob(t * 1.3, 4)); b.rotation.z = -s * fc[0]; });
}
const i0 = 1.1, gesSmile = g => g && (g.name === 'laugh' || g.name === 'hello') ? 1 : 0;

// --- who lives here ------------------------------------------------------------------------------------------
export const CAST = {
  player: { h: 1, coat: '#c98324', trim: '#6b3d1c', pants: '#474d3b', knee: 1, boots: '#6a4128', laces: '#b5392a', sock: '#b9ae98', skin: '#c98d68', hair: '#2f1e17', style: 'braid', tails: [['tl', .072, -.03, .034]], tie: '#a8372a', hat: 'beanie', hatc: '#8c3128', hatb: '#74261f', pack: '#3f6a6c', scarf: '#8c3128', scarfTail: false, hood: 1, pockets: 1, long: .13, lips: .5, eye: '#4d2f1c', face: { nose: .85, jaw: .95 }, smile: .0024, eyeSize: 1.04 },
  amparo: { name: 'Amparo', h: .74, build: { thigh: .36, shin: .36, trunk: .92, sh: .132, ua: .225, fa: .205, head: 1.5, hw: .08 }, wide: .95, hand: 1.08, coat: '#b9342a', quilt: 1, trim: '#e8dcc0', pants: '#3f5c7d', denim: 1, boots: '#e0aa2c', shaft: .2, sole: '#6b4a1c', skin: '#c98b64', hair: '#241712', style: 'pigtails', tails: [['tl', .098, .062, -.012], ['tr', -.098, .062, -.012]], tie: '#e0aa2c', hat: 'beanie', hatc: '#e4d5b0', hatb: '#c9b88e', pom: '#f1e8d2', scarf: '#3f7a78', long: .06, eyeSize: 1.1, face: { nose: .7, jaw: .92 }, smile: .0036, eyeOpen: .68, eye: '#3a2114' },
  elba: { name: 'Doña Elba', h: .9, wide: 1.1, belly: .02, age: .55, coat: '#5f3f63', skirt: '#34414f', boots: '#40291f', shaft: .06, skin: '#b57d59', hair: '#d3cdc2', brow: '#a59f95', style: 'bun', apron: '#d8caa6', shawl: '#a8482f', hat: 'chupalla', hatc: '#d6b26a', stick: true, face: { nose: 1.15, jaw: .95 }, smile: .0034, eyeOpen: .34, lips: .3, long: .04 },
  nico: { name: 'Nico', h: 1.05, build: { thigh: .425, shin: .43 }, wide: .92, coat: '#2f5b50', trim: '#20342f', stripeArm: '#e4d9c0', pants: '#2d3542', denim: 1, boots: '#e2dccd', sole: '#f3eee2', shaft: .05, laces: '#8f8a7e', skin: '#bf845b', hair: '#1a1210', style: 'short', collar: '#20342f', face: { jaw: 1.12 }, smile: .0004, browW: .0042, long: .06 },
  carmen: { name: 'Carmen', h: 1, coat: '#35606b', coatPat: 1, vest: '#d8cba9', pants: '#594736', boots: '#5a3a26', laces: '#d8c9a4', skin: '#d6a17a', hair: '#6d2f1d', style: 'bob', glasses: true, collar: '#e9e2d2', lanyard: '#c9592b', book: 1, face: { jaw: .94, nose: .95 }, lips: .55, long: .07 },
  don: { name: 'Don Hernán', h: .97, wide: 1.12, belly: .05, age: .2, coat: '#4a3a30', pants: '#453a2f', boots: '#33241b', skin: '#b67a54', hair: '#8f8a80', brow: '#8f8a80', browW: .0046, style: 'short', hat: 'felt', hatc: '#4b3d30', band: '#1f1713', beard: '#b9b3a7', poncho: '#7b3128', collar: '#d8ccb2', face: { nose: 1.25, jaw: 1.12 }, eyeOpen: .4 },
  rosa: { name: 'Rosa', h: .96, wide: 1.06, coat: '#b5653a', coatPat: 1, trim: '#7d3f26', skirt: '#3d4a5c', tights: '#3a2f2c', boots: '#5b3b2a', shaft: .04, skin: '#bf8259', hair: '#241712', style: 'braid', tails: [['tl', .074, -.03, .1]], tie: '#d9a441', apron: '#e2dbc4', collar: '#efe6cf', lips: .5, long: .05, smile: .003, eye: '#3b2214' },
  segundo: { name: 'Segundo', h: 1.02, wide: 1.06, age: .08, coat: '#27405a', coatPat: 1, trim: '#1c2f43', pants: '#4b463d', boots: '#3f4a35', shaft: .24, sole: '#2c3326', skin: '#a9704a', hair: '#4a443e', brow: '#3b352f', browW: .004, style: 'short', hat: 'beanie', hatc: '#6d7a70', hatb: '#58645b', beard: '#6a625a', scarf: '#b08a45', scarfTail: false, face: { nose: 1.15, jaw: 1.1 }, eyeOpen: .42, smile: .0014, long: .08 },
  tito: { name: 'Tito', h: .66, build: { thigh: .35, shin: .345, trunk: .9, sh: .128, ua: .215, fa: .195, head: 1.6, hw: .08 }, wide: .96, hand: 1.08, coat: '#d59a2f', trim: '#8a5a1c', stripeArm: '#7a3b2a', pants: '#4d5a45', knee: 1, boots: '#7a3b2a', shaft: .05, skin: '#c0835a', hair: '#1d130e', style: 'short', scarf: '#3b5d86', scarfTail: false, long: .05, eyeSize: 1.12, face: { nose: .68, jaw: .94 }, smile: .004, eyeOpen: .7, eye: '#2f1b10' },
  profe: { name: 'Profesora Inés', h: .97, coat: '#7e8d55', coatPat: 1, trim: '#5a6439', skirt: '#6a3340', tights: '#33292a', boots: '#3a231a', shaft: .03, skin: '#cd966e', hair: '#35211a', style: 'bun', collar: '#ece2cc', lips: .6, long: .07, smile: .003 },
};
