// 渲染核心：HDR 管线、地面平面反射、雨窗用的背景缓冲、泛光和电影调色
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { hdr } from './util.js';
import { AtmosPass, DofPass } from './atmos.js';

// 层约定：0 普通物体；1 雨窗玻璃（背景缓冲里不画）；2 雨丝等（反射里不画）
export const L_GLASS = 1, L_FX = 2;

// 按视线方向染色的雾：街东头是 2049 的脏橙色，西头是品红，头顶是冷青
export const FOG_GLSL = /* glsl */`
vec3 cityFog(vec3 d,float dk){
  d = normalize(d + vec3(0.,1e-4,0.));
  vec3 c = vec3(.030,.078,.104);
  c = mix(c, vec3(.330,.125,.040), smoothstep(.20,1.,d.x));
  c = mix(c, vec3(.130,.030,.115), smoothstep(.35,1.,-d.x));
  c = mix(c, c*.22 + vec3(.002,.005,.009), smoothstep(-.02,.62,d.y));
  if(dk>.001){ vec3 m=mix(vec3(.300,.250,.290),vec3(.060,.130,.250),smoothstep(-.02,.60,d.y)); m=mix(m,vec3(1.15,.46,.17),smoothstep(.15,1.,d.x)*smoothstep(.55,-.05,d.y)); c=mix(c,m,dk*.88); }
  return c;
}`;

THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
 varying float vFogDepth; varying vec3 vFogDir;
#endif`;
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
 vFogDepth = -mvPosition.z; vFogDir = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
 ${FOG_GLSL}
#endif`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
 #else
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
 #endif
 gl_FragColor.rgb = mix( gl_FragColor.rgb, cityFog(vFogDir,fogColor.r), fogFactor );
#endif`;

