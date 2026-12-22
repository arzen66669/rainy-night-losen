// 雨夜的滨城：马路 z 7.5..15.5，两侧人行道，电车轨道，霓虹峡谷，全息鲸鱼
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, tex, plane, glowMat, hdr, neonText, noiseFill, roundRect, rng, V, FT, FB, FD, clamp, damp, lerp } from './util.js';
import { wetGround, U, FOG_GLSL, L_FX } from './core.js';

export function buildCity(core, P, env) {
  const { scene } = core;
  const root = new THREE.Group(); scene.add(root);
  const B = new Batch(), N = new Batch();
  const R = rng(1935);
  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: .55, roughness: .6, ...o });
  const ct = { root, anim: [], tram: null };
  const add = (o) => { root.add(o); return o; };

  // ———— 天幕：烟尘、远处的光污染、闪电
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: U.time, flash: U.flash, dawn: U.dawn },
    vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }`,
    fragmentShader: `uniform float time,flash,dawn; varying vec3 d; ${FOG_GLSL}
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec3 v=normalize(d); vec2 p=v.xz/(abs(v.y)+.18)*1.4; float c=n(p+time*.02)*.5+n(p*2.3-time*.03)*.3+n(p*5.)*.2;
        vec3 col=cityFog(v,dawn)*(.65+c*.9)+vec3(.010,.018,.026)*c; col+=flash*c*c*vec3(.55,.7,1.)*(.3+v.y); gl_FragColor=vec4(col,1.); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; add(sky);

  // ———— 路面
  const road = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2b3036'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 16000, ['#3b4249', '#1d2125', '#4a5259', '#24292e'], 1, 5, .6);
    noiseFill(g, w, h, 60, ['#14171a'], 30, 160, .16, 5);
    g.strokeStyle = '#101214'; g.lineWidth = 2; const r = rng(6); for (let i = 0; i < 14; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - .5) * 90; y += (r() - .3) * 70; g.lineTo(x, y); } g.stroke(); }
  }, { repeat: true }); road.repeat.set(26, 8);
  const pave = tex(512, 512, (g, w, h) => {
    const r = rng(2); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 58 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v + 4},${v + 8})`; g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); }
    noiseFill(g, w, h, 5000, ['#6a737b', '#33393f'], 1, 4, .4);
  }, { repeat: true }); pave.repeat.set(120 / 2.4, 1);
  const gmat = (map) => wetGround(std({ map, roughness: .5, envMapIntensity: .3 }), false);
  const strip = (w, d, x, z, map, uy) => { const t = map.clone(); t.repeat.set(w / (map === road ? 5 : 2.4), d / (map === road ? 5 : 2.4)); t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), gmat(t)); m.rotation.x = -Math.PI / 2; m.position.set(x, -.004, z); m.receiveShadow = true; add(m); core.grounds.push(m); return m; };
  strip(150, 8, 0, 11.5, road); strip(150, 2.5, 0, 6.25, pave); strip(150, 3.2, 0, 17.1, pave); strip(150, 10, -82, 0, pave); strip(150, 10, 82, 0, pave); // 店两侧的空地
  P.fixed(0, -.5, 0, 160, 1, 60);
  const curb = std({ color: 0x59636c, roughness: .5 });
  for (const z of [7.5, 15.5]) B.box(curb, 0, .02, z, 150, .05, .16);
  const lineM = std({ color: 0xaeb7bd, roughness: .5, envMapIntensity: .4 }); const yel = std({ color: 0xc99a2a, roughness: .5 });
  for (let x = -46; x < 46; x += 3.2) { N.box(lineM, x, .004, 9.35, 1.5, .004, .10); N.box(lineM, x, .004, 13.75, 1.5, .004, .10); }
  { // 正对店门的斑马线：磨旧的漆，透出下面的积水
    const t = tex(512, 768, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#98a3aa'; for (let i = 0; i < 9; i++) g.fillRect(i * w / 9 + 6, 0, w / 9 * .56, h); g.globalCompositeOperation = 'destination-out'; const r = rng(77); for (let i = 0; i < 26000; i++) { const s = 1 + r() * r() * 3.4; g.globalAlpha = .15 + r() * .45; g.fillRect(r() * w, r() * h, s, s * (1 + r() * 2.2)); } for (let i = 0; i < 60; i++) { g.globalAlpha = .05 + r() * .08; const x = r() * w, y = r() * h; for (let k = 0; k < 14; k++) g.fillRect(x + (r() - .5) * 60, y + (r() - .5) * 130, 10 + r() * 26, 12 + r() * 60); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7.6), std({ map: t, transparent: true, opacity: .62, roughness: .35, envMapIntensity: .5, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(3.1, .004, 11.5); m.receiveShadow = true; add(m); core.noReflect.push(m);
  }
  N.box(yel, 0, .004, 7.72, 150, .004, .09);
  // 电车轨
  const rail = std({ color: 0xb8c4cc, roughness: .18, metalness: .95, envMapIntensity: 1.3 });
  for (const z of [10.78, 12.22]) { N.box(rail, 0, .008, z, 150, .012, .07); N.box(std({ color: 0x0a0b0d }), 0, .005, z + .07, 150, .008, .05); }

  // ———— 远处的楼：一个着色器画出所有窗户
  const bmat = new THREE.ShaderMaterial({
    uniforms: { time: U.time, flash: U.flash, dawn: U.dawn },
    vertexShader: `varying vec3 vW,vN; varying float vS; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vS=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float time,flash,dawn; varying vec3 vW,vN; varying float vS; ${FOG_GLSL}
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}
      void main(){ vec2 p=abs(vN.x)>.5?vW.zy:vW.xy; float s=fract(vS*.173); vec2 cs=mix(vec2(1.35,2.9),vec2(2.05,3.2),step(.5,s)); vec2 id=floor(p/cs+vS),f=fract(p/cs+vS);
        float r=h(id+floor(vS*10.)); float w=step(.14,f.x)*step(f.x,.86)*step(.28,f.y)*step(f.y,.82);
        float on=step(.70+.12*s,r); on*=mix(1.,step(.1,fract(time*.07+r*40.)),step(.95,r)); float tv=step(.982,r)*(.6+.4*sin(time*9.+r*90.)*sin(time*5.3));
        vec3 wc=mix(vec3(1.,.55,.22),vec3(.40,.85,1.),step(.6,fract(r*37.))); wc=mix(wc,vec3(1.,.2,.5),step(.93,fract(r*91.)));
        vec3 c=vec3(.016,.021,.027)*(.6+.8*h(floor(p*.6)))+vec3(.02,.03,.04)*step(.94,f.y);
        vec2 wf=(f-vec2(.14,.28))/vec2(.72,.54); float mull=1.-smoothstep(.0,.03,abs(wf.x-.5)-.012)*1.; mull=max(mull,1.-smoothstep(0.,.03,abs(wf.y-.68)-.014)); float cur=step(fract(r*53.),.55)*(step(wf.x,.12+.34*fract(r*71.))+step(1.-(.10+.36*fract(r*29.)),wf.x)); float fold=.55+.45*sin(wf.x*62.+r*40.); float grad=.42+.75*wf.y+.9*smoothstep(.86,.97,wf.y)*step(.3,fract(r*17.)); float ppl=step(.9,fract(r*117.))*step(length((wf-vec2(.3+.4*fract(r*7.),.46))*vec2(1.,1.5)),.11)+step(.9,fract(r*117.))*step(abs(wf.x-(.3+.4*fract(r*7.))),.15)*step(wf.y,.34);
        float inL=grad*(1.-.80*mull)*mix(1.,.42*fold,min(cur,1.))*(1.-.85*min(ppl,1.)); c+=w*(on*wc*inL*(.20+.70*fract(r*13.))+tv*vec3(.3,.6,1.)*(1.-mull)+(1.-on)*vec3(.006,.014,.020)*(1.-mull*.6));
        float band=step(.985,h(vec2(floor(p.y/9.),floor(vS*3.)))); c+=band*step(.9,fract(p.y/9.))*mix(vec3(.1,.9,1.),vec3(1.,.2,.55),s)*1.8;
        if(vN.y>.5) c=vec3(.008,.012,.016);
        c+=flash*.05*max(vN.z,.2)*vec3(.6,.8,1.);
        vec3 v=vW-cameraPosition; float d=length(v); float k=1.-exp(-pow(d*.0190,1.45)); c+=dawn*vec3(.030,.036,.050)*(.6+.6*max(vN.x,0.)); c=mix(c,cityFog(v,dawn)*1.05,clamp(k,0.,.97)); gl_FragColor=vec4(c,1.); }`,
  });
  const blds = [];
  const bl = (x, z, w, d, h, y = 0) => blds.push([x, y + h / 2, z, w, h, d]);
  // 店所在的楼 + 左右邻居
  bl(0, .4, 15, 9, 24, 4.1); bl(-17.5, -1.2, 13, 11.6, 30, 3.9); bl(17.2, -1.2, 14, 11.6, 22, 3.9);
  for (let i = 0, x = -62; i < 12; i++) { const w = 8 + R() * 6; if (Math.abs(x) > 24) bl(x, -3, w, 14, 16 + R() * 34); x += w + .3; }
  // 对街
  for (let x = -66; x < 66;) { const w = 7 + R() * 7; bl(x + w / 2, 24.8, w - .2, 12.2, 15 + R() * 30, 3.9); if (R() > .5) bl(x + w / 2 + R() * 2, 25.4, w * .6, 9, 34 + R() * 26, 3.9); x += w; }
  // 天际线
  for (let i = 0; i < 90; i++) { const a = R() * 6.283, r = 70 + R() * 190, h = 30 + R() * R() * 170, w = 10 + R() * 22; const x = Math.cos(a) * r, z = 8 + Math.sin(a) * r * .9; if (Math.abs(z - 11) < 14 && Math.abs(x) < 150) continue; bl(x, z, w, 10 + R() * 18, h); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bl(s * (120 + i * 16), 4 + (i % 3) * 9, 13, 10, 50 + R() * 90);
  const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bmat, blds.length); const m4 = new THREE.Matrix4();
  blds.forEach((b, i) => bm.setMatrixAt(i, m4.makeScale(b[3], b[4], b[5]).setPosition(b[0], b[1], b[2]))); bm.frustumCulled = false; add(bm);
  P.fixed(0, 2, 23.9, 150, 6, 10); P.fixed(-15.5, 2, -1.2, 16.3, 6, 11.6); P.fixed(15.5, 2, -1.2, 16.3, 6, 11.6);

  // ———— 霓虹招牌
  const sign = (str, sub, w, h, x, y, z, ry, col, k = 2.2, o = {}) => {
    const W = Math.round(256 * Math.min(4, Math.max(1, w / h))), H = Math.round(256 * Math.min(4, Math.max(1, h / w)));
    const t = tex(W, H, (g) => {
      g.fillStyle = o.bg || '#07090d'; g.fillRect(0, 0, W, H);
      if (o.solid) { g.fillStyle = o.solid; g.fillRect(6, 6, W - 12, H - 12); g.fillStyle = o.fg || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = [...str].length; if (h > w) { const s = Math.min(W * .74, (H * (sub ? .84 : .94)) / n * .95); g.font = `${s}px ${FT}`; [...str].forEach((c, i) => g.fillText(c, W / 2, H * (sub ? .46 : .5) + (i - (n - 1) / 2) * s * 1.04)); if (sub) { g.font = `700 ${W * .13}px ${FB}`; g.fillText(sub, W / 2, H * .94, W * .9); } } else { g.font = `${H * (sub ? .56 : .7)}px ${FT}`; g.fillText(str, W / 2, H * (sub ? .40 : .52), W * .92); if (sub) { g.font = `700 ${H * .17}px ${FB}`; g.fillText(sub, W / 2, H * .82, W * .9); } } } else {
        const n = [...str].length; g.strokeStyle = o.rim || col; g.lineWidth = 5; g.shadowColor = o.rim || col; g.shadowBlur = 18; roundRect(g, 12, 12, W - 24, H - 24, 14); g.stroke(); g.shadowBlur = 0;
        if (h > w) { const s = Math.min(W * .66, (H * .86) / n * .94); neonText(g, str, W / 2, H * .5 - (n - 1) / 2 * s * 1.06, s, col, { vertical: true }); } else { const s = Math.min(H * .60, W * .84 / n); neonText(g, str, W / 2, H * (sub ? .42 : .52), s, col); if (sub) neonText(g, sub, W / 2, H * .80, H * .15, o.rim || col, { font: FB, weight: '700' }); }
      }
      noiseFill(g, W, H, 90, ['#000'], 2, 30, .22, (x * 7 + y * 13) | 0);
    });
    const mt = glowMat(t, k); const m = plane(w, h, mt, x, y, z, ry); add(m);
    const n = V(Math.sin(ry), 0, Math.cos(ry)); B.box(o.box || dark, x - n.x * .09, y, z - n.z * .09, w + .08, h + .08, .16, { ry });
    if (o.dbl) { const b = plane(w, h, mt, x - n.x * .18, y, z - n.z * .18, ry + Math.PI); add(b); }
    if (o.flick) ct.anim.push((t) => { const q = Math.sin(t * o.flick * 31) * Math.sin(t * 7.3 + x) > .55 || t % (5 + o.flick) < .22; mt.color.setScalar(k * (q ? .18 : 1)); });
    return m;
  };
  const dark = std({ color: 0x101419, roughness: .5, metalness: .4 }), conc = std({ color: 0x3a434b, roughness: .85 }), brick = std({ color: 0x4a2f2a, roughness: .9 }), met = std({ color: 0x6d7983, roughness: .4, metalness: .7 });
  const amber = new THREE.MeshBasicMaterial({ color: hdr(0xff8a30, 2.4) }), red = new THREE.MeshBasicMaterial({ color: hdr(0xff2438, 3) }), cy = new THREE.MeshBasicMaterial({ color: hdr(0x38d6ff, 3) }), pk = new THREE.MeshBasicMaterial({ color: hdr(0xff3f9c, 3) }), warm = new THREE.MeshBasicMaterial({ color: hdr(0xffc27a, 1.8) });

  // 对街铺面
  const shops = [
    ['老虎滩记忆诊所', '买 · 卖 · 忘', '#39e0ff', 'x'], ['海鲜大排档', '焖子 · 烤生蚝', '#ff5a2a', 'o'], ['КАФЕ МОРЕ', '俄罗斯风情街分号', '#ffb03a', 'o'], ['义体维修', '手 · 眼 · 心', '#ff3f9c', 'x'], ['黑石礁旅馆', 'HOTEL', '#b45cff', 'o'], ['电子宠物', '会梦见电子羊', '#5affa0', 'o'], ['星海造梦', '第一晚免费', '#ff3f6a', 'x'], ['棋牌', '通宵', '#ffd23a', 'x'], ['港湾当铺', '收旧记忆', '#39a0ff', 'o'],
  ];
  let sx = -34;
  shops.forEach(([a, b, c, t], i) => {
    const w = 6.6 + (i % 3) * 1.1, x = sx + w / 2, z = 18.75; sx += w + .25;
    B.box(i % 2 ? conc : brick, x, 2.0, z + .4, w, 4.0, .8); B.box(dark, x, 3.95, z - .25, w, .12, 1.2);
    sign(a, b, Math.min(w - .5, 5.6), 1.05, x, 3.25, z - .12, Math.PI, c, 2.1, { flick: i === 3 || i === 6 ? 1.3 + i * .2 : 0 });
    if (t === 'o') { // 亮着的橱窗
      const wt = tex(512, 256, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#ffcf8a'); q.addColorStop(1, '#8a3a14'); g.fillStyle = i % 2 ? '#0f3a44' : q; g.fillRect(0, 0, W, H); const r = rng(i + 40); for (let k = 0; k < 40; k++) { g.fillStyle = `hsla(${r() * 360},70%,${25 + r() * 45}%,.8)`; g.fillRect(r() * W, H * .35 + r() * H * .5, 10 + r() * 34, 12 + r() * 50); } g.fillStyle = '#0009'; for (let k = 0; k < 5; k++) { const x = r() * W; g.beginPath(); g.arc(x, H * .46, 20, 0, 7); g.fill(); g.fillRect(x - 27, H * .52, 54, H); } g.fillStyle = '#0a0c10'; for (let k = 0; k <= 4; k++) g.fillRect(k * W / 4 - 5, 0, 10, H); });
      add(plane(w - .9, 2.1, glowMat(wt, .75), x, 1.35, z - .02, Math.PI));
    } else { // 卷帘门 + 涂鸦
      const st = tex(512, 256, (g, W, H) => { g.fillStyle = '#3b454d'; g.fillRect(0, 0, W, H); g.fillStyle = '#20272d'; for (let y = 0; y < H; y += 11) g.fillRect(0, y, W, 4); g.save(); g.translate(W / 2, H * .56); g.rotate(-.06); g.font = `110px ${FT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#0a0c0f'; const s = ['别睡', '更多人类', '记得我吗', '雨会停'][i % 4]; g.strokeText(s, 0, 0, W * .9); g.fillStyle = c; g.fillText(s, 0, 0, W * .9); g.restore(); });
      add(plane(w - .9, 2.2, std({ map: st, roughness: .45, metalness: .3 }), x, 1.3, z - .02, Math.PI));
    }
    // 空调外机、水管、窗沿
    for (let k = 0; k < 3; k++) { const ax = x - w / 2 + .9 + R() * (w - 1.8), ay = 5.2 + k * 2.9 + R(); B.box(met, ax, ay, z - .1, .85, .58, .42); B.cyl(dark, ax + .1, ay, z - .33, .20, .03, { rx: Math.PI / 2 }); }
    B.cyl(met, x - w / 2 + .2, 7, z - .1, .05, 14); for (let y = 6.6; y < 17; y += 3.1) { B.box(conc, x, y, z - .2, w * .86, .1, .75); for (let q = -4; q <= 4; q++) B.box(dark, x + q * w * .1, y + .42, z - .55, .025, .8, .025); B.box(dark, x, y + .82, z - .55, w * .86, .03, .03); }
  });
  // 竖招
  [['大排档', -29, 8.5, '#ff5a2a', 4], ['旅馆', -20.5, 9.8, '#b45cff', 3], ['记忆当铺', -13.5, 8.2, '#39e0ff', 5], ['ホテル', -6.4, 11, '#ff3f9c', 4], ['造梦', 1.4, 8.6, '#ffb03a', 3.2], ['卡拉永远', 8.3, 10.2, '#ff3f6a', 5.2], ['义眼', 14.6, 8.4, '#39e0ff', 3], ['麻辣烫', 21.5, 9.4, '#ff4a2a', 4.2], ['网吧', 28, 8.4, '#5affa0', 3]].forEach(([s, x, y, c, h], i) => sign(s, '', 1.15, h, x, y, 17.7, Math.PI / 2 * (x < 0 ? 1 : -1), c, 2.3, { dbl: 1, flick: i === 4 ? 1.7 : 0 }));
  [[-33.8, pk, 13], [-20.2, cy, 17], [-6.9, amber, 11], [.0, cy, 20], [6.6, pk, 15], [20.4, amber, 18], [27.2, cy, 12]].forEach(([x, m, h]) => { N.box(m, x, 5.5 + h / 2, 18.62, .07, h, .07); N.box(m, x + .35, 5.5 + h * .32, 18.62, .035, h * .64, .035); });
  // 己侧邻居：左边面摊，右边药局
  sign('24H 药局', '止痛 · 断梦 · 创可贴', 5.4, 1.0, 11.6, 3.35, 4.72, 0, '#5affa0', 2.1); sign('钟表修理', '时间无法修理', 4.6, .9, 18.4, 3.3, 4.72, 0, '#ffb03a', 1.9, { flick: 2.1 });
  B.box(conc, 15.5, 1.95, 4.4, 16.4, 3.9, .3); B.box(conc, -15.5, 1.95, 4.4, 16.4, 3.9, .3);
  for (const [x, w] of [[10.6, 3.4], [18.4, 4]]) add(plane(w, 2.2, std({ map: tex(512, 256, (g, W, H) => { g.fillStyle = '#39434b'; g.fillRect(0, 0, W, H); g.fillStyle = '#1e252b'; for (let y = 0; y < H; y += 11) g.fillRect(0, y, W, 4); }), roughness: .4, metalness: .4 }), x, 1.3, 4.56));
  sign('按', '', .9, .9, 13.5, 2.1, 4.6, 0, '#ff3f9c', 2);
  // 自动售货机
  [[8.55, '#0a5fd6'], [9.5, '#b3140f']].forEach(([x, c]) => { B.box(std({ color: c, roughness: .35 }), x, .95, 5.0, .9, 1.9, .75); add(plane(.8, 1.75, glowMat(tex(256, 560, (g, w, h) => { g.fillStyle = '#eaf6ff'; g.fillRect(0, 0, w, h); const r = rng(x * 10 | 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { g.fillStyle = `hsl(${r() * 360},75%,45%)`; g.fillRect(16 + j * 39, 26 + i * 92, 26, 60); g.fillStyle = '#c9d6e0'; g.fillRect(16 + j * 39, 20 + i * 92, 26, 8); } g.fillStyle = c; g.fillRect(0, 400, w, 160); g.fillStyle = '#fff'; g.font = `54px ${FT}`; g.textAlign = 'center'; g.fillText('自动贩卖', w / 2, 462); g.fillStyle = '#0a0d11'; g.fillRect(30, 492, w - 60, 46); }), 1.0), x, .98, 5.38)); P.fixed(x, .95, 5.0, .9, 1.9, .75); });

  // ———— 面摊（向白龙面馆致敬）
  {
    const x = -11.2, z = 6.0; const wood = std({ color: 0x4a2c1c, roughness: .6 });
    B.box(wood, x, .5, z, 3.6, 1.0, .5); B.box(std({ color: 0x9b6a3c, roughness: .3 }), x, 1.02, z + .05, 3.8, .05, .7); P.fixed(x, .52, z, 3.8, 1.05, .6);
    B.box(std({ color: 0x7a1c14, roughness: .7 }), x, 2.62, z + .1, 4.2, .06, 2.0, { rx: .12 }); for (const a of [-1, 1]) for (const b of [-.7, .8]) B.cyl(met, x + a * 1.95, 1.3, z + b, .025, 2.6);
    sign('焖子 海味面', '五十年老汤', 3.9, .72, x, 3.02, z + .98, 0, '#ff4a2a', 1.9); add(plane(3.6, 1.15, glowMat(tex(720, 230, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#ffc27a'); q.addColorStop(1, '#6a2208'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = '#2a0c04'; for (let k = 0; k < 7; k++) { g.fillStyle = '#f6e6c4'; g.fillRect(22 + k * 99, 22, 78, 142); g.fillStyle = '#8a1c10'; g.font = `38px ${FT}`; g.textAlign = 'center'; [...['焖子', '海味', '鲅鱼', '烤冷', '海肠', '冰啤', '老汤'][k]].forEach((c, i) => g.fillText(c, 61 + k * 99, 72 + i * 48)); } g.fillStyle = '#1a0803'; g.fillRect(0, 186, W, 44); }), .9), x, 1.72, 4.60)); B.box(amber, x, 2.40, z - .3, 3.2, .03, .06);
    for (let i = 0; i < 5; i++) { const lx = x - 1.7 + i * .85; const l = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), new THREE.MeshBasicMaterial({ color: hdr(0xff5a24, 2.2) })); l.scale.y = 1.2; l.position.set(lx, 2.20, z + 1.0); add(l); ct.anim.push((t) => { l.position.x = lx + Math.sin(t * 1.3 + i) * .02; l.rotation.z = Math.sin(t * 1.3 + i) * .08; }); }
    for (let i = 0; i < 3; i++) { B.cyl(met, x - 1.1 + i * 1.1, .92 + .3, z - .1, .19, .32, { seg: 16 }); }
    for (let i = 0; i < 4; i++) { B.cyl(dark, x - 1.35 + i * .9, .3, z + .85, .14, .6, { seg: 12 }); P.fixed(x - 1.35 + i * .9, .3, z + .85, .26, .6, .26); }
    ct.stall = { x, z };
  }

  // ———— 电线杆、路灯、乱线
  const poles = [-24, -14.6, -7.8, 7.9, 17, 26];
  for (const x of poles) {
    B.cyl(conc, x, 4.2, 7.1, .11, 8.4, { r2: .08 }); P.fixed(x, 2, 7.1, .2, 4, .2); B.box(met, x, 7.6, 7.1, .1, .1, 2.0); B.box(met, x, 6.9, 7.1, .1, .1, 1.5); B.box(met, x, 6.0, 7.3, .5, .7, .4);
    B.box(met, x, 6.6, 7.9, .07, .07, 1.7); B.box(warm, x, 6.55, 8.6, .22, .05, .6);
  }
  const wire = new THREE.MeshBasicMaterial({ color: 0x030405 });
  for (let i = 0; i < poles.length - 1; i++) for (const [y, z] of [[7.6, 6.2], [7.6, 7.0], [7.6, 8.0], [6.9, 6.5], [6.9, 7.7]]) { const a = poles[i], b = poles[i + 1]; N.tube(wire, [[a, y, z], [(a + b) / 2, y - .5 - R() * .5, z], [b, y, z]], .013, 14, 4); }
  for (let i = 0; i < 9; i++) { const x = -26 + i * 6.3; N.tube(wire, [[x, 7.3, 7.1], [x + 1, 6.2 + R(), 12], [x + 2 - R() * 4, 8 + R() * 3, 18.4]], .012, 16, 4); }
  for (const z of [11.5]) N.tube(wire, [[-75, 5.4, z], [0, 5.3, z], [75, 5.4, z]], .016, 20, 4);

  // 可以踢的东西：垃圾袋、路锥、纸箱、啤酒筐
  const C = P.R.ColliderDesc;
  const bagM = std({ color: 0x0c0f13, roughness: .28, envMapIntensity: 1.1 });
  const bagG = new THREE.IcosahedronGeometry(.27, 3); { const p = bagG.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + .10 * Math.sin(v.x * 26) * Math.sin(v.y * 21 + 1) * Math.cos(v.z * 23); v.multiplyScalar(k); if (v.y > .18) { v.x *= .5; v.z *= .5; v.y += .06; } p.setXYZ(i, v.x, v.y * .82, v.z); } bagG.computeVertexNormals(); }
  [[7.0, 5.2], [6.5, 5.45], [6.85, 5.75], [-7.6, 5.0], [-8.1, 5.4], [-7.5, 5.65]].forEach(([x, z], i) => { const m = new THREE.Mesh(bagG, bagM); m.castShadow = true; P.addProp(m, [C.ball(.215)], x, .216, z, i * 1.7, { mass: 2.2, damp: 2.2, snd: 'soft' }); });
  const coneT = tex(64, 128, (g, w, h) => { g.fillStyle = '#ff5a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f7f9'; g.fillRect(0, 34, w, 26); g.fillRect(0, 80, w, 18); });
  [[1.0, 8.1], [5.3, 8.1], [-13.8, 8.3], [14.5, 8.4], [15.2, 9.2]].forEach(([x, z]) => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.CylinderGeometry(.03, .15, .62, 16), std({ map: coneT, roughness: .5, emissive: 0xff5a1a, emissiveIntensity: .18 })); const b = new THREE.Mesh(new THREE.BoxGeometry(.38, .04, .38), dark); b.position.y = -.31; g.add(a, b); g.traverse(o => o.castShadow = true); P.addProp(g, [C.cone(.31, .15), C.cuboid(.19, .02, .19).setTranslation(0, -.31, 0)], x, .331, z, .3, { mass: 1.4, snd: 'pet' }); });
  const cardT = tex(128, 128, (g, w, h) => { g.fillStyle = '#a9804f'; g.fillRect(0, 0, w, h); noiseFill(g, w, h, 200, ['#8c663a', '#bd9565'], 2, 20, .3); g.fillStyle = '#d9c6a0'; g.fillRect(0, 56, w, 14); g.fillStyle = '#5a3c1c'; g.font = `26px ${FT}`; g.fillText('易碎', 12, 42); g.fillText('↑↑', 84, 114); });
  const crateT = tex(256, 128, (g, w, h) => { g.fillStyle = '#e09a12'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a4a04'; for (let i = 0; i < 6; i++) g.fillRect(12 + i * 40, 70, 28, 44); g.fillStyle = '#fff'; g.font = `42px ${FT}`; g.textAlign = 'center'; g.fillText('老虎滩', w / 2, 48); });
  const bx = (t, w, h, d, x, y, z, ry, mass) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std({ map: t, roughness: .7 })); m.castShadow = m.receiveShadow = true; P.addProp(m, [C.cuboid(w / 2, h / 2, d / 2)], x, y, z, ry, { mass, snd: t === cardT ? 'soft' : 'pet' }); };
  [[-7.2, .2, 6.6, .2], [-7.25, .6, 6.62, .5], [-7.7, .2, 6.75, -.1]].forEach(([x, y, z, r]) => bx(cardT, .5, .398, .4, x, y, z, r, 1.6));
  [[7.5, .145, 6.45, 0], [7.5, .436, 6.45, .06], [7.5, .727, 6.46, -.05], [8.0, .145, 6.5, .3]].forEach(([x, y, z, r]) => bx(crateT, .44, .29, .32, x, y, z, r, 4));

  // ———— 停着的车
  const car = (x, z, dir, body, light) => {
    const s = new THREE.Shape(); s.moveTo(-2.15, .32); s.lineTo(-2.2, .72); s.lineTo(-1.5, .92); s.lineTo(-.75, 1.36); s.lineTo(.75, 1.38); s.lineTo(1.75, .98); s.lineTo(2.2, .86); s.lineTo(2.15, .32); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: .12, bevelThickness: .16, bevelSegments: 2 }); g.translate(0, 0, -.75);
    const bm2 = std({ color: body, roughness: .16, metalness: .6, envMapIntensity: 1.5 }); const ry = dir > 0 ? 0 : Math.PI;
    B.at(bm2, g, x, 0, z, 0, ry, 0);
    const gl = std({ color: 0x05080b, roughness: .04, metalness: .3, envMapIntensity: 1.8 }); for (const q of [-1, 1]) { const gg = new THREE.Shape(); gg.moveTo(-1.3, .95); gg.lineTo(-.7, 1.3); gg.lineTo(.7, 1.32); gg.lineTo(1.5, 1.0); gg.closePath(); B.at(gl, new THREE.ExtrudeGeometry(gg, { depth: .02, bevelEnabled: false }), x, 0, z + q * .915 - .01, 0, ry, 0); }
    for (const a of [-1.38, 1.38]) for (const b of [-.82, .82]) B.cyl(dark, x + a, .33, z + b, .33, .24, { rx: Math.PI / 2, seg: 18 });
    B.box(light, x - dir * 2.31, .74, z, .03, .05, 1.7); B.box(light === red ? red : cy, x + dir * 2.31, .8, z, .03, .03, 1.7); B.box(pk, x, .24, z - .92, 3.0, .02, .02); B.box(pk, x, .24, z + .92, 3.0, .02, .02);
    P.fixed(x, .7, z, 4.5, 1.4, 1.8);
  };
  car(-4.3, 8.65, 1, 0x182028, red); car(11.6, 8.7, 1, 0x7a1010, red); car(-19, 14.5, -1, 0x2a3540, red); car(20.5, 14.4, -1, 0x0d2a30, red);
  // 边界：施工围挡 + 雾
  for (const s of [-1, 1]) { P.fence(s * 20.5, 1.5, 11, .3, 3, 14); for (let i = 0; i < 5; i++) { B.box(std({ color: 0xd9a21a, roughness: .5 }), s * 21.3, .75, 8.2 + i * 1.65, .06, .28, 1.5); B.box(dark, s * 21.3, .45, 8.2 + i * 1.65, .05, .9, .06); B.box(red, s * 21.3, 1.0, 8.2 + i * 1.65, .09, .09, .09); } }
  P.fence(0, 1.5, 18.7, 60, 3, .2);

  B.flush(root, { cast: false }); N.flush(root, { cast: false });

  // ———— 巨幅广告屏
  const bigT = tex(512, 768, () => { }); let bn = 0;
  const big = plane(9, 13.5, glowMat(bigT, 1.7), 12.5, 21, 18.5, Math.PI); add(big);
  ct.anim.push((t) => {
    if (t < bn) return; bn = t + .1; const g = bigT.userData.ctx, w = 512, h = 768; const ph = Math.floor(t / 9) % 3, u = (t % 9) / 9;
    const q = g.createLinearGradient(0, 0, 0, h);
    if (ph === 0) { q.addColorStop(0, '#ff7a2a'); q.addColorStop(1, '#3a0a1a'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9c2'; g.beginPath(); g.arc(w / 2, h * .36 + u * 30, 150, 0, 7); g.fill(); g.fillStyle = '#1a0810'; g.beginPath(); g.moveTo(0, h * .55); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * .53 + Math.sin(x * .03 + t) * 12); g.lineTo(w, h); g.lineTo(0, h); g.fill(); neonText(g, '黑礁世涛', w / 2, h * .70, 104, '#ffb03a'); g.fillStyle = '#ffe9c2'; g.font = `700 32px ${FB}`; g.textAlign = 'center'; g.fillText('潮水退了，再喝一杯', w / 2, h * .82); }
    else if (ph === 1) { q.addColorStop(0, '#02222e'); q.addColorStop(1, '#0a6a80'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h * .38); const op = Math.min(1, Math.abs(Math.sin(t * .7)) * 1.6); g.fillStyle = '#e9fbff'; g.beginPath(); g.ellipse(0, 0, 205, 98 * op + 3, 0, 0, 7); g.fill(); g.clip(); g.fillStyle = '#ff8a2a'; g.beginPath(); g.arc(Math.sin(t) * 34, 0, 82, 0, 7); g.fill(); g.fillStyle = '#04121a'; g.beginPath(); g.arc(Math.sin(t) * 34, 0, 38, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(Math.sin(t) * 34 + 26, -26, 15, 0, 7); g.fill(); g.restore(); neonText(g, '你是真的吗', w / 2, h * .70, 88, '#39e0ff'); g.fillStyle = '#e9fbff'; g.font = `700 30px ${FB}`; g.textAlign = 'center'; g.fillText('港湾义眼 · 免费共情测试', w / 2, h * .82); }
    else { q.addColorStop(0, '#2a0a4a'); q.addColorStop(1, '#ff3f8f'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${190 + i % 60},230,.85)`; const x = (i * 83 + t * 30) % w, y = (i * 131 + t * 60) % h; g.save(); g.translate(x, y); g.rotate(t + i); g.beginPath(); g.ellipse(0, 0, 13, 7, 0, 0, 7); g.fill(); g.restore(); } neonText(g, '离开地球', w / 2, h * .40, 108, '#ff9ad0'); neonText(g, '新大连号召你', w / 2, h * .56, 66, '#ffffff'); g.fillStyle = '#fff'; g.font = `700 30px ${FB}`; g.fillText('殖民舰 每晚 23:50', w / 2, h * .70); }
    g.fillStyle = '#0003'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2); bigT.needsUpdate = true;
  });

  // ———— 全息：鲸鱼 + 友好广场的水晶球
  const holo = (c1, c2, whale) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: U.time, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } },
    vertexShader: `uniform float time; varying vec3 vN,vW,vP; void main(){ vec3 p=position; ${whale ? 'float k=smoothstep(3.,-9.,p.x); p.y+=sin(time*.9+p.x*.30)*(.18+k*1.5); p.z+=sin(time*.45+p.x*.12)*k*.6; if(abs(p.z)>1.7&&p.x>-6.) p.y+=sin(time*.9+.6)*(abs(p.z)-1.7)*.42;' : ''} vP=position; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float time; uniform vec3 c1,c2; varying vec3 vN,vW,vP; void main(){ vec3 v=normalize(cameraPosition-vW); float f=pow(1.-abs(dot(normalize(vN),v)),2.2); float sl=.55+.45*sin(vW.y*26.-time*5.); float gl=step(.985,fract(sin(floor(vW.y*3.)+floor(time*9.))*437.));
      float grid=smoothstep(.93,1.,sin(vP.x*9.))+smoothstep(.95,1.,sin(vP.y*11.)); vec3 c=mix(c1,c2,clamp(vP.y*.25+.5+.3*sin(time*.4),0.,1.)); float d=length(cameraPosition-vW); gl_FragColor=vec4(c*(f*1.5+.10+grid*.10)*sl*(1.+gl*1.5)*exp(-d*.010),1.); }`,
  });
  {
    // 身体沿 x 放样，头朝 +x
    const prof = [[8, .05, .0], [7.6, .75, -.1], [6.6, 1.35, -.12], [5, 1.75, -.1], [3, 1.95, 0], [1, 1.85, .05], [-1.5, 1.5, .12], [-4, 1.0, .2], [-6.4, .52, .28], [-8.2, .24, .32], [-9, .12, .34]];
    const pos = [], idx = [], S = 26; prof.forEach(([x, r, y]) => { for (let j = 0; j <= S; j++) { const a = j / S * 6.2832; const b = Math.sin(a) < 0 ? .86 : 1; pos.push(x, y + Math.sin(a) * r * b, Math.cos(a) * r * 1.04); } }); for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const fin = (p) => { const o = pos.length / 3; p.forEach(v => pos.push(...v)); for (let i = 1; i < p.length - 1; i++) idx.push(o, o + i, o + i + 1); };
    for (const s of [-1, 1]) { fin([[4.2, -.9, s * 1.5], [3.4, -1.5, s * 3.2], [1.9, -1.9, s * 5.2], [1.5, -1.8, s * 5.0], [2.4, -1.0, s * 1.6]]); fin([[-8.4, .34, 0], [-9.6, .45, s * 1.6], [-10.9, .55, s * 3.0], [-10.6, .5, s * 2.0], [-9.9, .42, s * .6], [-9.5, .4, 0]]); }
    fin([[-3.6, 1.3, 0], [-4.8, 2.0, 0], [-5.2, 1.9, 0], [-5.4, .8, 0]]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const w = new THREE.Mesh(g, holo(0x18b8ff, 0xb060ff, true)); w.frustumCulled = false; w.scale.setScalar(1.15); add(w); ct.whale = w;
    ct.anim.push((t) => { const u = t * .045; w.position.set(Math.sin(u) * 30, 15.5 + Math.sin(t * .21) * 1.8, 12.6 + Math.sin(u * 2) * 2.2); const dx = Math.cos(u), dz = Math.cos(u * 2) * .147; w.rotation.y = Math.atan2(-dz, dx); w.rotation.z = Math.cos(t * .21) * .06; });
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(13, 4), holo(0xff7a2a, 0xffc05a, false)); ball.position.set(-96, 26, 30); add(ball); ct.anim.push((t) => { ball.rotation.y = t * .1; });
    const ringT = plane(26, 4, glowMat(tex(1024, 158, (g2, W, H) => neonText(g2, '友好广场 · 水晶球不眠', W / 2, H / 2, 92, '#ffb03a')), 1.6, { transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), -94, 8, 30, Math.PI / 2); add(ringT);
  }

  // ———— 飞行车
  const glowT = tex(64, 64, (g, w, h) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, '#ffffff88'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const spr = (c, k, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: hdr(c, k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true })); m.scale.setScalar(s); return m; };
  const beamT = tex(64, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - y / h, u = Math.abs(x / w - .5) * 2; const a = Math.pow(Math.max(0, 1 - u), 1.5) * Math.pow(v, 1.6); const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * a; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); });
  const beam = (c, k, w, l) => { const g = new THREE.Group(); for (let i = 0; i < 2; i++) { const geo = new THREE.PlaneGeometry(w, l); const p = geo.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) > 0) p.setX(j, p.getX(j) * .12); geo.translate(0, -l / 2, 0); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: beamT, color: hdr(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.rotation.y = i * Math.PI / 2; g.add(m); } return g; };
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(), cop = i === 0 || i === 5; const b = new THREE.Mesh(new THREE.BoxGeometry(3.2, .7, 1.7), std({ color: 0x0c1116, roughness: .3, metalness: .7 })); g.add(b); const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, .5, 1.4), std({ color: 0x05070a, roughness: .1 })); cab.position.set(.3, .5, 0); g.add(cab);
    for (const s of [-1, 1]) { const f = spr(0xcfeaff, 5, 1.5); f.position.set(1.8, 0, s * .6); g.add(f); const r = spr(0xff2438, 4, 1.0); r.position.set(-1.7, 0, s * .6); g.add(r); }
    const un = spr(0xff8a30, 2, 1.7); un.position.y = -.5; g.add(un); const bmn = beam(0x9fd0ff, .30, 4.5, 15); bmn.rotation.z = Math.PI / 2 - .25; bmn.position.x = 1.8; g.add(bmn);
    let l1, l2; if (cop) { l1 = spr(0xff2438, 9, 2.2); l2 = spr(0x2a6aff, 9, 2.2); l1.position.set(.3, .95, .5); l2.position.set(.3, .95, -.5); g.add(l1, l2); }
    const dir = i % 2 ? 1 : -1, y = 13 + (i * 5.3) % 30, z = 8 + (i * 7.7) % 9 + (i % 3 === 2 ? 34 : 0), sp = 9 + (i * 3.1) % 9, off = i * 47; g.rotation.y = dir > 0 ? 0 : Math.PI; add(g);
    ct.anim.push((t) => { const x = ((t * sp + off) % 260) - 130; g.position.set(x * dir, y + Math.sin(t * .6 + i) * .5, z); if (cop) { const q = Math.sin(t * 11) > 0; l1.visible = q; l2.visible = !q; } });
  }
  // 探照灯
  for (const [x, z, s] of [[-46, 62, .21], [60, 74, -.17]]) { const b = beam(0x8fd8ff, .22, 16, 150); b.position.set(x, 10, z); add(b); ct.anim.push((t) => { b.rotation.set(Math.PI + Math.sin(t * s) * .35 - .25, 0, Math.cos(t * s * 1.4) * .5); }); }

  // ———— 蒸汽
  const puff = tex(128, 128, (g, w, h) => { const r = rng(5); for (let i = 0; i < 26; i++) { const x = 64 + (r() - .5) * 54, y = 64 + (r() - .5) * 54, q = g.createRadialGradient(x, y, 0, x, y, 34); q.addColorStop(0, '#ffffff1c'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, w, h); } });
  const steam = (x, y, z, c, n, h, s, k = .5) => { for (let i = 0; i < n; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: c, transparent: true, depthWrite: false, opacity: 0 })); m.layers.set(L_FX); add(m); const o = i / n, r = R() * 9; ct.anim.push((t) => { const u = (t * .13 + o) % 1; m.position.set(x + Math.sin(u * 5 + r) * .25 + u * .5, y + u * h, z + Math.cos(u * 4 + r) * .2); m.scale.setScalar(s * (.3 + u * 1.3)); m.material.opacity = Math.sin(u * Math.PI) * k; m.material.rotation = r + u * .8; }); } };
  steam(-11.2, 1.35, 5.9, 0xffb890, 9, 1.7, 1.1, .42); steam(6.2, 0, 13.2, 0x6f98a8, 9, 5.2, 2.4, .17); steam(-9.5, 0, 14.6, 0xa86a88, 8, 4.4, 2.2, .16); steam(14.2, 0, 8.0, 0xa8683a, 8, 4.8, 2.4, .17);

  // ———— 雨
  {
    const n = 5200, g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = R(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { time: U.time, flash: U.flash, rain: U.rain },
      vertexShader: `attribute vec4 seed; uniform float time,rain; varying vec2 vUv; varying float vA; varying vec3 vC;
        void main(){ vUv=uv; vec3 box=vec3(26.,13.,26.); float sp=15.+seed.w*6.; vec3 p=seed.xyz*box; vec3 vel=vec3(-1.6,-sp,.5); p+=vel*time; p.x+=0.; vec3 c=cameraPosition; p=mod(p-c+box*.5,box)-box*.5+c;
          vec3 dir=normalize(vel); vec3 v=normalize(cameraPosition-p); vec3 sd=normalize(cross(dir,v)); float d=length(cameraPosition-p);
          float w=.0035+.0011*d; float L=.34+.30*seed.w; vec3 P=p+sd*position.x*w+dir*position.y*L;
          float roof=step(-7.4,p.x)*step(p.x,7.4)*step(p.z,5.95)*step(p.y,4.2); roof=max(roof,step(p.z,4.9)*step(p.y,25.)); roof=max(roof,step(-13.3,p.x)*step(p.x,-9.1)*step(p.z,7.1)*step(p.y,2.7)); roof=max(roof,step(17.6,p.z));
          vA=(1.-roof)*step(seed.w,rain)*smoothstep(.3,1.2,d)*smoothstep(13.,7.,d);
          vec3 blue=vec3(.35,.75,1.),pink=vec3(1.,.35,.6),org=vec3(1.,.55,.25); vC=mix(blue,pink,smoothstep(2.,-3.,abs(p.x-3.)-3.)*.4); vC=mix(vC,org,smoothstep(5.,0.,length(p.xz-vec2(-11.2,6.)))); vC*=.6+1.6*smoothstep(9.,5.8,p.z);
          gl_Position=vA<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `uniform float flash; varying vec2 vUv; varying float vA; varying vec3 vC; void main(){ float a=smoothstep(.5,.0,abs(vUv.x-.5))*smoothstep(0.,.35,vUv.y)*smoothstep(1.,.5,vUv.y); gl_FragColor=vec4(vC*(.24+flash)*a*vA,1.); }`,
    }));
    m.frustumCulled = false; m.layers.set(L_FX); m.renderOrder = 8; add(m);
    // 溅起的水花
    const n2 = 700, g2 = new THREE.InstancedBufferGeometry(); g2.index = q.index; g2.setAttribute('position', q.attributes.position); g2.setAttribute('uv', q.attributes.uv); const s2 = new Float32Array(n2 * 4); for (let i = 0; i < s2.length; i++) s2[i] = R(); g2.setAttribute('seed', new THREE.InstancedBufferAttribute(s2, 4)); g2.instanceCount = n2;
    const m2 = new THREE.Mesh(g2, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time },
      vertexShader: `attribute vec4 seed; uniform float time; varying vec2 vUv; varying float vT; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} void main(){ vUv=uv; float T=time*2.6+seed.w*9.; float k=floor(T); vT=T-k; vec2 r=vec2(h(seed.xy*91.+k),h(seed.zy*57.+k*1.7)); vec2 b=vec2(20.,20.); vec2 p=mod(r*b-cameraPosition.xz+b*.5,b)-b*.5+cameraPosition.xz; float ok=step(6.0,p.y)*step(p.y,18.3); vec3 w=vec3(p.x,.0,p.y); vec3 v=normalize(cameraPosition-w); vec3 sd=normalize(vec3(v.z,0.,-v.x)); float s=(.022+.036*vT)*(.6+seed.z); vec3 P=w+sd*position.x*s*1.5+vec3(0.,1.,0.)*(position.y+.5)*s; gl_Position=ok<.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `varying vec2 vUv; varying float vT; void main(){ vec2 p=vec2((vUv.x-.5)*2.,vUv.y); float r=length(p*vec2(1.,1.1)); float a=smoothstep(.16,.0,abs(r-.25-.6*vT))*(1.-vT)*step(.02,vUv.y); gl_FragColor=vec4(vec3(.45,.75,.95)*a*.22,1.); }`,
    })); m2.frustumCulled = false; m2.layers.set(L_FX); add(m2);
  }
  // 雨棚滴水
  {
    const n = 90, g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = R(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time }, vertexShader: `attribute vec4 seed; uniform float time; varying vec2 vUv; void main(){ vUv=uv; float u=fract(time*(1.1+seed.y*.5)+seed.z); vec3 p=vec3((seed.x-.5)*14.6,2.94-u*u*2.94,5.93); vec3 v=normalize(cameraPosition-p); vec3 sd=normalize(vec3(v.z,0.,-v.x)); vec3 P=p+sd*position.x*.012+vec3(0.,position.y*(.05+u*.22),0.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`, fragmentShader: `varying vec2 vUv; void main(){ float a=smoothstep(.5,.1,abs(vUv.x-.5))*smoothstep(1.,.2,vUv.y); gl_FragColor=vec4(vec3(.55,.85,1.)*a*.7,1.); }` }));
    m.frustumCulled = false; m.layers.set(L_FX); add(m);
  }

  // ———— 201 路老电车（1935 年的车身，2049 年的灯）
  {
    const g = new THREE.Group(); const TB = new Batch(); const L = 10.6;
    const grn = std({ color: 0x0e4a34, roughness: .22, metalness: .25, envMapIntensity: 1.3 }), crm = std({ color: 0xd9c79a, roughness: .3, envMapIntensity: 1 }), roof = std({ color: 0x2a3036, roughness: .5 });
    TB.box(grn, 0, .95, 0, L, 1.0, 2.25); TB.box(crm, 0, 1.52, 0, L, .16, 2.28); TB.box(grn, 0, 2.42, 0, L, .22, 2.25); TB.box(crm, 0, 2.56, 0, L + .1, .1, 2.35); TB.box(roof, 0, 2.72, 0, L * .94, .24, 1.7); TB.box(dark, 0, .36, 0, L * .7, .3, 1.7);
    for (let i = 0; i <= 9; i++) for (const s of [-1, 1]) TB.box(grn, -L / 2 + .1 + i * (L - .2) / 9, 1.95, s * 1.1, .14, .85, .06);
    for (const x of [-3, -2, 2, 3]) for (const s of [-1, 1]) TB.cyl(met, x, .32, s * .72, .31, .1, { rx: Math.PI / 2, seg: 18 });
    TB.box(cy, 0, .46, 1.14, L * .96, .03, .02); TB.box(cy, 0, .46, -1.14, L * .96, .03, .02); TB.box(met, .6, 3.3, 0, .04, 1.0, .04, { rz: .5 }); TB.box(met, 1.0, 4.4, 0, .04, 1.5, .04, { rz: -.45 }); TB.box(met, 1.3, 5.1, 0, .05, .05, 1.1);
    for (const e of [-1, 1]) { for (const s of [-.7, .7]) TB.cyl(warm, e * (L / 2 + .02), .95, s, .12, .06, { rz: Math.PI / 2, seg: 16 }); }
    TB.flush(g, { cast: false });
    const win = tex(1024, 128, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff0cc'); q.addColorStop(1, '#c9783a'); c.fillStyle = q; c.fillRect(0, 0, w, h); const r = rng(11); for (let i = 0; i < 9; i++) { if (r() < .3) continue; const x = 50 + i * 108 + r() * 40; c.fillStyle = '#1a1210'; c.beginPath(); c.arc(x, h * .52, 17, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 27, h * .64, 54, h, 12); c.fill(); } c.strokeStyle = '#7a4a1c'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 16); c.lineTo(w, 16); c.stroke(); for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(30 + i * 62, 30, 8, 0, 7); c.stroke(); } });
    for (const s of [-1, 1]) { const m = plane(L - .2, .86, glowMat(win, 1.25), 0, 1.95, s * 1.085, s > 0 ? 0 : Math.PI); g.add(m); }
    const brd = tex(512, 96, (c, w, h) => { c.fillStyle = '#0a0703'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb02a'; c.font = `64px ${FD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('201 末班车 海之韵', w / 2, h / 2, w * .95); });
    for (const e of [-1, 1]) { g.add(plane(1.5, .28, glowMat(brd, 2.0), e * (L / 2 + .02), 2.42, 0, e * Math.PI / 2)); g.add(plane(1.9, .8, glowMat(win, .8), e * (L / 2 + .012), 1.95, 0, e * Math.PI / 2)); for (const s of [-.7, .7]) { const h = spr(0xffe0a8, 3, 1.1); h.position.set(e * (L / 2 + .15), .95, s); g.add(h); } }
    for (const s of [-1, 1]) g.add(plane(2.4, .3, glowMat(brd, 1.6), 0, 2.42, s * 1.14, s > 0 ? 0 : Math.PI));
    const lt = new THREE.PointLight(0xffc080, 9, 9, 1.6); lt.position.set(0, 1.9, -1.8); g.add(lt);
    const spark = spr(0xaee4ff, 0, 2.2); spark.position.set(1.3, 5.2, 0); g.add(spark);
    add(g); const kb = P.kinematic(-90, 1.4, 11.5, L, 2.8, 2.25);
    ct.tram = { g, x: -90, v: 0, dir: 1, wait: 14, stop: 0, bell: false, L };
    ct.updateTram = (dt, player, onBell) => {
      const T = ct.tram;
      if (T.wait > 0) { T.wait -= dt; if (T.wait <= 0) { T.dir *= -1; T.x = -T.dir * 78; T.v = 8; T.stop = 0; } g.visible = false; kb.b.setNextKinematicTranslation({ x: T.x, y: -20, z: 11.5 }); return; }
      g.visible = true; const nose = T.x + T.dir * L / 2; const pd = (player.x - nose) * T.dir; const block = Math.abs(player.z - 11.5) < 1.7 && pd > -.5 && pd < 9; // 有人站在轨道上就叮叮叮
      const sd = (0 - T.x) * T.dir; let tv = 8; if (sd > 0 && sd < 15 && T.stop === 0) tv = Math.max(.6, sd * .55); if (Math.abs(sd) < .4 && T.stop === 0) T.stop = 6; if (T.stop > 0) { T.stop -= dt; tv = 0; if (T.stop <= 0) T.stop = -1; } if (block) tv = 0;
      if (block && !T.bell) onBell?.(true); T.bell = block; T.v = damp(T.v, tv, block ? 5 : 1.2, dt); T.x += T.v * T.dir * dt; g.position.set(T.x, Math.sin(T.x * 2.1) * .008, 11.5); g.rotation.z = Math.sin(T.x * .9) * .003;
      if (Math.random() < T.v * dt * .35) spark.material.color.copy(hdr(0xaee4ff, 14)); else spark.material.color.multiplyScalar(.72);
      kb.b.setNextKinematicTranslation({ x: T.x, y: 1.4, z: 11.5 }); if (T.x * T.dir > 80) T.wait = 26 + Math.random() * 18;
    };
  }

  // ———— 打着光伞的路人
  {
    const lathe = (pr, sx, sz, y = 0) => { const q = new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(...p)), 14); q.scale(sx, 1, sz); q.translate(0, y, 0); return q; };
    const part = (geo, x, y, z, rx = 0, rz = 0) => { geo.rotateX(rx); geo.rotateZ(rz); geo.translate(x, y, z); return geo; };
    const body = [lathe([[.27, .46], [.275, .5], [.215, .92], [.225, 1.18], [.20, 1.34], [.09, 1.42], [0, 1.43]], 1, .66), // 雨衣下摆到肩
      lathe([[0, 1.36], [.10, 1.38], [.128, 1.48], [.125, 1.58], [.07, 1.68], [0, 1.71]], .92, 1.05), // 兜帽
      part(new THREE.CapsuleGeometry(.055, .46, 4, 8), -.235, 1.06, .0, .05, -.12), part(new THREE.CapsuleGeometry(.055, .24, 4, 8), .225, 1.16, .02, .1, .16), part(new THREE.CapsuleGeometry(.045, .20, 4, 8), .19, 1.12, .13, 1.25, 0)];
    const g = mergeGeometries(body.map(q => q.index ? q.toNonIndexed() : q));
    const legG = mergeGeometries([part(new THREE.CylinderGeometry(.062, .05, .56, 8), 0, -.28, 0), part(new THREE.BoxGeometry(.085, .07, .22), 0, -.55, .045)].map(q => q.toNonIndexed()));
    const dome = new THREE.SphereGeometry(.56, 18, 6, 0, 6.2832, 0, 1.15); dome.scale(1, .62, 1); dome.translate(.06, 1.74, .06); const shaft = new THREE.CylinderGeometry(.013, .013, 1.0, 6); shaft.translate(.17, 1.56, .22);
    const n = 9, a = new THREE.InstancedMesh(g, std({ color: 0xffffff, roughness: .25, envMapIntensity: 1 }), n), b = new THREE.InstancedMesh(dome, new THREE.MeshStandardMaterial({ color: 0x9fc6d8, transparent: true, opacity: .28, roughness: .08, side: THREE.DoubleSide, depthWrite: false, envMap: env, envMapIntensity: 2 }), n), c = new THREE.InstancedMesh(shaft, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    const cl = [0x38d6ff, 0xff3f9c, 0xffffff, 0xff8a30, 0x7affb0], ck = [0x20262e, 0x3a2a22, 0x16202a, 0x402030, 0x2b3a30]; for (let i = 0; i < n; i++) { a.setColorAt(i, new THREE.Color(ck[i % 5])); c.setColorAt(i, hdr(cl[i % 5], 3.4)); }
    const lg = new THREE.InstancedMesh(legG, std({ color: 0x090c10, roughness: .4 }), n * 2), l4 = new THREE.Matrix4(), le = new THREE.Euler();
    for (const m of [a, b, c, lg]) { m.frustumCulled = false; add(m); }
    const e = new THREE.Euler(), q = new THREE.Quaternion(), s1 = V(1, 1, 1), ps = Array.from({ length: n }, (_, i) => ({ x: -38 + i * 8.7, z: i % 3 === 0 ? 6.85 : 17.0 + (i % 2) * .6, v: (.9 + R() * .5) * (i % 2 ? 1 : -1), p: R() * 9, s: .94 + R() * .12 }));
    ct.peds = ps;
    ct.updatePeds = (t, dt, player) => {
      ps.forEach((p, i) => {
        const near = Math.abs(p.z - player.z) < .7 && (player.x - p.x) * Math.sign(p.v) > 0 && Math.abs(player.x - p.x) < 1.1; if (!near) { p.x += p.v * dt; p.p += dt * Math.abs(p.v) * 5.2; } if (Math.abs(p.x) > 42) p.x = -Math.sign(p.v) * 42;
        e.set(.05, p.v > 0 ? Math.PI / 2 : -Math.PI / 2, Math.sin(p.p) * .035); q.setFromEuler(e); m4.compose(V(p.x, Math.abs(Math.sin(p.p)) * .035, p.z), q, V(p.s, p.s, p.s)); a.setMatrixAt(i, m4); b.setMatrixAt(i, m4); c.setMatrixAt(i, m4);
        for (const s of [0, 1]) { le.set(Math.sin(p.p + s * Math.PI) * (near ? 0 : .42), 0, 0); l4.makeRotationFromEuler(le).setPosition(s ? .085 : -.085, .585, 0).premultiply(m4); lg.setMatrixAt(i * 2 + s, l4); }
      }); lg.instanceMatrix.needsUpdate = true; a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = c.instanceMatrix.needsUpdate = true;
    };
  }

  // ———— 街灯和霓虹打出来的光
  const pl = (c, i, x, y, z, d) => { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); add(l); };
  pl(0x5fc4ff, 16, 0, 3.4, 7.4, 13); pl(0xff4a2a, 11, -11.2, 2.4, 7.6, 9); pl(0xff3f9c, 14, 8, 4, 15.2, 13); pl(0x39e0ff, 12, -14, 4, 15.4, 13);

  const hemi = new THREE.HemisphereLight(0x9fc0ea, 0x6a4a3a, 0); add(hemi);
  let nextBolt = 16;
  ct.update = (t, dt, player, cb = {}) => {
    for (const f of ct.anim) f(t, dt);
    ct.updateTram(dt, player, cb.bell); ct.updatePeds(t, dt, player);
    U.flash.value *= Math.exp(-dt * 7); hemi.intensity = U.dawn.value * 1.5; if (t > nextBolt && U.rain.value > .4) { nextBolt = t + 18 + Math.random() * 26; U.flash.value = 1; setTimeout(() => { U.flash.value = .8; }, 130); cb.thunder?.(); }
  };
  return ct;
}
