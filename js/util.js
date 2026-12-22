// 通用小工具：随机数、插值、画布贴图、静态几何合批
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FT = '"ZCOOL QingKe HuangYou","Microsoft YaHei","PingFang SC",sans-serif';
export const FB = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
export const FD = '"DotGothic16","Consolas",monospace';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function dampAngle(a, b, k, dt) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
}
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function tex(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData = { canvas: c, ctx: g };
  return t;
}

// 竖排 / 横排霓虹字
export function neonText(g, str, x, y, size, color, { vertical = false, font = FT, core = new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), .30).getStyle(), glow = 0.55, weight = '' } = {}) {
  g.save();
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (fn) => {
    if (vertical) [...str].forEach((ch, i) => fn(ch, x, y + i * size * 1.06));
    else fn(str, x, y);
  };
  g.shadowColor = color; g.lineJoin = 'round';
  g.strokeStyle = color; g.fillStyle = color;
  g.shadowBlur = size * glow * .55; g.lineWidth = size * 0.085;
  put((s, a, b) => g.strokeText(s, a, b));
  g.shadowBlur = 0; g.globalAlpha = 0.80; g.fillStyle = core;
  g.font = `${weight} ${size}px ${font}`;
  put((s, a, b) => g.fillText(s, a, b));
  g.restore();
}

export function noiseFill(g, w, h, n, colors, smin, smax, alpha, seed = 7) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * r();
    g.fillStyle = colors[(r() * colors.length) | 0];
    const s = smin + r() * (smax - smin);
    g.fillRect(r() * w, r() * h, s, s * (0.3 + r()));
  }
  g.globalAlpha = 1;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// 把大量静态盒子 / 圆柱按材质合并成一个网格
export class Batch {
  constructor() { this.map = new Map(); }
  add(mat, geo, matrix) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (matrix) g.applyMatrix4(matrix);
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
  }
  at(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : s);
    this.add(mat, geo, m);
  }
  // uv=true 时按米制平铺
  box(mat, x, y, z, w, h, d, { ry = 0, rx = 0, rz = 0, tile = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z;
        if (Math.abs(n.getY(i)) > 0.5) u.setXY(i, X / tile, Z / tile);
        else if (Math.abs(n.getX(i)) > 0.5) u.setXY(i, Z / tile, Y / tile);
        else u.setXY(i, X / tile, Y / tile);
      }
    }
    this.at(mat, g, x, y, z, rx, ry, rz);
  }
  cyl(mat, x, y, z, r, h, { rx = 0, ry = 0, rz = 0, seg = 12, r2 = r } = {}) {
    this.at(mat, new THREE.CylinderGeometry(r2, r, h, seg), x, y, z, rx, ry, rz);
  }
  // 沿折线的管子（电线、霓虹管）
  tube(mat, pts, r, seg = 24, rs = 5) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)));
    this.at(mat, new THREE.TubeGeometry(c, seg, r, rs, false), 0, 0, 0);
  }
  flush(parent, { cast = false, receive = true, layer = 0 } = {}) {
    const out = [];
    for (const [mat, list] of this.map) {
      const g = mergeGeometries(list, false);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = cast && !mat.isMeshBasicMaterial; m.receiveShadow = receive;
      m.layers.set(layer);
      m.matrixAutoUpdate = false;
      parent.add(m); out.push(m);
    }
    this.map.clear();
    return out;
  }
}

export function plane(w, h, mat, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ');
  return m;
}
// 自发光贴图（霓虹、屏幕）。k 是 HDR 亮度倍数，喂给泛光
export function glowMat(map, k = 2, opt = {}) {
  const m = new THREE.MeshBasicMaterial({ map, ...opt });
  m.color.setScalar(k);
  return m;
}
export function hdr(hex, k) { return new THREE.Color(hex).multiplyScalar(k); }
