// Small handmade post chain: ambient occlusion, bloom, light shafts, film grade.
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false });
export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const rt = o => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o });
    this.main = rt({ samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = rt({ depthBuffer: false }); this.ao2 = rt({ depthBuffer: false }); this.shaft = rt({ depthBuffer: false });
    this.down = [0, 1, 2, 3, 4].map(() => rt({ depthBuffer: false })); this.up = [0, 1, 2, 3].map(() => rt({ depthBuffer: false }));
    this.mAO = pass(`uniform sampler2D tD; uniform mat4 uPI; uniform vec2 uPx; uniform float uPy;
      vec3 vp(vec2 u){ vec4 p=uPI*vec4(u*2.-1.,texture2D(tD,u).r*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec3 p=vp(vUv); float d=-p.z; if(d>170.){ gl_FragColor=vec4(1.); return; }
        vec3 px=vp(vUv+vec2(uPx.x,0.))-p, mx=p-vp(vUv-vec2(uPx.x,0.)), py=vp(vUv+vec2(0.,uPx.y))-p, my=p-vp(vUv-vec2(0.,uPx.y));
        vec3 n=normalize(cross(abs(px.z)<abs(mx.z)?px:mx, abs(py.z)<abs(my.z)?py:my));
        float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))*6.283; float R=1.15, o=0.; float s=min(R*uPy/d,.12);
        for(int i=0;i<11;i++){ float f=(float(i)+.5)/11.; float t=a+float(i)*2.4; vec2 q=vUv+vec2(cos(t)*uPx.x/uPx.y,sin(t))*s*sqrt(f); vec3 v=vp(q)-p; float l=length(v); o+=max(dot(v/l,n)-.12,0.)*smoothstep(R*2.2,R*.4,l); }
        gl_FragColor=vec4(mix(clamp(1.-o/11.*2.3,0.,1.),1.,smoothstep(80.,170.,d))); }`, { tD: null, uPI: new THREE.Matrix4(), uPx: new THREE.Vector2(), uPy: 1 });
    this.mBlur = pass(`uniform sampler2D tA; uniform vec2 uPx; void main(){ float s=0.; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++) s+=texture2D(tA,vUv+(vec2(x,y)+.5)*uPx).r; gl_FragColor=vec4(s/16.); }`, { tA: null, uPx: new THREE.Vector2() });
    this.mDown = pass(`uniform sampler2D tA; uniform vec2 uPx; uniform float uTh; void main(){ vec3 c=texture2D(tA,vUv).rgb*.4; c+=(texture2D(tA,vUv+uPx).rgb+texture2D(tA,vUv-uPx).rgb+texture2D(tA,vUv+uPx*vec2(1,-1)).rgb+texture2D(tA,vUv+uPx*vec2(-1,1)).rgb)*.15; if(uTh>0.){ c=min(c,vec3(14.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uTh,uTh*2.2,l); } gl_FragColor=vec4(c,1.); }`, { tA: null, uPx: new THREE.Vector2(), uTh: 0 });
    this.mUp = pass(`uniform sampler2D tA,tB; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture2D(tB,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(texture2D(tA,vUv).rgb+c/16.,1.); }`, { tA: null, tB: null, uPx: new THREE.Vector2() });
    this.mShaft = pass(`uniform sampler2D tC,tD; uniform vec2 uS; uniform float uK; void main(){ vec3 c=vec3(0.); vec2 d=(uS-vUv)/22.*.85; vec2 u=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5); float w=1.; for(int i=0;i<22;i++){ vec2 q=clamp(u,.001,.999); if(texture2D(tD,q).r>.99999) c+=min(texture2D(tC,q).rgb,vec3(2.5))*w; w*=.94; u+=d; } gl_FragColor=vec4(c/22.*uK,1.); }`, { tC: null, tD: null, uS: new THREE.Vector2(), uK: 0 });
    this.mOut = pass(`uniform sampler2D tC,tAO,tB,tS; uniform float uExp,uT,uSat,uFade,uAOk; uniform vec3 uWarm;
      vec3 tm(vec3 x){ return clamp((x*(2.35*x+.05))/(x*(2.25*x+.62)+.15),0.,1.); }
      void main(){ vec2 q=vUv-.5; vec3 c=texture2D(tC,vUv).rgb; float ao=texture2D(tAO,vUv).r; c*=mix(vec3(1.),mix(vec3(.30,.26,.36),vec3(1.),ao),uAOk);
        c+=texture2D(tB,vUv).rgb*.10; c+=texture2D(tS,vUv).rgb; c*=uExp*.92*(1.-dot(q,q)*.72); c=tm(c);
        float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=mix(c,c*vec3(1.05,1.,.93)+vec3(.0,.004,.012),.7);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
        c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018; gl_FragColor=vec4(c*uFade,1.); }`, { tC: null, tAO: null, tB: null, tS: null, uExp: 1, uT: 0, uSat: 1, uFade: 1, uAOk: 1, uWarm: new THREE.Vector3(1, 1, 1) });
    this._v = new THREE.Vector3();
  }
  size(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h); const H = [w >> 1, h >> 1]; this.ao.setSize(...H); this.ao2.setSize(...H); this.shaft.setSize(w >> 2, h >> 2);
    this.down.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  go(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam, o) {
    const r = this.r, px = (m, t) => m.uniforms.uPx.value.set(1 / t.width, 1 / t.height);
    r.setRenderTarget(this.main); r.render(scene, cam);
    let u = this.mAO.uniforms; u.tD.value = this.main.depthTexture; u.uPI.value.copy(cam.projectionMatrixInverse); u.uPx.value.set(1 / this.w, 1 / this.h); u.uPy.value = cam.projectionMatrix.elements[5] * .5; this.go(this.mAO, this.ao);
    this.mBlur.uniforms.tA.value = this.ao.texture; px(this.mBlur, this.ao); this.go(this.mBlur, this.ao2);
    let src = this.main; this.down.forEach((t, i) => { u = this.mDown.uniforms; u.tA.value = src.texture; px(this.mDown, src); u.uTh.value = i ? 0 : 1.05; this.go(this.mDown, t); src = t; });
    for (let i = 3; i >= 0; i--) { u = this.mUp.uniforms; u.tA.value = this.down[i].texture; const b = i === 3 ? this.down[4] : this.up[i + 1]; u.tB.value = b.texture; px(this.mUp, b); this.go(this.mUp, this.up[i]); }
    const v = this._v.copy(o.sunDir).multiplyScalar(1000).add(cam.position).project(cam), front = v.z < 1, k = front ? Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) * .55) : 0;
    u = this.mShaft.uniforms; u.tC.value = this.main.texture; u.tD.value = this.main.depthTexture; u.uS.value.set(v.x * .5 + .5, v.y * .5 + .5); u.uK.value = k * o.shafts; this.go(this.mShaft, this.shaft);
    u = this.mOut.uniforms; u.tC.value = this.main.texture; u.tAO.value = this.ao2.texture; u.tB.value = this.up[0].texture; u.tS.value = this.shaft.texture; u.uExp.value = o.exp; u.uT.value = o.time; u.uSat.value = o.sat; u.uFade.value = o.fade; this.go(this.mOut, null);
  }
}
