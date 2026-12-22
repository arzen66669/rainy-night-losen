// Rapier 物理世界 + 商品刚体。上千件商品都是真的刚体，只是没人碰时在睡觉
import * as THREE from 'three';
import RAPIER from 'rapier';
import { TYPES, BY } from './products.js';
import { V, rng } from './util.js';

export const G = { STATIC: 1, ITEM: 2, PLAYER: 4, FENCE: 8, DOOR: 16 };
export const grp = (m, f) => ((m & 0xffff) << 16) | (f & 0xffff);
const ALL = 0xffff;

export async function createPhysics(scene) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const events = new RAPIER.EventQueue(true);
  // 射线查询树：没有东西在动时隔几步才重建一次（五千件商品，这一步最费时间）
  const qp = world.queryPipeline, qpUp = qp.update.bind(qp); let stale = 9, moving = true;
  qp.update = (c) => { if (moving || ++stale > 3) { stale = 0; qpUp(c); } };
  const P = { R: RAPIER, world, stock: [], items: [], props: [], byCollider: new Map(), onHit: null, acc: 0 };

  const q = new THREE.Quaternion(), e = new THREE.Euler();
  P.fixed = (x, y, z, w, h, d, { ry = 0, rx = 0, rz = 0, group = G.STATIC, friction = .7, filter = ALL } = {}) => {
    q.setFromEuler(e.set(rx, ry, rz));
    return world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(q)
      .setCollisionGroups(grp(group, filter)).setFriction(friction));
  };
  P.fence = (x, y, z, w, h, d) => P.fixed(x, y, z, w, h, d, { group: G.FENCE, filter: G.PLAYER });
  P.kinematic = (x, y, z, w, h, d, group = G.DOOR) => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const c = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setCollisionGroups(grp(group, ALL)), b);
    return { b, c };
  };

  // ———— 商品
  const counts = {};
  const pools = {};
  const M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion();
  const white = new THREE.Color(1, 1, 1), tint = new THREE.Color();
  // 每种商品再按货架区域分组：看不见的区域整组跳过，主画面、倒影、阴影都省
  const zone = (p) => p.z < -4 ? 'b' + Math.floor((p.x + 6) / 2.4) : p.x < -6 ? 'l' : p.x > 5.9 && p.z > 2.6 ? 'c' : p.x > 4.3 ? 'k' : p.z > 2.4 ? 'f' : 'i' + Math.round((p.x + 4.2) / 1.3);
  P.reserve = (extra) => { // 布货结束后建立实例网格
    for (const t of TYPES) {
      const all = P.items.filter(i => i.type === t), zs = new Map(); for (const it of all) { const z = zone(it.body.translation()); zs.has(z) ? zs.get(z).push(it) : zs.set(z, [it]); }
      const mk = (cap) => { const m = new THREE.InstancedMesh(t.g, t.m, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = true; m.receiveShadow = true; m.count = 0; m.setColorAt(0, white); scene.add(m); P.stock.push(m); return m; };
      for (const list of zs.values()) { const m = mk(list.length); m.count = list.length; list.forEach((it, i) => { it.mesh = m; it.idx = i; write(it); m.setColorAt(i, tint.setScalar(it.shade)); }); m.computeBoundingSphere(); m.boundingSphere.radius += .15; }
      pools[t.id] = mk(extra); pools[t.id].frustumCulled = false; counts[t.id] = all.length;
    }
  };
  function write(it, moved) {
    const m = it.mesh; if (!m) return; if (moved) m.frustumCulled = false; // 有货跑出原来的区域，这一组就不再裁剪
    if (it.gone) M.makeScale(0, 0, 0);
    else { const t = it.body.translation(), r = it.body.rotation(); M.compose(P0.set(t.x, t.y, t.z), Q0.set(r.x, r.y, r.z, r.w), S); }
    m.setMatrixAt(it.idx, M); m.instanceMatrix.needsUpdate = true;
  }
  P.setMatrix = (it, mat) => { const m = it.mesh; m.frustumCulled = false; m.setMatrixAt(it.idx, mat); m.instanceMatrix.needsUpdate = true; };
  P.setShade = (it, s) => { if (it.shade === s) return; it.shade = s; const m = it.mesh; m.setColorAt(it.idx, tint.setScalar(s)); m.instanceColor.needsUpdate = true; };

  P.addItem = (type, x, y, z, ry = 0, { asleep = false, shade = 1, rx = 0 } = {}) => {
    const t = typeof type === 'string' ? BY[type] : type;
    q.setFromEuler(e.set(rx, ry, 0, 'YXZ'));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinearDamping(.05).setAngularDamping(.35));
    const cg = grp(G.ITEM, ALL);
    const it = { type: t, body, shade, cols: [], fill: 1, opened: false, paid: false, home: asleep };
    const mk = (d, mass) => {
      d.setCollisionGroups(cg).setFriction(t.glass || t.metal ? .42 : .6).setRestitution(t.glass || t.metal ? .16 : .05).setMass(mass)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(9);
      const c = world.createCollider(d, body); it.cols.push(c); P.byCollider.set(c.handle, it);
    };
    if (t.ball) { mk(RAPIER.ColliderDesc.ball(t.ball), t.mass); body.setAngularDamping(3.2); body.setLinearDamping(.35); }
    else if (t.cyl) {
      const [r, h] = t.cyl;
      if (t.neck) {
        mk(RAPIER.ColliderDesc.cylinder(h * .64, r).setTranslation(0, -h * .36, 0), t.mass * .85);
        mk(RAPIER.ColliderDesc.cylinder(h * .36, r * .42).setTranslation(0, h * .64, 0), t.mass * .15);
      } else mk(RAPIER.ColliderDesc.cylinder(h, r), t.mass);
    } else mk(RAPIER.ColliderDesc.cuboid(...t.half), t.mass);
    body.userData = it;
    P.items.push(it);
    const m = pools[t.id];
    if (m) { // 运行中生成的（现做热食等）
      it.mesh = m; if (m.count < m.instanceMatrix.count) it.idx = m.count++;
      else { // 复用一个已经消失的，再不行就收走最旧的一件
        const ok = (o) => o !== it && o.mesh && o.type === t && !o.held && !o.caged, old = P.items.find(o => ok(o) && o.gone) || P.items.find(o => ok(o) && o.fill <= 0) || P.items.find(o => ok(o) && o.mesh === m);
        if (old) { P.remove(old); it.mesh = old.mesh; it.idx = old.idx; it.mesh.frustumCulled = false; P.items.splice(P.items.indexOf(old), 1); } else it.idx = 0;
      }
      it.mesh.setColorAt(it.idx, white); it.mesh.instanceColor.needsUpdate = true; write(it);
    }
    if (asleep) body.sleep();
    return it;
  };
  P.remove = (it) => {
    if (it.gone) return;
    it.gone = true; it.cols.forEach(c => P.byCollider.delete(c.handle));
    world.removeRigidBody(it.body); write(it);
  };
  P.wakeNear = (p, r) => { for (const it of P.items) if (!it.gone && !it.held) { const t = it.body.translation(); if ((t.x - p.x) ** 2 + (t.y - p.y) ** 2 + (t.z - p.z) ** 2 < r * r) it.body.wakeUp(); } };

  // ———— 其他可推动的道具：凳子、垃圾袋、路锥、纸箱……
  P.addProp = (mesh, cols, x, y, z, ry = 0, { mass = 3, asleep = true, kind = 'prop', damp = .4, snd = 'thud', friction = .6 } = {}) => {
    q.setFromEuler(e.set(0, ry, 0));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinearDamping(.1).setAngularDamping(damp));
    const it = { prop: true, kind, mesh, body, cols: [], mass, snd };
    for (const d of cols) {
      d.setCollisionGroups(grp(G.ITEM, ALL)).setFriction(friction).setRestitution(.1).setMass(mass / cols.length)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(mass * 25);
      const c = world.createCollider(d, body); it.cols.push(c); P.byCollider.set(c.handle, it);
    }
    body.userData = it; mesh.position.set(x, y, z); mesh.quaternion.copy(q);
    scene.add(mesh); P.props.push(it);
    if (asleep) body.sleep();
    return it;
  };

  // ———— 玻璃碎片
  const SH = 220;
  const shardGeo = new THREE.TetrahedronGeometry(.016, 0); shardGeo.scale(1, .35, 1);
  const shards = new THREE.InstancedMesh(shardGeo, new THREE.MeshStandardMaterial({ roughness: .05, metalness: .1, transparent: true, opacity: .85, envMapIntensity: 1.6 }), SH);
  shards.frustumCulled = false; shards.count = SH; scene.add(shards); P.shards = shards;
  const sb = []; let sn = 0;
  M.makeScale(0, 0, 0); for (let i = 0; i < SH; i++) { shards.setMatrixAt(i, M); shards.setColorAt(i, white); }
  const R0 = rng(99);
  P.shatter = (pos, vel, color, n = 16) => {
    for (let k = 0; k < n; k++) {
      const i = sn++ % SH;
      if (sb[i]) world.removeRigidBody(sb[i].b);
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x + (R0() - .5) * .05, pos.y + (R0() - .5) * .12 + .02, pos.z + (R0() - .5) * .05)
        .setLinvel(vel.x * .35 + (R0() - .5) * 3, Math.abs(vel.y) * .25 + R0() * 1.8, vel.z * .35 + (R0() - .5) * 3).setAngvel({ x: R0() * 20 - 10, y: R0() * 20 - 10, z: R0() * 20 - 10 }).setLinearDamping(.3).setAngularDamping(1));
      world.createCollider(RAPIER.ColliderDesc.cuboid(.010, .004, .010).setMass(.01).setFriction(.7).setCollisionGroups(grp(G.ITEM, G.STATIC | G.DOOR)), b);
      const s = .5 + R0() * 1.7; sb[i] = { b, s };
      shards.setColorAt(i, tint.set(color).lerp(white, .35));
    }
    shards.instanceColor.needsUpdate = true;
  };

  // ———— 步进
  const hits = [];
  P.step = (dt) => {
    P.acc = Math.min(P.acc + dt, .05);
    hits.length = 0;
    while (P.acc >= world.timestep) {
      P.acc -= world.timestep;
      P.preStep?.(world.timestep);
      world.step(events);
      events.drainContactForceEvents(ev => {
        const a = P.byCollider.get(ev.collider1()), b = P.byCollider.get(ev.collider2());
        const f = ev.totalForceMagnitude();
        if (a) hits.push(a, f); if (b) hits.push(b, f);
      });
    }
    if (P.onHit) for (let i = 0; i < hits.length; i += 2) P.onHit(hits[i], hits[i + 1]);
    P.active = 0; moving = false;
    world.forEachActiveRigidBody(b => { moving = true;
      const it = b.userData; if (!it) return;
      P.active++;
      if (it.prop) { const t = b.translation(), r = b.rotation(); it.mesh.position.set(t.x, t.y, t.z); it.mesh.quaternion.set(r.x, r.y, r.z, r.w); if (t.y < -4) b.setTranslation({ x: 3, y: 1, z: 6.5 }, true); return; }
      if (it.held) return;
      if (it.shade < 1) P.setShade(it, 1);
      const t = b.translation();
      if (t.y < -3) { P.remove(it); return; }
      write(it, !it.caged);
    });
    for (let i = 0; i < SH; i++) if (sb[i] && !sb[i].b.isSleeping()) {
      const t = sb[i].b.translation(), r = sb[i].b.rotation(), s = sb[i].s;
      shards.setMatrixAt(i, M.compose(P0.set(t.x, t.y, t.z), Q0.set(r.x, r.y, r.z, r.w), V(s, s, s))); shards.instanceMatrix.needsUpdate = true;
    }
  };
  P.write = write;

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  P.ray = (o, d, max, filter = ALL, pred = undefined, membership = ALL) => {
    ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z; ray.dir.x = d.x; ray.dir.y = d.y; ray.dir.z = d.z;
    const h = world.castRay(ray, max, true, undefined, grp(membership, filter), undefined, undefined, pred);
    return h ? { t: h.timeOfImpact, col: h.collider, it: P.byCollider.get(h.collider.handle) } : null;
  };
  return P;
}
