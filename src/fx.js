// Steam, smoke, drifting motes, birds.
import * as THREE from 'three';
import { U, NOISE, mat, clayMat, clayMat2 } from './materials.js';
import { Clay, rng, TAU } from './util.js';
import { World } from './world.js';

const HAZE = /* glsl */`uniform vec3 uFogA,uFogB,uSunDir; uniform float uFogD,uFogH;
vec3 hazeCol(vec3 d){ float s=max(dot(normalize(d*vec3(1.,.35,1.)),uSunDir),0.); return mix(uFogA,uFogB,pow(s,3.)*.85); }`;

/** soft billboards whose whole life happens in the vertex shader */
export class Steam {
  constructor(scene, max = 700) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4); this.n = 0; this.groups = {};
    for (const [k, v] of [['aO', this.a], ['aV', this.b], ['aP', this.c]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(v, 4)); g.instanceCount = 0; this.g = g;
    this.u = { uCh: { value: new Float32Array(12).fill(.5) }, uK: { value: new THREE.Vector4(1, 1, 0, 1) }, uLight: { value: new THREE.Color(1, 1, 1) } };
    const m = this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...this.u },
      vertexShader: `attribute vec4 aO,aV,aP; uniform float uTime,uWind; uniform vec4 uK; uniform float uCh[12]; varying vec2 vQ; varying float vA,vS; varying vec3 vW;
        void main(){ float grp=aP.w; float k=grp<.5?uK.x:grp<1.5?uK.y:grp<9.5?uK.z:uCh[int(grp-9.5)]; float life=aV.w; float t=fract(uTime/life+aO.w); float a=t*life;
          vec3 p=aO.xyz+aV.xyz*a*(1.-.35*t)*(grp<.5?.7+k*.3:1.); p.x+=sin(a*.8+aO.w*40.)*.35*t*aP.x+uWind*a*a*.10*(.4+aP.x*.2); p.z+=uWind*a*a*.13*(.4+aP.x*.2)+cos(a*.6+aO.w*20.)*.3*t*aP.x;
          float s=mix(aP.x,aP.y,sqrt(t))*(grp<.5?.75+.35*k:1.); vA=aP.z*smoothstep(0.,.12,t)*pow(1.-t,1.4)*min(k,1.6); vS=aO.w; vQ=position.xy; vW=p;
          vec4 v=viewMatrix*vec4(p,1.); float r=aO.w*30.+t*.9; v.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*s; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vQ; varying float vA,vS; varying vec3 vW; uniform vec3 uLight; uniform float uTime; ${NOISE} ${HAZE}
        void main(){ float r=length(vQ); float n=fb(vQ*1.6+vS*17.+uTime*.06); float a=smoothstep(1.,.15,r+n*.75-.32)*vA; if(a<.004) discard; vec3 d=vW-cameraPosition; float L=length(d); vec3 c=uLight*(.72+.4*n+.18*vQ.y); c=mix(c,hazeCol(d/L),1.-exp(-L*uFogD)); gl_FragColor=vec4(c,a); }` }));
    m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  }
  /** grp: 0 fumaroles, 1 steady, 2 aftermath, 10 and up: one chimney each */
  emit(o, v, life, s0, s1, alpha, n, grp, spread = .1) { for (let i = 0; i < n && this.n * 4 < this.a.length; i++, this.n++) { const j = this.n * 4, r = () => (Math.random() - .5) * 2; this.a.set([o[0] + r() * spread, o[1], o[2] + r() * spread, (i + Math.random() * .6) / n], j); this.b.set([v[0] + r() * .12, v[1] * (.85 + Math.random() * .3), v[2] + r() * .12, life * (.85 + Math.random() * .3)], j); this.c.set([s0, s1 * (.8 + Math.random() * .4), alpha, grp], j); } this.g.instanceCount = this.n; for (const k of ['aO', 'aV', 'aP']) this.g.attributes[k].needsUpdate = true; }
  light(hor, sun) { this.u.uLight.value.setRGB(hor[0] * .75 + sun[0] * .13, hor[1] * .75 + sun[1] * .13, hor[2] * .78 + sun[2] * .13); }
}

