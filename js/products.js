// 商品目录。品牌全部虚构，口味全部大连。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, FT, FB, FD, rng, noiseFill, roundRect } from './util.js';

// ———— 几何体
// 旋转体：u 绕一圈，v 按高度；最上最下的金属/瓶盖颜色取自贴图底部的色条
function lathe(profile, seg, capFrom = 1e9, capRow = 0.02) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, seg);
  const ys = profile.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const p = g.attributes.position, u = g.attributes.uv, n = pts.length;
  for (let i = 0; i < p.count; i++) {
    const j = i % n, y = p.getY(i);
    const cap = j >= capFrom || j === 0;
    u.setY(i, cap ? capRow : 0.08 + 0.92 * (y - y0) / (y1 - y0));
  }
  g.translate(0, -(y0 + y1) / 2, 0); g.rotateY(-Math.PI / 2); // 标签正面朝 +Z
  g.computeVertexNormals();
  // 接缝法线缝合
  const nm = g.attributes.normal;
  for (let j = 0; j < n; j++) {
    const a = j, b = seg * n + j;
    const v = new THREE.Vector3(nm.getX(a) + nm.getX(b), nm.getY(a) + nm.getY(b), nm.getZ(a) + nm.getZ(b)).normalize();
    nm.setXYZ(a, v.x, v.y, v.z); nm.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}
const can = (h, r = 0.033) => lathe([[0, 0], [r * .78, 0], [r, .008], [r, h - .014], [r * .82, h - .003], [r * .84, h], [r * .78, h - .002], [r * .76, h - .006], [0, h - .006]], 18, 4);
const beer = (h, r) => lathe([[0, 0], [r * .9, 0], [r, .006], [r, h * .58], [r * .86, h * .66], [r * .44, h * .80], [r * .40, h * .93], [r * .50, h * .935], [r * .50, h], [0, h]], 16, 7);
const spirit = (h, r) => lathe([[0, 0], [r * .92, 0], [r, .008], [r, h * .62], [r * .90, h * .69], [r * .36, h * .77], [r * .34, h * .87], [r * .42, h * .875], [r * .42, h], [0, h]], 18, 7);
const pet = (h, r) => lathe([[0, 0], [r * .8, 0], [r, .01], [r * .95, h * .2], [r, h * .3], [r, h * .62], [r * .93, h * .72], [r * .42, h * .89], [r * .46, h * .895], [r * .46, h], [0, h]], 16, 7);
const jar = (h, r) => lathe([[0, 0], [r * .9, 0], [r, .006], [r, h * .84], [r * .93, h * .87], [r * .96, h * .875], [r * .96, h], [0, h]], 18, 5);
const cup = (h, r) => lathe([[0, 0], [r * .74, 0], [r * .76, .003], [r, h * .95], [r * 1.05, h * .96], [r * 1.05, h], [0, h]], 18, 5);

// 盒子：正反两面吃整张标签，侧面取左侧色条
function box(w, h, d, sideU = 0.03) {
  const g = new THREE.BoxGeometry(w, h, d);
  const n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) {
    if (Math.abs(n.getZ(i)) > .5) u.setX(i, .07 + .93 * u.getX(i));
    else if (Math.abs(n.getX(i)) > .5) u.setXY(i, sideU + (u.getX(i) - .5) * .04, u.getY(i));
    else u.setXY(i, sideU, n.getY(i) > 0 ? .95 : .05);
  }
  return g;
}
function bag(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 8, 2);
  const p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2), z = p.getZ(i);
    const puff = Math.sqrt(Math.max(0, (1 - x ** 4) * (1 - y ** 6)));
    p.setZ(i, z * (0.10 + 0.90 * puff));
    p.setX(i, p.getX(i) * (1 - .05 * (1 - y * y)));
    if (Math.abs(n.getZ(i)) > .5) u.setX(i, .07 + .93 * u.getX(i)); else u.setXY(i, .03, .5);
  }
  g.computeVertexNormals();
  return g;
}
function prism(w, h, d) { // 三角饭团 / 三明治
  const s = new THREE.Shape(), r = .012;
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2 - r * .5, -h / 2 + r * .9);
  s.lineTo(r * .6, h / 2 - r * .6); s.quadraticCurveTo(0, h / 2, -r * .6, h / 2 - r * .6); s.lineTo(-w / 2 + r * .5, -h / 2 + r * .9); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - .006, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -d / 2 + .003);
  const p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getZ(i)) > .5) u.setXY(i, .07 + .93 * (p.getX(i) / w + .5), p.getY(i) / h + .5); else u.setXY(i, .03, p.getY(i) / h + .5);
  }
  return g;
}
function carton(w, h, d) {
  const a = box(w, h * .78, d); a.translate(0, -h * .11, 0);
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(.004, h * .16); s.lineTo(.004, h * .22); s.lineTo(-.004, h * .22); s.lineTo(-.004, h * .16); s.closePath();
  const b = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); b.translate(0, 0, -w / 2); b.rotateY(Math.PI / 2); b.translate(0, h * .28, 0);
  const u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .03, .9);
  return mergeGeometries([a.toNonIndexed(), b], false);
}
function bento(w, h, d) { // 平放的便当，标签朝上
  const g = new THREE.BoxGeometry(w, h, d); const n = g.attributes.normal, u = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < u.count; i++) {
    if (p.getY(i) < 0) { p.setX(i, p.getX(i) * .9); p.setZ(i, p.getZ(i) * .9); }
    if (n.getY(i) > .5) u.setX(i, .07 + .93 * u.getX(i)); else u.setXY(i, .03, u.getY(i));
  }
  g.computeVertexNormals(); return g;
}