export const U = { // 全局共享 uniform
  time: { value: 0 }, rain: { value: 1 }, flash: { value: 0 }, dawn: { value: 0 },
  reflTex: { value: null }, reflMat: { value: new THREE.Matrix4() },
  backTex: { value: null }, backDepth: { value: null }, res: { value: new THREE.Vector2(1, 1) }, gFocus: { value: new THREE.Vector2(3, 0) }, // 雨窗里自带的景深：对焦距离、强度
};

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, time: U.time, res: U.res,
    drunk: { value: 0 }, fade: { value: 1 }, wetLens: { value: 0 }, bars: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: /* glsl */`
  uniform sampler2D tDiffuse; uniform float time,drunk,fade,bars; uniform vec2 res; varying vec2 vUv;
  float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 aces(vec3 x){ // Hill ACES 拟合
    const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
    const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.);
  }
  vec3 grab(vec2 uv){ // 色差
    vec2 c=uv-.5; float k=dot(c,c)*(.006+.05*drunk);
    return vec3(texture2D(tDiffuse,uv-c*k).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv+c*k).b);
  }
  uniform float wetLens;
  vec3 lens(vec2 uv){ // 镜头上的雨滴
    vec2 a=vec2(res.x/res.y,1.), o=vec2(0.); float m=0.;
    for(int k=0;k<3;k++){ float s=k==0?8.:k==1?15.:27.; vec2 p=uv*a*s+float(k)*7.3; vec2 id=floor(p), f=fract(p)-.5; float n=h12(id+.5+float(k)), n2=h12(id+9.1), life=fract(time*(.045+.05*n2)+n*7.);
      float on=step(k==2?.62:.80,n)*smoothstep(0.,.02,life)*smoothstep(1.,.45,life); vec2 c=(vec2(h12(id+3.),h12(id+5.))-.5)*.46; c.y-=smoothstep(.35,1.,life)*.22*n2; vec2 d=f-c; d.y*=.88; float r=.09+.15*n2; float L=length(d)/r;
      float w=on*smoothstep(1.,.35,L); o-=d/s/a*w*1.5; m=max(m,w*smoothstep(.15,.95,L)); }
    return vec3(o,m);
  }
  void main(){
    vec2 uv=vUv; float a=res.x/res.y; float lm=0.;
    if(wetLens>.01){ vec3 l=lens(vUv); uv+=l.xy*wetLens; lm=l.z*wetLens; }
    if(drunk>.001){ // 醉酒：画面像在水里晃
      float t=time*.9; vec2 c=uv-.5;
      uv+=drunk*vec2(sin(t+uv.y*4.)*.010, cos(t*.8+uv.x*5.)*.008);
      uv=.5+(uv-.5)*(1.-drunk*.035*(1.+.6*sin(t*.7)));
    }
    vec3 col=grab(uv);
    if(drunk>.05){
      float t=time*.6; vec2 o=vec2(cos(t),sin(t*1.3))*.022*drunk;
      col=mix(col,(grab(uv+o)+grab(uv-o))*.5,.55*smoothstep(.05,.8,drunk));
    }
    // 变形宽银幕镜头的横向拉丝
    vec3 st=vec3(0.);
    for(int i=-6;i<=6;i++){ float f=float(i); vec3 s=texture2D(tDiffuse,uv+vec2(f*.019,0.)).rgb; st+=max(s-2.2,0.)*exp(-f*f*.07); }
    col+=min(st,vec3(6.))*vec3(.010,.022,.040); col*=1.-lm*.10;
    col*=1.18;
    col=aces(col);
    float l=dot(col,vec3(.2126,.7152,.0722));
    // 青橙分离
    col=mix(col,col*vec3(.80,1.03,1.14)+vec3(.0,.006,.012),smoothstep(.55,.0,l)*.75);
    col=mix(col,col*vec3(1.07,1.0,.90),smoothstep(.45,1.,l)*.55);
    col=mix(vec3(l),col,1.24+.26*drunk);
    col=pow(max(col-.0016,0.),vec3(.4545));
    col=mix(col,col*col*(3.-2.*col),.46);
    vec2 q=(vUv-.5)*vec2(mix(1.,a,.35),1.);
    col*=1.-smoothstep(.32,1.05,length(q)*1.25)*(.62+.25*drunk);
    float n=h12(gl_FragCoord.xy+fract(time)*431.)-.5;
    col+=n*.045*(1.-l*.6);
    float b=bars*max(0.,(1.-a/max(a,min(2.39,a*1.26)))*.5);
    col*=step(b,vUv.y)*step(vUv.y,1.-b);
    gl_FragColor=vec4(col*fade,1.);
  }`,
};

