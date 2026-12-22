// 卡通角色：程序化建模 + 蒙皮 + 三渲二描边 + 程序动画（步态、双骨 IK、辫子布料）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, noiseFill, V, clamp, lerp, sstep, damp, rng, FT, FB, FD, hdr } from './util.js';
import { FOG_GLSL, U } from './core.js';

// ———————————————— 三渲二材质
export function makeRig() { // 每个角色一套可变的风格化灯光
  return {
    keyDir: { value: V(.35, .85, .45).normalize() }, keyCol: { value: new THREE.Color(.70, .72, .76) }, amb: { value: new THREE.Color(.10, .12, .17) },
    rimDirA: { value: V(-1, .25, -.3).normalize() }, rimColA: { value: hdr(0x38c8ff, 1.2) }, rimDirB: { value: V(1, .15, -.2).normalize() }, rimColB: { value: hdr(0xff4f9e, 1.2) },
    fogD: { value: .021 }, dawn: U.dawn,
  };
}
const VS = `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN,vW; varying vec2 vUv; varying vec3 vCol; uniform float outline;
#ifdef VCOL
attribute vec3 color;
#endif
void main(){
  vUv=uv; vec3 transformed=position; vec3 objectNormal=normal; vCol=vec3(1.);
  #ifdef VCOL
  vCol=color;
  #endif
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #endif
  #ifdef USE_INSTANCING
  transformed=(instanceMatrix*vec4(transformed,1.)).xyz; objectNormal=mat3(instanceMatrix)*objectNormal;
  #endif
  vec4 w=modelMatrix*vec4(transformed,1.); vec3 n=normalize(mat3(modelMatrix)*objectNormal);
  #ifdef OUTLINE
  float d=length(cameraPosition-w.xyz); w.xyz+=n*outline*clamp(.35+d*.38,.45,2.6);
  #endif
  vN=n; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
uniform vec3 color,shade; uniform float spec,hair,flatK,emi,blush,fogD; uniform vec3 keyDir,keyCol,amb,rimDirA,rimColA,rimDirB,rimColB;
#ifdef TMAP
uniform sampler2D map;
#endif
varying vec3 vN,vW; varying vec2 vUv; varying vec3 vCol;
uniform float dawn;
${FOG_GLSL}
void main(){
  vec3 a=color*vCol;
  #ifdef TMAP
  a*=texture2D(map,vUv).rgb;
  #endif
  #ifdef OUTLINE
  vec3 c=a*(amb+keyCol*.25);
  #else
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW);
  #ifdef FACE
  vec2 bp=(vUv-.5)*vec2(.26,.30); float bl=exp(-dot((abs(bp.x)-.054)*vec2(1.),(abs(bp.x)-.054)*vec2(1.))*1500.-(bp.y+.042)*(bp.y+.042)*3200.)+.55*exp(-bp.x*bp.x*3800.-(bp.y+.040)*(bp.y+.040)*6000.);
  a=mix(a,a*vec3(1.,.50,.50),clamp(bl*blush,0.,.85));
  #endif
  float nl=mix(dot(N,keyDir),.5,flatK);
  float s1=smoothstep(-.02,.05,nl-.04), s2=smoothstep(-.03,.03,nl+.45);
  vec3 c=a*keyCol*mix(shade*.70,mix(shade,vec3(1.),s1),s2)+a*amb;
  float nv=max(dot(N,V),0.); float f=1.-nv;
  float dA=dot(N,rimDirA), dB=dot(N,rimDirB);
  c+=a*(smoothstep(.1,.8,dA)*rimColA+smoothstep(.1,.8,dB)*rimColB)*.30*(1.-flatK*.6);
  float rim=smoothstep(.60,.70,f)*(1.-flatK*.55); c+=rim*(max(dA+.15,0.)*rimColA+max(dB+.15,0.)*rimColB)*(.32+a*.9);
  if(hair>.0){ float ang=atan(N.x,N.z); float b=N.y+.040*sin(ang*13.)+.018*sin(ang*31.); float r=smoothstep(.43,.53,b)*smoothstep(.66,.57,b)*.62; c+=r*hair*(keyCol*vec3(.26,.30,.46)+rimColA*.12)*smoothstep(-.1,.4,dot(N,V)); }
  if(spec>0.){ float h=max(dot(N,normalize(keyDir+V)),0.); c+=smoothstep(.93,.96,h)*spec*keyCol; }
  c+=a*emi;
  #endif
  vec3 dv=vW-cameraPosition; float dd=dot(dv,dv)*fogD*fogD; c=mix(c,cityFog(dv,dawn),1.-exp(-dd));
  gl_FragColor=vec4(c,1.);
}`;
function toon(rig, o = {}) {
  const defines = {}; if (o.map) defines.TMAP = 1; if (o.vcol) defines.VCOL = 1; if (o.face) defines.FACE = 1;
  const m = new THREE.ShaderMaterial({
    defines, vertexShader: VS, fragmentShader: FS, side: o.side ?? THREE.FrontSide,
    uniforms: { ...rig, color: { value: new THREE.Color(o.color ?? 0xffffff) }, shade: { value: new THREE.Color(o.shade ?? 0x7f86ac) }, spec: { value: o.spec || 0 }, hair: { value: o.hair || 0 }, flatK: { value: o.flat || 0 }, emi: { value: o.emi || 0 }, blush: { value: 0 }, map: { value: o.map || null }, outline: { value: 0 } },
  });
  m.userData.ol = new THREE.ShaderMaterial({ defines: { OUTLINE: 1 }, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, uniforms: { ...m.uniforms, color: { value: new THREE.Color(o.line ?? 0x0c0b12) }, map: { value: null }, outline: { value: o.w ?? .0026 } } });
  return m;
}

// ———————————————— 几何工具
function loft(rings, { capT = false, capB = false, uvY } = {}) { // 每环点数一致，首尾闭合
  const n = rings[0].length, pos = [], uv = [], idx = [], m = rings.length;
  rings.forEach((r, i) => { for (let j = 0; j <= n; j++) { const p = r[j % n]; pos.push(p[0], p[1], p[2]); uv.push(p[3] === undefined ? j / n : j === n && p[3] < .01 ? 1 : p[3], uvY ? uvY(i, p) : i / (m - 1)); } });
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const [on, i, f] of [[capB, 0, 1], [capT, m - 1, 0]]) if (on) { const c = pos.length / 3; const r = rings[i]; const q = [0, 0, 0]; r.forEach(p => { q[0] += p[0] / n; q[1] += p[1] / n; q[2] += p[2] / n; }); pos.push(...q); uv.push(.5, i ? 1 : 0); for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; f ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, v = V(); for (let i = 0; i < m; i++) { const a = i * (n + 1), b = a + n; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
// 椭圆环：角度从 +z 起往 +x 转
const ell = (cx, y, cz, rx, rz, n = 20, f) => Array.from({ length: n }, (_, j) => { const a = j / n * 6.28319, k = f ? f(a) : 1; return [cx + Math.sin(a) * rx * k, y, cz + Math.cos(a) * rz * k]; });
const tubeV = (list, seg = 18) => loft(list.map(([y, rx, rz, dx = 0, dz = 0]) => ell(dx, y, dz, rx, rz ?? rx, seg)));
function ribbon(pts, w, { th = .4, seg = 12, rs = 8, center = V(0, .12, 0), prof } = {}) { // 发束
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))); const rings = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = c.getPoint(t), T = c.getTangent(t); const out = p.clone().sub(center); out.addScaledVector(T, -out.dot(T)).normalize(); const sd = V().crossVectors(T, out).normalize();
    const k = (prof ? prof(t) : Math.pow(Math.sin(Math.PI * Math.min(1, .28 + t * .74)), .8)) * w; const r = [];
    for (let j = 0; j < rs; j++) { const a = -j / rs * 6.28319; const x = Math.cos(a) * k, y = Math.sin(a) * k * th; r.push([p.x + sd.x * x + out.x * y, p.y + sd.y * x + out.y * y, p.z + sd.z * x + out.z * y]); }
    rings.push(r);
  }
  return loft(rings, { capB: true, capT: true });
}
const ellipsoid = (x, y, z, a, b, c, s = 14) => new THREE.SphereGeometry(1, s, Math.round(s * .7)).scale(a, b, c).translate(x, y, z);
const boxG = (x, y, z, w, h, d, r = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (r) g.rotateY(r); return g.translate(x, y, z); };

// ———————————————— 骨架（绑定姿势：站直、双臂下垂）
const BONES = { hips: [null, 0, .88, 0], spine: ['hips', 0, .12, 0], chest: ['spine', 0, .13, 0], neck: ['chest', 0, .185, 0], head: ['neck', 0, .055, .006], shL: ['chest', .128, .118, 0], elL: ['shL', 0, -.215, 0], haL: ['elL', 0, -.205, 0], shR: ['chest', -.128, .118, 0], elR: ['shR', 0, -.215, 0], haR: ['elR', 0, -.205, 0], hiL: ['hips', .070, -.03, 0], knL: ['hiL', 0, -.39, 0], anL: ['knL', 0, -.37, 0], hiR: ['hips', -.070, -.03, 0], knR: ['hiR', 0, -.39, 0], anR: ['knR', 0, -.37, 0] };
const BN = Object.keys(BONES); const BI = Object.fromEntries(BN.map((n, i) => [n, i]));
const L1 = .39, L2 = .37, FOOT = .09, A1 = .215, A2 = .205, HIPO = .03;
const W = {}; for (const n of BN) { const [p, x, y, z] = BONES[n]; W[n] = p ? V(x, y, z).add(W[p]) : V(x, y, z); }