// ———— 标签画法。round=true 的标签在圆周上画两遍
const metal = '#b9c2c9';
function round(o) { // {bg, bg2, main, sub, fg, acc, cap, art}
  return tex(512, 256, (g, w, h) => {
    const H = h * .92;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, o.bg); gr.addColorStop(1, o.bg2 || o.bg);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (const cx of [w * .25, w * .75]) {
      g.save(); g.translate(cx, 0);
      if (o.panel) { g.fillStyle = o.panel; g.fillRect(-w * .25, H * (o.py ?? .42), w * .5, H * (o.ph ?? .46)); }
      if (o.art) { g.save(); o.art(g, w * .5, H); g.restore(); }
      const y0 = H * (o.ty ?? .52);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = o.fg; g.font = `${o.fs || 62}px ${FT}`;
      if (o.vert) [...o.main].forEach((c, i) => g.fillText(c, 0, y0 + (i - (o.main.length - 1) / 2) * (o.fs || 62) * .98));
      else g.fillText(o.main, 0, y0, w * .42);
      g.fillStyle = o.acc || o.fg; g.font = `700 ${o.ss || 17}px ${FB}`;
      if (o.sub) g.fillText(o.sub, 0, H * (o.sy ?? .74), w * .42);
      if (o.abv) { g.font = `700 16px ${FB}`; g.fillText(o.abv, 0, H * (o.ay ?? .84)); }
      g.restore();
    }
    g.fillStyle = o.cap || metal; g.fillRect(0, H, w, h - H);
  });
}
function flat(o) {
  return tex(256, o.h || 320, (g, w, h) => {
    g.fillStyle = o.side || o.bg; g.fillRect(0, 0, w, h);
    const x0 = w * .07, W = w - x0; g.save(); g.beginPath(); g.rect(x0, 0, W, h); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.bg); gr.addColorStop(1, o.bg2 || o.bg);
    g.fillStyle = gr; g.fillRect(x0, 0, W, h);
    g.translate(x0 + W / 2, 0);
    if (o.art) { g.save(); o.art(g, W, h); g.restore(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const ty = h * (o.ty ?? .28), fs = o.fs || 58;
    g.font = `${fs}px ${FT}`;
    (o.main || '').split('\n').forEach((s, i) => {
      if (o.ol) { g.strokeStyle = o.ol; g.lineWidth = fs * .2; g.strokeText(s, 0, ty + i * fs, W * .94); }
      g.fillStyle = o.fg; g.fillText(s, 0, ty + i * fs, W * .94);
    });
    if (o.sub) { g.fillStyle = o.acc || o.fg; g.font = `700 ${o.ss || 20}px ${FB}`; g.fillText(o.sub, 0, h * (o.sy ?? .90), W * .94); }
    g.restore();
  });
}
// 公仔：8 格色板贴图，几何体的 uv 指到对应格子
const PAL = ['#2f7fe8', '#eef4fa', '#11151b', '#ff5a9d', '#3b2456', '#dfe6ee', '#ffb83a', '#4fe6ff'];
const palette = () => tex(256, 32, (g, w, h) => { PAL.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32, 0, 32, h); }); noiseFill(g, w, h, 900, ['#fff', '#000'], 1, 2, .10); });
const blob = (parts) => mergeGeometries(parts.map(([g, c]) => { if (g.index) g = g.toNonIndexed(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (c + .3 + .4 * u.getX(i)) / 8, .2 + .6 * u.getY(i)); return g; }), false);
const ball = (x, y, z, a, b, c, col, s = 14) => [new THREE.SphereGeometry(1, s, Math.round(s * .7)).scale(a, b, c).translate(x, y, z), col];
const cone = (x, y, z, r, h, dir, col) => [new THREE.ConeGeometry(r, h, 6).translate(0, h / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())).translate(x, y, z), col];
const eyes = (x, y, z, r, col = 2) => [ball(-x, y, z, r, r * 1.2, r * .6, col, 8), ball(x, y, z, r, r * 1.2, r * .6, col, 8), ball(-x + r * .3, y + r * .4, z + r * .5, r * .32, r * .32, r * .3, 1, 6), ball(x + r * .3, y + r * .4, z + r * .5, r * .32, r * .32, r * .3, 1, 6)];
const PL = {
  whale: () => blob([ball(0, 0, .004, .052, .046, .060, 0, 20), ball(0, -.012, .010, .046, .038, .053, 1, 18), ball(-.024, .012, -.066, .024, .007, .016, 0), ball(.024, .012, -.066, .024, .007, .016, 0), ball(-.054, -.012, .004, .018, .006, .012, 0), ball(.054, -.012, .004, .018, .006, .012, 0), ball(0, .052, .004, .006, .012, .006, 7, 8), ball(-.010, .064, .004, .008, .006, .006, 7, 8), ball(.010, .064, .004, .008, .006, .006, 7, 8), ...eyes(.028, .004, .052, .0075), ball(-.036, -.008, .046, .007, .004, .004, 3, 8), ball(.036, -.008, .046, .007, .004, .004, 3, 8)]),
  sheep: () => { const p = [ball(0, 0, -.006, .044, .038, .046, 1)]; for (let i = 0; i < 22; i++) { const y = 1 - (i + .5) / 22 * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y); p.push(ball(Math.cos(a) * r * .040, y * .034, Math.sin(a) * r * .042 - .006, .017, .017, .017, 1, 8)); } p.push(ball(0, .010, .046, .022, .024, .020, 2), ball(-.026, .018, .040, .013, .006, .006, 2, 8), ball(.026, .018, .040, .013, .006, .006, 2, 8), ball(-.009, .014, .064, .005, .006, .004, 3, 8), ball(.009, .014, .064, .005, .006, .004, 3, 8), ball(0, .040, .034, .020, .013, .016, 1, 10)); for (const x of [-.022, .022]) for (const z of [-.028, .018]) p.push(ball(x, -.040, z, .009, .014, .009, 2, 8)); return blob(p); },
  urchin: () => { const p = [ball(0, 0, 0, .040, .036, .040, 4, 18)]; for (let i = 0; i < 64; i++) { const y = 1 - (i + .5) / 64 * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); if (d.z > .55 && d.y > -.45 && d.y < .5) continue; p.push(cone(d.x * .034, d.y * .031, d.z * .034, .0065, .032, d, 4)); } return blob([...p, ...eyes(.014, .004, .038, .0075, 1).slice(0, 2), ball(-.013, .004, .043, .004, .005, .003, 2, 8), ball(.013, .004, .043, .004, .005, .003, 2, 8), ball(0, -.012, .039, .006, .003, .003, 6, 8)]); },
  bot: () => { const bx = (x, y, z, a, b, c, col) => [new THREE.BoxGeometry(a, b, c, 1, 1, 1).translate(x, y, z), col]; return blob([ball(0, .012, 0, .050, .040, .042, 1, 18), ball(0, .012, .018, .038, .028, .028, 2, 16), ball(-.014, .016, .044, .005, .008, .003, 7, 8), ball(.014, .016, .044, .005, .008, .003, 7, 8), ball(0, .002, .045, .007, .003, .002, 7, 8), ball(-.050, .012, 0, .010, .016, .016, 0, 10), ball(.050, .012, 0, .010, .016, .016, 0, 10), ball(0, .047, 0, .038, .012, .034, 0, 14), ball(0, .043, .030, .026, .005, .016, 0, 12), ball(.018, .062, 0, .006, .006, .006, 3, 8), ball(0, -.036, 0, .030, .020, .024, 1, 12), bx(0, -.036, .021, .010, .030, .008, 0), ball(-.030, -.034, .006, .010, .014, .010, 5, 8), ball(.030, -.034, .006, .010, .014, .010, 5, 8)]); },
  uni: () => blob([ball(0, -.008, -.010, .032, .030, .046, 5, 16), ball(0, .026, .034, .022, .024, .026, 5, 14), ball(0, .020, .056, .014, .012, .012, 1, 10), cone(0, .046, .040, .006, .030, new THREE.Vector3(0, 1, .35), 6), ...eyes(.018, .030, .046, .005), ball(0, .040, .014, .010, .018, .014, 3, 10), ball(0, .022, -.002, .010, .020, .014, 3, 10), ball(0, .002, -.058, .009, .022, .012, 3, 10), ball(-.016, .046, .026, .005, .010, .005, 5, 8), ball(.016, .046, .026, .005, .010, .005, 5, 8), ball(-.018, -.036, .014, .010, .018, .010, 5, 8), ball(.018, -.036, .014, .010, .018, .010, 5, 8), ball(-.018, -.036, -.034, .010, .018, .010, 5, 8), ball(.018, -.036, -.034, .010, .018, .010, 5, 8)]),
};
// 小插画
const A = {
  wave: (c1, c2) => (g, w, h) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? c1 : c2; g.beginPath(); const y = h * (.70 + k * .08); g.moveTo(-w / 2, h); for (let x = -w / 2; x <= w / 2; x += 6) g.lineTo(x, y + Math.sin(x * .05 + k * 1.4) * h * .03); g.lineTo(w / 2, h); g.fill(); } },
  reef: (g, w, h) => { g.fillStyle = '#e9e2cf'; g.beginPath(); g.arc(0, h * .27, h * .14, 0, 7); g.fill(); g.fillStyle = '#0c0d10'; g.beginPath(); g.moveTo(-w / 2, h * .42); g.lineTo(-w * .2, h * .24); g.lineTo(-w * .06, h * .34); g.lineTo(w * .1, h * .18); g.lineTo(w * .28, h * .36); g.lineTo(w / 2, h * .28); g.lineTo(w / 2, h * .44); g.fill(); },
  tiger: (g, w, h) => { g.strokeStyle = '#1b1206'; g.lineWidth = h * .035; g.lineCap = 'round'; for (let i = -3; i <= 3; i++) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * w * .47, h * (.24 + i * .085 + .12)); g.quadraticCurveTo(s * w * .34, h * (.21 + i * .085 + .12), s * w * .24, h * (.27 + i * .085 + .12)); g.stroke(); } } },
  star: (c) => (g, w, h) => { g.fillStyle = c; const r = rng(5); for (let i = 0; i < 46; i++) { const s = r() * 3.4 + .6; g.globalAlpha = .3 + r() * .7; g.fillRect((r() - .5) * w, r() * h, s, s); } },
  tram: (g, w, h) => { g.fillStyle = '#d9b36a'; g.fillRect(-w * .30, h * .14, w * .60, h * .22); g.fillStyle = '#1c1410'; for (let i = 0; i < 5; i++) g.fillRect(-w * .27 + i * w * .112, h * .17, w * .085, h * .09); g.fillStyle = '#d9b36a'; g.fillRect(-1.5, h * .06, 3, h * .09); g.beginPath(); g.arc(-w * .17, h * .37, h * .03, 0, 7); g.arc(w * .17, h * .37, h * .03, 0, 7); g.fill(); },
  cherry: (g, w, h) => { g.strokeStyle = '#3d6b34'; g.lineWidth = 4; g.beginPath(); g.moveTo(-w * .1, h * .32); g.quadraticCurveTo(-w * .02, h * .14, w * .08, h * .08); g.quadraticCurveTo(w * .06, h * .2, w * .12, h * .33); g.stroke(); for (const x of [-w * .1, w * .12]) { g.fillStyle = '#d3122f'; g.beginPath(); g.arc(x, h * .36, h * .085, 0, 7); g.fill(); g.fillStyle = '#ffb3bd'; g.beginPath(); g.arc(x - h * .03, h * .33, h * .018, 0, 7); g.fill(); } },
  neon: (c1, c2) => (g, w, h) => { g.lineWidth = 5; g.shadowBlur = 16; for (let i = 0; i < 5; i++) { g.strokeStyle = g.shadowColor = i % 2 ? c1 : c2; g.beginPath(); g.moveTo(-w / 2, h * (.1 + i * .09)); g.lineTo(-w * .1 + i * 8, h * (.1 + i * .09)); g.lineTo(w * .1 + i * 8, h * (.26 + i * .05)); g.lineTo(w / 2, h * (.26 + i * .05)); g.stroke(); } },
  fish: (c) => (g, w, h) => { g.fillStyle = c; g.beginPath(); g.ellipse(-w * .04, h * .62, w * .27, h * .11, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .18, h * .62); g.lineTo(w * .36, h * .53); g.lineTo(w * .36, h * .71); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-w * .20, h * .60, 7, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(-w * .20, h * .60, 3.4, 0, 7); g.fill(); },
  urchin: (g, w, h) => { g.save(); g.translate(0, h * .64); g.strokeStyle = '#17131f'; g.lineWidth = 4; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * w * .34, Math.sin(a) * w * .34); g.stroke(); } g.fillStyle = '#17131f'; g.beginPath(); g.arc(0, 0, w * .21, 0, 7); g.fill(); g.fillStyle = '#ff9d1f'; for (let i = 0; i < 5; i++) { g.save(); g.rotate(i / 5 * 6.283); g.beginPath(); g.ellipse(0, -w * .10, w * .035, w * .075, 0, 0, 7); g.fill(); g.restore(); } g.restore(); },
  bowl: (soup, bits) => (g, w, h) => { g.fillStyle = '#f3efe6'; g.beginPath(); g.ellipse(0, h * .58, w * .40, h * .17, 0, 0, 7); g.fill(); g.fillStyle = soup; g.beginPath(); g.ellipse(0, h * .575, w * .35, h * .14, 0, 0, 7); g.fill(); const r = rng(9); for (let i = 0; i < 16; i++) { g.fillStyle = bits[i % bits.length]; g.beginPath(); g.ellipse((r() - .5) * w * .5, h * (.575 + (r() - .5) * .15), 11, 7, r() * 3, 0, 7); g.fill(); } },
  rice: (bits, bg = '#f6f2e8') => (g, w, h) => { g.fillStyle = '#15171b'; roundRect(g, -w * .46, h * .08, w * .92, h * .84, 12); g.fill(); g.fillStyle = bg; roundRect(g, -w * .43, h * .12, w * .50, h * .76, 8); g.fill(); const r = rng(3); for (let i = 0; i < 40; i++) { g.fillStyle = bits[i % bits.length]; g.beginPath(); g.ellipse(w * (.10 + r() * .30), h * (.16 + r() * .68), 13, 8, r() * 3, 0, 7); g.fill(); } g.fillStyle = '#1b1b1b'; for (let i = 0; i < 22; i++) g.fillRect(-w * .4 + r() * w * .42, h * (.16 + r() * .65), 3, 3); },
};
const nori = (label, c, sub) => flat({ h: 256, bg: '#10231b', bg2: '#0c1a15', side: '#0e1f18', main: label, sub, fg: '#fff', acc: '#fff', ol: c, fs: 40, ty: .60, sy: .84, ss: 18, art: (g, w, h) => { g.fillStyle = c; g.fillRect(-w / 2, h * .46, w, h * .54); g.fillStyle = '#ffffff22'; g.fillRect(-4, 0, 8, h); } });