export function createCore(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.026); // color.r 借来传「天亮了多少」
  const camera = new THREE.PerspectiveCamera(50, 1, 0.06, 420);
  camera.layers.enable(L_GLASS); camera.layers.enable(L_FX);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.72, 0.95);
  const final = new ShaderPass(FinalShader);
  final.uniforms.time = U.time; final.uniforms.res = U.res; // ShaderPass 会克隆 uniform，这里接回共享的
  const atmos = new AtmosPass(U), dof = new DofPass(); dof.enabled = false;
  composer.addPass(renderPass); composer.addPass(atmos); composer.addPass(dof); composer.addPass(bloom); composer.addPass(final);

  const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const reflRT = mk(), backRT = mk(); backRT.samples = 4; backRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); U.backDepth.value = backRT.depthTexture;
  U.reflTex.value = reflRT.texture; U.backTex.value = backRT.texture;

  const core = {
    renderer, scene, camera, composer, bloom, final, atmos, dof, U, spot: null, volume: 0, focus: 2, aperture: 0,
    grounds: [], glass: [], noReflect: [],
    scale: 1, quality: 2, backNeeded: true, frame: 0,
  };

  const vcam = new THREE.PerspectiveCamera();
  vcam.layers.set(0);
  const up = new THREE.Vector3(0, 1, 0), rot = new THREE.Matrix4(), look = new THREE.Vector3(), camPos = new THREE.Vector3();
  let small = null; const fr = new THREE.Frustum(), fm = new THREE.Matrix4(), pl = new THREE.Plane(), cp = new THREE.Vector4(), q = new THREE.Vector4();

  function renderReflection() {
    camera.updateMatrixWorld();
    camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y < 0.01) return;
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(camPos);
    vcam.position.set(camPos.x, -camPos.y, camPos.z);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(up);
    vcam.lookAt(look.x, -look.y, look.z);
    vcam.near = camera.near; vcam.far = camera.far;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    U.reflMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
      .multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    pl.set(up, 0).applyMatrix4(vcam.matrixWorldInverse);
    cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const e = vcam.projectionMatrix.elements;
    q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - 0.003; e[14] = cp.w;
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert();

    if (!small) { small = []; scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length) return; const g = o.geometry; g.boundingSphere || g.computeBoundingSphere(); if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < .11) small.push(o); }); }
    const out = camPos.z > 6; // 从街上看，路面倒影里分不出货架上的单件商品
    const hide = [...core.grounds, ...core.noReflect, ...small, ...(out ? core.stock || [] : [])].filter(m => m.visible);
    hide.forEach(m => m.visible = false);
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, vcam);
    hide.forEach(m => m.visible = true);
  }

  function renderBack() {
    camera.layers.disable(L_GLASS);
    renderer.setRenderTarget(backRT); renderer.clear(); renderer.render(scene, camera);
    camera.layers.enable(L_GLASS);
  }

  core.resize = () => {
    const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight);
    const cap = core.quality === 2 ? 1.5 : core.quality === 1 ? 1.15 : 0.8;
    const pr = Math.min(window.devicePixelRatio || 1, cap) * core.scale;
    if (core.q0 !== core.quality) { core.q0 = core.quality; atmos.setQuality(core.quality); }
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    composer.setPixelRatio(pr); composer.setSize(w, h);
    const W = Math.round(w * pr), H = Math.round(h * pr);
    U.res.value.set(W, H);
    const k = core.quality === 2 ? 0.55 : 0.4;
    reflRT.setSize(Math.round(W * k), Math.round(H * k));
    const kb = core.quality === 2 ? 0.86 : core.quality === 1 ? .6 : .45; backRT.setSize(Math.round(W * kb), Math.round(H * kb));
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };

  core.render = () => {
    core.frame++;
    renderer.info.reset();
    renderer.shadowMap.needsUpdate = core.frame % (core.quality === 2 ? 2 : 3) === 0;
    scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; // 一帧要画三遍场景，矩阵只算一次
    U.gFocus.value.set(core.focus, core.aperture);
    renderReflection();
    fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (core.backNeeded && core.glass.some(g => { g.updateWorldMatrix(true, false); return fr.intersectsObject(g); })) renderBack();
    atmos.sync(camera, core.spot, core.volume); atmos.m3.uniforms.focus.value = core.focus; dof.enabled = core.quality > 0 && core.aperture > .03; dof.m.uniforms.focus.value = core.focus; dof.m.uniforms.ap.value = core.aperture;
    renderer.setRenderTarget(null);
    composer.render();
  };

  // 自适应：持续低于 45 帧就降内部分辨率，富余再升回来
  let acc = 0, n = 0, good = 0;
  core.adapt = (dt) => {
    if (document.hidden || !document.hasFocus() || dt > 0.25) { acc = n = 0; return; } // 窗口在后台会被浏览器降频，不能算卡
    acc += dt; n++;
    if (acc < 1.6) return;
    const fps = n / acc; core.fps = fps; acc = n = 0;
    if (fps < 44 && core.scale > 0.55) { core.scale = Math.max(0.55, core.scale * 0.87); good = 0; core.resize(); }
    else if (fps > 56 && core.scale < 1) { if (++good > 3) { core.scale = Math.min(1, core.scale / 0.9); good = 0; core.resize(); } }
    else good = 0;
  };
  return core;
}

