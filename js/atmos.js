// 大气：环境遮蔽 + 霓虹在雨雾里的光晕（解析积分）+ 带阴影的体积光束 + 贴地雾 + 景深
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, lerp, sstep, damp, V } from './util.js';

const NL = 30;
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const NOISE = /* glsl */`
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

export class AtmosPass extends Pass {
  constructor(U) {
    super(); const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = mk(); this.b = mk(); this.k = .5;
    this.lights = Array.from({ length: NL }, () => ({ p: new THREE.Vector3(0, -99, 0), c: new THREE.Color(0, 0, 0), k: 0 }));
    const lp = Array.from({ length: NL }, () => new THREE.Vector3(0, -99, 0)), lc = Array.from({ length: NL }, () => new THREE.Vector3());
    this.m1 = new THREE.ShaderMaterial({
      defines: { STEPS: 16, AOS: 11, NL }, depthTest: false, depthWrite: false, vertexShader: VS,
      uniforms: { tDepth: { value: null }, tShadow: { value: null }, hasSh: { value: 0 }, pInv: { value: new THREE.Matrix4() }, vInv: { value: new THREE.Matrix4() }, sMat: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, pr: { value: new THREE.Vector2(1, 1) }, time: U.time, flash: U.flash, rain: U.rain, spP: { value: new THREE.Vector3() }, spD: { value: new THREE.Vector3(0, 0, -1) }, spC: { value: new THREE.Vector3() }, spA: { value: new THREE.Vector2(.9, .95) }, LP: { value: lp }, LC: { value: lc }, haze: { value: .62 }, power: { value: 1 } },
      fragmentShader: /* glsl */`
      #include <packing>
      varying vec2 vUv; uniform sampler2D tDepth,tShadow; uniform mat4 pInv,vInv,sMat; uniform vec3 cam,spP,spD,spC; uniform vec2 spA,pr; uniform float hasSh,time,flash,rain,haze,power; uniform vec3 LP[NL]; uniform vec3 LC[NL];
      ${NOISE}
      vec3 vp(vec2 uv){ float d=texture2D(tDepth,uv).x; vec4 p=pInv*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
      void main(){
        vec3 P=vp(vUv); vec2 e=1./vec2(textureSize(tDepth,0)); float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float ao=1.;
        #if AOS > 0
        if(P.z>-40.){
          vec3 r1=vp(vUv+vec2(e.x*1.5,0.))-P,l1=P-vp(vUv-vec2(e.x*1.5,0.)),u1=vp(vUv+vec2(0.,e.y*1.5))-P,d1=P-vp(vUv-vec2(0.,e.y*1.5));
          vec3 dx=abs(r1.z)<abs(l1.z)?r1:l1, dy=abs(u1.z)<abs(d1.z)?u1:d1; vec3 N=normalize(cross(dx,dy));
          float occ=0.; vec2 rad=pr*.5/(-P.z); float a0=ign*6.2832;
          for(int i=0;i<AOS;i++){ float f=(float(i)+.5)/float(AOS); float R=mix(.05,.62,f*f); float a=a0+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*R*rad; vec3 v=vp(vUv+o)-P; float vv=dot(v,v); float vn=dot(v,N)-.012-.0016*(-P.z); occ+=max(vn,0.)/(vv+.02)*smoothstep(.9,.25,vv)*(.35+R); }
          ao=clamp(1.-occ*2.3/float(AOS)*1.35,0.,1.); ao=mix(1.,ao,smoothstep(40.,16.,-P.z));
        }
        #endif
        vec3 W=(vInv*vec4(P,1.)).xyz; vec3 rd=W-cam; float D=length(rd); rd/=D; float Dl=min(D,70.);
        vec3 s=vec3(0.);
        for(int i=0;i<NL;i++){ vec3 q=cam-LP[i]; float b=dot(rd,q), c=dot(q,q); float g=1./sqrt(max(c-b*b,0.)+.035); float l=g*(atan((Dl+b)*g)-atan(b*g)); s+=LC[i]*l; }
        #if STEPS > 0
        { float L=min(D,26.), ds=L/float(STEPS), t=ds*ign;
          for(int i=0;i<STEPS;i++){ vec3 p=cam+rd*t; t+=ds;
            float o=smoothstep(4.95,5.35,p.z); float w=n3(p*vec3(.42,.95,.42)+vec3(time*.16,-time*.05,time*.07)); float w2=n3(p*vec3(1.1,1.9,1.1)+vec3(time*.3,0.,-time*.1));
            float low=exp(-max(p.y,0.)*1.25); float m=mix(.62+.45*w,.30+.55*w+2.3*low*smoothstep(.30,.80,w*.7+w2*.3),o);
            vec3 amb=mix(vec3(.0008,.0014,.0020)*power,vec3(.0036,.0078,.0104)*(.35+low*1.5)+flash*vec3(.012,.016,.022),o); s+=amb*m*ds;
            vec3 l=p-spP; float ld=length(l); float cone=smoothstep(spA.x,spA.y,dot(l/ld,spD));
            if(cone>0.&&hasSh>.5){ vec4 q=sMat*vec4(p,1.); q.xyz/=q.w; float z=unpackRGBAToDepth(texture2D(tShadow,q.xy)); float ph=.55+1.9*pow(max(dot(spD,-rd),0.),3.)+.35*pow(max(dot(spD,rd),0.),2.); s+=spC*cone*step(q.z-.0009,z)*ph*m*ds; }
          } }
        #endif
        gl_FragColor=vec4(s*haze,ao);
      }`,
    });
    this.m2 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { t: { value: null }, tDepth: { value: null }, d: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(.06, 420) } }, fragmentShader: `varying vec2 vUv; uniform sampler2D t,tDepth; uniform vec2 d,nf; float lz(vec2 u){ float z=texture2D(tDepth,u).x*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }
      void main(){ float z=lz(vUv); vec4 c=vec4(0.); float w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+d*float(i)*1.0; float g=exp(-float(i*i)*.16)*exp(-abs(lz(u)-z)*(3.5/(.25+z*.10))); c+=texture2D(t,u)*g; w+=g; } gl_FragColor=c/w; }` });
    this.m3 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { tC: { value: null }, tA: { value: null }, tDepth: { value: null }, nf: this.m2.uniforms.nf, focus: { value: 2 }, aoK: { value: 1 } }, fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tA,tDepth; uniform vec2 nf; uniform float focus,aoK; float lz(vec2 u){ float z=texture2D(tDepth,u).x*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }
      void main(){ vec4 c=texture2D(tC,vUv); float z=lz(vUv); vec2 e=1./vec2(textureSize(tA,0)); vec4 s=vec4(0.); float w=0.; for(int i=0;i<4;i++){ vec2 u=vUv+(vec2(i&1,i>>1)-.5)*e; float g=1./(.02*z+abs(lz(u)-z)); s+=texture2D(tA,u)*g; w+=g; } s/=w;
        float l=max(c.r,max(c.g,c.b)); float ao=mix(1.,s.a,aoK*(1.-smoothstep(.7,1.9,l))); vec3 k=mix(vec3(ao),pow(vec3(ao),vec3(1.12,1.02,.92)),.7); if(c.a<.5) k=vec3(1.);
        gl_FragColor=vec4(min(c.rgb*k+s.rgb,vec3(60.)),c.a<.5?focus:min(z,400.)); }` });
    this.q1 = new FullScreenQuad(this.m1); this.q2 = new FullScreenQuad(this.m2); this.q3 = new FullScreenQuad(this.m3);
  }
  setSize(w, h) { const W = Math.max(2, Math.round(w * this.k)), H = Math.max(2, Math.round(h * this.k)); this.a.setSize(W, H); this.b.setSize(W, H); }
  setQuality(q) { this.k = q === 2 ? .5 : q === 1 ? .4 : .3; this.m1.defines.STEPS = q === 2 ? 18 : q === 1 ? 10 : 0; this.m1.defines.AOS = q === 2 ? 11 : q === 1 ? 7 : 0; this.m1.needsUpdate = true; }
  sync(camera, spot, volume) {
    const u = this.m1.uniforms; u.pInv.value.copy(camera.projectionMatrixInverse); u.vInv.value.copy(camera.matrixWorld); u.cam.value.setFromMatrixPosition(camera.matrixWorld); u.pr.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
    this.m2.uniforms.nf.value.set(camera.near, camera.far);
    this.lights.forEach((l, i) => { u.LP.value[i].copy(l.p); u.LC.value[i].set(l.c.r, l.c.g, l.c.b).multiplyScalar(l.k); });
    if (spot) { const m = spot.shadow.map; u.hasSh.value = m && spot.intensity > .01 ? 1 : 0; u.tShadow.value = m ? m.texture : null; u.sMat.value.copy(spot.shadow.matrix); u.spP.value.copy(spot.position); u.spD.value.copy(spot.target.position).sub(spot.position).normalize(); u.spA.value.set(Math.cos(spot.angle), Math.cos(spot.angle * (1 - spot.penumbra))); u.spC.value.set(spot.color.r, spot.color.g, spot.color.b).multiplyScalar(volume); }
  }
  render(renderer, writeBuffer, readBuffer) {
    const dt = readBuffer.depthTexture; this.m1.uniforms.tDepth.value = this.m2.uniforms.tDepth.value = this.m3.uniforms.tDepth.value = dt; const go = (q, t) => { renderer.setRenderTarget(t); q.render(renderer); };
    go(this.q1, this.a); this.m2.uniforms.t.value = this.a.texture; this.m2.uniforms.d.value.set(1 / this.a.width, 0); go(this.q2, this.b); this.m2.uniforms.t.value = this.b.texture; this.m2.uniforms.d.value.set(0, 1 / this.a.height); go(this.q2, this.a);
    this.m3.uniforms.tC.value = readBuffer.texture; this.m3.uniforms.tA.value = this.a.texture; go(this.q3, this.renderToScreen ? null : writeBuffer);
  }
}