class Parts { // 收集同材质零件，最后合并成蒙皮网格
  constructor() { this.m = new Map(); }
  add(mat, g, bone, color) { // bone: 名字，或 (x,y,z)=>[a,b,wb]
    g = g.index ? g : mergeGeometries([g]); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); const c = new THREE.Color(color ?? 0xffffff), cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = typeof bone === 'string' ? [bone, bone, 0] : bone(p.getX(i), p.getY(i), p.getZ(i)); si[i * 4] = BI[r[0]]; si[i * 4 + 1] = BI[r[1]]; sw[i * 4] = 1 - r[2]; sw[i * 4 + 1] = r[2]; cc[i * 3] = c.r; cc[i * 3 + 1] = c.g; cc[i * 3 + 2] = c.b; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'color'].includes(k)) g.deleteAttribute(k);
    if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this;
  }
  build(root, skel, noOl = []) {
    for (const [mat, list] of this.m) {
      const g = mergeGeometries(list); const s = new THREE.SkinnedMesh(g, mat); s.bind(skel, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = true; root.add(s);
      if (!noOl.includes(mat)) { const o = new THREE.SkinnedMesh(g, mat.userData.ol); o.bind(skel, new THREE.Matrix4()); o.frustumCulled = false; root.add(o); }
    }
  }
}
const seam = (a, b, y0, h) => (x, y) => [a, b, sstep(y0 + h, y0 - h, y)]; // y 越低越靠向 b

// ———————————————— 她的脸（贴图，毫米坐标，原点在头心）
function faceTex(o) {
  return tex(1024, 1024, (g, S) => {
    g.fillStyle = '#f9e3da'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.scale(S / 260, S / 300); g.lineCap = g.lineJoin = 'round';
    const rad = (x, y, r, c0, c1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const s of [-1, 1]) rad(s * 56, 42, 30, 'rgba(255,140,130,.26)', 'rgba(255,140,130,0)');
    rad(0, 104, 34, 'rgba(210,130,120,.18)', 'rgba(210,130,120,0)');
    const lid = o.lid ?? .74, ex = 42, ey = 15;
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * ex, ey); g.scale(s * 1.13, 1.13);
      // 眼影
      g.save(); g.translate(3, -9); g.scale(1, .62); rad(0, 0, 33, 'rgba(176,96,92,.42)', 'rgba(176,96,92,0)'); g.restore();
      // 卧蚕
      g.strokeStyle = 'rgba(226,150,140,.34)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-14, 19.5); g.quadraticCurveTo(3, 26, 19, 16.5); g.stroke();
      g.fillStyle = 'rgba(255,246,240,.55)'; g.beginPath(); g.ellipse(2, 17.4, 14, 2.6, -.06, 0, 7); g.fill();
      if (o.happy) { g.strokeStyle = '#17121a'; g.lineWidth = 4.6; g.beginPath(); g.moveTo(-20, 7); g.quadraticCurveTo(1, -15, 23, 3); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(22, 2); g.lineTo(28, -4); g.stroke(); }
      else if (lid < .12) { g.strokeStyle = '#17121a'; g.lineWidth = 4.8; g.beginPath(); g.moveTo(-20, 5); g.quadraticCurveTo(2, 15, 23, 3); g.stroke(); g.lineWidth = 2; for (const [a, b, c, d] of [[8, 11, 10, 17], [15, 8.4, 19, 13.4], [21, 5, 27, 7.6]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } }
      else {
        const top = lerp(8, -21, lid), tq = lerp(9, -14, lid);
        const eye = () => { g.beginPath(); g.moveTo(-21, 8); g.bezierCurveTo(-15, tq + 1, -6, top, 5, top); g.bezierCurveTo(15, top + 1, 21, tq + 4, 24, -1); g.bezierCurveTo(21, 9, 12, 16, 1, 16); g.bezierCurveTo(-9, 16, -16, 12, -21, 8); };
        g.save(); eye(); g.clip(); g.fillStyle = '#fdf8f6'; g.fillRect(-30, -30, 60, 60);
        const ix = 1.5 - (o.look || 0) * s, iy = -1.5; const q = g.createLinearGradient(0, iy - 16, 0, iy + 16); q.addColorStop(0, '#24222c'); q.addColorStop(.40, '#454b5a'); q.addColorStop(.72, '#7f868e'); q.addColorStop(1, '#c2b9a6');
        g.fillStyle = q; g.beginPath(); g.ellipse(ix, iy, 14.4, 16.6, 0, 0, 7); g.fill(); g.strokeStyle = '#211e28'; g.lineWidth = 2.5; g.stroke();
        g.strokeStyle = 'rgba(235,230,214,.55)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { const a = .35 + i * .31; g.beginPath(); g.moveTo(ix + Math.cos(a) * 7.5, iy + Math.sin(a) * 9); g.lineTo(ix + Math.cos(a) * 11.4, iy + Math.sin(a) * 13.8); g.stroke(); }
        g.fillStyle = '#0f0d14'; g.beginPath(); g.ellipse(ix, iy - .5, 5.6, 7.4, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(40,22,40,.38)'; g.fillRect(-30, top - 4, 60, 8.5);
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ix - 5.2 * s, iy - 6.4, 4.2, 4.8, 0, 0, 7); g.fill(); g.globalAlpha = .9; g.beginPath(); g.arc(ix + 5.4 * s, iy + 7.2, 2.1, 0, 7); g.fill(); g.globalAlpha = .7; g.fillStyle = '#6fe0ff'; g.beginPath(); g.arc(ix + 7 * s, iy - 1.5, 1.4, 0, 7); g.fill(); g.restore();
        // 上睫毛 + 眼尾
        g.fillStyle = '#17121a'; g.beginPath(); g.moveTo(-22.5, 9); g.bezierCurveTo(-16, tq - 1, -7, top - 2.6, 5, top - 3.2); g.bezierCurveTo(16, top - 2.8, 23, tq, 31, -9); g.bezierCurveTo(28, -2, 26, 1, 24, 1.5); g.bezierCurveTo(21, tq + 7, 15, top + 3.4, 5, top + 2); g.bezierCurveTo(-6, top + 2, -15, tq + 3, -21, 8.5); g.fill();
        g.strokeStyle = '#17121a'; g.lineWidth = 1.7; for (const [a, b, c, d] of [[14, top + .5, 19, top - 5.4], [20, tq + 1, 26.5, tq - 4]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
        g.strokeStyle = 'rgba(96,58,60,.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(24, 0); g.bezierCurveTo(21, 9.5, 12, 16.5, 3, 16.6); g.stroke(); for (const [a, b, c, d] of [[14, 13.6, 16, 17.4], [19, 9.4, 22.6, 12.6]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
        g.strokeStyle = 'rgba(150,92,86,.85)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-15, tq - 6); g.bezierCurveTo(-6, top - 8.6, 12, top - 9, 23, tq - 4.4); g.stroke();
      }
      // 眉
      const bt = o.brow || 0; g.strokeStyle = 'rgba(74,58,60,.86)'; g.lineWidth = 4.4; g.beginPath(); g.moveTo(-17, -36 + bt * 6 - (o.up || 0)); g.quadraticCurveTo(4, -42.5 - (o.up || 0), 23, -36 - bt * 3 - (o.up || 0)); g.stroke(); g.lineWidth = 2.6; g.beginPath(); g.moveTo(18, -38 - bt * 2 - (o.up || 0)); g.lineTo(27.5, -33.5 - bt * 3 - (o.up || 0)); g.stroke();
      g.restore();
    }
    // 鼻
    g.fillStyle = 'rgba(205,128,116,.60)'; g.beginPath(); g.ellipse(-3.6, 49.5, 2.1, 1.3, .3, 0, 7); g.ellipse(3.6, 49.5, 2.1, 1.3, -.3, 0, 7); g.fill(); g.strokeStyle = 'rgba(214,150,138,.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(3.5, 30); g.quadraticCurveTo(5.5, 40, 5, 45); g.stroke(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(0, 42, 1.7, 2.6, 0, 0, 7); g.fill();
    // 嘴：珊瑚色渐变唇
    const my = 66, sm = o.smile || 0;
    if (o.mouth === 'o') { g.fillStyle = '#d9685f'; g.beginPath(); g.ellipse(0, my, 8.2, 7.4, 0, 0, 7); g.fill(); g.fillStyle = '#5a1a22'; g.beginPath(); g.ellipse(0, my, 5, 4.4, 0, 0, 7); g.fill(); }
    else if (o.mouth === 'open') { g.fillStyle = '#7a1f2a'; g.beginPath(); g.moveTo(-13, my - 3); g.quadraticCurveTo(0, my + 1, 13, my - 3); g.quadraticCurveTo(9, my + 14, 0, my + 14); g.quadraticCurveTo(-9, my + 14, -13, my - 3); g.fill(); g.fillStyle = '#ff9a94'; g.beginPath(); g.ellipse(0, my + 10, 6.4, 3.4, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-10, my - 1.4); g.quadraticCurveTo(0, my + 2, 10, my - 1.4); g.lineTo(8, my + 2); g.quadraticCurveTo(0, my + 4.6, -8, my + 2); g.fill(); g.strokeStyle = '#c4544f'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-13.5, my - 3.4); g.quadraticCurveTo(0, my + .6, 13.5, my - 3.4); g.stroke(); }
    else {
      const c = -sm * 4.2; const lp = g.createLinearGradient(0, my - 6, 0, my + 9); lp.addColorStop(0, '#ea9088'); lp.addColorStop(.45, '#d85f58'); lp.addColorStop(1, '#f0a29a');
      g.fillStyle = lp; g.beginPath(); g.moveTo(-13.5, my + c); g.bezierCurveTo(-8, my - 3.4, -5, my - 6.4, -2.6, my - 6.2); g.quadraticCurveTo(0, my - 4.4, 2.6, my - 6.2); g.bezierCurveTo(5, my - 6.4, 8, my - 3.4, 13.5, my + c); g.bezierCurveTo(8, my + 6.6 + sm, 4, my + 8.6, 0, my + 8.6); g.bezierCurveTo(-4, my + 8.6, -8, my + 6.6 + sm, -13.5, my + c); g.fill();
      g.strokeStyle = '#9c3f42'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(-14.5, my + c - .4); g.quadraticCurveTo(-6, my + 1 + sm, 0, my + .4 + sm); g.quadraticCurveTo(6, my + 1 + sm, 14.5, my + c - .4); g.stroke(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(2, my + 4.6, 3.4, 1.1, -.1, 0, 7); g.fill();
    }
  }, { aniso: 16 });
}
function headP(x, y, z) { // 单位方向 → 头型
  let X = x * .112, Y = y * .137, Z = z * .118; const lo = Math.max(0, -y);
  Y *= 1 - .085 * lo; X *= 1 - .40 * Math.pow(lo, 2.3); X *= 1 + .035 * Math.exp(-(((y + .30) / .24) ** 2));
  if (z > 0) { Z *= .955 - .10 * Math.pow(lo, 2); Z += .012 * sstep(.55, .98, lo) * Math.min(1, z * 3); const n = Math.exp(-((X / .011) ** 2) - (((Y + .036) / .017) ** 2)); Z += .0085 * n; } else Z *= 1.10 - .25 * lo * lo;
  Y -= .004 * Math.pow(lo, 4);
  return [X, Y, Z];
}
function headGeo() {
  const rings = []; for (let i = 1; i < 44; i++) { const e = -Math.PI / 2 + i / 44 * Math.PI, y = Math.sin(e), r = Math.cos(e); rings.push(Array.from({ length: 56 }, (_, j) => { const a = j / 56 * 6.28319 + Math.PI; return headP(Math.sin(a) * r, y, Math.cos(a) * r); })); }
  const g = loft(rings, { capB: true, capT: true }); const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) p.getZ(i) > -.012 ? u.setXY(i, .5 + p.getX(i) / .26, .5 + p.getY(i) / .30) : u.setXY(i, .02, .5);
  return g;
}

