// Sky dome, sun, and the palettes the day moves through.
import * as THREE from 'three';
import { U, NOISE, glowU } from './materials.js';
import { lerp } from './util.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
// West is behind the volcano and north is +x: morning light falls on its face, evening leaves it in silhouette.
export const MOODS = {
  gold: { dir: v(.52, .47, .66), sun: [3.3, 2.5, 1.7], sky: [.62, .8, 1.05], gnd: [.42, .34, .24], amb: 1.15, zen: [.085, .24, .47], hor: [.56, .66, .69], glow: [1.05, .74, .42], fog: .00095, fogH: 210, cloud: .42, cloudCol: [1.05, .92, .78], exp: 1, lit: .12, stars: 0, wind: .5, sat: 1.08 },
  haze: { dir: v(.86, .36, -.22), sun: [3, 1.75, .95], sky: [.62, .66, .8], gnd: [.42, .32, .26], amb: 1.1, zen: [.13, .2, .33], hor: [.6, .5, .45], glow: [1.15, .62, .34], fog: .00082, fogH: 190, cloud: .62, cloudCol: [.92, .7, .58], exp: 1, lit: .4, stars: 0, wind: .8, sat: 1 },
  dusk: { dir: v(.36, .15, -.9), sun: [2.1, .82, .42], sky: [.42, .42, .68], gnd: [.26, .2, .24], amb: 1.05, zen: [.045, .06, .15], hor: [.42, .24, .24], glow: [.95, .36, .17], fog: .0009, fogH: 170, cloud: .7, cloudCol: [.62, .32, .3], exp: 1.12, lit: .85, stars: .25, wind: 1.05, sat: 1 },
  night: { dir: v(.6, .55, .5), sun: [.36, .46, .72], sky: [.16, .2, .36], gnd: [.1, .085, .09], amb: 1.1, zen: [.008, .011, .026], hor: [.045, .04, .055], glow: [.05, .045, .06], fog: .00085, fogH: 260, cloud: .8, cloudCol: [.05, .045, .055], exp: 1.5, lit: 1, stars: .5, wind: 1.25, sat: .95 },
  dawn: { dir: v(.5, .27, .8), sun: [3.3, 2.25, 1.6], sky: [.7, .74, .92], gnd: [.42, .38, .36], amb: 1.1, zen: [.17, .29, .47], hor: [.72, .6, .54], glow: [1.25, .82, .52], fog: .0007, fogH: 190, cloud: .36, cloudCol: [1.1, .84, .72], exp: 1, lit: .1, stars: 0, wind: .3, sat: .92 },
  spring: { dir: v(.6, .62, .5), sun: [3.35, 2.85, 2.2], sky: [.62, .82, 1.1], gnd: [.4, .42, .27], amb: 1.18, zen: [.075, .25, .52], hor: [.6, .73, .78], glow: [1, .86, .6], fog: .00068, fogH: 200, cloud: .38, cloudCol: [1.08, 1.04, .98], exp: 1, lit: .06, stars: 0, wind: .6, sat: 1.14 },
};
const clone = m => JSON.parse(JSON.stringify({ ...m, dir: m.dir.toArray() }));

