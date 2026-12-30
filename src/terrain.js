// Ground meshes, rivers, the volcano and the geological section.
import * as THREE from 'three';
import { NEAR, MID, lagoonQ, VOLC, PLACES, height, riverX, riverDist, riverBed, WATER, DEPOSIT, pathDist, lavaDist, forest, LAGOON, profile } from './layout.js';
import { World, depositY } from './world.js';
import { U, mat, clayMat, NOISE } from './materials.js';
import { Clay, clamp, smooth, lerp, noise, fbm, col, mixc, shade, rng, TAU } from './util.js';

const P = {
  meadow: '#838c4c', meadow2: '#a19a58', dry: '#bfa25c', forest: '#6a5a36', litter: '#a2602f', moss: '#6c7a3b', alpine: '#8f8160', scoria: '#5d534d',
  path: '#bb9c70', road: '#b2997a', gravel: '#a39d92', wetg: '#6e6a62', lava: '#46403e', altered: '#dcc79a', ochre: '#c58646', white: '#e9e1cd', cone: '#7d4335', cone2: '#4c3632', rock: '#7b7267', rock2: '#5f574f', soil: '#6b4e37',
};
const toS = v => v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055;

/** ground colour at a point, linear rgb */
function groundColor(x, z, h, s) {
  const n1 = fbm(x * .035, z * .035, 3), n2 = noise(x * .4, z * .4), n3 = noise(x * 1.3 + 9, z * 1.3), d = riverDist(x, z);
  let c = mixc(P.meadow, P.meadow2, clamp(.5 + n1 * 1.3));
  c = mixc(c, P.dry, clamp(smooth(24, 62, h) * .55 + n1 * .7 + n2 * .1));
  const f = forest(x, z); c = mixc(c, mixc(P.forest, P.moss, clamp(.35 + n1 * 1.4)), f * .85); c = mixc(c, P.litter, f * clamp(.15 + noise(x * .11 + 30, z * .11) * .6 + n3 * .12));
  c = mixc(c, P.alpine, smooth(62, 92, h + n1 * 14)); c = mixc(c, P.scoria, smooth(82, 116, h + n1 * 26 + n2 * 4) * .85);
  c = mixc(c, mixc(P.rock, P.rock2, clamp(.5 + n2)), smooth(.72, 1.15, s + n2 * .1));
  c = mixc(c, P.soil, smooth(.5, .75, s) * smooth(1.2, .9, s) * .5);
  const q = Math.hypot(x - 178, z + 215); if (q < 66) c = mixc(c, mixc(P.cone, P.cone2, clamp(.4 + n1 * 2 + n2 * .3)), smooth(58, 42, q + n2 * 5));
  const ld = lavaDist(x, z); if (ld < 26) c = mixc(c, shade(P.lava, .8 + n3 * .3 + n2 * .2), smooth(20.5, 15, ld + n2 * 2));
  const fu = Math.hypot(x + 12, z + 212); if (fu < 46) { const a = smooth(38, 15, fu + n1 * 16 + n2 * 4); c = mixc(c, mixc(mixc(P.altered, P.ochre, clamp(.45 + noise(x * .16, z * .16 + 40) * 1.2)), P.white, smooth(.25, .6, noise(x * .23 + 5, z * .23))), a); }
  if (d < 30) { c = mixc(c, mixc(P.gravel, P.wetg, smooth(9.5, 7, d) + n3 * .2), smooth(15.5, 11.5, d + n2 * 2 + n1 * 3)); }
  const lg = lagoonQ(x, z); if (lg < 38) { c = mixc(c, mixc(P.gravel, '#8d8069', clamp(.5 + n1 * 1.4 + n3 * .3)), smooth(34, 29, lg + n2 * 2.2 + n1 * 3)); c = mixc(c, '#5f5a4c', smooth(27.6, 26, lg + n2 * .4) * .75); c = mixc(c, '#a99f7c', smooth(25, 17, lg) * .7); }
  const pd = pathDist(x, z); const kind = pathDist.kind;
  if (pd < 2 && !(d < 11)) { const k = smooth(.55, -.5, pd + n2 * .35 + n3 * .2); let pc = kind === 'road' ? P.road : P.path; pc = shade(pc, 1 + n3 * .07); if (kind === 'road') pc = mixc(pc, shade(P.meadow2, .8), smooth(-1.35, -2.1, pd) * .45); if (ld < 19) pc = shade(P.cone, 1.15); c = mixc(c, pc, k * .92); }
  groundColor.grass = clamp(1.05 - f * .75) * smooth(.95, .6, s) * smooth(96, 74, h + n1 * 20) * smooth(16, 21, ld < 40 ? ld : 99) * smooth(.1, .8, pd) * smooth(12.5, 16, d + n2) * (fu < 40 ? smooth(24, 38, fu) : 1) * (lg < 40 ? smooth(29, 33, lg) : 1) * (q < 62 ? smooth(48, 60, q) : 1);
  return c;
}