const HC = V(0, .125, .008); // 头心相对 head 骨
export function createHeroine(scene) {
  const rig = makeRig(); const root = new THREE.Group(); scene.add(root);
  const { bones, skel, B } = skeleton(root);
  const P = new Parts();

  // ———— 贴图
  const R = rng(26);
  const hoodT = tex(2048, 1024, (g, w, h) => { // u: 0..0.9 外面一圈（从她左前襟绕到右前襟），0.9..1 里衬
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#55779f'); q.addColorStop(.5, '#456a98'); q.addColorStop(1, '#3a5b88'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 5200, ['#8fabca', '#2c4a74', '#6f90b8', '#a5bcd4'], 6, 46, .085, 9);
    for (let i = 0; i < 26; i++) { const x = R() * w, y = R() * h, r = 60 + R() * 150; const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(170,194,218,.26)'); k.addColorStop(1, 'rgba(170,194,218,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#2f4d78'; g.fillRect(0, h * .93, w, h * .07); g.fillStyle = '#ffffff14'; for (let x = 0; x < w; x += 14) g.fillRect(x, h * .93, 5, h * .07);
    for (const x of [0, w * .9 - 26]) { g.fillStyle = '#c8d2dc'; g.fillRect(x, 0, 26, h); g.fillStyle = '#5b6875'; for (let y = 0; y < h; y += 14) g.fillRect(x + 4, y, 18, 7); }
    // 前襟白色手写字、左肩红章
    g.fillStyle = '#f2f6fa'; g.font = `italic 900 92px "Segoe Script","Brush Script MT",${FB}`; g.save(); g.translate(w * .045, h * .66); g.fillText('Losin', 0, 0); g.font = `italic 900 58px "Segoe Script",${FB}`; g.fillText('in rain,', 8, 72); g.fillText('DL.CN', 6, 138); g.restore();
    g.save(); g.translate(w * .765, h * .62); g.font = `italic 900 84px "Segoe Script",${FB}`; g.fillText('Nite', 0, 0); g.font = `900 52px ${FB}`; g.fillText('0411', 0, 66); g.restore();
    g.save(); g.translate(w * .085, h * .27); g.fillStyle = '#c92b2b'; g.beginPath(); g.ellipse(0, 0, 58, 74, .2, 0, 7); g.fill(); g.strokeStyle = '#151a22'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#ffd34a'; g.font = `64px ${FT}`; g.textAlign = 'center'; g.fillText('夜', 0, 24); g.restore();
    g.save(); g.translate(w * .45, h * .56); g.textAlign = 'center'; g.fillStyle = '#e8eef5'; g.font = `136px ${FT}`; g.fillText('雨夜不归', 0, 0); g.font = `900 54px ${FB}`; g.fillText('NIGHT SHIFT CLUB · DALIAN 2049', 0, 84); g.restore();
    g.fillStyle = '#24406a'; g.fillRect(w * .905, 0, w * .1, h);
  }, { aniso: 16 });
  const slvT = tex(512, 1024, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#8fa5c4'); q.addColorStop(.6, '#9db0cb'); q.addColorStop(1, '#7f97ba'); g.fillStyle = q; g.fillRect(0, 0, w, h); noiseFill(g, w, h, 2600, ['#c3cfdf', '#6d87ad', '#b2c2d8'], 6, 40, .10, 3); g.lineCap = 'round'; const rr = rng(8); for (let i = 0; i < 34; i++) { const y = h * (i < 20 ? .38 + rr() * .24 : .74 + rr() * .15), x = rr() * w, l = 40 + rr() * 90; g.strokeStyle = i % 3 ? 'rgba(74,98,140,.42)' : 'rgba(210,222,238,.40)'; g.lineWidth = 3 + rr() * 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * .5, y + 16 + rr() * 16, x + l, y + (rr() - .5) * 22); g.stroke(); } g.fillStyle = '#5b7aa6'; g.fillRect(0, h * .90, w, h * .10); g.fillStyle = '#ffffff1a'; for (let x = 0; x < w; x += 12) g.fillRect(x, h * .9, 4, h * .1); });
  const topT = tex(1024, 512, (g, w, h) => { // u=0 正后… 正面在 u=.5 处由几何偏移保证
    g.fillStyle = '#17161c'; g.fillRect(0, 0, w, h); noiseFill(g, w, h, 1600, ['#24222b', '#0e0d12'], 3, 12, .5, 4);
    const cx = w / 2; g.fillStyle = '#3f434c'; g.fillRect(cx - 190, 44, 380, 150); g.fillStyle = '#5a606b'; for (let i = 0; i < 16; i++) g.fillRect(cx - 190 + i * 24, 44, 9, 150);
    g.fillStyle = '#eef0ee'; g.font = `900 74px ${FB}`; g.textAlign = 'center'; g.fillText('UP', cx + 104, 144);
    const lace = (x, y0, y1, v) => { g.fillStyle = '#eeeae4'; for (let i = 0; i <= 14; i++) { const y = lerp(y0, y1, i / 14); g.beginPath(); g.arc(x + (v ? 0 : 0), y, 13, 0, 7); g.fill(); } g.fillRect(x - 8, y0, 16, y1 - y0); g.fillStyle = '#8d8a90'; for (let i = 0; i <= 14; i++) { g.beginPath(); g.arc(x, lerp(y0, y1, i / 14), 4, 0, 7); g.fill(); } };
    lace(cx - 175, 190, h, 1); lace(cx + 175, 190, h, 1); g.fillStyle = '#eeeae4'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(i * w / 45, 198, 14, 0, 7); g.fill(); } g.fillStyle = '#17161c'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(i * w / 45, 200, 5, 0, 7); g.fill(); }
    g.strokeStyle = '#3a3842'; g.lineWidth = 4; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(cx - 40, 240 + i * 46); g.lineTo(cx + 40, 262 + i * 46); g.moveTo(cx + 40, 240 + i * 46); g.lineTo(cx - 40, 262 + i * 46); g.stroke(); }
  });
  const faces = {}; const FD0 = { neutral: {}, half: { lid: .48 }, closed: { lid: 0 }, smile: { smile: 1, up: 2 }, happy: { happy: 1, smile: 1, up: 3 }, drink: { lid: .30, mouth: 'o', up: 3 }, sip: { lid: 0, mouth: 'o', up: 3 }, drunk: { lid: .55, smile: .8, up: 4, brow: -.8 }, wow: { lid: 1, mouth: 'open', up: 6 }, laugh: { happy: 1, mouth: 'open', up: 4 }, sad: { lid: .62, smile: -.7, brow: -1.3, up: 1 }, side: { look: 5, lid: .7 } };
  for (const k in FD0) faces[k] = faceTex(FD0[k]);

  const M = {
    skin: toon(rig, { color: 0xf9e3da, shade: 0xe7a79c, line: 0x5a2f33, w: .0018 }), face: toon(rig, { map: faces.neutral, shade: 0xeab3a8, flat: .62, face: 1, line: 0x5a2f33, w: .0018 }),
    cloth: toon(rig, { vcol: 1, spec: .06 }), hood: toon(rig, { map: hoodT, shade: 0x6b78ab }), slv: toon(rig, { map: slvT, shade: 0x7482b4 }), top: toon(rig, { map: topT, shade: 0x8a88b0 }),
    hair: toon(rig, { color: 0x211e2b, shade: 0x6a6696, hair: 1, spec: .0, line: 0x050408, w: .0022 }), metal: toon(rig, { vcol: 1, spec: .9, emi: .18, w: .0010 }), glow: toon(rig, { vcol: 1, emi: 3.2, w: .0008 }),
  };

  // ———— 头 / 脸 / 耳
  const hw = W.head.clone().add(HC); const H = (g) => g.translate(hw.x, hw.y, hw.z);
  P.add(M.face, H(headGeo()), 'head');
  for (const s of [-1, 1]) { P.add(M.skin, H(ellipsoid(s * .112, -.022, -.004, .013, .027, .018).rotateY(0)), 'head'); P.add(M.metal, H(new THREE.TorusGeometry(.0075, .0018, 6, 14).rotateY(Math.PI / 2).translate(s * .119, -.052, .002)), 'head', 0xdfe8f0); }
  // 右耳挂式通讯器（赛博小件）
  P.add(M.cloth, H(boxG(.121, -.014, .004, .012, .034, .022)), 'head', 0x1b2028); P.add(M.glow, H(boxG(.128, -.010, .006, .003, .018, .004)), 'head', 0x35e0ff);

  // ———— 头发：发帽 + 刘海 + 鬓发 + 双侧盘辫
  {
    const cap = []; const n = 52; const edge = (c) => lerp(-.82, .60, sstep(-.78, 1.02, c));
    for (let i = 0; i <= 16; i++) cap.push(Array.from({ length: n }, (_, j) => { const a = j / n * 6.28319, c = Math.cos(a); const y0 = edge(c); const e = lerp(Math.asin(y0), 1.45, i / 16), y = Math.sin(e), r = Math.cos(e); const k = i === 0 ? .955 : 1; const wv = 1 + .012 * Math.sin(a * 13) * (1 - i / 16); return [Math.sin(a) * r * .1255 * k * wv, y * .1545 + .002, c * r * (c > 0 ? .1275 : .142) * k * wv]; }));
    P.add(M.hair, H(loft(cap, { capT: true })), 'head');
    const S = [];
    const add = (p, w, o) => S.push(ribbon(p, w, { center: V(0, .02, 0), ...o }));
    // 中分两侧的空气刘海：细、散、能看到额头
    for (const s of [-1, 1]) {
      add([[s * .006, .150, .040], [s * .016, .128, .100], [s * .022, .070, .126], [s * .020, .020, .124]], .0085);
      add([[s * .010, .150, .036], [s * .034, .126, .096], [s * .044, .066, .120], [s * .043, .008, .116]], .0100);
      add([[s * .014, .150, .030], [s * .052, .120, .086], [s * .068, .060, .106], [s * .070, .000, .100]], .0110);
      add([[s * .016, .150, .022], [s * .068, .114, .070], [s * .092, .046, .084], [s * .098, -.030, .076], [s * .094, -.082, .074]], .0130);
      add([[s * .016, .148, .010], [s * .084, .104, .052], [s * .110, .030, .060], [s * .114, -.060, .052], [s * .104, -.130, .056]], .0140);
      add([[s * .100, .070, .062], [s * .118, .010, .040], [s * .121, -.070, .030], [s * .116, -.150, .036]], .0085);
      add([[s * .020, .150, .000], [s * .098, .096, .020], [s * .124, .010, .000], [s * .124, -.052, -.030]], .030, { th: .30 });
      add([[s * .020, .148, -.040], [s * .096, .088, -.050], [s * .124, .000, -.050], [s * .124, -.056, -.045]], .034, { th: .28 });
    }
    for (const [x, y, w] of [[-.060, .024, .0075], [-.032, .034, .0070], [-.010, .040, .0060], [.010, .034, .0065], [.036, .026, .0070], [.058, .030, .0075], [.080, .012, .0085], [-.082, .010, .0085]]) add([[x * .25, .151, .040], [x * .72, .128, .098 - Math.abs(x) * .22], [x * .98, .078, .122 - Math.abs(x) * .28], [x * 1.04, y, .124 - Math.abs(x) * .32]], w);
    // 照片里那缕落在两眼之间的头发
    add([[-.002, .150, .042], [-.012, .124, .104], [-.012, .060, .130], [-.006, .000, .130], [.004, -.040, .131]], .0052);
    add([[.004, .150, .042], [.030, .126, .100], [.034, .060, .125], [.028, -.004, .125]], .0046);
    add([[-.006, .150, .040], [-.040, .124, .094], [-.054, .056, .116], [-.050, -.020, .113]], .0050);
    for (let i = 0; i < 5; i++) { const a = 2.3 + i * .42; add([[Math.sin(a) * .03, .155, Math.cos(a) * .03], [Math.sin(a) * .112, .09, Math.cos(a) * .124], [Math.sin(a) * .122, -.02, Math.cos(a) * .138], [Math.sin(a) * .085, -.118, Math.cos(a) * .105]], .034, { th: .25 }); }
    for (const g of S) P.add(M.hair, H(g), 'head');
    // 呆毛
    P.add(M.hair, H(ribbon([[.01, .150, .01], [.02, .178, .012], [.044, .186, .02]], .0042, { center: V(0, .1, 0) })), 'head');
    for (const s of [-1, 1]) { P.add(M.metal, H(boxG(s * .128, -.075, -.026, .020, .012, .030)), 'head', 0x9fb2c4); P.add(M.cloth, H(ellipsoid(s * .121, -.050, -.040, .020, .022, .022)), 'head', 0x15131c); }
  }

  // ———— 脖子、锁骨、choker、十字项链
  P.add(M.skin, tubeV([[1.165, .100, .078, 0, .004], [1.20, .108, .078, 0, .004], [1.235, .112, .066], [1.262, .088, .054], [1.282, .054, .046], [1.30, .040, .040], [1.36, .037, .038], [1.405, .038, .040]], 24), (x, y) => ['chest', 'neck', sstep(1.27, 1.32, y)]);
  P.add(M.cloth, tubeV([[1.312, .0405, .0405], [1.313, .0425, .0425], [1.331, .0418, .0418], [1.332, .0400, .0400]], 24), 'neck', 0x0d0c11);
  for (const a of [-1.15, -.58, 0, .58, 1.15]) { const x = Math.sin(a) * .0432, z = Math.cos(a) * .0432; P.add(M.metal, boxG(0, 0, 0, .0036, .014, .002).rotateY(a).translate(x, 1.322, z), 'neck', 0xe8eef4); P.add(M.metal, boxG(0, 0, 0, .0100, .0036, .002).rotateY(a).translate(x, 1.3235, z), 'neck', 0xe8eef4); }
  P.add(M.metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.050, 1.292, .012), V(-.046, 1.268, .054), V(-.022, 1.232, .079), V(0, 1.214, .089), V(.022, 1.232, .079), V(.046, 1.268, .054), V(.050, 1.292, .012)]), 28, .0011, 4), 'chest', 0xdbe4ec);
  { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28319 + Math.PI / 2, r = i % 2 ? .0034 : (i % 4 === 0 ? .0165 : .0125); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } P.add(M.metal, new THREE.ExtrudeGeometry(s, { depth: .002, bevelEnabled: false }).translate(0, 1.200, .0905), 'chest', 0xeaf2fa); }

  // ———— 黑色荷叶边上衣
  const tw = (x, y) => y > 1.10 ? ['chest', 'spine', 0] : y > 1.0 ? ['chest', 'spine', sstep(1.10, 1.02, y)] : ['spine', 'hips', sstep(1.0, .94, y)];
  const topRings = [[.925, .100, .082], [.96, .094, .076], [1.00, .090, .073], [1.04, .092, .076], [1.08, .099, .084, 0, .004], [1.12, .108, .092, 0, .008], [1.155, .112, .096, 0, .010], [1.185, .112, .091, 0, .008], [1.205, .110, .085, 0, .006]];
  { const g = loft(topRings.map(([y, a, b, dx = 0, dz = 0]) => ell(dx, y, dz, a, b, 32).map((_, j, r) => { const k = r[(j + 16) % 32]; return [...k, j / 32]; })), { uvY: (i) => i / (topRings.length - 1) }); const p = g.attributes.position; /* 环起点转到背后，u=.5 落在正面 */ P.add(M.top, g, tw); void p; }
  const frill = (y, rx, rz, dz, h, amp, k, col) => { const a = [], b = [], c = [], n = 72; for (let j = 0; j < n; j++) { const q = j / n * 6.28319, w = Math.sin(q * k) * amp; a.push([Math.sin(q) * rx, y, dz + Math.cos(q) * rz]); b.push([Math.sin(q) * (rx + .006 + w), y + h, dz + Math.cos(q) * (rz + .006 + w)]); c.push([Math.sin(q) * (rx + .003 + w), y + h, dz + Math.cos(q) * (rz + .003 + w)]); } const d = a.map(p => [p[0] * .985, p[1], (p[2] - dz) * .985 + dz]); P.add(M.cloth, loft(h > 0 ? [a, b, c, d] : [b, a, d, c]), 'chest', col); };
  frill(1.198, .109, .084, .006, .017, .0040, 22, 0x1b1a21); frill(1.188, .1165, .0955, .008, -.017, .0036, 24, 0xe9e5df);
  // 胸前绑带蝴蝶结
  for (const s of [-1, 1]) { P.add(M.cloth, ribbon([[0, 1.172, .108], [s * .018, 1.184, .112], [s * .030, 1.176, .108], [s * .018, 1.166, .111], [0, 1.172, .108]], .0045, { center: V(0, 1.17, 0), seg: 14, th: .5, prof: () => 1 }), 'chest', 0x0f0e14); P.add(M.cloth, ribbon([[0, 1.172, .108], [s * .008, 1.13, .110], [s * .013, 1.08, .098], [s * .010, 1.03, .086]], .0040, { center: V(0, 1.1, 0), th: .4, prof: (t) => 1 - t * .2 }), 'chest', 0x0f0e14); }
  P.add(M.cloth, ellipsoid(0, 1.172, .109, .006, .006, .005, 8), 'chest', 0x0f0e14);

  // ———— 水洗蓝开襟卫衣
  {
    const rows = [[.862, .126, .106, .62], [.875, .138, .117, .62], [.90, .146, .124, .62], [.96, .146, .122, .64], [1.03, .148, .121, .68], [1.10, .152, .122, .72], [1.17, .157, .121, .78], [1.225, .154, .112, .86], [1.262, .134, .096, .92], [1.288, .104, .082, .96], [1.302, .082, .072, 1.0]];
    const n = 44, rings = rows.map(([y, a, b, g0], ri) => { const o = []; for (let j = 0; j < n; j++) { const t = j / (n - 1), q = lerp(g0, 6.28319 - g0, t); const w = 1 + .016 * Math.sin(q * 7 + ri * 1.7) * (ri < 7 ? 1 : .2) + (ri < 5 ? .012 * Math.sin(ri * 2.1 + q * 3) : 0); const lift = ri < 6 ? .006 : 0; o.push([Math.sin(q) * a * w, y + (Math.abs(Math.sin(q)) > .8 && ri > 8 ? -.006 : 0), Math.cos(q) * b * w + (Math.cos(q) > .3 ? lift : 0), t * .9]); } for (let j = n - 1; j >= 0; j--) { const p = o[j]; o.push([p[0] * .925, p[1], p[2] * .915, .955]); } return o; });
    const ys = rows.map(r => r[0]); const g = loft(rings, { capB: false, uvY: (i) => (ys[i] - ys[0]) / (ys[ys.length - 1] - ys[0]) }); P.add(M.hood, g, (x, y) => y > 1.13 ? ['chest', 'spine', 0] : y > .98 ? ['chest', 'spine', sstep(1.13, 1.0, y)] : ['spine', 'hips', sstep(.99, .90, y)]);
    // 垂在背后的帽子
    const hr = []; for (let i = 0; i <= 26; i++) { const t = i / 26, q = lerp(.72, 6.28319 - .72, t), bk = Math.pow(Math.sin(t * Math.PI), 1.6); const R0 = .076 + bk * .020, cx = Math.sin(q) * R0 * 1.12, cz = Math.cos(q) * R0 * .98 - bk * .014, cy = 1.300 - bk * .012, r = .015 + bk * .034; hr.push(Array.from({ length: 12 }, (_, j) => { const a = -j / 12 * 6.28319; const o = Math.cos(a) * r, u = Math.sin(a) * r * (1.05 + bk * .35); return [cx + Math.sin(q) * o, cy + u - bk * .020, cz + Math.cos(q) * o, .30]; })); }
    P.add(M.hood, loft(hr, { capB: true, capT: true, uvY: (i) => .1 + .5 * i / 26 }), 'chest');
    for (const s of [-1, 1]) { P.add(M.cloth, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .062, 1.285, .062), V(s * .078, 1.24, .096), V(s * .086, 1.18, .112), V(s * .088, 1.11, .113)]), 14, .0034, 6), 'chest', 0xe8edf2); P.add(M.metal, new THREE.CylinderGeometry(.0042, .0042, .018, 8).translate(s * .088, 1.104, .113), 'chest', 0xc9d3dc); }
    P.add(M.glow, boxG(-.090, 1.02, .1115, .005, .020, .004), 'spine', 0xff3f9c);
  }
  // 落肩大袖子
  for (const s of [-1, 1]) {
    const x = s * W.shL.x, L = s > 0 ? 'L' : 'R'; const rows = [[1.283, .012], [1.281, .030], [1.270, .047], [1.248, .058], [1.215, .061], [1.17, .060], [1.12, .059], [1.07, .060], [1.035, .063], [1.00, .061], [.96, .062], [.92, .061], [.885, .063], [.862, .060], [.850, .046], [.822, .042], [.815, .036]].reverse();
    const y0 = rows[0][0], y1 = rows[rows.length - 1][0]; P.add(M.slv, loft(rows.map(([y, r], i) => ell(x + s * (y > 1.2 ? 0 : .004), y, 0, r * .98, r * 1.04, 18, a => 1 + (y < 1.19 && y > .86 ? .035 * Math.sin(a * 3 + i * 2.2) : 0))), { capT: true, uvY: (i) => (rows[i][0] - y0) / (y1 - y0) }), seam('sh' + L, 'el' + L, W.elL.y, .045));
    P.add(M.skin, tubeV([[.800, .020], [.83, .021], [.88, .022]], 12).translate(x, 0, 0), 'el' + L);
  }

  // ———— 黑色工装裤 + 厚底靴
  const PANT = 0x1d1f27, PANT2 = 0x2a2d38;
  P.add(M.cloth, tubeV([[.775, .070, .066], [.80, .112, .094], [.85, .118, .098], [.90, .108, .090], [.95, .100, .083], [.965, .099, .082]], 26), 'hips', PANT);
  P.add(M.cloth, tubeV([[.935, .1035, .0865], [.936, .1065, .0895], [.957, .1055, .0885], [.958, .102, .085]], 26), 'hips', 0x0b0a0e); P.add(M.metal, boxG(0, .947, .0905, .034, .022, .006), 'hips', 0xcfd8e0);
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R', x = s * W.hiL.x; const rows = [[.118, .070], [.125, .084], [.16, .088], [.22, .083], [.30, .078], [.38, .077], [.44, .080], [.48, .081], [.54, .078], [.62, .078], [.70, .080], [.78, .080], [.84, .072], [.87, .050]];
    P.add(M.cloth, loft(rows.map(([y, r], i) => ell(x + s * .006 * (1 - y), y, 0, r * .92, r, 20, a => 1 + (y < .8 ? .03 * Math.sin(a * 4 + i * 1.9) : 0))), { capT: true, capB: true }), seam('hi' + L, 'kn' + L, W.knL.y, .05), PANT);
    P.add(M.cloth, boxG(x + s * .078, .60, .004, .026, .115, .088), 'hi' + L, PANT2); P.add(M.cloth, boxG(x + s * .084, .650, .004, .022, .026, .094), 'hi' + L, 0x353946); P.add(M.metal, boxG(x + s * .097, .640, .004, .003, .010, .010), 'hi' + L, 0xcfd8e0);
    P.add(M.cloth, tubeV([[.31, .078, .086], [.311, .082, .090], [.330, .082, .090], [.331, .078, .086]], 18).translate(x + s * .004, 0, 0), 'kn' + L, 0x0d0c12); P.add(M.metal, boxG(x + s * .087, .32, .0, .004, .016, .020), 'kn' + L, 0xcfd8e0);
    const sole = (y, k, d = 0) => Array.from({ length: 22 }, (_, j) => { const a = j / 22 * 6.28319, c = Math.cos(a), si = Math.sin(a); return [x + Math.sign(si) * Math.pow(Math.abs(si), .72) * .050 * k, y, .034 + d + Math.sign(c) * Math.pow(Math.abs(c), .8) * .118 * k * (c < 0 ? .86 : 1)]; });
    P.add(M.cloth, loft([sole(.002, .94), sole(.008, 1), sole(.034, 1), sole(.040, .96)], { capB: true, capT: true }), 'an' + L, 0x0a0a0e); P.add(M.glow, loft([sole(.018, 1.004), sole(.0182, 1.018), sole(.0235, 1.018), sole(.0237, 1.004)]), 'an' + L, 0x28d8ff);
    P.add(M.cloth, loft([sole(.038, .95), sole(.060, .93, -.002), sole(.080, .80, -.010), sole(.094, .60, -.022), sole(.104, .40, -.034)], { capT: true }), 'an' + L, 0x16151c); P.add(M.cloth, tubeV([[.055, .054, .058], [.09, .055, .058], [.14, .056, .058], [.165, .058, .060], [.166, .050, .052]], 16).translate(x, 0, -.004), 'an' + L, 0x16151c);
    for (let i = 0; i < 3; i++) P.add(M.cloth, boxG(x, .078 + i * .022, .056 - i * .008, .046, .006, .008), 'an' + L, 0xd8dee6);
  }
  P.build(root, skel, [M.glow]);

  // ———— 手：自然 / 握持 两套
  const hands = {};
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R', inn = -s; const b = B['ha' + L];
    const mk = (grip) => {
      const l = [ellipsoid(0, -.030, 0, .0135, .034, .029, 12)];
      for (let i = 0; i < 4; i++) { const z = .0195 - i * .0130, r = .0074 - (i === 3 ? .001 : 0); if (grip) l.push(new THREE.TorusGeometry(.0400, r, 7, 12, 2.55).rotateZ(inn > 0 ? Math.PI * .94 : Math.PI * 1.06 - 2.55 + Math.PI * 1.0).translate(inn * .042, -.052, z)); else { const g = new THREE.CapsuleGeometry(r, .032 - Math.abs(i - 1.4) * .004, 3, 8); g.translate(0, -.020, 0); g.rotateZ(-inn * -.22); g.translate(0, -.052, z); l.push(g); } }
      const t = new THREE.CapsuleGeometry(.0082, .026, 3, 8); if (grip) { t.rotateZ(inn * 1.15); t.translate(inn * .022, -.018, .022); } else { t.rotateX(.62); t.translate(inn * .006, -.036, .034); } l.push(t);
      const g = mergeGeometries(l.map(q => { const x = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k); return x; })); const m = new THREE.Mesh(g, M.skin); m.castShadow = true; const o = new THREE.Mesh(g, M.skin.userData.ol); m.add(o); b.add(m); return m;
    };
    hands[L] = { open: mk(false), grip: mk(true) }; hands[L].grip.visible = false;
  }

  const ch = new Animator(root, bones, B, skel, rig, M); ch.hands = hands; ch.faces = faces; ch.braids = makeBraids(scene, toon(rig, { color: 0x262333, shade: 0x5e5a88, hair: .32, line: 0x050408, w: .0016 }), B, root); ch.isHero = true;
  return ch;
}