// ———— 目录。half 是碰撞半尺寸 [hx,hy,hz]；cyl 为 [半径, 半高]
export const TYPES = [];
const T = (id, o) => { TYPES.push({ id, ...o }); };
const CAN5 = { geo: 'can5', cyl: [.033, .084], mass: .53, metal: 1 };
const CAN3 = { geo: 'can3', cyl: [.033, .061], mass: .36, metal: 1 };
const BEER = { geo: 'beer', cyl: [.031, .115], mass: .55, glass: 1, neck: 1 };
const SPIR = { geo: 'spirit', cyl: [.040, .150], mass: .95, glass: 1, neck: 1 };
const SAKE = { geo: 'sake', cyl: [.036, .130], mass: .70, glass: 1, neck: 1 };
const JAR = { geo: 'jar', cyl: [.034, .054], mass: .30, glass: 1 };
const PET = { geo: 'pet', cyl: [.033, .108], mass: .52 };

// ——— 酒（12 款，凑齐一份「夜饮单」）
T('reef', { ...CAN5, name: '黑礁世涛', en: 'BLACK REEF STOUT', price: 14, abv: 6.8, cat: 'beer', color: '#e9e2cf',
  label: () => round({ bg: '#101317', bg2: '#07080a', main: '黑礁', sub: '黑石礁世涛 · STOUT', abv: 'ALC 6.8%', fg: '#e9e2cf', acc: '#c9a45c', art: A.reef, ty: .57 }),
  note: '烤麦、海盐、一点点铁锈味。', mem: '黑石礁的礁石退潮时才露出来。人也是。' });