// ———————————————— 环境贴图：店里 / 街上各一张
export function makeEnv(renderer, kind) {
  const s = new THREE.Scene();
  const add = (c, k, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: hdr(c, k) }));
    m.position.set(x, y, z); s.add(m);
  };
  const room = (c, k) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: hdr(c, k), side: THREE.BackSide }));
    s.add(m);
  };
  if (kind === 'store') {
    room(0x2b3c4c, 0.55);
    for (let i = -2; i <= 2; i++) add(0xd8f0ff, 9, i * 3.4, 4.6, 0, 0.5, 0.1, 15);
    add(0x2b7bff, 5, 0, 2.6, -9.5, 18, 0.5, 0.2);
    add(0xff4fa0, 4, 0, 2.0, -9.5, 18, 0.2, 0.2);
    add(0x9fe8ff, 3, -9.5, 0, 0, 0.2, 4, 12);
    add(0xffa050, 2.5, 9.5, 0, 0, 0.2, 2, 6);
    add(0x44566a, 1, 0, -4.8, 0, 19, 0.1, 19);
  } else {
    room(0x0a1a24, 0.5);
    add(0x3aa0ff, 7, -4, 2, -9.5, 7, 1.2, 0.2);
    add(0xff3d8b, 7, 5, 3, 9.5, 1, 6, 0.2);
    add(0x22e0ff, 6, -7, 2, 9.5, 5, 0.6, 0.2);
    add(0xff7a2a, 5, 9.5, 0, 0, 0.2, 3, 8);
    add(0xb040ff, 4, -9.5, 2, 2, 0.2, 4, 2);
    add(0x163040, 1, 0, 4.9, 0, 19, 0.1, 19);
  }
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.025).texture;
  p.dispose();
  return t;
}