function gridGeo(nx, nz, f, alt = true) {
  const p = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, v = f(i, j); p.set(v, k * 3); uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (nz - 1); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (alt && ((i + j) & 1)) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function vcol(g, f) { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i), g.attributes.normal.getY(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }

export const terrainU = { uScorch: { value: 0 } };

export function bakeAlbedo(occluders) { // occluders: soft contact shade under trees and walls
  const W = 1024, H = Math.round(W * (NEAR.z1 - NEAR.z0) / (NEAR.x1 - NEAR.x0)), px = new Uint8Array(W * H * 4), sx = (NEAR.x1 - NEAR.x0) / W, sz = (NEAR.z1 - NEAR.z0) / H;
  const occ = new Float32Array(W * H).fill(1);
  for (const o of occluders) {
    const R = o.r, i0 = Math.floor((o.x - R - NEAR.x0) / sx), i1 = Math.ceil((o.x + R - NEAR.x0) / sx), j0 = Math.floor((o.z - R - NEAR.z0) / sz), j1 = Math.ceil((o.z + R - NEAR.z0) / sz);
    for (let j = Math.max(0, j0); j < Math.min(H, j1); j++) for (let i = Math.max(0, i0); i < Math.min(W, i1); i++) { const q = Math.hypot(NEAR.x0 + (i + .5) * sx - o.x, NEAR.z0 + (j + .5) * sz - o.z) / R; if (q < 1) occ[j * W + i] *= 1 - o.k * (1 - q) * (1 - q * .5); }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = NEAR.x0 + (i + .5) * sx, z = NEAR.z0 + (j + .5) * sz, h = World.gridHeight(x, z), s = Math.hypot(World.gridHeight(x + 1.2, z) - h, World.gridHeight(x, z + 1.2) - h) / 1.2;
    const c = groundColor(x, z, h, s), k = (j * W + i) * 4, o = Math.max(.42, occ[j * W + i]);
    px[k] = clamp(toS(c[0] * o)) * 255; px[k + 1] = clamp(toS(c[1] * o)) * 255; px[k + 2] = clamp(toS(c[2] * o * 1.03)) * 255; px[k + 3] = 255 * groundColor.grass;
  }
  const t = new THREE.DataTexture(px, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  t.cpu = { px, w: W, h: H, lin: Float32Array.from({ length: 256 }, (_, i) => col([i / 255, 0, 0])[0]).map(v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)) };
  return t;
}

export function buildNear(scene, albedo) {
  const { NX, NZ, H } = World, C = NEAR.cell;
  const g = gridGeo(NX, NZ, (i, j) => [NEAR.x0 + i * C, H[j * NX + i], NEAR.z0 + j * C]);
  const frag = 'diffuseColor.rgb*=.86+.2*vn(vWP.xz*2.7)+.12*vn(vWP.xz*9.); diffuseColor.rgb*=.93+.14*vn(vWP.xz*.09);', m = new THREE.Mesh(g, mat({ map: albedo, key: 'near', frag })); m.material.userData.frag = frag;
  m.receiveShadow = true; m.castShadow = true; scene.add(m); return m;
}

/** the ground beyond the edge: same slopes, same colours, same grass, drawn a little coarser and melting into the mountains */
export function buildMid(scene, near) {
  const { MX, MZ, M } = World, K = MID.cell, W = 800, H = Math.round(W * (MID.z1 - MID.z0) / (MID.x1 - MID.x0)), sx = (MID.x1 - MID.x0) / W, sz = (MID.z1 - MID.z0) / H, px = new Uint8Array(W * H * 4);
  const edge = (x, z) => Math.min(x - MID.x0, MID.x1 - x, (z - MID.z0) * 2, MID.z1 - z);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = MID.x0 + (i + .5) * sx, z = MID.z0 + (j + .5) * sz; if (World.inside(x, z, 6)) continue;
    const h = World.gridHeight(x, z), gx = World.gridHeight(x + 1.6, z) - h, gz = World.gridHeight(x, z + 1.6) - h, s = Math.hypot(gx, gz) / 1.6, k = (j * W + i) * 4, e = edge(x, z), f = smooth(190, 25, e);
    let c = groundColor(x, z, h, s); const g = groundColor.grass; if (f > 0) c = mixc(c, farColor(x, h, z, 1 / Math.hypot(1, s)), f);
    px[k] = clamp(toS(c[0])) * 255; px[k + 1] = clamp(toS(c[1])) * 255; px[k + 2] = clamp(toS(c[2] * 1.03)) * 255; px[k + 3] = 255 * g;
  }
  const t = new THREE.DataTexture(px, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  const g = gridGeo(MX, MZ, (i, j) => [MID.x0 + i * K, M[j * MX + i] - (!i || !j || i === MX - 1 || j === MZ - 1 ? 5 : 0), MID.z0 + j * K]), I = g.index.array, P = g.attributes.position, keep = [];
  for (let q = 0; q < I.length; q += 3) { const x = (P.getX(I[q]) + P.getX(I[q + 1]) + P.getX(I[q + 2])) / 3, z = (P.getZ(I[q]) + P.getZ(I[q + 1]) + P.getZ(I[q + 2])) / 3; if (!World.inside(x, z)) keep.push(I[q], I[q + 1], I[q + 2]); } g.setIndex(keep);
  const m = new THREE.Mesh(g, mat({ map: t, key: 'near', frag: near.material.userData.frag })); m.receiveShadow = true; scene.add(m);
  return { px, w: W, h: H };
}

const inMid = (x, z, m = 0) => x > MID.x0 + m && x < MID.x1 - m && z > MID.z0 + m && z < MID.z1 - m;
export function farColor(x, y, z, ny) {
  const r = Math.hypot(x - VOLC.x, z - VOLC.z), n = fbm(x * .012, z * .012, 3), n2 = noise(x * .05, z * .05);
  let c = mixc(P.meadow, P.meadow2, clamp(.5 + n)); c = mixc(c, '#4d5a34', smooth(-.1, .25, n + .1) * smooth(190, 120, y)); c = mixc(c, '#a4552b', smooth(.12, .4, noise(x * .009 + 4, z * .009)) * smooth(60, 110, y) * smooth(230, 150, y) * .8);
  c = mixc(c, P.alpine, smooth(90, 170, y + n * 50)); c = mixc(c, P.rock2, smooth(150, 260, y + n * 60)); c = mixc(c, P.rock, smooth(.86, .66, ny) * .8);
  c = mixc(c, '#dfe6ea', smooth(330, 390, y + n * 80 + n2 * 14) * smooth(.45, .75, ny));
  if (riverDist(x, z) < 15 && r > 500) c = mixc(c, P.gravel, .8);
  return c;
}
const volcU = { uSnow: { value: 1 }, uLavaT: { value: 0 } };
export { volcU };

export function buildFar(scene) {
  const S = 5200, N = 190;
  // spend triangles near the valley: warp the grid
  const w = t => { const u = t * 2 - 1; return Math.sign(u) * (Math.abs(u) * .45 + .55 * Math.pow(Math.abs(u), 2.2)) * S / 2; };
  const g = gridGeo(N, N, (i, j) => { const x = w(i / (N - 1)), z = w(j / (N - 1)) - 200; let y = height(x, z); if (inMid(x, z, 20)) y -= 16; const r = Math.hypot(x - VOLC.x, z - VOLC.z); if (r < 640) y -= 26 * smooth(640, 600, r); return [x, y, z]; });
  const m = new THREE.Mesh(vcol(g, farColor), mat({ vertexColors: true, key: 'far', frag: 'diffuseColor.rgb*=.85+.3*vn(vWP.xz*.12);' })); scene.add(m);

  // the volcano itself, on a polar grid so that ridges run downslope
  const A = 300, R = 124, rad = j => { const t = j / (R - 1); return 2 + 100 * Math.min(1, t * 5) * 1 + 720 * Math.pow(Math.max(0, t - .2) / .8, 1.25); };
  const vg = gridGeo(A + 1, R, (i, j) => { const a = i / A * TAU, r = rad(j), jx = r > 60 ? noise(i % A * 7.1, j * 3.3) * .3 * TAU / A : 0, x = VOLC.x + Math.sin(a + jx) * r, z = VOLC.z + Math.cos(a + jx) * r; return [x, height(x, z) - (r > 690 ? (r - 690) * .22 : 0) - (inMid(x, z, 12) ? 14 : 0), z]; });
  const vm = new THREE.Mesh(vcol(vg, (x, y, z, ny) => {
    const dx = x - VOLC.x, dz = z - VOLC.z, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz), n = fbm(x * .02, z * .02, 3), n2 = noise(x * .09, z * .09);
    let c = mixc('#6a5c55', '#4a4140', clamp(.5 + n * 1.4)); const lay = Math.sin(y * .16 + n * 5) * .5 + .5; c = mixc(c, '#7c4a3a', lay * .45 * smooth(300, 420, y) + smooth(.1, .4, noise(a * 5, r * .006)) * .25);
    c = mixc(c, '#3c3636', Math.max(Math.exp(-(((a - .55) / .1) ** 2)), Math.exp(-(((a + .35) / .08) ** 2)), Math.exp(-(((a - 1.3) / .11) ** 2))) * smooth(80, 200, r) * .85);
    c = mixc(c, P.alpine, smooth(230, 140, y + n * 40)); c = mixc(c, farColor(x, y, z, ny), smooth(175, 120, y + n * 30)); if (r < 48) c = mixc('#5d4038', '#c9a15a', clamp(n2 * 1.2) * .5);
    return c;
  }), mat({ vertexColors: true, key: 'volc', uniforms: volcU, fpars: 'uniform float uSnow; vec2 vc=vec2(40.,-1050.);', frag: `
    diffuseColor.rgb*=.86+.28*vn(vWP.xz*.1);
    { vec2 q=vWP.xz-vc; float r=length(q), n=fb(vWP.xz*.018), a=atan(q.x,q.y);
      float line=395.+34.*sin(a)-n*120.+smoothstep(.55,.9,wN.y)*-46.;                    // the south side keeps more ice
      float s=smoothstep(line,line+13.,vWP.y)*smoothstep(.5,.68,wN.y+vn(vWP.xz*.12)*.12)*smoothstep(44.,58.,r);
      vec3 ice=mix(vec3(.80,.87,.93),vec3(.55,.68,.78),smoothstep(.55,.8,fb(vWP.xz*.05+vWP.y*.03))*.6);
      diffuseColor.rgb=mix(diffuseColor.rgb,ice,s*uSnow); }`, }));
  vm.castShadow = false; scene.add(vm);
  return { far: m, volcano: vm };
}