T('tiger', { ...CAN5, name: '老虎滩拉格', en: 'TIGER BEACH LAGER', price: 8, abv: 4.3, cat: 'beer', color: '#f7a51c',
  label: () => round({ bg: '#f9b021', bg2: '#e5780c', main: '老虎滩', sub: '冰拉格 · LAGER', abv: 'ALC 4.3%', fg: '#1b1206', art: A.tiger, ty: .50 }),
  note: '清脆，便宜，像夏天的一巴掌。', mem: '小时候的老虎滩真有老虎吗？没人记得了，记忆诊所说要加钱。' });
T('xinghai', { ...BEER, name: '星海原浆', en: 'XINGHAI RAW', price: 16, abv: 5.0, cat: 'beer', color: '#59c8ff', tint: '#17402a',
  label: () => round({ bg: '#123a26', bg2: '#0b2618', panel: '#e8f4ff', py: .47, ph: .44, main: '星海原浆', sub: '七日鲜 · 未过滤', abv: 'ALC 5.0%', fg: '#0d3a78', acc: '#0d3a78', fs: 50, ty: .60, sy: .75, ay: .85, cap: '#d8b44a' }),
  note: '浑浊，酵母香，喝的是时间。', mem: '星海广场的海风能把人吹醒，可惜今晚只有雨。' });
T('tram201', { ...BEER, name: '201 路末班黑啤', en: 'LAST TRAM DUNKEL', price: 18, abv: 5.6, cat: 'beer', color: '#d9b36a',
  label: () => round({ bg: '#2a1408', bg2: '#160a04', panel: '#efe2c4', py: .40, ph: .52, main: '末班车', sub: '201 路 · 黑啤 DUNKEL', abv: 'ALC 5.6%', fg: '#2a1408', acc: '#7a2f12', fs: 52, ty: .58, sy: .73, ay: .84, cap: '#a83a20' }),
  note: '焦糖、黑面包，最后一站的甜。', mem: '23:50 的末班车，司机认识每一个不想回家的人。' });
T('fujia', { ...CAN3, name: '傅家庄小麦', en: 'FUJIA WHEAT', price: 12, abv: 4.8, cat: 'beer', color: '#ffe9a8',
  label: () => round({ bg: '#fff3d2', bg2: '#ffd977', main: '小麦白', sub: '傅家庄 · WEISSBIER', abv: 'ALC 4.8%', fg: '#0f5c6e', art: A.wave('#36b3c4', '#8fe0e2'), ty: .30, sy: .50, ay: .60 }),
  note: '香蕉、丁香、海边的下午三点。', mem: '有人在沙滩上写过我的名字，潮水没给面子。' });
T('highball', { ...CAN5, name: '霓虹嗨棒', en: 'NEON HIGHBALL', price: 15, abv: 9.0, cat: 'beer', color: '#ff3d9a',
  label: () => round({ bg: '#16091f', bg2: '#2a0a3a', main: '霓虹', sub: '威士忌苏打 · HIGHBALL', abv: 'ALC 9%', fg: '#ff6ab8', acc: '#5fe9ff', art: A.neon('#ff3d9a', '#35e6ff'), ty: .62, sy: .78, ay: .88 }),
  note: '气泡先到，后悔后到。', mem: '街上的灯牌坏了三个月，只剩「欢」字还亮着。' });