export class Sky {
  constructor(scene) {
    this.scene = scene; this.cur = clone(MOODS.gold); this.from = clone(MOODS.gold); this.to = clone(MOODS.gold); this.t = 1; this.dur = 1; this.flash = 0; this.dark = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(2048, 2048); const c = s.camera; c.left = c.bottom = -78; c.right = c.top = 78; c.near = 1; c.far = 420; s.bias = -.0006; s.normalBias = .55; s.radius = 2.2;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(this.sun, this.sun.target, this.hemi);
    this.u = { uZen: { value: new THREE.Color() }, uCloud: { value: .4 }, uCloudCol: { value: new THREE.Color() }, uStars: { value: 0 }, uSunCol: { value: new THREE.Color() }, uFlash: { value: 0 }, uDark: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { ...U, ...this.u },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uZen,uFogA,uFogB,uSunDir,uCloudCol,uSunCol; uniform float uTime,uCloud,uStars,uFlash,uDark; ${NOISE}
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.);
          float s=max(dot(d,uSunDir),0.); float sh=max(dot(normalize(d*vec3(1.,.35,1.)),uSunDir),0.);
          vec3 hz=mix(uFogA,uFogB,pow(sh,3.)*.85);
          vec3 c=mix(hz,uZen,pow(smoothstep(-.02,.62,d.y),.62));
          c+=uFogB*(pow(s,18.)*.22+pow(s,260.)*.8); c+=uSunCol*smoothstep(.99955,.99985,s)*3.;
          if(uStars>.01){ vec2 q=d.xz/(d.y+.35)*62.; vec2 g=floor(q); float h=h21(g); vec2 o=fract(q)-.5-(vec2(h21(g+3.),h21(g+7.))-.5)*.6; c+=vec3(.8,.87,1.)*smoothstep(.09,.0,length(o))*step(.86,h)*uStars*y*2.2*(.7+.3*sin(uTime*2.+h*40.)); }
          if(d.y>.015){ vec2 p=d.xz/(d.y+.13)*1.15; p.x*=1.5; p+=vec2(.006,-.003)*uTime;
            float n=fb(p*1.25+fb(p*.7)*.9); float e=fb(p*1.25+uSunDir.xz*.16+fb(p*.7)*.9);
            float k=smoothstep(1.-uCloud*.78,1.24-uCloud*.7,n+.12); float lit=clamp(.62+(n-e)*3.2,0.,1.3);
            vec3 cc=mix(uCloudCol*vec3(.52,.56,.68),uCloudCol,lit)+uFogB*pow(s,6.)*.35;
            c=mix(c,mix(hz,cc,smoothstep(.02,.3,d.y)),k*smoothstep(.02,.16,d.y)*.82); }
          c=mix(c,vec3(.018,.016,.018)+uFlash*vec3(.12,.12,.17),uDark*smoothstep(-.1,.35,d.y)*.92); c+=uFlash*vec3(.1,.1,.15);
          gl_FragColor=vec4(c,1.); }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome); this.apply();
  }
  go(name, dur = 20) { this.name = name; this.from = JSON.parse(JSON.stringify(this.cur)); this.to = clone(MOODS[name]); this.t = 0; this.dur = Math.max(dur, .001); if (dur <= 0) { this.t = 1; this.cur = clone(MOODS[name]); this.apply(); } }
  update(dt, focus) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur); const k = this.t * this.t * (3 - 2 * this.t);
      for (const q in this.to) { const a = this.from[q], b = this.to[q]; this.cur[q] = Array.isArray(b) ? b.map((_, i) => lerp(a[i], b[i], k)) : lerp(a, b, k); }
    }
    this.apply(focus);
  }
  apply(focus) {
    const c = this.cur, d = U.uSunDir.value.fromArray(c.dir).normalize(), k = 1 - this.dark * .75, f = this.flash;
    this.sun.color.setRGB(...c.sun.map(x => x * k)); this.sun.intensity = 1;
    this.hemi.color.setRGB(...c.sky.map((x, i) => x * k + f * [1.2, 1.25, 1.6][i])); this.hemi.groundColor.setRGB(...c.gnd.map(x => x * k + f * .3)); this.hemi.intensity = c.amb * 1.35;
    const kk = 1 - this.dark * .8;
    U.uFogA.value.setRGB(...c.hor.map(x => x * kk + f * .05)); U.uFogB.value.setRGB(...c.glow.map(x => x * kk + f * .05)); U.uFogD.value = c.fog * (1 + this.dark * .9); U.uFogH.value = c.fogH + this.dark * 200; U.uWind.value = c.wind;
    this.u.uZen.value.setRGB(...c.zen); this.u.uCloud.value = c.cloud; this.u.uCloudCol.value.setRGB(...c.cloudCol); this.u.uStars.value = c.stars * (1 - this.dark); this.u.uSunCol.value.setRGB(...c.sun); this.u.uFlash.value = f; this.u.uDark.value = this.dark;
    glowU.uLit.value = c.lit;
    if (focus) {
      const S = this.sun, tx = 156 / 2048, x = Math.round(focus.x / 2) * 2, z = Math.round(focus.z / 2) * 2, y = Math.round(focus.y);
      S.target.position.set(x, y, z); S.position.copy(S.target.position).addScaledVector(d, 200); S.target.updateMatrixWorld();
    }
  }
}
