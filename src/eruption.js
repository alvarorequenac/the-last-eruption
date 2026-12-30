// The eruption. Four hazards, four behaviours: a buoyant column, a ground-hugging current, a creeping flow, a flood of mud.
import * as THREE from 'three';
import { U, mat, NOISE } from './materials.js';
import { VOLC, height, riverX, riverBed, riverDist } from './layout.js';
import { riverU, volcU } from './terrain.js';
import { rng, TAU, lerp, clamp, smooth, damp, icoTris, noise, catmull } from './util.js';

export const VENT = new THREE.Vector3(VOLC.x + 6, 505, VOLC.z + 8);

function puffGeo(n, detail, fill) {
  const T = icoTris(detail), p = []; for (const t of T) for (const v of t) { const k = 1 + .17 * noise(v[0] * 2.4 + 5, v[1] * 2.4 + v[2] * 3.1); p.push(v[0] * k, v[1] * k, v[2] * k); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.slice(), 3)); const a = new Float32Array(n * 4), r = rng(n + detail); for (let i = 0; i < n; i++) a.set(fill(i, r), i * 4); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g;
}
const ROT = `mat3 rotR(vec4 r,float t){ float a=r.y*6.28+t*(.12+r.z*.2),b=r.z*6.28; float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b); return mat3(ca,0.,-sa,0.,1.,0.,sa,0.,ca)*mat3(1.,0.,0.,0.,cb,sb,0.,-sb,cb); }`;