T('cherry', { ...JAR, name: '大樱桃酒', en: 'CHERRY CUP', price: 19, abv: 12, cat: 'spirit', color: '#ff3350',
  label: () => round({ bg: '#7c0a1d', bg2: '#4d0411', panel: '#ffeef0', py: .06, ph: .80, main: '大樱桃', sub: '金州美早 · 果酒', abv: 'ALC 12%', fg: '#b3112d', art: A.cherry, fs: 50, ty: .56, cap: '#e8c8cc' }),
  note: '甜得像有人在哄你。', mem: '六月的樱桃一箱一箱寄出去，收件人后来搬走了。' });
T('sake', { ...SAKE, name: '旅顺口纯米', en: 'PORT ARTHUR JUNMAI', price: 38, abv: 15, cat: 'spirit', color: '#bfe6ff',
  label: () => round({ bg: '#24506e', bg2: '#163449', panel: '#f7f5ee', py: .42, ph: .50, main: '旅顺口', sub: '纯米大吟酿', abv: 'ALC 15%', fg: '#14202a', acc: '#b02a2a', fs: 54, ty: .60, sy: .76, ay: .86, cap: '#101820' }),
  note: '梨皮、白米、冷下来的军港。', mem: '军港之夜静悄悄。现在连海浪都是付费音源。' });
T('umeshu', { ...SAKE, name: '海雾梅酒', en: 'SEA FOG UMESHU', price: 32, abv: 11, cat: 'spirit', color: '#ffd05a',
  label: () => round({ bg: '#b47a1c', bg2: '#7d4c0a', panel: '#1d2b24', py: .42, ph: .50, main: '海雾', sub: '青梅酒 · UMESHU', abv: 'ALC 11%', fg: '#ffe39a', acc: '#a7d8b5', fs: 60, ty: .60, sy: .77, ay: .87, cap: '#d8d0b8' }),
  note: '酸甜之间有一层雾。', mem: '四月的海雾会把整座城市吞掉，那几天没人问我去哪了。' });
T('whisky', { ...SPIR, name: '泥洼桥单一麦芽', en: 'NIWA BRIDGE 12Y', price: 88, abv: 43, cat: 'spirit', color: '#ffae4a',
  label: () => round({ bg: '#8a4410', bg2: '#5a2606', panel: '#15110c', py: .40, ph: .46, main: '泥洼桥', sub: 'SINGLE MALT · 12 YEARS', abv: 'ALC 43%', fg: '#f0c987', acc: '#c9a45c', fs: 52, ss: 15, ty: .55, sy: .71, ay: .80, cap: '#1a120a' }),
  note: '泥煤、皮革、旧雨衣。', mem: '便宜的记忆是租来的，这瓶的十二年是真的。' });
T('baijiu', { ...SPIR, name: '老滨城 52°', en: 'OLD HARBOR 52', price: 46, abv: 52, cat: 'spirit', color: '#ff4b3a',
  label: () => round({ bg: '#e8eef0', bg2: '#c4ced2', panel: '#b3140f', py: .38, ph: .50, main: '老滨城', sub: '粮食酒 · 五十二度', abv: '52% VOL', fg: '#ffe9c2', acc: '#ffd28a', fs: 54, ty: .55, sy: .72, ay: .82, cap: '#c01b12' }),
  note: '一条火线，从喉咙到脚跟。', mem: '我爸说过，喝完这个就别谈感情了，直接谈海鲜。' });
T('synth', { ...JAR, name: '合成乙醇 No.9', en: 'SYNTH-9', price: 24, abv: 30, cat: 'spirit', color: '#4dffcf', glow: '#1fffc0',
  label: () => round({ bg: '#1effc4', bg2: '#0a9c8c', panel: '#051a18', py: .28, ph: .46, main: 'No.9', sub: '合成乙醇 · 无情绪残留', abv: 'ALC 30%', fg: '#6dffdc', acc: '#6dffdc', fs: 66, ss: 15, ty: .44, sy: .62, ay: .84, cap: '#0b2f2c' }),
  note: '没有年份，没有产地，没有昨天。', mem: '仿生人最爱喝这个。尝起来……像别人的梦。' });

// ——— 软饮：解酒
T('water', { ...PET, name: '净水站 7 号', en: 'WATER', price: 3, cat: 'soft', sober: .16, liquid: 1, color: '#bfe9ff',
  label: () => round({ bg: '#a7d3e8', bg2: '#7fb5d2', panel: '#ffffff', py: .36, ph: .34, main: '净水', sub: '反渗透 · 7 号站', fg: '#1558a8', fs: 52, ty: .49, sy: .63, cap: '#1558a8' }), note: '什么味道都没有，真好。' });
T('tea', { ...PET, name: '深夜乌龙', en: 'OOLONG', price: 6, cat: 'soft', sober: .13, liquid: 1, color: '#d99a4a',
  label: () => round({ bg: '#8a4a12', bg2: '#5e2d08', panel: '#1c2a1c', py: .34, ph: .38, main: '乌龙', sub: '无糖 · 深夜版', fg: '#e8d7a5', fs: 56, ty: .49, sy: .64, cap: '#e8e4d8' }), note: '苦一下，人就清楚了。' });
T('coffee', { ...CAN3, name: '零点黑咖', en: 'ZERO COFFEE', price: 9, cat: 'soft', sober: .12, liquid: 1, color: '#c98a5a',
  label: () => round({ bg: '#1b1210', bg2: '#3a2016', main: '零点', sub: 'BLACK COFFEE', fg: '#f3d9b8', acc: '#d0643a', ty: .42, sy: .64 }), note: '给不打算睡的人。' });
T('soda', { ...CAN3, name: '海盐汽水', en: 'SEA SALT SODA', price: 5, cat: 'soft', sober: .05, liquid: 1, color: '#58e0ff',
  label: () => round({ bg: '#e4fbff', bg2: '#7fe3ff', main: '海盐', sub: '汽水 SEA SALT', fg: '#0b6fae', acc: '#ff5a7a', art: A.wave('#0fa6dc', '#4cd0f5'), ty: .34, sy: .56 }), note: '小时候的味道，涨价了。' });
T('energy', { ...CAN3, name: '过载 OVERCLOCK', en: 'ENERGY', price: 11, cat: 'soft', sober: .06, liquid: 1, color: '#c6ff3a',
  label: () => round({ bg: '#0c0f0a', bg2: '#1b2a08', main: '过载', sub: 'OVERCLOCK 5.2GHz', fg: '#c6ff3a', acc: '#c6ff3a', art: A.neon('#c6ff3a', '#6aff5a'), ty: .60, sy: .77 }), note: '心跳跟上了霓虹灯的频率。' });