// 景深：读 alpha 里的线性深度
export class DofPass extends Pass {
  constructor() {
    super(); this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { t: { value: null }, focus: { value: 2 }, ap: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float focus,ap; uniform vec2 res; float coc(float z){ float c=abs(1./focus-1./max(z,.05)); return clamp((c-.035)*ap*res.y*.012,0.,res.y*.0125); }
      void main(){ vec4 c=texture2D(t,vUv); float z=c.a, cc=coc(z); vec3 col=c.rgb; float tot=1.; float mx=res.y*.0125; float r=.8; float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.28;
        for(int i=0;i<44;i++){ a+=2.39996; r+=mx*mx/(r*2.)*.0445; if(r>mx) break; vec4 s=texture2D(t,vUv+vec2(cos(a),sin(a))*r/res); float sc=coc(s.a); if(s.a>z) sc=clamp(sc,0.,cc*2.); float m=smoothstep(r-1.2,r+1.2,sc); col+=mix(col/tot,min(s.rgb,vec3(14.)),m); tot+=1.; }
        gl_FragColor=vec4(col/tot,z); }`,
    }); this.q = new FullScreenQuad(this.m);
  }
  setSize(w, h) { this.m.uniforms.res.value.set(w, h); }
  render(r, w, rd) { this.m.uniforms.t.value = rd.texture; r.setRenderTarget(this.renderToScreen ? null : w); this.q.render(r); }
}

// ———————————————— 从街上照进来的光：平时是对街霓虹，隔一阵有飞行车的探照灯扫过货架
export function createSweep(scene, atmos, city) {
  const s = new THREE.SpotLight(0xff4a9e, 0, 60, .5, .45, 1.1); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -.0012; s.shadow.normalBias = .03; s.shadow.camera.near = 1; s.shadow.autoUpdate = false; scene.add(s, s.target);
  const S = { spot: s, vol: 0, k: 0, on: false, t: 0, next: 9, u: 0, dir: 1, beam: 0, dark: 0 }; const cA = new THREE.Color(1, .16, .42), cB = new THREE.Color(.10, .72, 1), cC = new THREE.Color(1, .46, .14), cW = new THREE.Color(.74, .92, 1.0), tmp = new THREE.Color();
  // 固定的雾中光源
  const L = atmos.lights; let n = 0; const add = (x, y, z, c, k) => { const l = L[n++]; if (!l) return {}; l.p.set(x, y, z); l.c.set(c); l.k = l.k0 = k; return l; };
  [[-30.7, '#39e0ff'], [-22.7, '#ff5a2a'], [-14.4, '#ffb03a'], [-6.6, '#ff3f9c'], [1.1, '#b45cff'], [9.2, '#5affa0'], [17.2, '#ff3f6a'], [24.5, '#ffd23a']].forEach(([x, c]) => add(x, 3.2, 18.2, c, .030));
  [[-29, 8.5, '#ff5a2a'], [-13.5, 8.2, '#39e0ff'], [-6.4, 11, '#ff3f9c'], [1.4, 8.6, '#ffb03a'], [8.3, 10.2, '#ff3f6a'], [21.5, 9.4, '#ff4a2a']].forEach(([x, y, c]) => add(x, y, 17.7, c, .024));
  for (const x of [-14.6, -7.8, 7.9, 17]) add(x, 6.5, 8.6, '#ffc27a', .022);
  add(-11.2, 2.3, 6.6, '#ff6a2a', .040); const sign = add(-2.2, 3.55, 5.9, '#3a8aff', .015), sign2 = add(3.4, 3.55, 5.9, '#5aa0ff', .013), door = add(3.1, 2.1, 5.6, '#ffd6f0', .010), open = add(-6.05, 2.35, 5.0, '#ff4a78', .010);
  const fr = add(-2.6, 1.3, -3.9, '#7fd4ff', .010), fr2 = add(1.2, 1.3, -3.9, '#7fd4ff', .010), hot = add(5.4, 1.35, -2.2, '#ffa04a', .010); const tramA = add(0, -99, 11.5, '#ffd9a0', .085), big = add(12.5, 19, 17.8, '#ff7a3a', .10);
  S.update = (t, dt, power, rain) => {
    const base = S.on ? 0 : 1; S.t += dt; if (!S.on && t > S.next) { S.on = true; S.u = 0; S.dir *= -1; }
    if (S.on) { S.u += dt / 7.5; if (S.u >= 1) { S.on = false; S.next = t + 13 + Math.random() * 12; } }
    const wasBeam = S.mode; const wantBeam = S.on; if (wasBeam !== wantBeam) { S.k = damp(S.k, 0, 5, dt); if (S.k < .02) S.mode = wantBeam; } else S.k = damp(S.k, 1, wantBeam ? 3 : 1.2, dt);
    if (S.mode) { const u = sstep(0, 1, S.u); s.position.set(S.dir * lerp(-15, 15, u), 4.7 + Math.sin(t * 1.3) * .15, 16.2); s.target.position.set(S.dir * lerp(-9.5, 9.5, u * 1.04), .9 + Math.sin(t * .9) * .35, 0); s.angle = .25; s.penumbra = .35; s.color.copy(cW); const e = S.k * sstep(0, .10, S.u) * sstep(1, .90, S.u); s.intensity = 120 * e; S.vol = .062 * e; S.beam = e; }
    else { const w = (Math.sin(t * .19) + 1) * .5, w2 = (Math.sin(t * .083 + 1) + 1) * .5; s.position.set(-3.4 + Math.sin(t * .05) * 1.4, 3.7, 17.2); s.target.position.set(-2.2, .85, 0); s.angle = .50; s.penumbra = .5; s.color.copy(cA).lerp(cB, w).lerp(cC, w2 * w2 * .5); const e = S.k * lerp(2.3, 1, power); s.intensity = 36 * e; S.vol = .026 * e; S.beam = 0; }
    S.f = (S.f || 0) + 1; s.shadow.needsUpdate = S.f % 2 === 0;
    for (const l of [sign, sign2, door, open, fr, fr2, hot]) l.k = l.k0 * power;
    const T = city.tram; if (T && T.wait <= 0) { tramA.p.set(T.x + T.dir * (T.L / 2 + .3), 1.2, 11.5); tramA.k = .085; } else tramA.k = 0; const ph = Math.floor(t / 9) % 3; big.c.lerp(tmp.set(['#ff7a3a', '#2ab8ff', '#ff4fa8'][ph]), 1 - Math.exp(-dt * 2)); atmos.m1.uniforms.power.value = power; void base; void rain;
  };
  // 某个位置被光束照到多少（给卡通角色的轮廓光用）
  const q = V(), d = V(); S.at = (p) => { q.copy(p).setY(1.2).sub(s.position); const l = q.length(); q.divideScalar(l); d.copy(s.target.position).sub(s.position).normalize(); return sstep(Math.cos(s.angle), Math.cos(s.angle * .6), q.dot(d)) * clamp(s.intensity / 120); };
  return S;
}