// ———————————————— 会反射的湿地面
const GROUND_GLSL = /* glsl */`
uniform sampler2D reflTex; uniform float uTime,uRain,uFlash; varying vec4 vRefl; varying vec3 vWP;
float gh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 gh2(vec2 p){ return vec2(gh(p),gh(p+17.7)); }
float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
float gfbm(vec2 p){ return gn(p)*.5+gn(p*2.1+3.)*.27+gn(p*4.3+7.)*.15+gn(p*9.1)*.08; }
vec2 ripples(vec2 p,float t){
  vec2 b=floor(p), c=vec2(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 id=b+vec2(i,j); float T=t+gh(id)*7.; float k=floor(T); vec2 h=gh2(id+k*3.1); float f=T-k;
    vec2 v=id+h-p; float L=length(v)+1e-4; float d=L-1.1*f;
    float w=sin(30.*d)*smoothstep(-.45,-.15,d)*smoothstep(0.,-.12,d);
    c+=v/L*w*(1.-f)*(1.-f);
  }
  return c;
}`;
export function wetGround(mat, indoor) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.reflTex = U.reflTex; s.uniforms.uTM = U.reflMat; s.uniforms.uTime = U.time; s.uniforms.uRain = U.rain; s.uniforms.uFlash = U.flash;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTM; varying vec4 vRefl; varying vec3 vWP;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 wp=modelMatrix*vec4(transformed,1.); vWP=wp.xyz; vRefl=uTM*wp; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GROUND_GLSL)
      .replace('#include <opaque_fragment>', /* glsl */`
      {
        vec3 vd=normalize(cameraPosition-vWP); float nv=max(vd.y,0.);
        float fr=pow(1.-nv,4.);
        vec2 ruv=vRefl.xy/vRefl.w;
        ${indoor ? /* glsl */`
        float sm=gfbm(vWP.xz*1.7); vec2 n=(vec2(gn(vWP.xz*9.),gn(vWP.xz*9.+40.))-.5)*.006;
        float door=smoothstep(2.4,0.,length((vWP.xz-vec2(3.1,5.))*vec2(1.,.8))); // 门口被踩湿的一片
        float lod=mix(2.0,.5,max(door,smoothstep(.45,.7,sm)*.7));
        vec3 R=vec3(0.); for(int i=-2;i<=2;i++){ R+=textureLod(reflTex,ruv+n+vec2(0.,float(i)*.010*lod*.5),lod).rgb; } R*=.2;
        float k=.17+.70*fr+.16*door;
        outgoingLight=outgoingLight*(1.-.35*k)+R*k;
        ` : /* glsl */`
        float side=smoothstep(7.42,7.5,vWP.z)*(1.-smoothstep(15.5,15.58,vWP.z)); // 马路 1，人行道 0
        float f=gfbm(vWP.xz*vec2(.42,.6)+4.); float pud=smoothstep(.47,.57,f+side*.03);
        float open=smoothstep(5.9,6.5,vWP.z); // 雨棚下没有涟漪
        vec2 rp=(ripples(vWP.xz*3.2,uTime*1.5)+ripples(vWP.xz*5.1+9.,uTime*1.9)*.7)*open*uRain;
        vec2 g=vec2(gn(vWP.xz*26.),gn(vWP.xz*26.+90.))-.5;
        vec2 n=mix(g*.050,rp*.020+g*.004,pud);
        float lod=mix(3.1,.25,pud);
        vec3 R=vec3(0.); float ws=0.;
        for(int i=-4;i<=4;i++){ float t=float(i); float w=exp(-t*t*.09); R+=textureLod(reflTex,ruv+n+vec2(0.,t*mix(.026,.002,pud)),lod).rgb*w; ws+=w; } R/=ws;
        float k=mix(.42,.80,pud)+.45*fr;
        outgoingLight=outgoingLight*mix(.55,.22,pud)+min(R,vec3(7.))*k*1.12;
        outgoingLight+=length(rp)*pud*.028*vec3(.5,.8,1.);
        outgoingLight+=uFlash*.10*vec3(.6,.75,1.);
        `}
      }
      #include <opaque_fragment>`);
  };
  return mat;
}