T('milk', { geo: 'carton', half: [.035, .10, .035], mass: .5, name: '夜牛奶', en: 'MILK', price: 7, cat: 'soft', sober: .11, liquid: 1, color: '#ffffff',
  label: () => flat({ bg: '#ffffff', bg2: '#dff0ff', side: '#e9f4ff', main: '夜\n牛奶', fg: '#1c56b8', sub: '晚安专用 500ml', ss: 24, fs: 74, ty: .28, art: (g, w, h) => { g.fillStyle = '#1c56b8'; g.beginPath(); g.arc(w * .26, h * .12, 24, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(w * .33, h * .10, 21, 0, 7); g.fill(); } }), note: '温柔的东西通常保质期很短。' });

// ——— 吃的
const BAG = { geo: 'bag', half: [.075, .10, .024], mass: .11, food: 1 };
T('chipU', { ...BAG, name: '海胆味薯片', price: 9, cat: 'snack', sober: .05, label: () => flat({ bg: '#ffd23a', bg2: '#ff9a1a', main: '海胆', sub: '脆薯片 URCHIN', fg: '#fff', ol: '#1a1220', acc: '#1a1220', art: A.urchin, fs: 84, ty: .22 }), note: '鲜得有点可疑。' });
T('chipB', { ...BAG, name: '鲅鱼脆片', price: 8, cat: 'snack', sober: .05, label: () => flat({ bg: '#1c6fd0', bg2: '#0a3a86', main: '鲅鱼脆', sub: '深海风味 90g', fg: '#fff', ol: '#07204c', acc: '#fff', art: A.fish('#b9d6ee'), fs: 70, ty: .22 }), note: '嚼起来像在跟海说话。' });
T('chipS', { ...BAG, name: '麻辣海带丝', price: 6, cat: 'snack', sober: .05, label: () => flat({ bg: '#c81e1e', bg2: '#7a0c12', main: '海带丝', sub: '麻辣 · 停不下来', fg: '#ffe27a', ol: '#3a0508', acc: '#ffe27a', art: (g, w, h) => { g.strokeStyle = '#1f5a34'; g.lineWidth = 10; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-w * .36 + i * w * .09, h * .78); g.bezierCurveTo(-w * .5 + i * w * .1, h * .6, -w * .2 + i * w * .07, h * .58, -w * .34 + i * w * .085, h * .44); g.stroke(); } }, fs: 70, ty: .22 }), note: '嘴麻了，心就不麻了。' });
T('squid', { ...BAG, name: '手撕鱿鱼', price: 18, cat: 'snack', sober: .06, label: () => flat({ bg: '#f3e6cf', bg2: '#d9b98a', main: '鱿鱼丝', sub: '下酒第一名', fg: '#7c2413', ol: '#fff7e8', acc: '#7c2413', art: (g, w, h) => { g.fillStyle = '#e07a4a'; g.beginPath(); g.moveTo(0, h * .42); g.quadraticCurveTo(w * .24, h * .52, w * .12, h * .68); g.lineTo(-w * .12, h * .68); g.quadraticCurveTo(-w * .24, h * .52, 0, h * .42); g.fill(); g.strokeStyle = '#e07a4a'; g.lineWidth = 7; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-w * .1 + i * w * .04, h * .67); g.lineTo(-w * .14 + i * w * .055, h * .82); g.stroke(); } }, fs: 70, ty: .22 }), note: '跟黑礁绝配。' });
const BOX = { geo: 'box', half: [.06, .085, .022], mass: .16, food: 1 };
T('cookie', { ...BOX, name: '白塔饼干', price: 10, cat: 'snack', sober: .06, label: () => flat({ bg: '#f7efe0', bg2: '#ecd7b0', side: '#d8b98a', main: '白塔', sub: '黄油饼干', fg: '#7a3d12', art: (g, w, h) => { g.fillStyle = '#d79a4e'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i % 3 - 1) * w * .28, h * (.55 + (i > 2 ? .19 : 0)), 26, 0, 7); g.fill(); } g.fillStyle = '#8a5220'; for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) g.fillRect((i % 3 - 1) * w * .28 - 9 + (k % 2) * 14, h * (.55 + (i > 2 ? .19 : 0)) - 9 + (k > 1 ? 13 : 0), 5, 5); }, fs: 76, ty: .22 }), note: '渣掉了一身，没关系。' });
T('pocky', { ...BOX, name: '樱花棒', price: 9, cat: 'snack', sober: .05, label: () => flat({ bg: '#ffb7cf', bg2: '#ff6f9f', side: '#ff5a90', main: '樱花棒', sub: 'SAKURA STICK', fg: '#fff', ol: '#c21d5c', art: (g, w, h) => { for (let i = 0; i < 7; i++) { g.save(); g.translate(-w * .32 + i * w * .107, h * .62); g.rotate(-.18); g.fillStyle = '#ffe3ec'; g.fillRect(-6, -h * .2, 12, h * .30); g.fillStyle = '#c98a4a'; g.fillRect(-6, h * .1, 12, h * .06); g.restore(); } }, fs: 68, ty: .20 }), note: '旅顺的樱花只开十天。' });
T('choc', { geo: 'bar', half: [.055, .022, .010], mass: .06, food: 1, name: '夜航巧克力', price: 7, cat: 'snack', sober: .04, label: () => flat({ h: 110, bg: '#2a1524', bg2: '#4d1f3b', side: '#1a0c16', main: '夜航 78%', fg: '#ffcf8a', fs: 44, ty: .52 }), note: '苦 78%，甜 22%，比例合理。' });
T('gum', { geo: 'bar', half: [.055, .022, .010], mass: .05, food: 1, name: '极光薄荷糖', price: 4, cat: 'snack', sober: .03, label: () => flat({ h: 110, bg: '#0bb3a4', bg2: '#0a6f9a', side: '#08596b', main: '极光薄荷', fg: '#eaffff', fs: 42, ty: .52 }), note: '说话都带着冷气。' });
const CUPN = { geo: 'cupn', cyl: [.050, .053], mass: .1, food: 1 };
T('noodleH', { ...CUPN, name: '海鲜杯面', price: 8, cat: 'noodle', sober: .10, label: () => round({ bg: '#ffffff', bg2: '#ffe9e0', main: '海鲜面', sub: '虾 · 蛤蜊 · 裙带菜', fg: '#d6231f', art: (g, w, h) => { g.fillStyle = '#d6231f'; g.fillRect(-w / 2, 0, w, h * .16); g.fillRect(-w / 2, h * .84, w, h * .16); }, ty: .46, sy: .70, cap: '#f1ece2' }), note: '热气把眼镜糊住的那种幸福。' });
T('noodleL', { ...CUPN, name: '爆辣杯面', price: 8, cat: 'noodle', sober: .10, label: () => round({ bg: '#1b0b0b', bg2: '#a01313', main: '爆辣', sub: '3000 SHU · 慎入', fg: '#ffd23a', acc: '#fff', art: A.neon('#ff4a1a', '#ff9a1a'), ty: .56, sy: .76, cap: '#2b1414' }), note: '辣到系统重启。' });
T('noodleM', { ...CUPN, name: '焖子杯', price: 12, cat: 'noodle', sober: .12, label: () => round({ bg: '#e9dcc0', bg2: '#c9a76a', main: '焖子', sub: '麻酱蒜汁 · 大连限定', fg: '#4b2a10', acc: '#a3301a', ty: .46, sy: .70, cap: '#efe6d2' }), note: '蒜汁一浇，全城都认识你。' });
const ONI = { geo: 'onigiri', half: [.045, .040, .016], mass: .12, food: 1 };
T('oniU', { ...ONI, name: '海胆饭团', price: 13, cat: 'fresh', sober: .10, label: () => nori('海胆', '#ff9a1a', '至尊饭团'), note: '一口下去是退潮的海。' });
T('oniX', { ...ONI, name: '咸鱼饼子饭团', price: 9, cat: 'fresh', sober: .10, label: () => nori('咸鱼', '#d9b52a', '饼子风味'), note: '奶奶会骂这是什么东西，然后吃完。' });
T('oniS', { ...ONI, name: '鲅鱼饭团', price: 9, cat: 'fresh', sober: .10, label: () => nori('鲅鱼', '#1c7fd0', '照烧'), note: '踏实。' });
T('sand', { geo: 'sand', half: [.055, .050, .030], mass: .16, food: 1, name: '蛋沙拉三明治', price: 11, cat: 'fresh', sober: .10, label: () => flat({ h: 256, bg: '#fff7e4', bg2: '#ffe9ad', side: '#f8dc8a', main: '蛋沙拉', fg: '#8a5a12', sub: '厚切', fs: 44, ty: .58, sy: .82, ss: 22 }), note: '软得像周日早上。' });
const BEN = { geo: 'bento', half: [.105, .022, .075], mass: .42, food: 1, flat: 1 };
T('benA', { ...BEN, name: '海肠捞饭', price: 28, cat: 'fresh', sober: .18, label: () => flat({ h: 190, bg: '#101215', side: '#15171b', main: '海肠捞饭', fg: '#fff', ol: '#c4371f', fs: 40, ty: .84, art: A.rice(['#f0b39a', '#e98f73', '#5f9a3a']) }), note: '贵，但值得。' });
T('benB', { ...BEN, name: '鲅鱼饺子盒', price: 22, cat: 'fresh', sober: .18, label: () => flat({ h: 190, bg: '#101215', side: '#15171b', main: '鲅鱼饺子', fg: '#fff', ol: '#1c56b8', fs: 40, ty: .84, art: A.rice(['#f7f0dd', '#eadfc2', '#fffaf0'], '#f1e6cd') }), note: '皮薄，馅大，话少。' });
T('benC', { ...BEN, name: '照烧鸡便当', price: 20, cat: 'fresh', sober: .18, label: () => flat({ h: 190, bg: '#101215', side: '#15171b', main: '照烧鸡', fg: '#fff', ol: '#a3521a', fs: 40, ty: .84, art: A.rice(['#a3521a', '#c9742a', '#3f7a2f']) }), note: '标准答案。' });