export class Eruption {
  constructor(scene) {
    this.scene = scene; this.on = false; this.t = 0; this.power = 0; this.after = false;
    // --- buoyant column with an umbrella cloud drifting downwind (towards the settlement)
    const N = 620; this.cu = { uT: { value: -1 }, uPow: { value: 1 }, uFlash: { value: 0 }, uFlashP: { value: new THREE.Vector3() }, uEnd: { value: 1e9 } };
    const colM = mat({ key: 'column', ash: 0, haze: .42, glow: .4, uniforms: this.cu, vpars: `attribute vec4 aR; uniform float uT,uPow,uEnd; varying float vH,vI; varying vec3 vC; ${ROT}`,
      vert: `{ float L=74.; float birth=aR.x*L; float k=floor((uT-birth)/L); float age=uT-birth-k*L; float born=birth+k*L; float live=step(0.,uT-birth)*step(born,uEnd);
        float th=aR.y*6.2832, q=sqrt(aR.z), rise=1.-exp(-age/13.5); float Y=860.*rise*(.94+.12*aR.w); float jet=smoothstep(0.,90.,Y);
        float R=11.+Y*.135; float um=smoothstep(560.,850.,Y); float ta=max(age-20.,0.); float spread=um*(60.+ta*9.5)*(.35+q*.9);
        vec3 c=vec3(${VENT.x.toFixed(1)},${VENT.y.toFixed(1)},${VENT.z.toFixed(1)}); c.y+=Y*mix(1.,.93+.09*aR.w,um)+um*(aR.w-.5)*70.; c.x+=cos(th+age*.05)*q*R+cos(th)*spread; c.z+=sin(th+age*.05)*q*R+sin(th)*spread*.9+Y*Y*.00018+um*ta*11.;
        float s=(8.5+Y*.062+um*(26.+ta*.75))*(.7+aR.w*.6)*smoothstep(0.,1.2,age)*smoothstep(L,L-16.,age)*live*uPow; vec3 pp=rotR(aR,age)*position; vI=dot(normalize(vec2(cos(th),sin(th))),pp.xz)*q*.5+.5; transformed=c+pp*s; vH=Y; vC=c; }`,
      fpars: 'varying float vH,vI; varying vec3 vC; uniform float uFlash,uT; uniform vec3 uFlashP;', frag: `diffuseColor.rgb=mix(vec3(.095,.085,.082),vec3(.30,.28,.275),smoothstep(80.,820.,vH)); diffuseColor.rgb*=mix(.55,1.25,vI)*(.85+.3*vn(vWP.xz*.03+vWP.y*.03));`,
      post: `{ float g=exp(-vH/105.)*1.5+exp(-vH/330.)*.12; outgoingLight+=vec3(1.,.30,.07)*g*(.55+.6*vn(vWP.xy*.05+vec2(0.,-uTime*1.1))); vec3 fd=vWP-uFlashP; outgoingLight+=vec3(.62,.66,1.)*uFlash*exp(-dot(fd,fd)/52000.)*1.5; }` });
    this.col = new THREE.Mesh(puffGeo(N, 2, (i, r) => [i / N, r(), r(), r()]), colM); this.col.frustumCulled = false; this.col.visible = false; scene.add(this.col);

    // --- pyroclastic density current: southern ravine
    const cl = catmull([[-2, 0], [-60, 90], [-135, 190], [-215, 290], [-290, 385], [-352, 478], [-398, 560], [-425, 640]], 3), pts = []; for (let i = 0; i < 22; i++) { const p = cl[Math.min(cl.length - 1, i)], x = VOLC.x + p[0], z = VOLC.z + p[1]; pts.push(new THREE.Vector3(x, Math.min(500, height(x, z)), z)); } this.pdcPath = pts;
    this.pu = { uP: { value: pts }, uPT: { value: -1 }, uFlash: this.cu.uFlash };
    const pdcM = mat({ key: 'pdc', ash: 0, haze: .55, glow: .3, uniforms: this.pu, vpars: `attribute vec4 aR; uniform vec3 uP[22]; uniform float uPT; varying float vS; ${ROT}`,
      vert: `{ float birth=aR.x*9.; float a=uPT-birth; float s=21.*(1.-exp(-max(a,0.)/8.5))*(.72+.28*aR.w); int i=int(clamp(floor(s),0.,20.)); float f=clamp(s-float(i),0.,1.); vec3 c=mix(uP[i],uP[i+1],f); vec3 d=normalize(uP[i+1]-uP[i]); vec3 n=normalize(vec3(-d.z,0.,d.x));
        float w=16.+s*4.6, lift=pow(aR.z,2.2)*(14.+s*3.+max(a-7.,0.)*3.4); c+=n*(aR.y*2.-1.)*w; c.y+=lift; float sz=(7.+s*1.12+max(a,0.)*.38)*(.45+aR.w*.95)*smoothstep(0.,1.,a)*smoothstep(46.,24.,a); transformed=c+rotR(aR,a*1.6)*position*sz*vec3(1.,.8,1.); vS=lift; }`,
      fpars: 'varying float vS;', frag: 'diffuseColor.rgb=mix(vec3(.17,.135,.12),vec3(.36,.32,.30),smoothstep(0.,60.,vS))*(.8+.4*vn(vWP.xz*.05+vWP.y*.05));', post: 'outgoingLight+=vec3(1.,.28,.07)*exp(-vS/9.)*.025;' });
    this.pdc = new THREE.Mesh(puffGeo(520, 2, (i, r) => [r(), r(), r(), r()]), pdcM); this.pdc.frustumCulled = false; this.pdc.visible = false; scene.add(this.pdc);

    // --- lava: draped ribbon, bright channel between dark levees, front advancing at a crawl
    const route = catmull([[8, 38], [20, 74], [38, 130], [62, 196], [84, 262], [112, 330], [128, 392], [150, 440], [158, 484]], 9), W = [], K = 7, P = [], L = [], idx = []; route.forEach((p, i) => { const a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), t = i / (route.length - 1), w = lerp(7, 21, t) * (1 + .22 * noise(i * .35, 2)); for (let k = 0; k < K; k++) { const u = k / (K - 1) * 2 - 1, x = VOLC.x + p[0] - dz / l * u * w, z = VOLC.z + p[1] + dx / l * u * w; let y = -1e9; for (const [ox, oz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) y = Math.max(y, height(x + ox, z + oz)); P.push(x, Math.min(y, 512) + 1.2 + 4.2 * (1 - u * u), z); L.push(u, t); if (i && k) { const q = i * K + k; idx.push(q - K - 1, q - 1, q, q - K - 1, q, q - K); } } }); this.lavaTip = t => { const q = route[Math.round(clamp(t) * (route.length - 1))]; return new THREE.Vector3(VOLC.x + q[0], height(VOLC.x + q[0], VOLC.z + q[1]) + 4, VOLC.z + q[1]); };
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('aL', new THREE.Float32BufferAttribute(L, 2)); lg.setIndex(idx); lg.computeVertexNormals(); this.lu = { uFront: { value: 0 }, uCool: { value: 0 } };
    this.lava = new THREE.Mesh(lg, mat({ key: 'lavaflow', ash: .12, side: THREE.DoubleSide, uniforms: this.lu, vpars: 'attribute vec2 aL; varying vec2 vL;', vert: 'vL=aL;', fpars: 'varying vec2 vL; uniform float uFront,uCool; float gH;', frag: `if(vL.y>uFront+.012*vn(vWP.xz*.12)) discard; float cr=fb(vWP.xz*.085+vec2(0.,-uTime*.05*(1.-uCool))); float hot=(1.-smoothstep(.35,.9,abs(vL.x)+cr*.25-.1))*.8+smoothstep(uFront-.09,uFront,vL.y)*.55; gH=clamp(hot*(1.25-smoothstep(.42,.60,cr))*mix(1.,.55,vL.y),0.,1.2); diffuseColor.rgb=vec3(.045,.038,.036)*(.7+cr);`, post: 'outgoingLight+=mix(vec3(1.5,.16,.02),vec3(3.,1.05,.22),clamp(gH*gH,0.,1.))*gH*(1.-uCool)*1.5+vec3(.9,.12,.02)*uCool*smoothstep(.62,.8,gH)*.12;' })); this.lava.visible = false; this.lava.frustumCulled = false; scene.add(this.lava);

    // --- incandescent ballistics, thrown like stones
    const bn = 150; this.bu = { uBT: { value: 0 }, uBK: { value: 0 } }; const bm = mat({ type: 'basic', key: 'bomb', ash: 0, uniforms: this.bu, vpars: `attribute vec4 aR; uniform float uBT,uBK; varying float vT; ${ROT}`, vert: `{ float T=11.; float tt=uBT/T+aR.x; float a=fract(tt)*T; float seed=fract(aR.y*13.7+floor(tt)*.37); float th=seed*6.2832; float v=46.+aR.w*42.; float out1=(.12+aR.z*.42); vec3 p=vec3(${VENT.x.toFixed(1)},${VENT.y.toFixed(1)},${VENT.z.toFixed(1)})+vec3(cos(th)*out1,1.,sin(th)*out1)*v*a-vec3(0.,4.905*a*a,0.); vT=a/T; float on=step(fract(aR.y*7.+floor(tt)*.61),uBK); transformed=p+rotR(aR,a*20.)*position*(1.+aR.w*2.2)*on*step(${(VENT.y - 210).toFixed(1)},p.y); }`, fpars: 'varying float vT;', frag: 'diffuseColor.rgb=mix(vec3(5.,1.9,.45),vec3(1.1,.13,.02),smoothstep(.05,.75,vT));' });
    this.bombs = new THREE.Mesh(puffGeo(bn, 0, (i, r) => [r(), r(), r(), r()]), bm); this.bombs.frustumCulled = false; this.bombs.visible = false; scene.add(this.bombs);

    // crater glow
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*230.; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec2 q; uniform float uK; void main(){ float r=length(q); gl_FragColor=vec4(vec3(1.,.33,.08)*pow(max(1.-r,0.),2.6)*uK,1.); }' }); this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gm); this.glow.position.copy(VENT).add(new THREE.Vector3(0, 40, 0)); this.glow.visible = false; this.glow.frustumCulled = false; scene.add(this.glow);
    // volcanic lightning
    this.bolt = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(6, 6.4, 9), transparent: true, blending: THREE.AdditiveBlending })); this.bolt.frustumCulled = false; this.bolt.visible = false; scene.add(this.bolt);
    // logs and boulders riding the lahar
    const dn = 90, r = rng(3); this.deb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat({ flatShading: true, color: 0x6a5a4c, ash: .1, key: 'deb' }), dn); this.deb.frustumCulled = false; this.deb.visible = false; this.dd = Array.from({ length: dn }, () => [r(), r() * 2 - 1, r(), r(), r() < .42]); scene.add(this.deb);
    this.flash = 0; this.nextBolt = 4; this.lahar = null; this.pt = -1; this.front = 0; this.events = [];
  }
  start() { this.on = true; this.t = 0; this.cu.uT.value = 0; this.cu.uEnd.value = 1e9; for (const m of [this.col, this.bombs, this.glow, this.lava]) m.visible = true; U.uGlowPos.value.copy(VENT).add(new THREE.Vector3(0, 60, 40)); }
  startPDC() { this.pt = 0; this.pdc.visible = true; }
  startLahar(z = -430) { this.lahar = { z, v: 21 }; riverU.uFront.value = z; riverU.uRise.value = 3.1; this.deb.visible = true; }
  stop() { this.on = false; this.lahar = null; this.pt = -1; for (const m of [this.col, this.pdc, this.bombs, this.glow, this.deb, this.bolt]) m.visible = false; riverU.uFront.value = -9999; riverU.uRise.value = 0; U.uGlow.value = 0; this.flash = 0; this.cu.uFlash.value = 0; }
  aftermath() { this.stop(); this.lava.visible = true; this.lu.uFront.value = 1; this.lu.uCool.value = 1; volcU.uSnow.value = .22; }
  laharZ() { return this.lahar ? this.lahar.z : null; }
  update(dt, hooks) {
    if (!this.on) return; this.t += dt; const t = this.t; this.cu.uT.value = t; this.bu.uBT.value += dt; const pulse = .75 + .25 * Math.sin(t * 1.7) * Math.sin(t * .63) + .12 * Math.sin(t * 5.3);
    const k = smooth(0, 5, t); this.bu.uBK.value = k * (.55 + .4 * Math.max(0, Math.sin(t * .8))); this.glow.material.uniforms.uK.value = k * pulse * .85; U.uGlow.value = k * pulse * 1.15;
    this.lu.uFront.value = smooth(6, 14, t) * .16 + clamp((t - 14) / 260) * .84;                            // a crawl
    if (this.pt >= 0) { this.pt += dt; this.pu.uPT.value = this.pt; if (this.pt > 54) { this.pdc.visible = false; this.pt = -1; } }
    if (this.lahar) { this.lahar.z += this.lahar.v * dt; const z = this.lahar.z; riverU.uFront.value = z; riverU.uFlow.value = 3.2; hooks.lahar?.(z);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(); const span = Math.min(z + 430, 900); this.dd.forEach((d, i) => { d[0] = (d[0] + dt * 17 * (.8 + d[2] * .4) / Math.max(span, 60)) % 1; const zz = z - 8 - d[0] * span, x = riverX(zz) + d[1] * 9, y = riverBed(zz) + 3.7 + Math.sin(t * 3 + i * 2) * .45; p.set(x, y, zz); e.set(t * (1 + d[3]) + i, i, Math.sin(t + i) * .4); q.setFromEuler(e); d[4] ? s.set(.24, .24, 2.2 + d[2] * 2.4) : s.setScalar(.35 + d[2] * d[2] * 1.3); if (d[4]) q.setFromEuler(e.set(Math.sin(t * 2 + i) * .3, Math.sin(i * 3 + t * .7) * 1.1, 0)); m.compose(p, q, s); this.deb.setMatrixAt(i, m); }); this.deb.instanceMatrix.needsUpdate = true; }
    // lightning lives in the column, where ash grains rub together
    this.flash = Math.max(0, this.flash - dt * 5.5); this.nextBolt -= dt; if (t > 14 && this.nextBolt < 0) { this.nextBolt = 1.6 + Math.random() * 6.5; const h0 = 120 + Math.random() * 480, a = Math.random() * TAU, R = 14 + h0 * .15, v = []; let p = [VENT.x + Math.cos(a) * R, VENT.y + h0, VENT.z + Math.abs(Math.sin(a)) * R + h0 * .06 + 12]; const go = (p, n, w, dy) => { for (let i = 0; i < n; i++) { const q = [p[0] + (Math.random() - .5) * w, p[1] + dy * (.4 + Math.random()), p[2] + (Math.random() - .3) * w * .5]; v.push(...p, ...q); if (Math.random() < .22 && n > 5) go(q, 4, w * 1.1, dy * .7); p = q; } }; go(p, 11, 34, -17); this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.flash = 1; this.cu.uFlashP.value.set(p[0], p[1] - 60, p[2]); hooks.thunder?.(); }
    const f = this.flash * (.6 + .4 * Math.sin(t * 90)); this.cu.uFlash.value = f; this.bolt.visible = this.flash > .35; this.bolt.material.opacity = f;
  }
}