// ———————————————— 雨窗：起雾的玻璃，水珠滑落处折射出清晰的霓虹
export function rainGlass({ fog = 0.55, inside = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending,
    uniforms: { backTex: U.backTex, backDepth: U.backDepth, gFocus: U.gFocus, res: U.res, time: U.time, flash: U.flash, fogK: { value: fog }, heart: { value: 0 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
    uniform sampler2D backTex,backDepth; uniform vec2 res,gFocus; uniform float time,fogK,flash; varying vec3 vW;
    float lz(vec2 u){ float z=texture2D(backDepth,u).x*2.-1.; return 50.4/(420.06-z*419.94); }
    float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
    // x: 高度场  y: 水痕（擦掉雾气）
    vec2 slide(vec2 uv,float t,float s){
      vec2 g=vec2(11.,2.1)*s; float col=floor(uv.x*g.x); float r=h1(vec2(col,s*7.));
      float y=uv.y*g.y+t*(.16+.34*r)+r*31.; float row=floor(y); float n=h1(vec2(col,row)); if(n<.42) return vec2(0.);
      float fy=fract(y); float T=fract(t*.13+n*9.);
      float py=.18+.5*smoothstep(0.,.75,T)*(1.-smoothstep(.92,1.,T)); py=1.-py-.1;
      float wob=sin(uv.y*37.+n*20.)*.09+sin(uv.y*91.)*.03;
      float x=fract(uv.x*g.x)-.5-(n-.7)*.7-wob*smoothstep(.0,.3,abs(fy-py)+.2);
      vec2 d=vec2(x,(fy-py)*g.x/g.y); float dr=smoothstep(.20,.02,length(d*vec2(1.,.72)));
      float tr=smoothstep(.13,.02,abs(x))*smoothstep(py,py+.03,fy)*smoothstep(1.,py,fy);
      float bead=smoothstep(.10,.0,length(vec2(x,(fract(fy*9.)-.5)*.55)))*tr*.7;
      return vec2(dr+bead,tr);
    }
    float beads(vec2 uv,float t,float s){
      uv*=s; vec2 id=floor(uv); vec2 f=fract(uv)-.5; float n=h1(id); vec2 o=vec2(h1(id+3.),h1(id+8.))-.5;
      float life=fract(t*.05+n); float a=smoothstep(0.,.05,life)*smoothstep(1.,.6,life);
      return smoothstep(.30*h1(id+5.),0.,length(f-o*.6))*a*step(.35,n);
    }
    vec2 H(vec2 uv,float t){ vec2 a=slide(uv,t,1.),b=slide(uv+3.7,t,1.75); return vec2(a.x+b.x*.7+beads(uv,t,26.)*.55+beads(uv+.3,t,44.)*.35, max(a.y,b.y)); }
    void main(){
      vec2 uv=vW.xy+vec2(vW.z,0.); float t=time*.9; vec2 e=vec2(.0035,0.);
      vec2 h=H(uv,t); vec2 n=vec2(H(uv+e,t).x-h.x,H(uv+e.yx,t).x-h.x);
      float dist=length(cameraPosition-vW); n*=clamp(2.6/dist,.25,1.);
      float edge=smoothstep(1.5,.75,vW.y)*.7+smoothstep(2.1,2.9,vW.y)*.5+vn(uv*2.3+vec2(0.,time*.02))*.5;
      float fogA=fogK*edge*(1.-clamp(h.y*1.3+h.x*2.,0.,1.));
      vec2 s=gl_FragCoord.xy/res; s-=n*.16;
      float cc=gFocus.y>.03?clamp((abs(1./gFocus.x-1./lz(s))-.035)*gFocus.y*res.y*.012,0.,res.y*.0125)*(1.-clamp(h.x*3.,0.,.85)):0.;
      vec3 c; if(cc<1.2) c=textureLod(backTex,s,fogA*4.6).rgb; else { c=vec3(0.); float a0=h1(gl_FragCoord.xy)*6.28; float ld=max(fogA*4.6,log2(cc)-1.2); for(int i=0;i<14;i++){ float a=a0+float(i)*2.39996; c+=min(textureLod(backTex,s+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/14.)*cc/res,ld).rgb,vec3(14.)); } c/=14.; }
      c=mix(c,c*.9+vec3(.012,.026,.034),fogA);
      c+=max(n.x+n.y,0.)*.35*vec3(.7,.9,1.)*(.35+dot(c,vec3(.33)));
      vec3 vd=normalize(cameraPosition-vW); float fr=pow(1.-abs(vd.z),4.);
      c+=fr*vec3(.03,.07,.11)+flash*.03;
      { vec2 q=vW.xy+n*1.4+(cameraPosition.xy-vW.xy)*.45; vec3 nr=vec3(0.); // 对街霓虹映在玻璃上
        for(int i=0;i<7;i++){ float f=float(i); vec2 o=vec2(-9.+f*3.1+sin(f*7.)*1.1,2.35+sin(f*3.7)*.45); vec2 d=abs(q-o)-vec2(.10+.10*fract(f*.37),.30+.35*fract(f*.61)); float s=exp(-max(max(d.x,d.y),0.)*8.)*.75+exp(-length(max(d,0.))*2.4)*.30; vec3 k=i==1||i==4?vec3(1.,.14,.42):i==2||i==6?vec3(1.,.45,.12):vec3(.08,.65,1.); nr+=k*s; }
        c+=nr*(.15+fr*.45)*step(5.,cameraPosition.z); }
      gl_FragColor=vec4(c,0.); // alpha 0 = 告诉后处理“这里是玻璃”
    }`,
  });
}