// ——— 日用 / 赛博小件
T('mag', { geo: 'mag', half: [.10, .135, .004], mass: .22, name: '《滨城夜游》', price: 15, cat: 'mag', label: () => flat({ h: 350, bg: '#0a1530', bg2: '#3b0c3f', side: '#e8e8e8', main: '滨城\n夜游', fg: '#5fe9ff', sub: '本期：雨夜去哪喝', acc: '#ffb0d8', fs: 88, ty: .18, ss: 21, art: A.star('#fff') }), note: '' });
T('mag2', { geo: 'mag', half: [.10, .135, .004], mass: .22, name: '《电子羊》月刊', price: 15, cat: 'mag', label: () => flat({ h: 350, bg: '#f2ead8', bg2: '#e0c9a0', side: '#e8e8e8', main: '电子羊', fg: '#b3140f', sub: '仿生人会梦见焖子吗', acc: '#1b1b1b', fs: 74, ty: .14, ss: 20, art: (g, w, h) => { g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(0, h * .55, w * .26, h * .13, 0, 0, 7); g.fill(); g.fillRect(-w * .18, h * .6, 9, h * .16); g.fillRect(w * .13, h * .6, 9, h * .16); g.beginPath(); g.ellipse(-w * .29, h * .48, 24, 32, .4, 0, 7); g.fill(); g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(-w * .31, h * .47, 6, 0, 7); g.fill(); } }), note: '' });
T('cell', { geo: 'pack', half: [.028, .042, .011], mass: .08, name: '义体电池', price: 25, cat: 'tech', label: () => flat({ h: 300, bg: '#0d1218', bg2: '#0d2c33', side: '#0d1218', main: '电池', fg: '#3dffe0', sub: '9V 义体通用', acc: '#fff', fs: 84, ty: .40, ss: 30, art: A.neon('#3dffe0', '#ffb84a') }), note: '' });
T('chip', { geo: 'pack', half: [.028, .042, .011], mass: .05, name: '记忆体 64T', price: 66, cat: 'tech', label: () => flat({ h: 300, bg: '#f2f4f7', bg2: '#c4d2e4', side: '#8fa0b8', main: '记忆\n64T', fg: '#ff3d6a', sub: '老虎滩诊所认证', acc: '#24324a', fs: 82, ty: .28, ss: 27 }), note: '' });
T('tissue', { geo: 'box', half: [.06, .085, .022], mass: .1, name: '雨天纸巾', price: 5, cat: 'tech', label: () => flat({ bg: '#e9f5ff', bg2: '#b8d9f7', side: '#cfe6fb', main: '纸巾', sub: '专治淋雨和失恋', fg: '#2a62a8', acc: '#2a62a8', fs: 84, ty: .34, ss: 23, art: (g, w, h) => { g.strokeStyle = '#7fb2e2'; g.lineWidth = 5; for (let i = 0; i < 12; i++) { const x = (i % 6 - 2.5) * w * .15, y = h * (.56 + (i > 5 ? .14 : 0)); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y + 26); g.stroke(); } } }), note: '' });