/** rings that widen on the water and drops thrown up by boots */
export class Splash {
  constructor(scene, max = 160) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.max = max; this.i = 0; this.live = 0;
    this.o = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4); this.v = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aO', this.o); g.setAttribute('aV', this.v); g.instanceCount = max;
    const m = this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
      vertexShader: `attribute vec4 aO,aV; uniform float uTime; varying vec2 vQ; varying float vA,vR;
        void main(){ float t=uTime-aO.w; vQ=position.xy; vR=step(aV.w,0.); vec4 v; if(vR>.5){ float r=.1+aV.x*(1.-exp(-t*1.5)); vA=aV.y*max(0.,1.-t/1.7); v=viewMatrix*vec4(aO.xyz+vec3(position.x*r,0.,position.y*r),1.); }
          else { vec3 p=aO.xyz+aV.xyz*t; p.y-=4.9*t*t; vA=step(aO.y-.03,p.y)*step(t,1.2)*.75; v=viewMatrix*vec4(p,1.); vec3 w=(viewMatrix*vec4(aV.x,aV.y-9.8*t,aV.z,0.)).xyz; vec2 d=normalize(w.xy+1e-4); float s=aV.w; v.xy+=d*position.y*s*(1.+.35*length(w.xy))+vec2(-d.y,d.x)*position.x*s; }
          if(t<0.||vA<=0.) { gl_Position=vec4(2.,2.,2.,1.); return; } gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vQ; varying float vA,vR; uniform vec3 uFogA; void main(){ float r=length(vQ), a=vR>.5?smoothstep(.72,.9,r)*smoothstep(1.,.92,r)+.35*smoothstep(.4,.52,r)*smoothstep(.62,.54,r):smoothstep(1.,.5,r); a*=vA; if(a<.004) discard; gl_FragColor=vec4(clamp(uFogA*1.35+.05,0.,1.2),a); }` })); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; scene.add(m);
  }
  put(x, y, z, a, b, c, w) { const i = this.i++ % this.max; this.o.setXYZW(i, x, y, z, U.uTime.value); this.v.setXYZW(i, a, b, c, w); this.o.needsUpdate = this.v.needsUpdate = true; this.live = 2; this.m.visible = true; }
  drops(x, y, z, n, up, out, dx = 0, dz = 0) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, o = out * (.3 + Math.random() * .8); this.put(x + Math.cos(a) * .09, y, z + Math.sin(a) * .09, Math.cos(a) * o + dx, up * (.5 + Math.random() * .7), Math.sin(a) * o + dz, .006 + Math.random() * .009); } }
  step(p, yaw, d, v) { const s = this.s = -(this.s || 1), y = World.waterY(p.x, p.z) + .02, k = Math.min(1, v / 5.6), x = p.x + Math.cos(yaw) * .1 * s, z = p.z - Math.sin(yaw) * .1 * s; this.put(x, y, z, .45 + k * .55, .3 + k * .25, 0, 0); this.drops(x, y, z, 4 + Math.round(k * 12), 1 + k * 1.7, .35 + k * .6, Math.sin(yaw) * v * .3, Math.cos(yaw) * v * .3); void d; }
  land(p, k) { const y = World.waterY(p.x, p.z) + .02; this.put(p.x, y, p.z, 1.5, .6, 0, 0); this.put(p.x, y, p.z, .8, .5, 0, 0); this.drops(p.x, y, p.z, Math.round(34 * k), 2.9 * k, 1.3 * k); }
  update(dt) { if (this.live > 0 && (this.live -= dt) <= 0) this.m.visible = false; }
}