// --- water ------------------------------------------------------------------------------------------------
export const riverU = { uSilt: { value: 0 }, uFront: { value: -9999 }, uRise: { value: 0 }, uFlow: { value: 1 }, uLow: { value: 0 } };
const WATER_FRAG = /* glsl */`
  vec3 V=normalize(cameraPosition-vWP); float fr=pow(1.-max(V.y,0.),4.);
  vec3 refl=mix(hazeCol(reflect(-V,vec3(0.,1.,0.))),vec3(.3,.42,.55)*length(uFogA)*.8,.45);`;
export function buildRiver(scene) {
  const zs = []; for (let z = 900; z > -640; z -= (z > 260 || z < -360 ? 6 : 1.8)) zs.push(z);
  const K = 9, g = gridGeo(K, zs.length, (i, j) => { const z = zs[j], s = (riverX(z + 4) - riverX(z - 4)) / 8, n = 1 / Math.hypot(1, s), u = (i / (K - 1) - .5) * 2 * 10.5; return [riverX(z) + u * n, riverBed(z) + WATER, z - u * n * s]; }, false);
  const lat = new Float32Array(K * zs.length), run = new Float32Array(K * zs.length); let acc = 0;
  zs.forEach((z, j) => { if (j) acc += zs[j - 1] - z; for (let i = 0; i < K; i++) { lat[j * K + i] = (i / (K - 1) - .5) * 2; run[j * K + i] = acc; } });
  g.setAttribute('aLat', new THREE.BufferAttribute(lat, 1)); g.setAttribute('aRun', new THREE.BufferAttribute(run, 1));
  const flip = g.index.array; for (let i = 0; i < flip.length; i += 3) { const t = flip[i]; flip[i] = flip[i + 1]; flip[i + 1] = t; } // z runs backwards
  const m = new THREE.Mesh(g, mat({
    type: 'basic', key: 'river', ash: 0, uniforms: riverU, side: THREE.DoubleSide,
    vpars: `attribute float aLat,aRun; varying float vLat,vRun,vMud; uniform float uSilt,uFront,uRise,uFlow,uLow;`,
    vert: `vLat=aLat; vRun=aRun; float fr=smoothstep(uFront+16.,uFront-10.,position.z); float surge=exp(-pow((position.z-uFront+16.)/16.,2.)); vMud=max(fr,uSilt);
      transformed.y+=fr*uRise*(1.-.12*aLat*aLat)+surge*uRise*.5+fr*uRise*.16*(sin(aRun*.35+uTime*5.)*sin(aLat*4.+uTime*2.)+sin(aRun*.9+uTime*8.)*.4);
      transformed.y+=uLow*${(DEPOSIT - WATER - .1).toFixed(2)}; transformed.xz+=normalize(vec2(1.,0.))*aLat*fr*uRise*1.7;
      transformed.y+=(1.-fr)*(.05*sin(aRun*1.3+uTime*3.+aLat*3.));`,
    fpars: `varying float vLat,vRun,vMud; uniform float uFlow,uRise,uLow;`,
    frag: `${WATER_FRAG}
      float t=uTime*uFlow; vec2 q=vec2(vLat*5.,vRun*.22+t*1.1); float n=fb(q*vec2(1.2,.8)+fb(q*.6)*.8), n2=vn(vec2(vLat*13.,vRun*.55+t*2.6));
      vec3 clear=mix(vec3(.018,.10,.115),vec3(.06,.20,.195),n); vec3 mud=mix(vec3(.10,.075,.055),vec3(.30,.235,.175),n);
      vec3 lightc=clamp(uFogA*1.35,0.,1.2); lightc=max(lightc,vec3(.27,.235,.225)*vMud*step(.01,uRise)); vec3 c=mix(clear,mud,vMud)*lightc; c=mix(c,refl,fr*(1.-vMud*.6)*.38);
      float foam=smoothstep(.70,.80,n*.5+n2*.45)+smoothstep(.72,.8,abs(vLat)+n2*.12)*.55*(1.-uLow)+uLow*smoothstep(.36,.43,abs(vLat)+n2*.05)*.35; c=mix(c,mix(vec3(.86,.93,.92),vec3(.44,.36,.29),vMud)*lightc,clamp(foam,0.,1.)*.75);
      diffuseColor.rgb=c;`,
  }));
  m.frustumCulled = false; scene.add(m);
  return { river: m };
}