// ——— 柜台现做
T('oden', { geo: 'oden', cyl: [.052, .055], mass: .35, food: 1, name: '关东煮', price: 16, cat: 'hot', hot: 1, sober: .24, label: () => round({ bg: '#fff8ea', bg2: '#f6e3bb', main: '关东煮', sub: '萝卜 · 鱼蛋 · 海带结', fg: '#a3301a', fs: 54, ty: .46, sy: .70, cap: '#b5772e' }), note: '萝卜吸满了汤，像吸满了夜。' });
T('chick', { geo: 'pack2', half: [.045, .055, .020], mass: .14, food: 1, name: '黄金炸鸡', price: 12, cat: 'hot', hot: 1, sober: .16, label: () => flat({ h: 300, bg: '#d9812a', bg2: '#ffffff', side: '#ffd9a0', main: '炸鸡', fg: '#fff', ol: '#c4241a', sub: '趁热', acc: '#c4241a', fs: 80, ty: .64, ss: 34, art: (g, w, h) => noiseFillShift(g, w, h) }), note: '酒的左膀右臂。' });
// ——— 冰杯：空的，倒什么是什么
T('icecup', { geo: 'glass', cyl: [.041, .051], mass: .16, name: '冰杯', price: 3, cat: 'cup', cup: 1, color: '#bfe9ff', note: '',
  label: () => tex(512, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(190,230,255,.20)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(235,250,255,.75)'; g.fillRect(0, 0, w, 12); g.fillRect(0, h * .92, w, h * .08); for (const x of [w * .25, w * .75]) { g.fillStyle = 'rgba(10,85,204,.92)'; g.font = `44px ${FT}`; g.textAlign = 'center'; g.fillText('洛森冰杯', x, h * .56); g.fillStyle = 'rgba(255,79,158,.92)'; g.fillRect(x - 84, h * .62, 168, 5); } }) });
// ——— 抓娃娃机里的公仔
const PLUSH = { ball: .052, half: [.052, .050, .052], mass: .09, price: 0, cat: 'toy', label: palette };
T('plWhale', { ...PLUSH, geo: 'whale', name: '霓虹鲸公仔', color: '#2f7fe8', note: '按一下肚子会叫。叫的是「嗡——」。' });
T('plSheep', { ...PLUSH, geo: 'sheep', name: '电子羊公仔', color: '#eef4fa', note: '数到第七只的时候，它自己先睡着了。' });
T('plUrchin', { ...PLUSH, geo: 'urchin', name: '海胆公仔', color: '#7a4bb0', note: '看起来扎手，其实是软的。跟某些人一样。' });
T('plBot', { ...PLUSH, geo: 'bot', name: '小森公仔', color: '#4fe6ff', note: '小森说这不像它。它明明更高。' });
T('plUni', { ...PLUSH, geo: 'uni', name: '独角兽公仔', color: '#dfe6ee', note: '好像在哪儿见过。大概是梦里。' });
function noiseFillShift(g, w, h) { g.save(); g.translate(-w / 2, 0); noiseFill(g, w, h * .45, 260, ['#8a3f0c', '#f0a84a', '#b8621a', '#ffcf7a'], 5, 20, .8, 4); g.restore(); g.fillStyle = '#f7f2ea'; g.fillRect(-w / 2, h * .42, w, h); }

const GEO = {
  can5: () => can(.168), can3: () => can(.122), beer: () => beer(.23, .031), spirit: () => spirit(.30, .040), sake: () => beer(.26, .036), jar: () => jar(.108, .034), pet: () => pet(.216, .033),
  carton: () => carton(.07, .20, .07), bag: () => bag(.15, .20, .05), box: () => box(.12, .17, .044), bar: () => box(.11, .044, .020), cupn: () => cup(.106, .048), onigiri: () => prism(.09, .080, .032), sand: () => prism(.11, .10, .06), bento: () => bento(.21, .044, .15), mag: () => box(.20, .27, .008), pack: () => box(.056, .084, .022), pack2: () => box(.09, .11, .04), oden: () => cup(.11, .050),
  glass: () => lathe([[0, 0], [.030, 0], [.0315, .002], [.0400, .100], [.0412, .1015], [.0400, .1025], [.0385, .100], [.0300, .006], [0, .006]], 24, 1e9), ...PL,
};
export const BY = Object.fromEntries(TYPES.map(t => [t.id, t]));
export const DRINKS = TYPES.filter(t => t.abv);

export function buildProducts(env) {
  const cache = {};
  for (const t of TYPES) {
    t.g = cache[t.geo] ||= GEO[t.geo]();
    if (!t.g.boundingBox) t.g.computeBoundingBox();
    if (t.cyl) t.half = [t.cyl[0], t.cyl[1], t.cyl[0]]; if (t.cat === 'toy') buildProducts.pal ||= palette();
    t.map = t.cat === 'toy' ? buildProducts.pal : t.label();
    t.m = new THREE.MeshStandardMaterial({
      map: t.map, envMap: env, envMapIntensity: t.glass ? 1.15 : t.metal ? 1.05 : .85,
      roughness: t.glass ? .10 : t.metal ? .30 : t.geo === 'bag' ? .34 : .55, metalness: t.metal ? .45 : 0,
    });
    if (t.cat === 'toy') { t.m.roughness = .92; t.m.envMapIntensity = .7; t.m.emissiveMap = t.map; t.m.emissive = new THREE.Color(0xffffff); t.m.emissiveIntensity = .20; }
    if (t.cup) Object.assign(t.m, { transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .06, envMapIntensity: 1.8 });
    if (t.glow) { t.m.emissiveMap = t.map; t.m.emissive = new THREE.Color(0xffffff); t.m.emissiveIntensity = .9; }
    t.sound = t.glass ? 'glass' : t.metal ? 'can' : t.geo === 'pet' ? 'pet' : 'soft';
  }
}