/** points wrapped in a box around the camera: pollen and leaves by day, ash later */
export class Drift {
  constructor(scene, n, box, size, color, vel, flake) {
    const p = new Float32Array(n * 3), s = new Float32Array(n), r = rng(n); for (let i = 0; i < n; i++) { p.set([r() * box, r() * box, r() * box], i * 3); s[i] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.u = { uAmt: { value: 0 }, uCol: { value: new THREE.Color(...color) }, uV: { value: new THREE.Vector3(...vel) }, uPx: { value: 1 }, uOff: { value: new THREE.Vector3() } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...this.u }, vertexShader: `attribute float aS; uniform vec3 uOff; uniform float uTime,uAmt,uPx; varying float vA,vR; void main(){ float B=${box.toFixed(1)}; vec3 p=position+uOff*(.6+aS*.8); p.x+=sin(uTime*(.6+aS)+aS*50.)*${flake ? '.8' : '.35'}; p.z+=cos(uTime*(.5+aS)+aS*90.)*${flake ? '.8' : '.35'}; p=mod(p-cameraPosition,B)-B*.5; float d=length(p); vA=smoothstep(B*.5,B*.32,d)*smoothstep(.6,2.2,d)*step(aS,uAmt); vR=aS*40.+uTime*(1.+aS*3.); vec4 v=viewMatrix*vec4(p+cameraPosition,1.); gl_Position=projectionMatrix*v; gl_PointSize=${size.toFixed(3)}*(.6+aS*.8)*uPx/max(-v.z,.1); }`, fragmentShader: `uniform vec3 uCol; varying float vA,vR; void main(){ vec2 q=gl_PointCoord-.5; ${flake ? 'q=mat2(cos(vR),sin(vR),-sin(vR),cos(vR))*q; q.y*=1.+1.6*abs(sin(vR*.7));' : ''} float a=smoothstep(.5,.2,length(q))*vA; if(a<.02) discard; gl_FragColor=vec4(uCol,a*${flake ? '.95' : '.8'}); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  update(dt) { this.u.uOff.value.addScaledVector(this.u.uV.value, dt); this.m.visible = this.u.uAmt.value > .002; }
}

export class Birds {
  constructor(scene) {
    const wing = (k, s) => { const c = new Clay(1); c.quad([0, 0, .1], [s, .05, .02], [s * .95, .05, -.12], [0, 0, -.14], k); return c.geometry(); }; this.f = []; const r = rng(8);
    const make = (k, s, body) => { const g = new THREE.Group(), c = new Clay(1); c.loft([[-.2, .02, .02, k], [0, .05, .05, k], [.18, .02, .02, k]], 5); const b = new THREE.Mesh(c.geometry().rotateX(Math.PI / 2), clayMat2); b.scale.setScalar(body); const L = new THREE.Mesh(wing(k, s), clayMat2), R = new THREE.Mesh(wing(k, s), clayMat2); R.scale.x = -1; g.add(b, L, R); g.L = L; g.R = R; scene.add(g); return g; };
    this.condor = make('#211d1c', 2.6, 2.4); this.condor.scale.setScalar(1.25); for (let i = 0; i < 16; i++) { const g = make(r() < .5 ? '#3a3330' : '#57483d', .34, 1); g.visible = false; g.o = [r() * 9 - 4.5, r() * 4, r() * 9 - 4.5, r() * 9]; this.f.push(g); } this.t = 0; this.fly = null;
  }
  scare(x, y, z, vx = .6, vz = 1) { this.fly = { t: 0, x, y, z, vx, vz }; }
  update(dt, act) {
    this.t += dt; const c = this.condor, a = this.t * .13; c.visible = act < 6 || act > 7; c.position.set(-40 + Math.cos(a) * 95, 128 + Math.sin(a * 1.7) * 9, -150 + Math.sin(a) * 80); c.rotation.set(0, -a, 0); c.rotateZ(.22); const w = Math.sin(this.t * .9) * .06 + .1; c.L.rotation.z = w; c.R.rotation.z = -w;
    if (this.fly) { const F = this.fly; F.t += dt; if (F.t > 11) { this.fly = null; this.f.forEach(b => b.visible = false); return; } this.f.forEach((b, i) => { b.visible = true; const t = Math.max(0, F.t - b.o[3] * .09), L = Math.hypot(F.vx, F.vz); b.position.set(F.x + b.o[0] * (1 + t * .5) + F.vx / L * t * 11, F.y + b.o[1] + t * 4.2 - t * t * .1 + Math.sin(t * 2 + i) * .6, F.z + b.o[2] * (1 + t * .4) + F.vz / L * t * 11); b.rotation.y = Math.atan2(F.vx, F.vz); const f = Math.sin(t * 19 + i * 2) * .85; b.L.rotation.z = f; b.R.rotation.z = -f; }); }
  }
}

/** the campfire on Loma Alta: a noise flame, a steady light, and nothing else */
export class Campfire {
  constructor(scene, [x, y, z]) {
    this.k = 0; this.t = 0; this.light = new THREE.PointLight('#ff8b3d', 0, 24, 1.3); this.light.position.set(x, y + 1.1, z); scene.add(this.light);
    this.u = { uTime: U.uTime, uK: { value: 0 } };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2, 1, 1).translate(0, .82, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'varying vec2 vQ; void main(){ vQ=uv; vec4 o=modelMatrix*vec4(0.,0.,0.,1.); vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-o.xyz)); gl_Position=projectionMatrix*viewMatrix*vec4(o.xyz+r*position.x+vec3(0.,position.y,0.),1.); }',
      fragmentShader: `varying vec2 vQ; uniform float uTime,uK; ${NOISE} void main(){ vec2 p=vec2((vQ.x-.5)*2.,vQ.y); p.x+=(fb(vec2(p.x*1.6,p.y*2.2-uTime*2.1))-.5)*.9*p.y; float w=.62*(1.-p.y)*smoothstep(0.,.12,p.y+.06); float f=smoothstep(w,w*.25,abs(p.x))*smoothstep(1.,.35,p.y+(fb(vec2(p.x*3.,p.y*2.6-uTime*2.8))-.45)*.75); vec3 c=mix(vec3(1.5,.24,.03),vec3(2.2,1.25,.42),f*f*(1.-p.y*.7)); gl_FragColor=vec4(c*f*uK,1.); }` }));
    this.m.position.set(x, y - .1, z); this.m.renderOrder = 6; this.m.visible = false; scene.add(this.m);
  }
  update(dt, on) { this.t += dt; this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 1.2); this.m.visible = this.k > .01; this.u.uK.value = this.k; const t = this.t; this.light.intensity = this.k * (15 + 2.6 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 1.6 * Math.sin(t * 17)); }
}

/** new quila pushing up through the ash, eleven days on */
export function buildShoots(scene, x0, z0) {
  const c = new Clay(77), r = rng(77);
  for (let i = 0; i < 22; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 1.5, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, y = World.gridHeight(x, z), h = r.range(.13, .34), g = r() < .5 ? '#7fb341' : '#96c24b';
    c.limb([x, y - .05, z], [x + r.range(-.02, .02), y + h, z + r.range(-.02, .02)], .012, .007, 4, '#a9c767');
    for (let k = 0; k < 3; k++) { const b = r() * TAU, l = r.range(.1, .19), yy = y + h * (.6 + k * .2), tip = [x + Math.cos(b) * l, yy + l * .75, z + Math.sin(b) * l], s = [-Math.sin(b) * .02, 0, Math.cos(b) * .02], mid = [x + Math.cos(b) * l * .45, yy + l * .42, z + Math.sin(b) * l * .45]; for (const e of [1, -1]) { c.tri([x, yy, z], [mid[0] + s[0] * e, mid[1], mid[2] + s[2] * e], tip, g); c.tri([x, yy, z], tip, [mid[0] - s[0] * e, mid[1], mid[2] - s[2] * e], g); } }
  }
  const m = new THREE.Mesh(c.geometry(), mat({ vertexColors: true, ash: 0, up: .6, key: 'shoots', side: THREE.DoubleSide })); m.visible = false; scene.add(m); return m;
}