/** the laguna: clear at the edge, deep turquoise in the middle, with the real hills around it mirrored on the surface */
export class Laguna {
  constructor(scene) {
    const R = 34, n = R * 2 + 1, pos = [], dep = [], idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i - R, z = j - R, q = lagoonQ(LAGOON.x + x, LAGOON.z + z); pos.push(x, 0, z); dep.push(q > 30 ? -2 : LAGOON.y - World.gridHeight(LAGOON.x + x, LAGOON.z + z)); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (Math.max(dep[a], dep[b], dep[c], dep[d]) > -.05) idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDep', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(idx); g.computeVertexNormals();
    this.rt = new THREE.WebGLCubeRenderTarget(384, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.CubeCamera(.4, 5000, this.rt); this.cam.position.set(LAGOON.x, LAGOON.y + 1.2, LAGOON.z); scene.add(this.cam);
    this.u = { uEnv: { value: this.rt.texture }, uHas: { value: 0 }, uMid: { value: new THREE.Vector3(LAGOON.x, LAGOON.y, LAGOON.z) } };
    const m = this.mesh = new THREE.Mesh(g, mat({ type: 'basic', key: 'laguna2', ash: 0, transparent: true, uniforms: this.u, vpars: 'attribute float aDep; varying float vDep;', vert: 'vDep=aDep;',
      fpars: `varying float vDep; uniform samplerCube uEnv; uniform float uHas; uniform vec3 uMid;
        float wv(vec2 p){ return vn(p*.55+uTime*vec2(.16,.10))*.6+vn(p*1.7-uTime*vec2(.22,.31))*.28+vn(p*4.3+uTime*vec2(.5,-.4))*.12; }`,
      frag: `vec3 V=cameraPosition-vWP; float D=length(V); V/=D; vec2 p=vWP.xz; float e=.09, w0=wv(p), k=.13*smoothstep(150.,8.,D)+.02;
        vec3 N=normalize(vec3((w0-wv(p+vec2(e,0.)))/e*k,1.,(w0-wv(p+vec2(0.,e)))/e*k));
        float cs=max(dot(N,V),0.), fr=.025+.975*pow(1.-cs,5.); vec3 Rf=reflect(-V,N); Rf.y=abs(Rf.y);
        vec3 o=vWP-uMid; float b=dot(o,Rf), c0=dot(o,o)-52.*52.; vec3 dirC=o+Rf*(-b+sqrt(max(b*b-c0,0.)))-vec3(0.,1.2,0.);
        vec3 refl=mix(hazeCol(Rf),textureCube(uEnv,dirC,1.2).rgb,uHas);
        vec3 lit=clamp(uFogA*1.25,0.,1.1); float d=max(vDep,0.), path=d*(1.+.9*(1.-V.y));
        vec3 body=mix(vec3(.20,.36,.29),mix(vec3(.045,.225,.215),vec3(.012,.085,.105),smoothstep(1.2,3.8,d)),smoothstep(.05,1.3,d))*lit*(.9+.2*fb(p*.12)); body=mix(body,vec3(dot(body,vec3(.33)))*1.25,uAsh*.6);
        float al=1.-exp(-path*1.5); float lap=d+.035*sin(uTime*.9+fb(p*.35)*14.); float foam=smoothstep(.075,.03,lap)*smoothstep(.0,.02,lap)*.5*smoothstep(.35,.6,vn(p*3.+uTime*.1));
        vec3 col=mix(body,refl,fr); float gl=pow(max(dot(Rf,uSunDir),0.),900.)*smoothstep(.02,.1,uSunDir.y); col+=uFogB*gl*3.; col=mix(col,vec3(.8,.84,.8)*lit,foam);
        diffuseColor=vec4(col,clamp(max(max(al,fr),foam),0.,1.)*smoothstep(-.02,.03,vDep));` }));
    m.position.set(LAGOON.x, LAGOON.y, LAGOON.z); m.renderOrder = 1; scene.add(m); this.key = '';
  }
  /** photographs its surroundings once per time of day, when somebody comes close enough to see them mirrored */
  update(R, scene, cam, key) {
    const d = Math.hypot(cam.position.x - LAGOON.x, cam.position.z - LAGOON.z), k = d < 75 ? key + 'a' : d < 190 ? key : ''; if (k && this.key !== k && this.key !== key + 'a') { this.key = k; this.face = 0; } if (!(this.face < 6)) return; // one side of the cube per frame
    const S = R.shadowMap.autoUpdate, T = R.getRenderTarget(); this.mesh.visible = false; R.shadowMap.autoUpdate = false; const N = R.shadowMap.needsUpdate, C = this.cam, X = this.rt.texture; R.shadowMap.needsUpdate = false; if (C.coordinateSystem !== R.coordinateSystem) { C.coordinateSystem = R.coordinateSystem; C.updateCoordinateSystem(); }
    X.generateMipmaps = this.face === 5; R.setRenderTarget(this.rt, this.face); R.render(scene, C.children[this.face]); X.generateMipmaps = true; this.face++; R.shadowMap.needsUpdate = N; R.shadowMap.autoUpdate = S; R.setRenderTarget(T); this.mesh.visible = true; if (this.face > 5) this.u.uHas.value = 1;
  }
}

/** sediment left behind by the lahar: only visible in the epilogue */
export function buildDeposit(scene) {
  const zs = []; for (let z = 440; z > -500; z -= 1.6) zs.push(z); const K = 41;
  const g = gridGeo(K, zs.length, (i, j) => { const z = zs[j], e = (i / (K - 1) - .5) * 2, u = Math.sign(e) * (9 * Math.abs(e) + 17 * Math.pow(Math.abs(e), 3)); const x = riverX(z) + u; const d = riverDist(x, z); return [x, depositY(x, z, d) + noise(x * .6, z * .6) * .1 * smooth(4, 7, d) - .04, z]; });
  const f = g.index.array; for (let i = 0; i < f.length; i += 3) { const t = f[i]; f[i] = f[i + 1]; f[i + 1] = t; } g.computeVertexNormals();
  vcol(g, (x, y, z) => { const n = fbm(x * .1, z * .06, 3); return mixc(mixc('#7d6d5c', '#9a8a76', clamp(.5 + n * 1.5)), '#5c4f43', smooth(6.8, 4.6, riverDist(x, z) + n)); });
  const m = new THREE.Mesh(g, mat({ vertexColors: true, ash: .25, frag: 'diffuseColor.rgb*=.85+.3*vn(vWP.xz*2.5);' })); m.receiveShadow = true;
  const c = new Clay(77), r = rng(5);
  for (let i = 0; i < 260; i++) { const z = 235 - r() * 560, u = (r() - .5) * 2, x = riverX(z) + Math.sign(u) * lerp(5, 21, Math.abs(u)), s = .25 + Math.pow(r(), 4) * 2; c.at(x, depositY(x, z) + s * .15, z, r() * 6); c.blob(0, 0, 0, s, s * .8, s * 1.1, mixc('#8b8178', '#6a5f58', r()), '#554c44', s > .8 ? 1 : 0, .25); }
  for (let i = 0; i < 46; i++) { const z = 225 - r() * 480, x = riverX(z) + (r() < .5 ? -1 : 1) * r.range(6, 19), L = r.range(3, 8); c.at(x, depositY(x, z) + .3, z, r.range(-.6, .6), 1, r.range(-.12, .12)); c.limb([0, 0, -L / 2], [0, .2, L / 2], .3, .16, 6, '#7a6a58', '#94826c'); for (let k = 0; k < 3; k++) c.limb([0, .1, -L / 2], [r.range(-.9, .9), r.range(.1, .9), -L / 2 - .7], .1, .02, 4, '#6a5a49'); }
  const o = new THREE.Mesh(c.geometry(), clayMat); o.castShadow = o.receiveShadow = true; World.solidify(o, 1);
  const G = new THREE.Group(); G.add(m, o); G.visible = false; scene.add(G); return G;
}
