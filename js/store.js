// 洛森便利店 · 星海店。店内坐标：x -7..7，z -5..5（+z 朝街），层高 3
import * as THREE from 'three';
import { BY } from './products.js';
import { Batch, tex, plane, glowMat, hdr, neonText, noiseFill, roundRect, rng, V, FT, FB, FD, clamp, damp } from './util.js';
import { wetGround, rainGlass, L_GLASS } from './core.js';

export const BAR = { z: 4.6, front: 4.35, y: 1.04, seatY: .74, seatZ: 3.86, slots: [-5.6, -4.3, -3.0, -1.7, -.4] };
export const COUNTER = { x0: 4.4, x1: 5.1, z0: -2.6, z1: 2.0, y: .98 };
const BLUE = '#0a5fd6', PINK = '#ff4f9e', WHITE = '#eef6ff';

export function buildStore(core, P, env) {
  const { scene } = core;
  const root = new THREE.Group(); scene.add(root);
  const B = new Batch();          // 投影的静态件
  const N = new Batch();          // 不投影的（天花板等）
  const R = rng(20491);
  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: .60, roughness: .55, ...o });
  const st = { root, doors: [], anim: [], screens: {}, bins: [], tagsMats: [] };

  // ———— 材质
  const wallT = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#8b98a4'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 900, ['#7a8794', '#98a6b2', '#6d7a86'], 4, 60, .10);
    g.strokeStyle = '#66727e'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, h * .7, 0, h); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#1a222b88'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { repeat: true });
  const M = {
    wall: std({ map: wallT, roughness: .7 }),
    ceil: std({ color: 0x1b222b, roughness: .8, envMapIntensity: .35 }),
    dark: std({ color: 0x151a21, roughness: .42, metalness: .55 }),
    steel: std({ color: 0x8d99a6, roughness: .32, metalness: .75 }),
    shelf: std({ color: 0xb7c3cd, roughness: .42, metalness: .15 }),
    white: std({ color: 0xd9e3ea, roughness: .35 }),
    blue: std({ color: 0x0a4fb8, roughness: .60 }),
    wood: std({ color: 0x6a4630, roughness: .56 }),
    black: std({ color: 0x07090c, roughness: .5 }),
    rubber: std({ color: 0x0c0e12, roughness: .85, envMapIntensity: .3 }),
    led: new THREE.MeshBasicMaterial({ color: hdr(0xd9f1ff, 3.4) }),
    ledC: new THREE.MeshBasicMaterial({ color: hdr(0x38d6ff, 3.2) }),
    ledP: new THREE.MeshBasicMaterial({ color: hdr(0xff3f9c, 3.4) }),
    ledB: new THREE.MeshBasicMaterial({ color: hdr(0x1f6dff, 3.6) }),
    ledW: new THREE.MeshBasicMaterial({ color: hdr(0xffa14a, 2.8) }),
    tube: new THREE.MeshBasicMaterial({ color: hdr(0xd9f1ff, 3.4) }), // 坏掉会闪的那根
  };
  st.M = M;

  // ———— 地板
  const tile = tex(512, 512, (g, w, h) => {
    const r = rng(3);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 112 + r() * 14 | 0; g.fillStyle = `rgb(${v - 8},${v + 2},${v + 10})`; g.fillRect(i * w / 4, j * h / 4, w / 4, h / 4); }
    noiseFill(g, w, h, 2600, ['#8a97a2', '#59646e', '#a7b4be'], 1, 4, .35);
    g.strokeStyle = '#39424b'; g.lineWidth = 2.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
    noiseFill(g, w, h, 40, ['#2b333b'], 20, 90, .10, 12);
  }, { repeat: true });
  tile.repeat.set(14 / 2.4, 10 / 2.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), wetGround(std({ map: tile, roughness: .5, envMapIntensity: .35 }), true));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; floor.receiveShadow = true; root.add(floor); core.grounds.push(floor);

  // ———— 墙、天花板
  const wall = (x, y, z, w, h, d) => { N.box(M.wall, x, y, z, w, h, d, { tile: 1.2 }); P.fixed(x, y, z, w, h, d); };
  wall(0, 1.5, -5.1, 14.4, 3, .2); wall(-7.1, 1.5, 0, .2, 3, 10.2); wall(7.1, 1.5, 0, .2, 3, 10.2);
  N.box(M.ceil, 0, 3.05, 0, 14.4, .1, 10.4);
  P.fixed(0, 3.1, 0, 14.4, .2, 10.4);
  for (let x = -6; x <= 6; x += 1.2) N.box(M.black, x, 2.995, 0, .03, .02, 10);
  for (let z = -4.8; z <= 4.8; z += 1.2) N.box(M.black, 0, 2.995, z, 14, .02, .03);
  // 灯带
  [-5.45, -2.9, -.3, 2.35, 5.9].forEach((x, i) => {
    N.box(M.dark, x, 2.955, -.2, .22, .07, 8.4);
    for (const z of [-2.9, -.2, 2.5]) N.box(i === 3 && z === 2.5 ? M.tube : M.led, x, 2.915, z, .10, .02, 2.45);
  });
  // 裸露管线
  N.cyl(M.steel, -4.2, 2.78, 0, .11, 10, { rx: Math.PI / 2, seg: 14 }); N.cyl(M.dark, -3.95, 2.84, 0, .05, 10, { rx: Math.PI / 2 });
  N.cyl(M.steel, 1.05, 2.80, 0, .08, 10, { rx: Math.PI / 2 }); for (let z = -4; z <= 4; z += 2) { N.cyl(M.dark, -4.2, 2.78, z, .13, .06, { rx: Math.PI / 2, seg: 14 }); }
  for (let i = 0; i < 9; i++) { const z = -4 + R() * 8, x = -6.5 + R() * 9; N.tube(M.rubber, [[x, 2.95, z], [x + 1 + R(), 2.72 - R() * .18, z + R() - .5], [x + 2.6 + R(), 2.95, z + R() * 1.4 - .7]], .012 + R() * .012, 16, 4); }
  // 吊扇（光影用）
  const fan = new THREE.Group(); fan.position.set(3.1, 2.66, 1.6);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.62, .012, .13), M.dark); b.position.x = Math.cos(i * Math.PI / 2) * .36; b.position.z = Math.sin(i * Math.PI / 2) * .36; b.rotation.set(.22, -i * Math.PI / 2, 0, 'YXZ'); b.castShadow = true; fan.add(b); }
  fan.add(new THREE.Mesh(new THREE.CylinderGeometry(.09, .07, .16, 14), M.steel)); const rod = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .4), M.dark); rod.position.y = .2; fan.add(rod);
  root.add(fan); st.anim.push((t, dt) => { fan.rotation.y += dt * 2.6; });

  // ———— 罗森式的蓝白粉腰线 + 分区灯箱
  const band = (label, sub, w, col = BLUE) => tex(Math.round(w * 200), 110, (g, W, H) => {
    g.fillStyle = col; g.fillRect(0, 0, W, H); g.fillStyle = WHITE; g.fillRect(0, H * .80, W, H * .10); g.fillStyle = PINK; g.fillRect(0, H * .92, W, H * .08);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `62px ${FT}`; let x = 40;
    while (x < W - 260) { g.font = `62px ${FT}`; g.fillText(label, x, H * .42); const a = g.measureText(label).width; g.font = `700 24px ${FB}`; g.globalAlpha = .8; g.fillText(sub, x + a + 16, H * .5); g.globalAlpha = 1; x += a + g.measureText(sub).width + 190; }
  });
  root.add(plane(9.1, .5, glowMat(band('酒水冷饮', 'COLD DRINKS', 9.1), 1.5), -.9, 2.46, -4.27));
  B.box(M.dark, -.9, 2.46, -4.65, 9.1, .56, .72);
  root.add(plane(6.2, .42, glowMat(band('鲜食便当', 'FRESH', 6.2), 1.5), -6.22, 2.36, -.9, Math.PI / 2));
  root.add(plane(5.4, .5, glowMat(band('收银', 'CHECK-OUT', 5.4), 1.35), 6.98, 2.6, -.3, -Math.PI / 2));

  // ———— 铺货
  const row = (o) => { // o: 前沿起点(x,z)，沿 a 方向，n 为朝外法线
    const tags = []; let s = .025, k = 0, guard = 0;
    while (s < o.len - .05 && guard++ < 80) {
      const t = BY[o.types[k++ % o.types.length]], [hx, hy, hz] = t.half;
      const flat = t.flat, w = hx * 2, d = hz * 2, h = hy * 2;
      const n = w > .18 ? 2 : w > .13 ? 3 : w > .10 ? 3 : o.face || 4; const s0 = s;
      for (let f = 0; f < n; f++) {
        if (s + w > o.len - .02) break;
        const rows = Math.min(o.rows ?? 2, Math.floor((o.depth - .01) / (d + .006)));
        for (let r = 0; r < rows; r++) {
          if (R() < (o.gap ?? .035)) break; // 被人买走的空位
          const st = t.metal || flat || t.geo === 'bar' || t.geo === 'pack' ? Math.min(o.stack || (flat ? 3 : t.geo === 'bar' ? 4 : 1), Math.floor((o.h - .02) / (h + .001))) : 1;
          for (let v = 0; v < st; v++) {
            const a = s + w / 2 + (R() - .5) * .002, b = .022 + d / 2 + r * (d + .007);
            P.addItem(t, o.x + o.ax * a - o.nx * b, o.y + hy + v * (h + .0006) + .0008, o.z + o.az * a - o.nz * b,
              Math.atan2(o.nx, o.nz) + (R() - .5) * (t.cyl ? .35 : .05), { asleep: true, shade: (r ? .55 : 1) * (o.shade ?? 1) });
          }
        }
        s += w + .009;
      }
      tags.push([t, (s0 + s) / 2]); s += .012;
    }
    return tags;
  };
  // 价签条：每一格都写着真的品名和价钱
  const tagStrip = (tags, len) => tex(2048, 56, (g, W, H) => {
    g.fillStyle = '#dfe9f0'; g.fillRect(0, 0, W, H); g.fillStyle = BLUE; g.fillRect(0, 0, W, 5); g.fillStyle = PINK; g.fillRect(0, H - 3, W, 3);
    for (const [t, at] of tags) {
      const x = at / len * W, tw = Math.min(178, 90 + t.name.length * 12);
      g.fillStyle = '#fff'; g.fillRect(x - tw / 2, 9, tw, H - 16); g.strokeStyle = '#8fa0ae'; g.strokeRect(x - tw / 2, 9, tw, H - 16);
      g.fillStyle = '#121820'; g.font = `700 17px ${FB}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t.name, x - tw / 2 + 6, 21, tw - 12);
      g.fillStyle = '#d3123c'; g.font = `700 22px ${FB}`; g.fillText('¥' + t.price, x - tw / 2 + 6, 39); g.fillStyle = '#121820'; for (let i = 0; i < 12; i++) g.fillRect(x + tw / 2 - 42 + i * 3, 31, 1 + (i * 7 % 3) * .6, 13);
    }
  }, { aniso: 16 });
  const tagMat = (tags, len) => { const m = std({ map: tagStrip(tags, len), roughness: .5 }); m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .28; return m; };
  const tagPlane = (tags, len, x, y, z, ry, h = .046) => root.add(plane(len, h, tagMat(tags, len), x, y, z, ry));

  // ———— 三组中岛货架
  const GX = [-4.2, -1.6, 1.0], GZ = -.6, GL = 4.2, TY = [.13, .46, .79, 1.11, 1.42];
  const plan = [
    [['chipU', 'chipB', 'squid', 'chipS'], ['chipB', 'chipS', 'chipU'], ['cookie', 'pocky', 'tissue'], ['choc', 'gum', 'cookie', 'pocky'], ['noodleH', 'noodleM', 'noodleL']],
    [['noodleH', 'noodleL', 'noodleM'], ['noodleM', 'noodleH', 'noodleL'], ['squid', 'chipS', 'chipB'], ['pocky', 'cookie', 'choc'], ['chipU', 'squid', 'chipS']],
    [['tissue', 'cookie'], ['cell', 'chip', 'gum'], ['chip', 'choc', 'cell', 'gum'], ['pocky', 'cookie', 'tissue'], ['mag', 'mag2']],
    [['sake', 'umeshu'], ['whisky', 'baijiu'], ['umeshu', 'sake'], ['synth', 'cherry'], ['whisky', 'baijiu']],
    [['baijiu', 'whisky'], ['sake', 'umeshu'], ['cherry', 'synth'], ['umeshu', 'sake', 'cherry'], ['synth', 'whisky']],
    [['chipS', 'chipB', 'chipU'], ['noodleL', 'noodleM', 'noodleH'], ['cookie', 'pocky'], ['cell', 'chip', 'choc', 'gum'], ['squid', 'chipU', 'chipB']],
  ];
  const adT = (a, b, c1, c2) => tex(256, 420, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, c1); q.addColorStop(1, c2); g.fillStyle = q; g.fillRect(0, 0, w, h); neonText(g, a, w * .32, h * .20, 74, '#fff', { vertical: true, core: '#fff', glow: .4 }); g.fillStyle = '#fff'; g.font = `700 22px ${FB}`; g.textAlign = 'center'; [...b].forEach((ch, i) => g.fillText(ch, w * .74, h * .22 + i * 27)); });
  GX.forEach((gx, gi) => {
    B.box(M.dark, gx, .055, GZ, .92, .11, GL); B.box(M.shelf, gx, .80, GZ, .03, 1.50, GL);
    P.fixed(gx, .055, GZ, .92, .11, GL); P.fixed(gx, .80, GZ, .03, 1.50, GL);
    for (const s of [-1, 1]) {
      const side = gi * 2 + (s > 0 ? 1 : 0);
      TY.forEach((y, ti) => {
        if (ti) { B.box(M.shelf, gx + s * .235, y - .011, GZ, .44, .022, GL); P.fixed(gx + s * .235, y - .011, GZ, .44, .022, GL); }
        else { P.fixed(gx + s * .235, y - .011, GZ, .44, .022, GL); B.box(M.shelf, gx + s * .235, y - .011, GZ, .44, .022, GL); }
        // s>0：朝 +x，从 +z 端往 -z 端铺；s<0 相反，保证价签与贴图方向一致
        const tags = row({ x: gx + s * .452, z: GZ + s * GL / 2, ax: 0, az: -s, nx: s, nz: 0, len: GL, y, depth: .43, h: .30, types: plan[side][ti], shade: .72 + ti * .07 });
        tagPlane(tags, GL, gx + s * .458, y - .012, GZ, s * Math.PI / 2);
        if (ti) B.box(M.ledC, gx + s * .435, y - .026, GZ, .008, .006, GL - .06);
      });
    }
    for (const s of [-1, 1]) { // 端头
      B.box(M.blue, gx, .80, GZ + s * (GL / 2 + .015), .92, 1.52, .03); P.fixed(gx, .8, GZ + s * (GL / 2 + .015), .92, 1.52, .03);
      if (s < 0) root.add(plane(.62, 1.02, glowMat(adT(['黑礁', '海胆', '梦'][gi], ['退潮之后喝一杯', '薯片新口味上市', '记忆八折起租'][gi], ['#0b1d2e', '#c4501a', '#3a0b4a'][gi], ['#1d5b6e', '#5a1030', '#0a4a7a'][gi]), .85), gx, .86, GZ - GL / 2 - .035, Math.PI));
      else [.30, .68, 1.06].forEach((y, i) => { // 促销端架
        B.box(M.shelf, gx, y - .011, GZ + GL / 2 + .19, .88, .022, .32); P.fixed(gx, y - .011, GZ + GL / 2 + .19, .88, .022, .32);
        const ty = [['chipU', 'chipB'], ['noodleM', 'noodleL'], ['highball', 'fujia']][gi];
        const tags = row({ x: gx - .44, z: GZ + GL / 2 + .35, ax: 1, az: 0, nx: 0, nz: 1, len: .88, y, depth: .30, h: .34, types: [ty[i % 2]], face: 12, stack: gi === 2 ? 2 : 1, gap: .02 });
        tagPlane(tags, .88, gx, y - .012, GZ + GL / 2 + .356, 0);
        B.box(M.ledP, gx, y - .026, GZ + GL / 2 + .335, .84, .006, .008);
      });
    }
    const top = tex(512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); neonText(g, ['零食面食', '杂货烈酒', '酒水零食'][gi], w / 2, h / 2, 62, ['#39e0ff', '#ff4f9e', '#ffb03a'][gi]); });
    const hs = plane(1.3, .244, glowMat(top, 1.6, { transparent: true, side: THREE.DoubleSide, depthWrite: false }), gx, 2.30, GZ + 1.3); root.add(hs);
    N.box(M.dark, gx - .5, 2.68, GZ + 1.3, .01, .55, .01); N.box(M.dark, gx + .5, 2.68, GZ + 1.3, .01, .55, .01);
  });

  // ———— 后墙酒水冷柜：8 扇真能拉开的玻璃门
  const FX = -5.45, FW = 1.137, FT5 = [.17, .56, .95, 1.33, 1.71];
  const inner = std({ color: 0xc7dceb, roughness: .6, envMapIntensity: .9 }); inner.emissive = new THREE.Color(0x7fb8e8); inner.emissiveIntensity = .22;
  B.box(M.dark, -.9, .07, -4.65, 9.12, .14, .70); P.fixed(-.9, .07, -4.65, 9.12, .14, .70);
  B.box(M.dark, -.9, 2.15, -4.65, 9.12, .10, .70); P.fixed(-.9, 2.3, -4.65, 9.12, .44, .70);
  B.box(inner, -.9, 1.1, -4.985, 9.12, 2.0, .03);
  const drinks = [['reef', 'tiger'], ['xinghai', 'tram201'], ['fujia', 'highball'], ['tiger', 'reef'], ['tram201', 'xinghai'], ['soda', 'energy', 'coffee'], ['water', 'tea'], ['milk', 'tea', 'water']];
  const doorFrame = std({ color: 0x20262e, roughness: .35, metalness: .7 });
  const doorGlass = new THREE.MeshPhysicalMaterial({ color: 0x9fd0ff, transparent: true, opacity: .10, roughness: .06, envMap: env, envMapIntensity: 1.6, depthWrite: false });
  for (let i = 0; i <= 8; i++) { const x = FX + i * FW; B.box(M.dark, x, 1.12, -4.65, .045, 2.0, .70); P.fixed(x, 1.12, -4.65, .045, 2.0, .70); if (i < 8) { B.box(M.led, x + .035, 1.12, -4.36, .012, 1.9, .012); } }
  for (let i = 0; i < 8; i++) {
    const x0 = FX + i * FW + .03, w = FW - .06, cx = x0 + w / 2;
    FT5.forEach((y, ti) => {
      B.box(M.steel, cx, y - .008, -4.68, w, .016, .54); P.fixed(cx, y - .008, -4.68, w, .016, .54);
      const set = drinks[i]; const ty = ti === 4 && i < 5 ? ['fujia', 'soda', 'coffee', 'highball', 'energy'][i] : set[(ti + i) % set.length];
      const tags = row({ x: x0, z: -4.425, ax: 1, az: 0, nx: 0, nz: 1, len: w, y, depth: .50, h: .36, types: [ty], face: 20, rows: 2, stack: BY[ty].geo === 'can3' ? 2 : BY[ty].geo === 'can5' ? (ti % 2 ? 2 : 1) : 1, gap: .02 });
      tagPlane(tags, w, cx, y - .016, -4.408, 0, .04);
    });
    // 门
    const g = new THREE.Group(); g.position.set(x0 - .012, 1.115, -4.285); const dw = w + .024, dh = 1.96;
    const fr = (x, y, a, b) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, .035), doorFrame); m.position.set(x, y, 0); m.castShadow = true; g.add(m); };
    fr(.022, 0, .044, dh); fr(dw - .022, 0, .044, dh); fr(dw / 2, dh / 2 - .025, dw, .05); fr(dw / 2, -dh / 2 + .03, dw, .06);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(dw - .08, dh - .1), doorGlass); pane.position.set(dw / 2, 0, 0); pane.renderOrder = 2; g.add(pane); core.noReflect.push(pane);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .5, 8), M.steel); hd.position.set(dw - .06, 0, .045); g.add(hd);
    root.add(g);
    const kb = P.kinematic(cx, 1.115, -4.285, dw - .01, dh, .03, 32);
    const door = { kind: 'fridge', g, kb, open: false, a: 0, pivot: V(x0 - .012, 1.115, -4.285), dw, pos: V(x0 + w * .75, 1.2, -4.2), i };
    kb.b.userData = null; P.byCollider.set(kb.c.handle, { door });
    st.doors.push(door);
  }
  const qd = new THREE.Quaternion(), YA = V(0, 1, 0);
  st.anim.push((t, dt) => {
    for (const d of st.doors) {
      const tgt = d.open ? 1.75 : 0; if (Math.abs(d.a - tgt) < 1e-3 && !d.dirty) continue;
      d.a = damp(d.a, tgt, d.open ? 6 : 8, dt); if (Math.abs(d.a - tgt) < 2e-3) d.a = tgt; d.dirty = d.a !== tgt;
      d.g.rotation.y = -d.a; qd.setFromAxisAngle(YA, -d.a); // 左侧为轴，往 +z 拉开
      const c = V(d.dw / 2, 0, 0).applyQuaternion(qd).add(d.pivot);
      d.kb.b.setNextKinematicTranslation(c); d.kb.b.setNextKinematicRotation(qd);
    }
  });

  // ———— 左墙鲜食冷柜（开放式）
  const CZ = -.9, CL = 6.2;
  B.box(M.dark, -6.62, .12, CZ, .76, .24, CL); P.fixed(-6.62, .12, CZ, .76, .24, CL);
  B.box(inner, -6.985, 1.2, CZ, .03, 2.0, CL); B.box(M.white, -6.62, 2.13, CZ, .76, .06, CL); P.fixed(-6.62, 2.3, CZ, .76, .4, CL);
  for (const s of [-1, 1]) { B.box(M.white, -6.62, 1.1, CZ + s * (CL / 2 + .02), .76, 2.1, .04); P.fixed(-6.62, 1.1, CZ + s * (CL / 2 + .02), .76, 2.1, .04); }
  [[.28, .68, ['benA', 'benB', 'benC']], [.66, .50, ['benB', 'benA', 'benC']], [1.02, .46, ['oniU', 'oniS', 'oniX', 'sand']], [1.36, .44, ['sand', 'oniX', 'oniU', 'oniS']], [1.70, .42, ['milk', 'sand', 'tea', 'coffee']]].forEach(([y, d, ty], i) => {
    const fx = -6.97 + d; B.box(M.shelf, -6.97 + d / 2, y - .01, CZ, d, .02, CL); P.fixed(-6.97 + d / 2, y - .01, CZ, d, .02, CL);
    const tags = row({ x: fx - .008, z: CZ + CL / 2, ax: 0, az: -1, nx: 1, nz: 0, len: CL, y, depth: d - .02, h: .30, types: ty, rows: 2 });
    tagPlane(tags, CL, fx + .004, y - .014, CZ, Math.PI / 2, .05);
    B.box(M.led, fx - .02, y - .026, CZ, .010, .008, CL - .08);
  });
  B.box(M.led, -6.3, 2.09, CZ, .04, .015, CL - .1);

  // ———— 收银台
  const cx = (COUNTER.x0 + COUNTER.x1) / 2, cz = (COUNTER.z0 + COUNTER.z1) / 2, cl = COUNTER.z1 - COUNTER.z0;
  B.box(M.white, cx, .47, cz, .66, .94, cl); B.box(M.dark, cx, .96, cz, .74, .04, cl + .04); P.fixed(cx, .49, cz, .74, .98, cl + .04, { friction: .5 });
  const front = tex(1024, 220, (g, w, h) => { g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.fillStyle = WHITE; g.fillRect(0, h * .70, w, h * .13); g.fillStyle = PINK; g.fillRect(0, h * .86, w, h * .06); g.fillStyle = '#fff'; g.font = `96px ${FT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('洛森 LOSEN 星海店', w / 2, h * .36); });
  root.add(plane(cl, .8, std({ map: front, roughness: .3 }), 4.385 + .001, .48, cz, -Math.PI / 2));
  B.box(M.ledB, 4.37, .03, cz, .02, .02, cl); B.box(M.ledP, 4.355, .935, cz, .01, .012, cl);
  // 结账垫：放上来就能扫
  const pad = plane(.52, 1.0, glowMat(tex(256, 480, (g, w, h) => { g.fillStyle = '#04121c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#38d6ff'; g.lineWidth = 6; g.setLineDash([26, 14]); g.strokeRect(12, 12, w - 24, h - 24); g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillStyle = '#38d6ff'; g.font = `56px ${FT}`; g.fillText('商品放这里', 0, 8); g.font = `700 22px ${FB}`; g.fillText('SCAN AREA', 0, 44); g.restore(); }), 1.0), cx - .03, .9815, .05); pad.rotation.x = -Math.PI / 2; root.add(pad);
  // 收银机屏幕（游戏里会更新）
  const posT = tex(384, 256, () => { }); st.pos = posT;
  B.box(M.dark, 4.94, 1.02, .86, .16, .08, .26); B.cyl(M.dark, 4.94, 1.12, .86, .02, .2);
  B.box(M.black, 4.94, 1.29, .86, .03, .27, .40); root.add(plane(.38, .25, glowMat(posT, 1.2), 4.922, 1.29, .86, -Math.PI / 2));
  // 关东煮锅
  B.box(M.steel, cx, 1.08, -1.35, .52, .2, .70); P.fixed(cx, 1.08, -1.35, .52, .2, .70);
  const soup = plane(.44, .60, std({ map: tex(256, 320, (g, w, h) => { g.fillStyle = '#7a4212'; g.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 34; i++) { const c = ['#f4e8cf', '#c98436', '#f7f1e4', '#3c4a2c', '#e9c98a'][r() * 5 | 0]; g.fillStyle = c; g.beginPath(); g.ellipse(24 + (i % 5) * 52 + r() * 8, 26 + ((i / 5) | 0) * 46, 20, 16, r() * 3, 0, 7); g.fill(); g.strokeStyle = '#0003'; g.stroke(); } g.strokeStyle = '#b9c2c9'; g.lineWidth = 7; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * h / 3); g.lineTo(w, i * h / 3); g.stroke(); } g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }), roughness: .12, envMapIntensity: 1.2 }), cx, 1.182, -1.35); soup.rotation.x = -Math.PI / 2; root.add(soup);
  root.add(plane(.7, .17, glowMat(tex(420, 100, (g, w, h) => { g.fillStyle = '#7a1c10'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe2ae'; g.font = `72px ${FT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('关东煮 ¥16', w / 2, h / 2); }), 1.3), 4.386, 1.09, -1.35, -Math.PI / 2));
  // 炸物保温柜
  B.box(M.dark, cx, 1.0, -2.2, .56, .04, .62); B.box(M.dark, cx, 1.50, -2.2, .56, .05, .62); P.fixed(cx, 1.25, -2.2, .56, .54, .62);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(M.dark, cx + a * .265, 1.25, -2.2 + b * .295, .02, .5, .02);
  B.box(M.ledW, cx, 1.465, -2.2, .40, .01, .5);
  const fry = std({ color: 0xb8661e, roughness: .75 }); for (let i = 0; i < 24; i++) B.at(fry, new THREE.IcosahedronGeometry(.042, 1), cx - .17 + (i % 4) * .11, i < 12 ? 1.06 : 1.27, -2.40 + ((i % 12) / 4 | 0) * .2 + R() * .03, R() * 3, R() * 3, 0, V(1, .7, 1.2));
  B.box(M.steel, cx, 1.23, -2.2, .5, .01, .56);
  const hg = new THREE.Mesh(new THREE.BoxGeometry(.55, .46, .61), doorGlass); hg.position.set(cx, 1.25, -2.2); root.add(hg); core.noReflect.push(hg);
  root.add(plane(.62, .13, glowMat(tex(420, 90, (g, w, h) => { g.fillStyle = '#d9471a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `64px ${FT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('黄金炸鸡 ¥12', w / 2, h / 2); }), 1.3), 4.462, 1.53, -2.2, -Math.PI / 2));
  // 柜台上的小货架
  B.box(M.shelf, 4.62, 1.0, 1.55, .26, .03, .72); P.fixed(4.62, 1.0, 1.55, .26, .03, .72); B.box(M.shelf, 4.70, 1.16, 1.55, .13, .02, .72); P.fixed(4.70, 1.16, 1.55, .13, .02, .72); B.box(M.dark, 4.76, 1.12, 1.55, .02, .26, .72); P.fixed(4.76, 1.12, 1.55, .02, .26, .72);
  row({ x: 4.50, z: 1.19, ax: 0, az: 1, nx: -1, nz: 0, len: .72, y: 1.016, depth: .1, h: .13, types: ['gum', 'choc'], rows: 2, stack: 2 });
  row({ x: 4.64, z: 1.19, ax: 0, az: 1, nx: -1, nz: 0, len: .72, y: 1.171, depth: .1, h: .1, types: ['chip', 'cell'], rows: 1, face: 5 });
  // 后柜：咖啡机、微波炉、背墙陈列
  B.box(M.dark, 6.75, .47, -.3, .5, .94, 4.4); P.fixed(6.75, .47, -.3, .5, .94, 4.4);
  B.box(M.steel, 6.75, 1.2, .9, .4, .5, .5); B.box(M.black, 6.545, 1.22, .9, .01, .3, .4); B.box(M.ledC, 6.54, 1.40, .9, .01, .02, .36); B.box(M.dark, 6.75, 1.12, -1.6, .42, .34, .6); B.box(M.ledW, 6.535, 1.12, -1.68, .01, .2, .36);
  [1.55, 1.92].forEach((y, k) => { B.box(M.shelf, 6.86, y, -.3, .24, .02, 4.4); P.fixed(6.86, y, -.3, .24, .02, 4.4); B.box(M.ledB, 6.76, y - .015, -.3, .01, .008, 4.3); row({ x: 6.75, z: -2.5, ax: 0, az: 1, nx: -1, nz: 0, len: 4.4, y: y + .011, depth: .12, h: .3, types: k ? ['whisky', 'sake', 'baijiu'] : ['chip', 'cell', 'synth', 'chip', 'cherry'], rows: 1, face: 5 }); });
  P.fence(6.1, 1, 2.05, 2.0, 2, .1); // 员工区只挡人
  B.box(M.dark, 6.1, .5, 2.05, 1.9, .9, .05); B.box(M.ledP, 6.1, .96, 2.05, 1.9, .015, .02);
  N.box(M.wall, 5.7, 1.5, -2.72, 2.7, 3, .12, { tile: 1.2 }); P.fixed(5.7, 1.5, -2.72, 2.7, 3, .12);

  // ———— 右后角：冰柜、员工门
  B.box(M.white, 5.6, .42, -4.5, 2.2, .84, .84); P.fixed(5.6, .42, -4.5, 2.2, .84, .84); B.box(M.ledC, 5.6, .80, -4.07, 2.16, .02, .01);
  const ice = plane(2.05, .7, glowMat(tex(820, 280, (g, w, h) => { g.fillStyle = '#cfeeff'; g.fillRect(0, 0, w, h); const r = rng(4), c = ['#ff7fb0', '#7fd6ff', '#ffe27a', '#b99aff', '#8ff0c0', '#ff9a6a']; for (let i = 0; i < 60; i++) { g.save(); g.translate(30 + (i % 12) * 68, 32 + ((i / 12) | 0) * 54); g.rotate((r() - .5) * .4); g.fillStyle = c[r() * 6 | 0]; g.fillRect(-28, -20, 56, 40); g.fillStyle = '#fff'; g.font = `22px ${FT}`; g.textAlign = 'center'; g.fillText(['雪', '冰', '霜', '海'][i % 4], 0, 8); g.restore(); } }), .75), 5.6, .845, -4.5); ice.rotation.x = -Math.PI / 2; root.add(ice);
  root.add(plane(.95, 2.1, std({ map: tex(256, 560, (g, w, h) => { g.fillStyle = '#39444f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1c242c'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#ffd23a'; g.fillRect(40, 130, w - 80, 74); g.fillStyle = '#12161a'; g.font = `44px ${FT}`; g.textAlign = 'center'; g.fillText('员工专用', w / 2, 182); g.fillStyle = '#9fb0bd'; g.font = `700 20px ${FB}`; g.fillText('内有正在做梦的仿生人', w / 2, 240); g.fillStyle = '#98a4ae'; g.fillRect(w - 50, 300, 22, 70); }) }), 6.985, 1.06, -3.75, -Math.PI / 2));

  // ———— 窗边吧台
  B.box(M.wood, -3, BAR.y - .02, BAR.z, 7.0, .04, .50); P.fixed(-3, BAR.y - .02, BAR.z, 7.0, .04, .50);
  B.box(M.ledB, -3, BAR.y - .046, BAR.front + .012, 6.9, .010, .012);
  for (const x of [-6.4, -3, .4]) B.box(M.dark, x, .5, BAR.z + .08, .06, 1.0, .3);
  P.fixed(-3, .5, BAR.z + .2, 7.0, 1.0, .1); B.box(M.dark, -3, .45, BAR.z + .22, 7.0, .9, .03); B.cyl(M.steel, -3, .24, BAR.front + .06, .018, 6.9, { rz: Math.PI / 2 });
  // 吧台小物
  for (const x of [-4.9, -2.35, -1.05]) { B.box(M.black, x, BAR.y + .045, BAR.z + .13, .13, .09, .09); B.box(M.white, x, BAR.y + .095, BAR.z + .13, .09, .02, .05); }
  for (const x of BAR.slots) { const c = plane(.12, .12, glowMat(tex(128, 128, (g, w, h) => { g.strokeStyle = '#38d6ff'; g.lineWidth = 8; g.beginPath(); g.arc(w / 2, h / 2, 48, 0, 7); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(70, 34); g.lineTo(50, 68); g.lineTo(78, 62); g.lineTo(58, 96); g.stroke(); }), 1.6, { transparent: true }), x + .32, BAR.y + .002, BAR.z - .05); c.rotation.x = -Math.PI / 2; root.add(c); }
  // 锡纸折的独角兽
  {
    const v = [[0, .030, .012], [0, .030, -.022], [.007, .020, 0], [-.007, .020, 0], [0, .052, .030], [0, .046, .046], [.004, .040, .030], [-.004, .040, .030], [0, .074, .044], [.008, 0, .016], [-.008, 0, .010], [.008, 0, -.018], [-.008, 0, -.026], [0, .036, -.040], [0, .014, -.044]];
    const f = [[0, 2, 1], [0, 1, 3], [2, 3, 1], [0, 4, 6], [0, 7, 4], [0, 6, 7], [4, 5, 6], [4, 7, 5], [5, 7, 6], [4, 8, 5], [2, 9, 0], [3, 0, 10], [2, 1, 11], [3, 12, 1], [1, 13, 14], [6, 2, 0], [7, 0, 3]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap(i => v[i]), 3)); g.computeVertexNormals();
    const u = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe6eef5, metalness: .9, roughness: .25, side: THREE.DoubleSide, envMap: env, envMapIntensity: 1.6 }));
    u.position.set(-.05, BAR.y, BAR.z - .06); u.rotation.y = -2.2; u.scale.setScalar(1.25); u.castShadow = true; root.add(u); st.unicorn = u;
  }
  // 凳子：可以推倒、可以踢飞
  st.stools = BAR.slots.map((x, i) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.17, .16, .06, 20), i % 2 ? M.blue : (M.seat ||= std({ color: 0x8fa3b2, roughness: .62 }))); seat.position.y = .34; g.add(seat);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.022, .026, .66, 10), M.steel); g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.17, .19, .025, 20), M.dark); base.position.y = -.355; g.add(base);
    const ringm = new THREE.Mesh(new THREE.TorusGeometry(.13, .009, 6, 20), M.steel); ringm.rotation.x = Math.PI / 2; ringm.position.y = -.10; g.add(ringm);
    g.traverse(o => { o.castShadow = true; });
    const C = P.R.ColliderDesc;
    return P.addProp(g, [C.cylinder(.03, .17).setTranslation(0, .34, 0), C.cylinder(.32, .025), C.cylinder(.013, .19).setTranslation(0, -.355, 0)], x, .372, BAR.seatZ - .02, 0, { mass: 5, kind: 'stool', snd: 'metal' });
  });

  // ———— 临街玻璃、门
  const glassMat = rainGlass({ fog: .62 }); st.glassMat = glassMat;
  const pane = (x0, x1, y0, y1, z = 5) => { const m = plane(x1 - x0, y1 - y0, glassMat, (x0 + x1) / 2, (y0 + y1) / 2, z); m.layers.set(L_GLASS); m.renderOrder = 5; root.add(m); core.glass.push(m); P.fixed((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, .06); };
  for (const [a, b] of [[-7, -5.1], [-5.1, -3.2], [-3.2, -1.3], [-1.3, .6], [.6, 1.95], [4.25, 5.6], [5.6, 7]]) { pane(a + .03, b - .03, .32, 2.72); B.box(M.dark, a, 1.5, 5, .07, 3, .10); B.box(M.dark, b, 1.5, 5, .07, 3, .10); B.box(M.blue, (a + b) / 2, .16, 5, b - a, .32, .10); P.fixed((a + b) / 2, .16, 5, b - a, .32, .10); }
  B.box(M.dark, 0, 2.86, 5, 14.2, .28, .14); P.fixed(0, 2.86, 5, 14.2, .28, .14);
  // 窗贴（从店里看是反的）
  const decal = (w, h, W, H, draw, x, y, z, k = 1.6) => { const m = plane(w, h, glowMat(tex(W, H, draw), k, { transparent: true, side: THREE.DoubleSide, depthWrite: false }), x, y, z); m.renderOrder = 6; root.add(m); return m; };
  decal(1.5, .5, 600, 200, (g, w, h) => { neonText(g, '营业中', w / 2, h / 2, 130, '#ff3f8f'); }, -6.05, 2.35, 5.04, 1.8);
  st.flick = decal(1.15, .42, 460, 168, (g, w, h) => { neonText(g, '酒 · 热食', w / 2, h / 2, 84, '#35e6ff'); }, 1.28, 2.38, 5.04, 1.7);
  decal(1.2, .3, 480, 120, (g, w, h) => { g.fillStyle = '#ffffffcc'; g.font = `700 34px ${FB}`; g.textAlign = 'center'; g.fillText('24 小时 不关灯', w / 2, 52); g.font = `700 20px ${FB}`; g.fillText('未成年人请勿饮酒 · 出示身份芯片', w / 2, 92); }, 4.95, 1.75, 5.04, .8);

  const leaves = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(3.1 + s * .57, 1.2, 5.09);
    const fr = (x, y, a, b) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, .04), M.steel); m.position.set(x, y, 0); g.add(m); };
    fr(-.55, 0, .05, 2.4); fr(.55, 0, .05, 2.4); fr(0, 1.17, 1.1, .06); fr(0, -1.13, 1.1, .14);
    const pn = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 2.2), glassMat); pn.layers.set(L_GLASS); pn.renderOrder = 5; g.add(pn); core.glass.push(pn);
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.05, .16), glowMat(tex(420, 64, (g2, w, h) => { g2.fillStyle = BLUE; g2.fillRect(0, 0, w, h * .7); g2.fillStyle = PINK; g2.fillRect(0, h * .8, w, h * .2); g2.fillStyle = '#fff'; g2.font = `38px ${FT}`; g2.textAlign = 'center'; g2.fillText('自动门 · 欢迎光临', w / 2, 36); }), 1.2, { side: THREE.DoubleSide })); lb.position.set(0, .12, .012); g.add(lb);
    root.add(g);
    const kb = P.kinematic(3.1 + s * .57, 1.2, 5.09, 1.12, 2.4, .05);
    leaves.push({ g, kb, s });
  }
  B.box(M.dark, 3.1, 2.56, 5, 2.3, .34, .22); P.fixed(3.1, 2.56, 5, 2.3, .34, .16);
  st.door = { o: 0, want: false };
  st.anim.push((t, dt) => {
    const d = st.door, prev = d.o; d.o = damp(d.o, d.want ? 1 : 0, 5, dt); if (Math.abs(prev - d.o) < 1e-5) return;
    for (const l of leaves) { const x = 3.1 + l.s * (.57 + d.o * 1.02); l.g.position.x = x; l.kb.b.setNextKinematicTranslation({ x, y: 1.2, z: 5.09 }); }
  });
  // 门垫
  const mat = plane(2.1, 1.0, std({ map: tex(512, 256, (g, w, h) => { g.fillStyle = '#12161b'; g.fillRect(0, 0, w, h); noiseFill(g, w, h, 2500, ['#1c232b', '#090b0e'], 2, 5, .7); g.fillStyle = '#2f7fe8'; g.font = `96px ${FT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('洛森', w / 2, h / 2); }), roughness: .95, envMapIntensity: .2 }), 3.1, .012, 4.2); mat.rotation.x = -Math.PI / 2; mat.rotation.z = Math.PI; mat.rotation.order = 'YXZ'; root.add(mat);

  // ———— 杂志架（右前窗下）
  B.box(M.dark, 5.65, .5, 4.72, 2.3, 1.0, .06); P.fixed(5.65, .5, 4.72, 2.3, 1.0, .06);
  [.22, .60].forEach((y, i) => { const z = 4.60 - (1 - i) * .10; B.box(M.shelf, 5.65, y - .01, z - .03, 2.3, .02, .18); P.fixed(5.65, y - .01, z - .03, 2.3, .02, .18); B.box(M.steel, 5.65, y + .05, z - .115, 2.3, .012, .012); P.fixed(5.65, y + .045, z - .115, 2.3, .07, .012); row({ x: 6.8, z: z - .09, ax: -1, az: 0, nx: 0, nz: -1, len: 2.3, y, depth: .06, h: .3, types: i ? ['mag', 'mag2'] : ['mag2', 'mag'], rows: 3, gap: .08 }); });

  // ———— 门口的啤酒金字塔。请克制
  B.box(M.wood, 1.2, .24, 3.35, .82, .48, .82); P.fixed(1.2, .24, 3.35, .82, .48, .82);
  root.add(plane(.8, .3, glowMat(tex(400, 150, (g, w, h) => { g.fillStyle = '#e5780c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1206'; g.font = `72px ${FT}`; g.textAlign = 'center'; g.fillText('老虎滩 ¥8', w / 2, 72); g.font = `700 26px ${FB}`; g.fillText('请勿推倒（已倒 14 次）', w / 2, 118); }), .8), 1.2, .28, 2.935, Math.PI));
  for (let l = 0, n = 6; n > 0; l++, n--) for (let i = 0; i < n; i++) for (let j = 0; j < Math.min(n, 6); j++) P.addItem('tiger', 1.2 + (i - (n - 1) / 2) * .069, .4812 + .084 + l * .1684, 3.35 + (j - (n - 1) / 2) * .069, Math.PI + (R() - .5) * .3, { asleep: true });

  // ———— 垃圾桶（空罐投篮用）
  const bin = (x, z, label) => {
    const w = .42, h = .78, t = .02;
    for (const [a, b, c, d] of [[-w / 2, 0, t, w], [w / 2, 0, t, w], [0, -w / 2, w, t], [0, w / 2, w, t]]) { B.box(M.steel, x + a, h / 2, z + b, c, h, d); P.fixed(x + a, h / 2, z + b, c, h, d); }
    B.box(M.black, x, .06, z, w, .1, w); P.fixed(x, .06, z, w, .1, w);
    B.box(M.ledC, x, h - .01, z - w / 2 - .012, w, .015, .004); B.box(M.ledC, x, h - .01, z + w / 2 + .012, w, .015, .004);
    for (const s of [-1, 1]) root.add(plane(.36, .3, glowMat(tex(200, 160, (g, W, H) => { g.fillStyle = '#0c1218'; g.fillRect(0, 0, W, H); g.fillStyle = '#38d6ff'; g.font = `58px ${FT}`; g.textAlign = 'center'; g.fillText(label, W / 2, 80); g.font = `700 21px ${FB}`; g.fillText('投进返 ¥5', W / 2, 124); }), 1), x, .42, z + s * (w / 2 + .012), s > 0 ? 0 : Math.PI));
    st.bins.push({ x, z, w });
  };
  bin(-6.65, 3.2, '回收'); bin(1.55, 5.45, '回收');

  // ———— 电视：雨夜新闻
  const tvT = tex(512, 288, () => { }); st.tv = tvT;
  B.box(M.black, 4.9, 2.42, 4.80, 1.34, .78, .06); root.add(plane(1.28, .72, glowMat(tvT, 1.15), 4.9, 2.42, 4.765, Math.PI));
  let tvN = 0;
  st.anim.push((t) => {
    if (t < tvN) return; tvN = t + .12;
    const g = tvT.userData.ctx, w = 512, h = 288;
    const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#0a2440'); q.addColorStop(1, '#4a1030'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8fdcff66'; g.lineWidth = 2; for (let i = 0; i < 50; i++) { const x = (i * 97 + t * 260) % (w + 80) - 40, y = (i * 53 + t * 620) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y + 24); g.stroke(); }
    g.fillStyle = '#04080c'; for (let i = 0; i < 18; i++) g.fillRect(i * 30, 200 - (i * 71 % 90), 26, 120);
    g.fillStyle = '#d3123c'; g.fillRect(0, 214, w, 44); g.fillStyle = '#fff'; g.font = `700 25px ${FB}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('暴雨红色预警 第 41 天', 14, 237);
    g.fillStyle = '#0b0f14'; g.fillRect(0, 258, w, 30); g.fillStyle = '#ffd23a'; g.font = `700 19px ${FB}`; const s = '星海湾水位持续上涨　·　201 路末班车 23:50 正常运行　·　黑石礁打捞出一批旧记忆体，失主请携芯片认领　·　'; const tw = g.measureText(s).width; const o = (t * 70) % tw; g.fillText(s, -o, 274); g.fillText(s, tw - o, 274);
    g.fillStyle = '#fff'; g.font = `26px ${FD}`; g.textAlign = 'right'; g.fillText('滨城卫视', w - 14, 26); tvT.needsUpdate = true;
  });

  // ———— 店招（临街）
  const signT = tex(2048, 256, (g, w, h) => {
    g.fillStyle = '#0a55cc'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4faff'; g.fillRect(0, h * .74, w, h * .12); g.fillStyle = '#ff4f9e'; g.fillRect(0, h * .89, w, h * .07);
    g.fillStyle = '#fff'; g.font = `168px ${FT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('洛森', w * .33, h * .385); g.font = `900 132px ${FB}`; g.fillText('LOSEN', w * .565, h * .375); g.font = `700 44px ${FB}`; g.fillText('STATION · 24H', w * .80, h * .28); g.font = `700 38px ${FB}`; g.fillText('大连 星海店 0411', w * .80, h * .50);
    // 奶罐
    g.save(); g.translate(w * .175, h * .37); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-34, -72); g.lineTo(34, -72); g.lineTo(34, -56); g.quadraticCurveTo(30, -38, 52, -18); g.lineTo(52, 74); g.quadraticCurveTo(52, 86, 40, 86); g.lineTo(-40, 86); g.quadraticCurveTo(-52, 86, -52, 74); g.lineTo(-52, -18); g.quadraticCurveTo(-30, -38, -34, -56); g.fill(); g.fillStyle = '#0a55cc'; g.font = `62px ${FT}`; g.fillText('夜', 0, 34); g.restore();
  });
  B.box(M.dark, 0, 3.55, 5.12, 14.9, 1.14, .5); const sg = plane(14.7, 1.0, glowMat(signT, 1.55), 0, 3.56, 5.38); root.add(sg); st.sign = sg;
  B.box(M.ledP, 0, 3.02, 5.39, 14.7, .02, .02); B.box(M.dark, 0, 2.97, 5.45, 14.7, .05, .95);
  N.box(M.led, -3.6, 2.935, 5.6, 6, .015, .05); N.box(M.led, 4.6, 2.935, 5.6, 4, .015, .05);
  // 侧挂灯箱
  B.box(M.dark, 7.6, 4.3, 5.95, .22, 1.5, 1.0); for (const s of [-1, 1]) root.add(plane(.92, 1.42, glowMat(tex(256, 400, (g, w, h) => { g.fillStyle = '#0a55cc'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, h * .76, w, 26); g.fillStyle = PINK; g.fillRect(0, h * .86, w, 18); g.font = `120px ${FT}`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('洛', w / 2, 132); g.fillText('森', w / 2, 256); }), 1.7), 7.6 + s * .115, 4.3, 5.95, s * Math.PI / 2));

  B.flush(root, { cast: true }); N.flush(root, { cast: false });

  // ———— 灯光
  const pl = (c, i, x, y, z, d) => { const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); root.add(l); return l; };
  st.lights = [pl(0x8ccaff, 4.6, -4.2, 2.45, 1.4, 8), pl(0x4fc4ff, 8.5, -.8, 1.9, -3.5, 7), pl(0xffa05a, 9.0, 5.0, 2.2, -1.0, 6.5), pl(0xff2f92, 9.0, 2.5, 2.2, 3.1, 6.5)];

  // 整店供电 0..1：停电时灯箱、灯带、环境光一起暗下去，只留应急灯
  let glow = null, solid = null, pw = 1; st.power = 1; st.lights.forEach(l => { l.userData.i = l.intensity; l.userData.c = l.color.clone(); });
  st.applyPower = (extra = []) => {
    if (!glow) { glow = new Map(); solid = new Map(); root.traverse(o => { for (const m of [].concat(o.material || [])) { if (m.isMeshBasicMaterial) glow.set(m, m.color.clone()); else if (m.isMeshStandardMaterial) solid.set(m, [m.envMapIntensity, m.emissiveIntensity]); } }); for (const m of extra) if (!solid.has(m)) solid.set(m, [m.envMapIntensity, m.emissiveIntensity]); }
    const k = st.power; for (const [m, c] of glow) m.color.copy(c).multiplyScalar(.012 + .988 * k); for (const [m, [a, b]] of solid) { m.envMapIntensity = a * (.10 + .52 * k); m.emissiveIntensity = b * k; }
    st.lights.forEach((l, i) => { l.intensity = l.userData.i * k; l.color.copy(l.userData.c); if (k < .5 && i === 2) { l.color.set(0xff2a1a); l.intensity = 2.6; } }); pw = k;
  };
  st.update = (t, dt) => {
    for (const f of st.anim) f(t, dt);
    if (Math.abs(st.power - pw) > .004) st.applyPower();
    const fl = Math.sin(t * 47) * Math.sin(t * 13.7) > .72 || (t % 11 < .5 && Math.sin(t * 90) > 0) ? .25 : 1; // 接触不良的灯管
    M.tube.color.copy(hdr(0xd9f1ff, 3.4 * fl * st.power)); st.flick.material.color.setScalar(1.7 * (.02 + .98 * st.power) * (t % 7 < .35 && Math.sin(t * 70) > -.2 ? .15 : 1));
  };
  st.isInside = (p) => p.x > -7 && p.x < 7 && p.z < 5.05 && p.z > -5;
  return st;
}