function skeleton(root) {
  const B = {}; const bones = BN.map(n => { const b = new THREE.Bone(); b.name = n; b.position.set(BONES[n][1], BONES[n][2], BONES[n][3]); B[n] = b; return b; });
  BN.forEach(n => { const p = BONES[n][0]; p ? B[p].add(B[n]) : root.add(B[n]); }); root.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones); return { B, bones, skel };
}

// ———————————————— 辫子：Verlet 链 + 交错发瓣
function makeBraids(scene, mat, B, root) {
  const N = 13, SEG = .040, blob = new THREE.SphereGeometry(1, 10, 8); { const p = blob.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 - .30 * sstep(0, -1, y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } blob.computeVertexNormals(); }
  const cnt = 2 * (N - 1) * 2 + 2 * 13 + 2; const m = new THREE.InstancedMesh(blob, mat, cnt), o = new THREE.InstancedMesh(blob, mat.userData.ol, cnt); o.instanceMatrix = m.instanceMatrix; for (const q of [m, o]) { q.frustumCulled = false; scene.add(q); } m.castShadow = true;
  // rest：胸骨局部坐标里的静止形状。右侧（照片左侧）长辫搭在胸前，左侧搭在背后
  const chain = [-1, 1].map(s => ({ s, p: [], q: [], rest: Array.from({ length: N }, (_, i) => { const t = i / (N - 1); return s < 0 ? V(-.118 + t * .030, .205 - i * SEG * .97, lerp(.030, .150, sstep(0, .28, t)) - .012 * t) : V(.116 - t * .045, .200 - i * SEG * .96, -.050 - .115 * sstep(0, .3, t) + .030 * t); }) }));
  const anchor = [V(-.128, .045, -.030), V(.126, .045, -.050)]; const M4 = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), T = V(), v = V(), w = V(), sc = V(), qq = new THREE.Quaternion(), qr = new THREE.Quaternion(), c = V(), m3 = new THREE.Matrix4(); let init = false;
  return {
    mesh: m, ol: o,
    set visible(b) { m.visible = o.visible = b; },
    reset() { init = false; },
    update(dt) {
      const h = B.head, ct = B.chest; let k = 0; const steps = 2, sdt = Math.min(dt, .033) / steps; root.getWorldDirection(Z);
      chain.forEach((ch, ci) => {
        const rw = ch.rest.map(r => v.copy(r).applyMatrix4(ct.matrixWorld).clone()); const a = w.copy(anchor[ci]).applyMatrix4(h.matrixWorld).clone();
        if (!init || !ch.p.length || ch.p[0].distanceTo(a) > 1.2) { ch.p = rw.map(r => r.clone()); ch.q = rw.map(r => r.clone()); }
        c.set(0, .02, .0).applyMatrix4(ct.matrixWorld);
        for (let st = 0; st < steps; st++) {
          for (let i = 1; i < N; i++) { const p = ch.p[i], q = ch.q[i]; v.copy(p).sub(q).multiplyScalar(.93); v.y -= 9.8 * sdt * sdt * .8; q.copy(p); p.add(v); p.lerp(rw[i], lerp(.16, .045, i / N)); }
          ch.p[0].copy(a);
          for (let it = 0; it < 4; it++) for (let i = 1; i < N; i++) { const A = ch.p[i - 1], C = ch.p[i]; v.copy(C).sub(A); const d = v.length() || 1e-5, e = (d - SEG) / d; if (i === 1) C.addScaledVector(v, -e); else { A.addScaledVector(v, e * .5); C.addScaledVector(v, -e * .5); } }
          for (let i = 2; i < N; i++) { v.copy(ch.p[i]).sub(c); const y = v.y; v.y = 0; const d = v.length(); if (d < .150 && y < .22) ch.p[i].addScaledVector(v, (.150 - d) / (d || 1)); }
        }
        // 发瓣
        for (let i = 0; i < N - 1; i++) { const A = ch.p[i], C = ch.p[i + 1]; T.copy(C).sub(A).normalize(); X.copy(A).sub(c); X.y = 0; X.normalize(); Z.copy(X).addScaledVector(T, -X.dot(T)).normalize(); Y.copy(T).negate(); X.crossVectors(Y, Z).normalize(); m3.makeBasis(X, Y, Z); const tp = i > N - 4 ? 1 - (i - N + 4) * .12 : 1; for (let j = 0; j < 2; j++) { const sd = j ? 1 : -1; qq.setFromRotationMatrix(m3); qr.setFromAxisAngle(v.set(0, 0, 1), -sd * .78); qq.multiply(qr); v.copy(A).lerp(C, j ? .75 : .25).addScaledVector(X, sd * .0098 * tp).addScaledVector(Z, .002); M4.compose(v, qq, sc.set(.0138 * tp, .0265 * tp, .0148 * tp)); m.setMatrixAt(k++, M4); } }
        { const A = ch.p[N - 2], C = ch.p[N - 1]; T.copy(C).sub(A).normalize(); qq.setFromUnitVectors(v.set(0, -1, 0), T); v.copy(C).addScaledVector(T, .034); M4.compose(v, qq, sc.set(.015, .046, .013)); m.setMatrixAt(k++, M4); }
        // 耳侧盘起来的辫圈
        for (let i = 0; i < 13; i++) { const an = i / 13 * 6.28319, s = ch.s; v.set(s * (.134 + .006 * Math.sin(an)), .066 + Math.cos(an) * .037, -.036 + Math.sin(an) * .034); qq.setFromEuler(new THREE.Euler(-an + (i % 2 ? .45 : -.45) + Math.PI / 2, 0, 0)); M4.compose(v, qq, sc.set(.0140, .0205, .0145)); M4.premultiply(h.matrixWorld); m.setMatrixAt(k++, M4); }
      });
      init = true; m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ———————————————— 动画器
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), mA = new THREE.Matrix4(), mI = new THREE.Matrix4();
const GRIP = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2); // 物品的 +Y 对齐手骨的 +Z
export class Animator {
  constructor(root, bones, B, skel, rig, M) {
    Object.assign(this, { root, bones, B, skel, rig, M }); this.pos = V(); this.yaw = 0; this.phase = 0; this.speed = 0; this.sit = 0; this.sitting = false; this.air = 0; this.t = Math.random() * 9; this.drunk = 0; this.seatY = .74;
    this.look = V(0, 0, 1); this.lookW = 0; this.hold = null; this.act = null; this.actT = 0; this.expr = 'neutral'; this.exprT = 0; this.blink = 2; this.cur = ''; this.charge = 0; this.itemMat = new THREE.Matrix4(); this.holdW = 0; this.lean = 0; this.chin = 0; this.lLeg = 0; this.ip = V(); this.iu = V(0, 1, 0); this.stagger = 0; this.wave = 0;
  }
  emote(e, t = 1.6) { this.expr = e; this.exprT = t; }
  play(act, dur, o = {}) { this.act = { act, dur, ...o }; this.actT = 0; }
  // 物品在手里的姿态 → 世界矩阵
  itemMatrix() { return this.itemMat; }
  mouth(out) { return out.set(0, .125 - .076, .008 + .118).applyMatrix4(this.B.head.matrixWorld); }
  update(dt) {
    const { B, root } = this; this.t += dt; const t = this.t, dr = this.drunk; const sp = this.speed;
    const run = sstep(1.9, 3.4, sp), mv = sstep(.05, .7, sp); this.phase += dt * sp / lerp(1.12, 2.15, run) * 6.28319; const ph = this.phase;
    this.sit = damp(this.sit, this.sitting ? 1 : 0, 7, dt); const st = this.sit; const airT = this.airborne ? 1 : 0; this.air = damp(this.air, airT, 10, dt);
    root.position.copy(this.pos); root.rotation.y = this.yaw;
    // 腿
    const A = lerp(.36, .74, run) * mv, K = lerp(.75, 1.55, run) * mv; const ext = [];
    for (const [L, o, s] of [['L', 0, 1], ['R', Math.PI, -1]]) {
      const p = ph + o; let h = -Math.sin(p) * A - run * .16 * mv + (1 - mv) * (s > 0 ? -.02 : .05), k = .06 + (1 - mv) * (s > 0 ? .02 : .06) + K * Math.pow(Math.max(0, Math.cos(p - .30)), 1.25) + run * .20 * mv; let a = -(h + k) * .82 + Math.max(0, -Math.cos(p)) * Math.max(0, -Math.sin(p)) * .55 * mv;
      if (this.act?.act === 'kick' && s < 0) { const u = this.actT / this.act.dur, e = sstep(0, .28, u) * (1 - sstep(.42, 1, u)); h = lerp(h, -1.20, e); k = lerp(k, .12, e); a = lerp(a, -.3, e); }
      h = lerp(h, s > 0 ? -.75 : -.35, this.air); k = lerp(k, s > 0 ? 1.25 : .95, this.air); a = lerp(a, .35, this.air);
      const sw = Math.sin(t * 1.1 + o) * .05; h = lerp(h, -1.36, st); k = lerp(k, 1.18 + (s > 0 ? sw : -.10), st); a = lerp(a, .12, st);
      B['hi' + L].rotation.set(h, 0, s * (.035 + st * .06 + (1 - mv) * .03)); B['kn' + L].rotation.x = k; B['an' + L].rotation.x = a; ext.push(L1 * Math.cos(h) + L2 * Math.cos(h + k));
    }
    const hy = Math.max(...ext) + FOOT + HIPO + run * mv * Math.abs(Math.sin(ph)) * .035; B.hips.position.y = lerp(lerp(hy, .80, this.air), this.seatY + .118, st);
    const n1 = Math.sin(t * 1.3) * .6 + Math.sin(t * 2.17 + 1) * .4, n2 = Math.sin(t * .93 + 2) * .6 + Math.sin(t * 1.71) * .4;
    B.hips.position.x = Math.sin(ph) * .012 * mv + (1 - mv) * Math.sin(t * .55) * .008 * (1 - st); B.hips.rotation.set(run * .06, Math.sin(ph) * .10 * mv, Math.cos(ph) * .035 * mv + (1 - mv) * (1 - st) * .02 + n1 * dr * .05);
    const br = Math.sin(t * 1.7); const w = this.charge; const thr = this.act?.act === 'throw' ? sstep(0, .10, this.actT) * (1 - sstep(.16, .42, this.actT)) : 0;
    B.spine.rotation.set(.03 + run * .14 * mv + n2 * dr * .07 + st * .10 + this.lean * .22 - w * .10 + thr * .28, -Math.sin(ph) * .07 * mv, -Math.cos(ph) * .03 * mv + n1 * dr * .07);
    B.chest.rotation.set(br * .010 - .02 + st * .05 + this.lean * .12, -Math.sin(ph) * .12 * mv - w * .55 + thr * .62, n2 * dr * .04);
    // 头：看向镜头方向
    const ly = clamp(Math.atan2(this.look.x, this.look.z), -1.15, 1.15) * this.lookW, lx = -Math.asin(clamp(this.look.y, -.8, .8)) * this.lookW;
    this.hy = damp(this.hy || 0, ly, 7, dt); this.hx = damp(this.hx || 0, clamp(lx, -.45, .5), 7, dt); const chin = this.chin; let tip = 0;
    const act = this.act; let env = 0; if (act) { this.actT += dt; const u = this.actT / act.dur; if (act.act === 'drink') { env = sstep(0, .24, u) * (1 - sstep(.78, 1, u)); tip = env * lerp(.10, .62, 1 - (act.fill ?? 1)) * 1.0 + sstep(.24, .5, u) * (1 - sstep(.72, .85, u)) * .16; } else if (act.act === 'eat') { env = sstep(0, .22, u) * (1 - sstep(.80, 1, u)); } else env = sstep(0, .35, u) * (1 - sstep(.65, 1, u)); }
    const gulp = act?.act === 'drink' && env > .9 ? Math.sin(this.actT * 11) * .018 : 0; const cute = Math.sin(t * .43) * .04;
    B.neck.rotation.set(this.hx * .4 - tip * .25, this.hy * .4 + w * .25, 0); B.head.rotation.set(this.hx * .6 - tip * .55 + n2 * dr * .10 + chin * .10 + gulp + (act?.act === 'eat' ? env * .10 : 0), this.hy * .6 + w * .25 - chin * .18, cute + n1 * dr * .16 + chin * .20 + Math.sin(ph) * .02 * mv);
    // 手臂 FK
    for (const [L, o, s] of [['L', Math.PI, 1], ['R', 0, -1]]) {
      const sw = -Math.sin(ph + o) * lerp(.42, .85, run) * mv; B['sh' + L].rotation.set(sw + .04 + br * .01 - this.air * .5 - st * .45, 0, s * (.13 + this.air * .55 + dr * .10 + (1 - mv) * .02)); B['el' + L].rotation.set(-(.20 + run * 1.05 * mv + mv * .10 + Math.max(0, -sw) * .5 + st * .55 + this.air * .3), 0, 0); B['ha' + L].rotation.set(0, 0, 0);
    }
    root.updateMatrixWorld(true);

    // 右手 IK：握、喝、扔、碰杯
    const ha = this.hold; this.holdW = damp(this.holdW, ha || (act && act.reach) ? 1 : 0, 12, dt); const cw = B.chest.matrixWorld; let grip = !!ha;
    if (ha || act?.reach || this.holdW > .02) {
      const hh = ha ? ha.h : .06, rad = ha ? ha.r : .033; const p = _p.set(-.130 + (st ? .02 : 0), -.052 + br * .003 + st * .035, .235 + st * .03).applyMatrix4(cw), u = _u.set(-.04, 1, .10 + Math.sin(ph) * .03 * mv).transformDirection(cw);
      if (st > .5 && !act) { p.y = Math.max(p.y, this.pos.y + 1.045 + hh); }
      if (w > .01) { const q = _q.set(-.235, .245, -.085).applyMatrix4(cw); p.lerp(q, w); u.lerp(_v.set(.3, .75, -.6).transformDirection(cw), w).normalize(); }
      if (act?.act === 'throw') { const k = sstep(0, .11, this.actT), e = 1 - sstep(.18, .45, this.actT); p.lerp(_q.set(-.06, .16, .40).applyMatrix4(cw), k * e); }
      if (act?.act === 'drink') { const tl = lerp(.35, 1.95, clamp(1 - (act.fill ?? 1) * .85)) * sstep(.12, .42, this.actT / act.dur) + .18; const hd = B.head.matrixWorld; const mu = _q.set(0, Math.cos(tl), -Math.sin(tl)).transformDirection(root.matrixWorld); this.mouth(_v); _v.addScaledVector(mu, -hh + .004); _f.set(0, 0, 1).transformDirection(root.matrixWorld); _v.addScaledVector(_f, rad * .72 * Math.max(.25, Math.cos(tl)) + .004); p.lerp(_v, env); u.lerp(mu, env).normalize(); void hd; }
      if (act?.act === 'eat') { this.mouth(_v); _f.set(0, 0, 1).transformDirection(root.matrixWorld); _v.addScaledVector(_f, rad + .012 + Math.sin(this.actT * 14) * .006); _v.y -= hh * .4; p.lerp(_v, env); }
      if (act?.act === 'cheers') p.lerp(_v.copy(act.target), env);
      if (act?.act === 'reach') p.lerp(_v.copy(act.target), env);
      if (act?.act === 'pour') { p.lerp(_v.copy(act.target), env); u.lerp(_q.copy(act.tilt), env).normalize(); }
      this.ip.copy(p); this.iu.copy(u); this._arm('R', p, u, this.holdW, rad); grip = grip || (act?.act === 'reach' && env > .5);
    }
    // 左手：坐着时托腮 / 搭在台面
    this.chin = damp(this.chin, this.sitting && !act && this.idle > 3 ? 1 : 0, 3, dt); if (st > .6 && this.leftRest) { const p = _p.copy(this.leftRest); if (chin > .01) { _v.set(.062, .008, .088).applyMatrix4(B.head.matrixWorld); p.lerp(_v, chin); } this._wrist('L', p, sstep(.6, 1, st) * .95, _u.set(.55, -.8, -.2).transformDirection(root.matrixWorld)); }
    if (this.wave > 0) { this.wave -= dt; const e = sstep(0, .3, this.wave) * sstep(0, .3, 1.8 - this.wave); _p.set(.26 + Math.sin(t * 13) * .05, .34, .10).applyMatrix4(cw); this._wrist('L', _p, e, _u.set(.8, -.7, -.2).transformDirection(root.matrixWorld)); }
    if (this.hands) { this.hands.R.grip.visible = grip; this.hands.R.open.visible = !grip; }
    root.updateMatrixWorld(true);
    if (ha) { const hb = B.haR.matrixWorld; mA.compose(_v.set(ha.r * .0 + .042 + (ha.r - .033) * .9, -.052, ha.off || 0), qA.copy(GRIP).multiply(qB.setFromAxisAngle(_u.set(0, 1, 0), ha.spin ?? 0)), _one); this.itemMat.multiplyMatrices(hb, mA); }
    if (act && this.actT >= act.dur) { this.act = null; act.done?.(); }
    this.braids?.update(dt);
    // 表情
    if (this.M?.face && this.faces) {
      this.exprT -= dt; this.blink -= dt; if (this.blink < -.12) this.blink = 1.6 + Math.random() * 3.6; let e = this.exprT > 0 ? this.expr : dr > .55 ? 'drunk' : 'neutral'; if (act?.act === 'drink' && env > .5) e = env > .92 ? 'sip' : 'drink'; if (act?.act === 'eat' && env > .5) e = Math.sin(this.actT * 14) > 0 ? 'drink' : 'closed'; if (chin > .6 && this.exprT <= 0) e = Math.sin(t * .3) > .3 ? 'side' : 'half'; if (this.blink < 0 && !['happy', 'laugh', 'sip', 'closed'].includes(e)) e = 'closed';
      if (e !== this.cur) { this.cur = e; this.M.face.uniforms.map.value = this.faces[e]; } this.M.face.uniforms.blush.value = .12 + dr * 1.25;
    }
  }
  _arm(L, ip, iu, w, rad) { // 给定物品位置和朝上方向，反推手腕
    const root = this.root, s = L === 'R' ? 1 : -1; const U = _a.copy(iu).normalize(), In = _b.set(s, 0, .18).transformDirection(root.matrixWorld); In.addScaledVector(U, -In.dot(U)).normalize(); // In：掌心朝向
    const D = _c.crossVectors(U, In).multiplyScalar(-1); // 手指方向的反向（手骨 +Y）
    mA.makeBasis(In.clone().multiplyScalar(s), D.clone().multiplyScalar(1), U); if (mA.determinant() < 0) { D.negate(); mA.makeBasis(In.clone().multiplyScalar(s), D, U); } qA.setFromRotationMatrix(mA);
    const wr = _d.set(s * (.042 + (rad - .033) * .9), -.052, 0).applyQuaternion(qA).negate().add(ip); this._wrist(L, wr, w, null, qA.clone());
  }
  _wrist(L, target, w, pole, hq) {
    const B = this.B, sh = B['sh' + L], el = B['el' + L], ha = B['ha' + L], s = L === 'L' ? 1 : -1; mI.copy(B.chest.matrixWorld).invert(); const T = _e.copy(target).applyMatrix4(mI).sub(sh.position); let d = T.length(); const mx = A1 + A2 - .004; if (d > mx) { T.multiplyScalar(mx / d); d = mx; } if (d < .06) { T.multiplyScalar(.06 / d); d = .06; }
    const dir = _g.copy(T).divideScalar(d); const pl = pole ? _h.copy(pole).transformDirection(mI) : _h.set(s * .55, -.80, -.25); pl.addScaledVector(dir, -pl.dot(dir)).normalize(); const a = (A1 * A1 - A2 * A2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, A1 * A1 - a * a)); const E = _i.copy(dir).multiplyScalar(a).addScaledVector(pl, hgt); const up = _j.copy(E).normalize(), fo = _k.copy(T).sub(E).normalize(); const X = _l.crossVectors(fo, up); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); const Y = up.clone().negate(), Z = V().crossVectors(X, Y); mA.makeBasis(X, Y, Z); qB.setFromRotationMatrix(mA); sh.quaternion.slerp(qB, w); const ang = Math.acos(clamp(up.dot(fo), -1, 1)); qB.setFromAxisAngle(_v2.set(1, 0, 0), -ang); el.quaternion.slerp(qB, w);
    if (hq) { sh.updateMatrixWorld(true); el.getWorldQuaternion(qB).invert(); qB.multiply(hq); ha.quaternion.slerp(qB, w); }
  }
}
const _one = V(1, 1, 1), _p = V(), _u = V(), _q = V(), _v = V(), _f = V(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _g = V(), _h = V(), _i = V(), _j = V(), _k = V(), _l = V(), _v2 = V();

// ———————————————— 店员 R-7 / 退役码头工 老周（都是仿生人）
export function createNPC(scene, kind) {
  const rig = makeRig(), root = new THREE.Group(); scene.add(root); const { bones, skel, B } = skeleton(root), P = new Parts(); const clerk = kind === 'clerk';
  const M = { cloth: toon(rig, { vcol: 1, spec: .08 }), metal: toon(rig, { vcol: 1, spec: .8, w: .0022 }), glow: toon(rig, { vcol: 1, emi: 3 }) }; const hw = W.head.clone().add(V(0, .12, 0)); const H = (g) => g.translate(hw.x, hw.y, hw.z);
  let scr;
  if (clerk) {
    const shT = tex(512, 256, (g, w, h) => { g.fillStyle = '#f2f7fb'; g.fillRect(0, 0, w, h); g.fillStyle = '#1763d1'; for (let i = 0; i < 16; i++) g.fillRect(i * 32, 0, 14, h); g.fillStyle = '#ff4f9e'; g.fillRect(0, 0, w, 12); g.fillStyle = '#0a4fb8'; g.fillRect(w / 2 - 16, 0, 32, h); g.fillStyle = '#fff'; g.fillRect(w / 2 + 34, 64, 70, 36); g.fillStyle = '#111'; g.font = `24px ${FT}`; g.textAlign = 'center'; g.fillText('小森 R-7', w / 2 + 69, 90, 64); }); M.sh = toon(rig, { map: shT });
    const rows = [[.86, .118, .096], [.92, .112, .092], [1.0, .112, .090], [1.1, .124, .096], [1.18, .132, .096], [1.24, .120, .082], [1.28, .070, .060], [1.30, .046, .046]]; P.add(M.sh, loft(rows.map(([y, a, b]) => { const r = ell(0, y, 0, a, b, 32); return r.map((_, j) => [...r[(j + 16) % 32], j / 32]); })), (x, y) => ['chest', 'hips', sstep(1.12, .92, y)]);
    P.add(M.metal, tubeV([[1.28, .032], [1.40, .032]], 12), 'neck', 0x77838f);
    const bx = (a, b, c, p) => { const r = []; for (let i = 0; i <= 10; i++) { const y = -1 + i / 5, k = Math.pow(1 - Math.pow(Math.abs(y), p), 1 / p) * .12 + .88 * (Math.abs(y) < .999 ? 1 : .82); r.push(Array.from({ length: 28 }, (_, j) => { const q = j / 28 * 6.28319, s = Math.sin(q), t = Math.cos(q), m = Math.pow(Math.pow(Math.abs(s), 5) + Math.pow(Math.abs(t), 5), -1 / 5); return [s * m * a * k, y * b, t * m * c * k]; })); } return loft(r, { capB: true, capT: true }); };
    P.add(M.metal, H(bx(.135, .108, .105, 5)), 'head', 0xe7eef4); P.add(M.cloth, H(bx(.118, .090, .010, 6).translate(0, 0, .104)), 'head', 0x05080c); for (const s of [-1, 1]) P.add(M.metal, H(new THREE.CylinderGeometry(.036, .036, .03, 18).rotateZ(Math.PI / 2).translate(s * .146, 0, 0)), 'head', 0x0a5fd6);
    P.add(M.metal, H(new THREE.CylinderGeometry(.003, .004, .07, 6).translate(.07, .14, 0)), 'head', 0x77838f); P.add(M.glow, H(ellipsoid(.07, .18, 0, .011, .011, .011, 10)), 'head', 0xff4f9e);
    // 店员帽
    P.add(M.cloth, H(boxG(0, .118, 0, .200, .034, .160)), 'head', 0x0a4fb8); P.add(M.cloth, H(boxG(0, .106, .10, .180, .008, .07)), 'head', 0x0a4fb8);
    scr = tex(256, 192, () => { }); const sm = new THREE.Mesh(new THREE.PlaneGeometry(.222, .166), new THREE.MeshBasicMaterial({ map: scr, color: hdr(0xffffff, 1.8) })); sm.position.set(0, .12, .1165); B.head.add(sm);
    for (const s of [-1, 1]) { const x = s * W.shL.x, L = s > 0 ? 'L' : 'R'; P.add(M.cloth, tubeV([[1.12, .050], [1.17, .052], [1.23, .052], [1.27, .040], [1.285, .012]], 16).translate(x, 0, 0), 'sh' + L, 0xf2f7fb); P.add(M.metal, tubeV([[1.05, .026], [1.14, .028]], 12).translate(x, 0, 0), 'sh' + L, 0x9aa7b3); P.add(M.metal, ellipsoid(x, W.elL.y, 0, .034, .034, .034), 'el' + L, 0x3a444e); P.add(M.metal, tubeV([[.84, .022], [.92, .032], [1.02, .030]], 12).translate(x, 0, 0), 'el' + L, 0xe7eef4); P.add(M.glow, tubeV([[.853, .0245], [.858, .0245]], 12).translate(x, 0, 0), 'el' + L, 0x38d6ff); P.add(M.metal, ellipsoid(x, .80, 0, .020, .036, .030, 10), 'ha' + L, 0x3a444e); }
  } else {
    const insp = kind === 'insp', C0 = insp ? 0x12161c : 0x5a4632, C1 = insp ? 0x090b0e : 0x493826, HAT = insp ? 0x0f1318 : 0x2d241c; P.add(M.cloth, tubeV([[.52, .190, .170], [.62, .176, .156], [.78, .158, .138], [.95, .138, .115], [1.08, .150, .118], [1.18, .162, .118], [1.25, .142, .100], [1.29, .085, .075]], 28), (x, y) => ['chest', 'hips', sstep(1.14, .94, y)], C0); P.add(M.cloth, tubeV([[.93, .143, .120], [.931, .149, .126], [.965, .148, .125], [.966, .142, .119]], 28), 'hips', 0x241a12);
    P.add(M.cloth, tubeV([[1.24, .100, .086], [1.30, .104, .094], [1.375, .118, .108], [1.378, .108, .098], [1.30, .090, .080]], 26), 'chest', C1); P.add(M.cloth, boxG(0, 1.12, .118, .012, .30, .01), 'chest', 0x2a2018);
    P.add(M.metal, H(ellipsoid(0, 0, 0, .100, .125, .108, 22)), 'head', 0x7b8791); P.add(M.cloth, H(ellipsoid(0, .012, .030, .096, .030, .088, 20)), 'head', 0x06080a); P.add(M.glow, H(boxG(0, .014, .1165, .110, .010, .004)), 'head', insp ? 0x4fe6ff : 0xff8a2a); P.add(M.metal, H(boxG(0, -.075, .085, .070, .034, .03)), 'head', 0x4a545d); for (let i = -2; i <= 2; i++) P.add(M.cloth, H(boxG(i * .013, -.075, .101, .005, .022, .002)), 'head', 0x0a0c0f);
    P.add(M.cloth, H(tubeV([[.055, .175, .180], [.062, .180, .186], [.070, .120, .126], [.120, .108, .118], [.165, .098, .112], [.178, .060, .080]], 28)), 'head', HAT); P.add(M.cloth, H(ellipsoid(0, .166, 0, .094, .014, .108)), 'head', HAT); P.add(M.cloth, H(tubeV([[.072, .1215, .1275], [.098, .1165, .1235]], 28)), 'head', 0x0f0b08);
    for (const s of [-1, 1]) { const x = s * W.shL.x, L = s > 0 ? 'L' : 'R'; const y0 = .84; P.add(M.cloth, tubeV([[y0, .050], [.90, .054], [1.0, .056], [1.1, .057], [1.2, .064], [1.26, .052], [1.285, .015]], 16).translate(x * 1.08, 0, 0), seam('sh' + L, 'el' + L, W.elL.y, .045), C0); P.add(M.metal, ellipsoid(x, .795, 0, .022, .040, .034, 10), 'ha' + L, 0x5d6770); }
  }
  for (const s of [-1, 1]) { const L = s > 0 ? 'L' : 'R', x = s * W.hiL.x; P.add(M.cloth, tubeV([[.10, .058], [.2, .060], [.46, .064], [.7, .074], [.84, .076], [.87, .05]], 16).translate(x, 0, 0), seam('hi' + L, 'kn' + L, W.knL.y, .05), clerk ? 0x1a2230 : 0x25221f); P.add(M.cloth, ellipsoid(x, .045, .035, .050, .045, .110), 'an' + L, 0x0e0e12); }
  P.add(M.cloth, tubeV([[.78, .08, .07], [.82, .115, .092], [.92, .110, .090]], 22), 'hips', clerk ? 0x1a2230 : 0x25221f);
  P.build(root, skel, [M.glow]);
  const ch = new Animator(root, bones, B, skel, rig, M); let last = '';
  ch.setFace = (s, c = '#6fe6ff') => { if (!scr || last === s + c) return; last = s + c; const g = scr.userData.ctx; g.fillStyle = '#03070b'; g.fillRect(0, 0, 256, 192); g.fillStyle = c; g.font = `64px ${FD}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = c; g.shadowBlur = 14; g.fillText(s, 128, 100, 240); g.shadowBlur = 0; g.fillStyle = '#0006'; for (let y = 0; y < 192; y += 5) g.fillRect(0, y, 256, 2); scr.needsUpdate = true; };
  ch.setFace('^ _ ^'); return ch;
}
