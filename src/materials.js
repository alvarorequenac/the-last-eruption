// Shared material: soft flat shading + painterly haze + wind + a global layer of volcanic ash.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 }, uWind: { value: .5 }, uAsh: { value: 0 }, uAshCol: { value: new THREE.Color(.33, .32, .315) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogA: { value: new THREE.Color(.7, .7, .65) }, uFogB: { value: new THREE.Color(1, .8, .5) },
  uFogD: { value: .0009 }, uFogH: { value: 220 }, uGlow: { value: 0 }, uGlowPos: { value: new THREE.Vector3() },
};

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;
const PARS = /* glsl */`
varying vec3 vWP; uniform float uTime,uAsh,uFogD,uFogH,uGlow; uniform vec3 uAshCol,uSunDir,uFogA,uFogB,uGlowPos;
${NOISE}
vec3 hazeCol(vec3 d){ float s=max(dot(normalize(d*vec3(1.,.35,1.)),uSunDir),0.); return mix(uFogA,uFogB,pow(s,3.)*.85); }
vec3 applyHaze(vec3 c, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 dir=v/max(d,.001);
  float k=v.y/uFogH; float g=exp(-max(cameraPosition.y,0.)/uFogH)*(abs(k)>.001?(1.-exp(-k))/k:1.);
  float f=1.-exp(-d*uFogD*g); 
  c=mix(c,hazeCol(dir),clamp(f,0.,1.));
  return c;
}`;

/** opts: {type, color, wind, ash, frag, vert, vpars, fpars, uniforms, key, ...three material params} */
export function mat(opts = {}) {
  const { type = 'lambert', wind = 0, ash = 1, up = 0, noflip = 0, haze = 1, glow = 1, frag = '', vert = '', vpars = '', fpars = '', post = '', uniforms = {}, key = '', fade = null, grow = 0, ...rest } = opts;
  const M = type === 'basic' ? new THREE.MeshBasicMaterial(rest) : new THREE.MeshLambertMaterial({ flatShading: true, ...rest });
  M.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, uniforms); if (fade) s.uniforms.uFade = { value: new THREE.Vector4(...fade) };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime,uWind;\n${fade ? 'uniform vec4 uFade; varying float vFd;' : ''}\n${vpars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${fade ? `{ vec3 io=instanceMatrix[3].xyz; vFd=distance(io.xz,cameraPosition.xz); ${grow ? 'float ft=mix(uFade.z,uFade.w-9.,fract(sin(dot(io.xz,vec2(12.9898,78.233)))*43758.5453)); transformed*=1.-smoothstep(ft,ft+9.,vFd);' : ''} }` : ''}\n${wind ? `
        { vec4 o=vec4(0.,0.,0.,1.);
        #ifdef USE_INSTANCING
          o=instanceMatrix*o;
        #endif
          float k=max(transformed.y,0.)*${wind.toFixed(3)}; k=k*(.6+k*.4);
          float g=sin(uTime*.9+o.x*.045+o.z*.03)*.5+.5;
          transformed.x+=k*uWind*(.35*g+.18*sin(uTime*2.3+o.x*.7+o.z*.4+transformed.y*.6));
          transformed.z+=k*uWind*(.22*sin(uTime*1.7+o.z*.6+transformed.x)); }` : ''}\n${vert}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          w=instanceMatrix*w;
        #endif
        vWP=(modelMatrix*w).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${fade ? 'uniform vec4 uFade; varying float vFd;' : ''}\n${fpars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fade && !(grow && fade[0] < 0) ? `{ float fi=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(fi<1.-smoothstep(uFade.x,uFade.y,vFd)${grow ? '' : '||fi>=1.-smoothstep(uFade.z,uFade.w,vFd)'}) discard; }` : ''}\n vec3 wN=normalize(cross(dFdx(vWP),dFdy(vWP)));\n${frag}\n${ash ? `
        if(uAsh>.001){ float a=smoothstep(.05,.75,wN.y)*${ash.toFixed(2)}; a*=smoothstep(1.02-uAsh*1.05,1.32-uAsh*1.05,vn(vWP.xz*1.3)*.5+vn(vWP.xz*.21)*.3+.25);
          diffuseColor.rgb=mix(diffuseColor.rgb,uAshCol*(.86+.28*vn(vWP.xz*3.1)),clamp(a,0.,1.)*.93);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.04,1.,.95),uAsh*.35); }` : ''}`)
      .replace('#include <normal_fragment_maps>', (noflip ? 'normal*=faceDirection;' : '') + (up ? `normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,${up.toFixed(2)}));` : ''))
      .replace('#include <opaque_fragment>', `
        if(uGlow>.001){ vec3 gl=uGlowPos-vWP; float gd=length(gl); outgoingLight+=diffuseColor.rgb*vec3(1.,.32,.08)*uGlow*${glow.toFixed(2)}*max(dot(wN,gl/gd)*.7+.3,0.)*exp(-gd/420.); }
        ${post}
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', haze === 1 ? 'gl_FragColor.rgb=applyHaze(gl_FragColor.rgb,vWP);' : `gl_FragColor.rgb=mix(gl_FragColor.rgb,applyHaze(gl_FragColor.rgb,vWP),${haze.toFixed(2)});`);
  };
  M.customProgramCacheKey = () => key + (fade ? "F" + grow + (fade[0] < 0) : "") + type + up + '|' + haze + '|' + glow + '|' + wind + ash + frag.length + vert.length + post.length;
  return M;
}
export const clayMat = mat({ vertexColors: true });
export const clayMat2 = mat({ vertexColors: true, side: THREE.DoubleSide });
export const FOLIAGE = { vertexColors: true, side: THREE.DoubleSide, wind: .035, up: .3, key: 'fol' };
export const GRASS = { vertexColors: true, side: THREE.DoubleSide, wind: .5, ash: .8, up: 1, key: 'grass' }, STONE = { vertexColors: true, key: 'stone' };
/** lamps and windows: brightness follows the time of day */
export const glowU = { uLit: { value: .15 } };
export const glowMat = mat({ type: 'basic', vertexColors: true, uniforms: glowU, fpars: 'uniform float uLit;', frag: 'diffuseColor.rgb*=mix(.35,3.2,uLit);', ash: 0, key: 'glow' });

/** the same for the houses, except that every house has its own lamp: uWin[0] is for whatever belongs to nobody */
export const lampU = { uLit: glowU.uLit, uWin: { value: new Float32Array(16).fill(1) } };
export const lampMat = mat({ type: 'basic', vertexColors: true, uniforms: lampU, vpars: 'attribute float aWin; uniform float uWin[16]; varying float vLamp;', vert: 'vLamp=uWin[int(aWin+.5)];', fpars: 'uniform float uLit; varying float vLamp;', frag: 'diffuseColor.rgb*=mix(.3,3.2,clamp(uLit*.45+vLamp*(.12+uLit*.72),0.,1.));', ash: 0, key: 'lamp' });
