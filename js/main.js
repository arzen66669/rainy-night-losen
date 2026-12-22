// 《雨夜洛森》主程序：启动、输入、第三人称控制、交互、喝酒、结账、对话
import * as THREE from 'three';
import { createCore, makeEnv, U } from './core.js';
import { buildProducts, BY, DRINKS, TYPES } from './products.js';
import { createPhysics, G, grp } from './physics.js';
import { buildStore, BAR, COUNTER } from './store.js';
import { buildCity } from './city.js';
import { createHeroine, createNPC } from './character.js';
import { createAudio } from './audio.js';
import { createSweep } from './atmos.js';
import { createPlay } from './play.js';
import { V, clamp, lerp, sstep, damp, dampAngle, hdr, FT, FB, FD } from './util.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = { mode: 'load', money: 300, alc: 0, owed: 0, id: false, tasted: new Set(), held: null, clock: 23 * 60 + 12, baskets: 0, broke: 0, zhou: 0, greeted: false, sitView: 0, photo: false, cleared: false };
try { JSON.parse(localStorage.getItem('losen-tasted') || '[]').forEach(i => BY[i] && S.tasted.add(i)); } catch { }
const saved = window.claude?.hot?.data; if (saved?.tasted) { saved.tasted.forEach(i => BY[i] && S.tasted.add(i)); S.money = saved.money ?? S.money; }
window.claude?.hot?.snapshot?.(() => ({ tasted: [...S.tasted], money: S.money }));

const A = createAudio();
const progress = (p, s) => { $('bar').style.transform = `scaleX(${p})`; $('loadmsg').textContent = s; return new Promise(r => setTimeout(r, 24)); };

let GM, torchOn = false, sweep, core, scene, camera, P, store, city, hero, clerk, zhou, spot, hl, cc, pbody, pcol;
const cam = { yaw: Math.PI, pitch: .10, dist: 2.7, want: 2.7, cur: 2.7, pos: V(), pivot: V(), roll: 0, shake: 0 };
const K = {}, inp = { x: 0, y: 0, run: false, jump: false };
const cur = V(3.1, 0, 10.2), prev = cur.clone(), vel = V(); let vy = 0, grounded = true, seat = null, target = null, spotI = null, charging = 0, time = 0, inside = 0;

boot().catch(e => { console.error(e); $('loadmsg').textContent = '没能启动：' + (e.message || e) + '。需要支持 WebGL2 的浏览器。'; });

async function boot() {
  await progress(.05, '正在给招牌通电');
  const txt = '洛森酒水冷饮鲜食便当收银营业中二十四小时欢迎光临记忆诊所义体维修黑石礁旅馆海鲜大排档星海造梦港湾当铺电子宠物棋牌药局钟表修理焖子海味面自动贩卖末班车之韵友好广场水晶球不眠老虎滩雨夜归离开地球新大连号召你是真的吗';
  await Promise.race([Promise.all([document.fonts.load('40px "ZCOOL QingKe HuangYou"', txt), document.fonts.load('700 40px "Noto Sans SC"', txt), document.fonts.load('900 40px "Noto Sans SC"', txt), document.fonts.load('40px "DotGothic16"', '201末班车^_')]).catch(() => { }), new Promise(r => setTimeout(r, 5000))]);
  await progress(.2, '正在下雨');
  core = createCore($('c')); ({ scene, camera } = core); const envS = makeEnv(core.renderer, 'store'), envC = makeEnv(core.renderer, 'city');
  await progress(.32, '正在印刷 41 种包装'); buildProducts(envS);
  await progress(.45, '正在加载重力'); P = await createPhysics(scene); P.shards.material.envMap = envS;
  await progress(.55, '正在把货一件一件摆上架'); store = buildStore(core, P, envS);
  await progress(.70, '正在唤醒滨城'); city = buildCity(core, P, envC);
  sweep = createSweep(scene, core.atmos, city); core.spot = sweep.spot;
  await progress(.82, '她正在过马路');
  hero = createHeroine(scene); clerk = createNPC(scene, 'clerk'); zhou = createNPC(scene, 'zhou');
  clerk.pos.set(5.82, 0, .05); clerk.yaw = -Math.PI / 2; clerk.lookW = 1;
  zhou.pos.set(BAR.slots[1], 0, BAR.seatZ); zhou.sitting = true; zhou.sit = 1; zhou.seatY = BAR.seatY; zhou.leftRest = V(BAR.slots[1] + .18, BAR.y + .03, BAR.front + .08);
  const zs = store.stools[1]; zs.body.setBodyType(P.R.RigidBodyType.KinematicPositionBased, false); zs.locked = true;
  const zb = P.addItem('tram201', 0, -1, 0); zb.held = true; zb.paid = true; zb.body.setEnabled(false); zhou.item = zb; zhou.hold = { h: .115, r: .031, off: -.02 };
  GM = createPlay({ core, scene, P, store, city, hero, zhou, clerk, cam, S, A, U, K, touch, env: envS, SPOTS, say, toast, hud, card, grab, drop, puddle, lock, open: openItem, tp: (...a) => window.G.tp(...a), fresh: () => { cine = 0; }, sit: (i) => { putSeat(i); hero.sit = .15; A.hit('soft', .3); } });
  P.reserve(16); core.stock = P.stock; store.applyPower([...new Set(TYPES.flatMap(t => [].concat(t.m)))]);

  spot = new THREE.SpotLight(0xe8f6ff, 46, 14, .95, .6, 1.4); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0006; spot.shadow.normalBias = .02; spot.shadow.camera.near = 3.3; spot.shadow.radius = 3; scene.add(spot, spot.target);
  hl = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time }, vertexShader: 'void main(){ vec4 w=modelMatrix*vec4(position,1.); w.xyz+=normalize(mat3(modelMatrix)*normal)*.0045; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float time; void main(){ gl_FragColor=vec4(vec3(.25,1.6,2.2)*(1.1+.35*sin(time*6.)),1.); }' })); hl.visible = false; hl.matrixAutoUpdate = false; hl.frustumCulled = false; hl.layers.set(2); scene.add(hl);

  // 玩家胶囊体
  pbody = P.world.createRigidBody(P.R.RigidBodyDesc.kinematicPositionBased().setTranslation(cur.x, .76, cur.z)); pcol = P.world.createCollider(P.R.ColliderDesc.capsule(.50, .24).setCollisionGroups(grp(G.PLAYER, 0xffff)).setFriction(.2), pbody);
  cc = P.world.createCharacterController(.015); cc.enableAutostep(.25, .1, false); cc.enableSnapToGround(.12); cc.setMaxSlopeClimbAngle(.9);
  P.preStep = stepPlayer; P.onHit = onHit;

  await progress(.92, '正在擦窗户'); core.resize(); addEventListener('resize', () => { core.resize(); fov(); }); fov();
  bindInput(); buildMenu(); titleScene();
  try { core.renderer.compile(scene, camera); } catch { }
  last = performance.now(); loop(); await progress(1, '好了'); setTimeout(() => { $('load').classList.add('off'); S.mode = 'title'; $('title').classList.add('on'); }, 350);
  window.G = { GM, sweep, S, core, P, store, city, hero, clerk, zhou, cam, cur, U, A, step: frame, sitDown, standUp, V, tp: (x, z, yaw) => { cur.set(x, 0, z); prev.copy(cur); pbody.setTranslation({ x, y: .76, z }, true); cam.yaw = yaw ?? cam.yaw; hero.yaw = cam.yaw; hero.braids.reset(); }, begin, grab, sip, checkout, THREE, BY, blackout };
}
function fov() { const a = innerWidth / innerHeight; camera.fov = a < .8 ? 64 : a < 1.2 ? 57 : 50; camera.updateProjectionMatrix(); }

// ———————————————— 标题画面：隔着雨窗看她
function titleScene() { putSeat(2); const it = P.addItem('reef', 0, -1, 0); it.paid = it.opened = it.held = true; it.fill = .5; it.body.setEnabled(false); S.held = it; hero.hold = { h: .084, r: .033, off: 0, spin: 0 }; hero.sit = 1; hero.drunk = .1; cam.title = true; clerk.yaw = -Math.PI / 2; }
function begin(auto) { // auto：从网站点进来，没有手势，先不锁鼠标
  if (S.mode !== 'title') return; A.start(); S.mode = 'intro'; $('title').classList.remove('on'); fade(0, 700);
  setTimeout(() => {
    cam.title = false; if (S.held) { hero.act = null; release(V(BAR.slots[2] + .1, BAR.y + .09, BAR.front + .2), new THREE.Quaternion()); } standUp(true); tpStart(); S.mode = 'play'; document.body.classList.add('play'); fade(1, 1400);
    say('她', '……又是雨。进去喝一杯吧。', 4200); toast(touch ? '左侧摇杆走路，右侧滑动看四周' : auto === true && !document.pointerLockElement ? '点一下画面，再用鼠标看四周 · W A S D 走路 · 斑马线对面就是洛森' : (K.nolock ? 'W A S D 走路 · 按住鼠标拖动看四周' : 'W A S D 走路 · 鼠标看四周') + ' · 斑马线对面就是洛森');
  }, 760); if (auto !== true) lock();
}
const tpStart = () => { cur.set(3.1, 0, 10.6); prev.copy(cur); pbody.setTranslation({ x: 3.1, y: .76, z: 10.6 }, true); cam.yaw = Math.PI; cam.pitch = .06; hero.yaw = Math.PI; hero.sit = 0; hero.drunk = 0; hero.braids.reset(); vel.set(0, 0, 0); };
let fadeV = 1, fadeT = 1, fadeK = 1000; const fade = (to, ms) => { fadeT = to; fadeK = ms; };

// ———————————————— 输入
function lock() { if (touch) return; try { const r = $('c').requestPointerLock?.(); r?.catch?.(() => { K.nolock = true; document.body.classList.add('nolock'); }); } catch { K.nolock = true; } }
let drag = null;
function bindInput() {
  const c = $('c');
  $('start').onclick = begin; $('start').addEventListener('go', () => { $('title').classList.remove('on'); setTimeout(() => begin(true), 1500); }); $('title').addEventListener('keydown', e => e.key === 'Enter' && begin());
  addEventListener('keydown', (e) => {
    if (S.mode === 'title') { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); begin(); } return; }
    if (S.mode !== 'play') return; if (!e.repeat) A.start(); if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return; K[e.code] = true;
    if (paused()) { if (['Tab', 'KeyH'].includes(e.code)) closePanels(); return; }
    if (GM.mini) { hero.idle = 0; if (e.code === 'KeyM') return toast(A.mute() ? '已静音' : '声音已打开'); return GM.key(e.code); }
    hero.idle = 0; if (e.code === 'KeyE') use(); if (e.code === 'KeyF') consume(); if (e.code === 'KeyQ') drop(); if (e.code === 'KeyV') kick(); if (e.code === 'KeyC') nextView(); if (e.code === 'Tab') openPanel('menu'); if (e.code === 'KeyH') openPanel('help'); if (e.code === 'KeyP') photo(); if (e.code === 'KeyM') toast(A.mute() ? '已静音' : '声音已打开'); if (e.code === 'KeyG') chargeStart();
  });
  addEventListener('keyup', (e) => { K[e.code] = false; if (e.code === 'KeyG') chargeEnd(); });
  addEventListener('blur', () => { for (const k in K) if (k !== 'nolock') K[k] = false; });
  c.addEventListener('pointerdown', (e) => {
    if (S.mode !== 'play' || paused()) return; A.start(); if (e.pointerType === 'touch') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); return; }
    if (!document.pointerLockElement && !K.nolock) { lock(); return; }
    if (K.nolock && e.button === 0) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), mv: 0 }; c.setPointerCapture(e.pointerId); return; }
    if (e.button === 0) { if (S.held) chargeStart(); else use(true); } if (e.button === 2 && !GM.mini) kick();
  });
  addEventListener('pointermove', (e) => { if (S.mode !== 'play' || paused()) return; let dx = 0, dy = 0; if (document.pointerLockElement === c) { dx = e.movementX; dy = e.movementY; } else if (drag && drag.id === e.pointerId) { dx = (e.clientX - drag.x) * (touch ? 1.9 : 1.4); dy = (e.clientY - drag.y) * (touch ? 1.9 : 1.4); drag.x = e.clientX; drag.y = e.clientY; drag.mv = (drag.mv || 0) + Math.abs(dx) + Math.abs(dy); } else return; if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return; cam.yaw -= dx * .0023; cam.pitch = clamp(cam.pitch + dy * .0021, -.85, 1.05); if (Math.abs(dx) + Math.abs(dy) > 2) hero.idle = 0; });
  addEventListener('pointerup', (e) => { if (drag && drag.id === e.pointerId) { if (drag.t && drag.mv < 7 && performance.now() - drag.t < 260 && !paused() && S.mode === 'play') use(!S.held); drag = null; return; } if (e.button === 0) chargeEnd(); }); addEventListener('pointercancel', () => { drag = null; });
  c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('wheel', (e) => { cam.want = clamp(cam.want * Math.exp(e.deltaY * .001), 1.25, 5); e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && S.mode === 'play' && !paused() && !K.nolock && !S.photo && !GM.mini?.stay) openPanel('help'); });
  document.addEventListener('pointerlockerror', () => { K.nolock = true; document.body.classList.add('nolock'); });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closePanels); $('q').onchange = (e) => { core.quality = +e.target.value; core.scale = 1; core.resize(); };
  // 触屏
  if (touch) { document.body.classList.add('touch'); core.quality = 1; $('q').value = '1'; core.resize(); } const st = $('stick'), nb = $('nub'); let sid = null, ox = 0, oy = 0;
  st.addEventListener('pointerdown', e => { sid = e.pointerId; const r = st.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; st.setPointerCapture(sid); mv(e); }); const mv = (e) => { if (e.pointerId !== sid) return; let x = (e.clientX - ox) / 46, y = (e.clientY - oy) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } K.sx = x; K.sy = -y; K.srun = l > 1.35; nb.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; st.addEventListener('pointermove', mv); const up = () => { sid = null; K.sx = K.sy = 0; K.srun = false; nb.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  for (const [id, f] of [['bE', use], ['bF', consume], ['bV', kick], ['bM', () => openPanel('menu')], ['bC', nextView]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); if (S.mode === 'play' && !paused()) f(); }); $('bG').addEventListener('pointerdown', e => { e.preventDefault(); chargeStart(); }); $('bG').addEventListener('pointerup', chargeEnd); $('bJ').addEventListener('pointerdown', () => { K.Space = true; setTimeout(() => { K.Space = false; }, 120); });
}
const paused = () => !!document.querySelector('.panel.on');
function openPanel(id) { if (S.mode !== 'play' || GM.mini?.stay) return; if (id === 'menu') buildMenu(); $(id).classList.add('on'); A.ui(); document.exitPointerLock?.(); }
function closePanels() { document.querySelectorAll('.panel.on').forEach(p => p.classList.remove('on')); A.ui(); lock(); }
function photo() { S.photo = !S.photo; document.body.classList.toggle('photo', S.photo); if (S.photo) { $('phint').classList.add('on'); setTimeout(() => $('phint').classList.remove('on'), 2600); } }
function nextView() { if (GM.mini) return; if (!hero.sitting) { cam.want = cam.want > 3.4 ? 1.5 : cam.want > 2 ? 4 : 2.6; return; } S.sitView = (S.sitView + 1) % 3; A.ui(); toast(['自由视角', '隔窗', '侧脸'][S.sitView]); }

// ———————————————— 角色移动
const wish = V(), dcam = V(), rcam = V();
function stepPlayer(ts) {
  prev.copy(cur); if (hero.sitting || S.mode === 'title') { pbody.setNextKinematicTranslation({ x: cur.x, y: .76, z: cur.z }); return; }
  const sp = wish.length() > .05 ? (inp.run ? 3.7 : 1.75) * (1 - .25 * S.alc) : 0; const acc = grounded ? 11 : 3; vel.x = damp(vel.x, wish.x * sp, acc, ts); vel.z = damp(vel.z, wish.z * sp, acc, ts);
  vy = grounded && vy <= 0 ? -1.2 : vy - 17 * ts; if (inp.jump && grounded) { vy = 4.9; grounded = false; inp.jump = false; A.whoosh(.3); }
  cc.computeColliderMovement(pcol, { x: vel.x * ts, y: vy * ts, z: vel.z * ts }, undefined, grp(G.PLAYER, G.STATIC | G.FENCE | G.DOOR)); const m = cc.computedMovement(); const was = grounded; grounded = cc.computedGrounded(); if (grounded && !was && vy < -3) { A.step(!store.isInside(cur), true); cam.shake = Math.min(.03, -vy * .003); }
  if (Math.abs(m.x) < Math.abs(vel.x * ts) * .5) vel.x *= .6; if (Math.abs(m.z) < Math.abs(vel.z * ts) * .5) vel.z *= .6;
  const t = pbody.translation(); cur.set(t.x + m.x, Math.max(-.02, t.y + m.y - .76 + 0), t.z + m.z); pbody.setNextKinematicTranslation({ x: cur.x, y: t.y + m.y, z: cur.z });
}

// ———————————————— 碰撞反馈
const puddles = []; let pdN = 0;
function puddle(x, z, color, r, y = .006) {
  if (!puddles.length) { const g = new THREE.CircleGeometry(1, 72); const p = g.attributes.position; for (let i = 1; i < p.count; i++) { const a = (i - 1) / 72 * 6.28319, k = .80 + .13 * Math.sin(a * 2 + 1) + .07 * Math.sin(a * 5) + .035 * Math.sin(a * 9 + 2); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ transparent: true, opacity: .62, roughness: .05, metalness: .1, envMap: P.shards.material.envMap, envMapIntensity: 1.2, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); core.noReflect.push(m); puddles.push(m); } }
  const m = puddles[pdN++ % 18]; m.visible = true; m.position.set(x, Math.max(.006, y) + (pdN % 18) * .0003, z); m.rotation.z = Math.random() * 6; m.material.color.set(color).multiplyScalar(.5); m.userData = { r, s: 0 }; m.scale.setScalar(.01);
}
function onHit(it, f) {
  if (it.door) return; if (it.dice) return A.dice(clamp(f / 5, .15, 1)); const b = it.body; if (it.gone || it.held) return; const p = b.translation(), d = Math.hypot(p.x - cur.x, p.z - cur.z), at = clamp(1.25 - d / 11); const dv = f / ((it.prop ? it.mass : it.type.mass) * 60);
  if (it.prop) { if (dv > .5) A.hit(it.snd, (dv - .4) / 5 * at); return; }
  if (it.type.glass && dv > 3.7) { smash(it); return; } if (dv > .35 && at > 0) A.hit(it.type.sound, (dv - .25) / 4.2 * at);
}
let pyramid = false;
function smash(it) {
  const t = it.type, p = it.body.translation(), v = it.body.linvel(); P.shatter(p, v, t.color || '#ffffff', t.cyl[1] > .1 ? 18 : 12); A.smash(); if (p.y < .6) puddle(p.x, p.z, t.color || '#888', t.cyl[1] > .1 ? .34 : .22); cam.shake = Math.max(cam.shake, .012); S.broke++;
  if (!it.paid && it.type.price) { S.owed += t.price; if (!smash.c) { smash.c = setTimeout(() => { smash.c = 0; clerk.setFace('> _ <', '#ff5a7a'); setTimeout(() => clerk.setFace('^ _ ^'), 2600); say('小森 R-7', S.broke > 6 ? '……我去拿拖把。都记你账上了，一共 ¥' + S.owed + '。' : ['碎碎平安。¥' + t.price + ' 记账上了哦。', '哎呀，' + t.name + '……小心脚下。', '没关系，地板是防水的，我也是。'][S.broke % 3], 3400); hud(); }, 500); } }
  P.remove(it); hud();
}

// ———————————————— 目标拾取
const rayD = V(), tmp = V(), tmp2 = V(), aim = { p: V(), n: V(), hit: false };
const canReach = (p, r = 1.85) => { const dx = p.x - hero.pos.x, dy = p.y - (hero.pos.y + 1.05), dz = p.z - hero.pos.z; return dx * dx + dy * dy * .7 + dz * dz < r * r; };
function findTarget() {
  target = null; spotI = null; camera.getWorldDirection(rayD); const o = camera.position, max = cam.cur + 3; const W = P.world; const R = P.R; const ray = new R.Ray(o, rayD);
  const skip = (c) => { const i = P.byCollider.get(c.handle); if (c === pcol) return false; if (i?.held) return false; const t = c.translation(); void t; return true; };
  const h = W.castRayAndGetNormal(ray, max, true, undefined, grp(0xffff, G.STATIC | G.ITEM | 32), undefined, pbody, skip); aim.hit = !!h; if (h) { aim.p.copy(o).addScaledVector(rayD, h.timeOfImpact); aim.n.set(h.normal.x, h.normal.y, h.normal.z); } else aim.p.copy(o).addScaledVector(rayD, max);
  const hi = h && P.byCollider.get(h.collider.handle);
  if (!S.held) {
    if (hi && hi.type && canReach(hi.body.translation())) target = hi;
    else { let best = .050; for (const it of P.items) { if (it.gone || it.held) continue; const p = it.body.translation(); const dx = p.x - hero.pos.x, dz = p.z - hero.pos.z; if (dx * dx + dz * dz > 3.5) continue; if (!canReach(p)) continue; tmp.set(p.x, p.y, p.z).sub(o); const t = tmp.dot(rayD); if (t < cam.cur * .6 || (h && t > h.timeOfImpact + .25)) continue; const q = tmp.addScaledVector(rayD, -t).lengthSq(); if (q < best) { best = q; target = it; } } }
  }
  // 固定交互点
  let bs = 0; for (const s of SPOTS) { const p = s.p(); if (!p) continue; const lb = s.label(); if (!lb) continue; tmp.copy(p).sub(hero.pos); const d = Math.hypot(tmp.x, tmp.z); if (d > s.r) continue; tmp2.copy(p).sub(o).normalize(); const f = tmp2.dot(rayD); if (f < (s.f ?? .80)) continue; const sc = f * 2 - d * .35 + (s.pri || 0); if (sc > bs) { bs = sc; spotI = { s, lb }; } }
  if (hi?.door && canReach(hi.door.pos, 2.0)) { spotI = { s: { act: () => toggleDoor(hi.door) }, lb: hi.door.open ? '关上柜门' : '拉开柜门' }; }
  if (target && spotI && spotI.s.pri) target = null;
}
const toggleDoor = (d) => { d.open = !d.open; d.dirty = true; A.fridge(d.open); hero.play('reach', .5, { reach: true, target: d.pos.clone() }); };

const SPOTS = [
  { p: () => V(4.75, 1.15, .05), r: 1.9, f: .72, pri: .5, label: () => S.mode === 'play' && !hero.sitting ? (padItems().length || S.owed || (S.held && !S.held.paid) ? '结账' : '跟小森说话') : null, act: () => checkout() },
  { p: () => V(4.75, 1.15, -1.35), r: 1.8, f: .86, pri: .3, label: () => S.held || hero.sitting || GM.dark ? null : '来一份关东煮 ¥16', act: () => cook('oden', 4.62, -.78) },
  { p: () => V(4.75, 1.3, -2.2), r: 1.8, f: .88, pri: .3, label: () => S.held || hero.sitting || GM.dark ? null : '来一份炸鸡 ¥12', act: () => cook('chick', 4.60, -.62) },
  { p: () => hero.sitting ? null : nearSeat(), r: 1.5, f: .55, label: () => '坐到窗边', act: () => sitDown() },
  { p: () => hero.sitting ? V(hero.pos.x, 1.2, 5) : null, r: 9, f: -2, label: () => S.held ? null : '起身', act: () => standUp() },
  { p: () => V(BAR.slots[1], 1.15, 4.0), r: 1.75, f: .70, pri: .9, label: () => abvOf(S.held) && S.held.fill > 0 ? '和老周碰杯' : S.held ? null : '跟老周聊聊', act: () => talkZhou() },
  { p: () => V(-.05, BAR.y + .05, 4.54), r: 1.5, f: .955, pri: .6, label: () => hero.sitting && Math.abs(hero.pos.x + .4) > 1.4 ? null : '看看这个锡纸折纸', act: () => { say('她', ['锡纸折的独角兽。不知道是谁留下的。', '……好像在说：「我知道你梦见了什么。」'][unicornN++ % 2], 4200); A.card(); GM.goal('uni'); } },
  { p: () => V(-11.2, 1.2, 6.2), r: 2.1, f: .70, pri: .4, label: () => S.held ? null : '来一杯焖子 ¥12', act: () => { if (S.money < 12) { A.deny(); return say('摊主', '没钱？那闻闻味儿吧，闻不要钱。', 3000); } S.money -= 12; const it = P.addItem('noodleM', -11.2, 1.12, 6.2); it.paid = true; it.hot = true; A.pay(); grab(it); hud(); say('摊主', '蒜汁儿给你多浇了一勺。慢点儿，烫。', 3400); } },
]; let unicornN = 0;
function nearSeat() { let b = null, bd = 1.5; BAR.slots.forEach((x, i) => { if (i === 1) return; const d = Math.hypot(x - hero.pos.x, BAR.seatZ - hero.pos.z); if (d < bd) { bd = d; b = i; } }); seat = b; return b === null ? null : V(BAR.slots[b], .95, BAR.seatZ + .25); }

// ———————————————— 使用 / 拿 / 放 / 扔
function use(click) {
  if (GM.mini) return GM.mini.stay ? 0 : GM.key('KeyE');
  if (S.busy) return; if (S.held && !click) { if (spotI?.s.pri) return spotI.s.act(); return place(); }
  if (target) return grab(target); if (spotI) spotI.s.act();
}
function grab(it) {
  if (S.held || !it || it.gone) return; const p = it.body.translation(); S.held = it; it.held = true; it.body.setEnabled(false); if (it.shade < 1) P.setShade(it, 1); P.wakeNear(p, .24); A.pick(); const t = it.type; const from = V(p.x, p.y, p.z);
  hero.hold = { h: t.half[1], r: t.cyl ? t.cyl[0] : clamp(Math.max(t.half[0] * .55, t.half[2]), .02, .05), off: t.neck ? -.02 : t.cyl ? 0 : 0, spin: t.cyl ? 0 : Math.PI / 2 }; hero.play('reach', .36, { target: from, reach: true }); hero.actT = .12; it.from = { p: from, q: new THREE.Quaternion().copy(it.body.rotation()), t: 0 };
  if (!grab.h) { grab.h = 1; toast(touch ? '「喝」打开它，按住「扔」蓄力' : 'F 打开喝 · 按住' + (K.nolock ? ' G ' : '左键') + '蓄力扔出去 · E 放下'); } hud();
}
function release(pos, quat, lv, av) {
  const it = S.held; if (!it) return null; const b = it.body; b.setEnabled(true); b.setTranslation(pos, true); b.setRotation(quat, true); b.setLinvel(lv || { x: 0, y: 0, z: 0 }, true); b.setAngvel(av || { x: 0, y: 0, z: 0 }, true); b.enableCcd(!!lv); it.held = false; it.from = null; S.held = null; hero.hold = null; hud(); return it;
}
function place() {
  const it = S.held; if (!it || S.busy) return; const t = it.type; let p; const q = new THREE.Quaternion();
  const cx = hero.pos.x, cz = hero.pos.z; if (hero.sitting) p = V(hero.pos.x - .12, BAR.y + t.half[1] + .004, BAR.front + .17);
  else if (cx > 2.9 && cx < 4.4 && cz > -1.0 && cz < 1.1 && rayD.x > .3) p = V(4.68 + (Math.random() - .5) * .12, COUNTER.y + t.half[1] + .006, .05 + (Math.random() - .5) * .7); // 靠近柜台就放到扫描区
  else if (aim.hit && canReach(aim.p, 1.9)) { p = aim.p.clone(); if (aim.n.y > .7) p.y += t.half[1] + .004; else p.addScaledVector(aim.n, .08); }
  else return drop(); q.setFromAxisAngle(V(0, 1, 0), hero.sitting ? Math.PI : hero.yaw + Math.PI);
  S.busy = true; hero.play('reach', .42, { target: p.clone(), reach: true }); setTimeout(() => { S.busy = false; if (S.held === it) { release(p, q); A.hit(t.sound, .25); } }, 170);
}
function drop() { if (!S.held || S.busy || GM.mini?.busy) return; tmp.setFromMatrixPosition(hero.itemMatrix()); const q = new THREE.Quaternion().setFromRotationMatrix(hero.itemMatrix()); release(tmp, q, { x: vel.x, y: .4, z: vel.z }); }
function chargeStart() { if (GM.mini) return GM.key('KeyE'); if (S.held && !S.busy && !hero.act && !hero.sitting) charging = Math.max(charging, .0001); else if (S.held && hero.sitting) toast('先起身再扔'); }
function chargeEnd() {
  if (!charging) return; const c = clamp(charging); charging = 0; if (!S.held) return; if (c < .10) { return place(); } S.busy = true; hero.play('throw', .46); A.whoosh(.4 + c * .6);
  setTimeout(() => {
    S.busy = false; if (!S.held) return; tmp.setFromMatrixPosition(hero.itemMatrix()); const from = tmp.clone(); const to = aim.p.clone(); if (!aim.hit || from.distanceTo(to) < 1.2) to.copy(camera.position).addScaledVector(rayD, cam.cur + 9); const v = 3.4 + c * 11.5; const d = to.clone().sub(from); const flat = Math.hypot(d.x, d.z), T = flat / v; d.normalize().multiplyScalar(v); d.y += Math.min(4, 9.81 * T * .5); d.x += vel.x * .5; d.z += vel.z * .5;
    const it = S.held; if (it) it.thrown = { t: time, x: from.x, z: from.z }; release(from, new THREE.Quaternion().setFromRotationMatrix(hero.itemMatrix()), d, { x: (Math.random() - .5) * 16, y: (Math.random() - .5) * 8, z: (Math.random() - .5) * 16 }); hero.emote('smile', .8);
  }, 95);
}
function kick() {
  if (GM.mini || hero.sitting || hero.act || S.busy) return; hero.play('kick', .5); hero.yaw = cam.yaw; setTimeout(() => {
    const f = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)); let n = 0; const o = hero.pos; const list = [...P.items, ...P.props]; for (const it of list) { if (it.gone || it.held || it.locked) continue; const p = it.body.translation(); const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d > 1.25 || p.y > 1.05) continue; if ((dx * f.x + dz * f.z) / (d || 1) < .55) continue; const m = it.prop ? it.mass : it.type.mass; const k = (it.prop ? 3.8 : 4.4) * (1.2 - d * .55); it.body.applyImpulse({ x: f.x * k * m, y: (1.1 + Math.random() * .9) * m, z: f.z * k * m }, true); it.body.applyTorqueImpulse({ x: (Math.random() - .5) * m * .05, y: (Math.random() - .5) * m * .05, z: (Math.random() - .5) * m * .05 }, true); n++; }
    A.kick(); if (n > 24) GM.goal('pile'); if (n) cam.shake = .012; if (n > 25 && !kick.s && store.isInside(cur)) { kick.s = 1; setTimeout(() => { clerk.setFace('O _ O', '#ffd23a'); say('小森 R-7', '……我刚理完货的。第十五次了。', 3600); setTimeout(() => clerk.setFace('- _ -'), 2600); }, 900); }
  }, 150);
}
function cook(id, x, z) { const it = P.addItem(id, x, COUNTER.y + BY[id].half[1] + .02, z); it.hot = true; A.pay(); clerk.play('reach', .8, { reach: true, target: V(x + .2, 1.1, z) }); clerk.emoteFace?.('^ o ^'); grab(it); say('小森 R-7', id === 'oden' ? '萝卜要多泡一会儿才入味。人也是。' : '刚炸的。小心烫，也小心上瘾。', 3400); }

// ———————————————— 结账与身份扫描
const padItems = () => P.items.filter(i => { if (i.gone || i.held || i.paid || i.home && i.body.isSleeping() && i.shade < 1) return false; const p = i.body.translation(); return p.x > 4.40 && p.x < 5.02 && p.z > -.55 && p.z < .66 && p.y > .95 && p.y < 1.7; });
function runId(cb) {
  if (S.id) return cb(); S.busy = true; A.scan(); $('idc').classList.add('on'); say('小森 R-7', '酒类要先扫一下身份芯片。请看这里，别眨眼。', 3400); hero.emote('wow', 1.4); setTimeout(() => $('idc').classList.add('ok'), 1500); setTimeout(() => { $('idc').classList.remove('on', 'ok'); S.id = true; S.busy = false; clerk.setFace('O K !', '#7affb0'); setTimeout(() => clerk.setFace('^ _ ^'), 1800); cb(); }, 3500);
}
let clerkN = 0;
function checkout() {
  if (S.busy || GM.noPower()) return; const list = padItems(); if (S.held && !S.held.paid) list.push(S.held); const sum = list.reduce((a, i) => a + i.type.price, 0) + S.owed;
  if (!list.length && !S.owed) { clerk.play('cheers', 1.2, { target: V(5.4, 1.35, .1), reach: true }); return say('小森 R-7', ['把东西放到发光的框里，或者直接拿给我扫。', '推荐老虎滩配手撕鱿鱼。我没有味觉，但数据是这么说的。', '今晚客人不多。雨把大家都关在家里了。', '你听，冷柜在哼歌。我给它调过音。', '凌晨会有人来买一瓶水，然后坐到天亮。我从来不问为什么。', '我的梦？我梦见所有价签都对得上。是个好梦。'][clerkN++ % 6], 4200); }
  if (list.some(i => i.type.abv) && !S.id) return runId(checkout); S.busy = true; clerk.setFace('[ = ]'); let acc = S.owed; pos([['欠账', S.owed]].filter(x => x[1]), acc);
  const rows = S.owed ? [['欠账', S.owed]] : []; list.forEach((it, i) => setTimeout(() => { A.beep(); acc += it.type.price; rows.push([it.type.name, it.type.price]); pos(rows, acc); clerk.play('reach', .3, { reach: true, target: V(5.0, 1.12, .05) }); }, 200 + i * 230));
  setTimeout(() => {
    S.busy = false; if (S.money < sum) { S.owed = sum; list.forEach(i => { i.paid = true; }); A.deny(); say('小森 R-7', '余额不够……没事，下雨天可以赊账。先喝。空罐投进回收桶，一个返五块。', 5200); clerk.setFace('T _ T', '#8fc8ff'); }
    else { S.money -= sum; S.owed = 0; list.forEach(i => { i.paid = true; }); A.pay(); pos([['谢谢惠顾', '']], sum, true); clerk.setFace('^ v ^', '#7affb0'); say('小森 R-7', list.some(i => i.type.abv) ? ['¥' + sum + '，收您信用点。窗边有位子，雨景免费。', '¥' + sum + '。慢慢喝，外面不会比这儿更暖和。', '¥' + sum + '。喝多了叫我，我给你倒热水。'][clerkN++ % 3] : '¥' + sum + '，谢谢惠顾。热水在那边。', 4200); }
    setTimeout(() => { clerk.setFace('^ _ ^'); pos([], 0); }, 3600); hud();
  }, 500 + list.length * 230);
}
function pos(rows, sum, done) {
  const t = store.pos, g = t.userData.ctx; g.fillStyle = '#04121c'; g.fillRect(0, 0, 384, 256); g.fillStyle = '#0a5fd6'; g.fillRect(0, 0, 384, 38); g.fillStyle = '#fff'; g.font = `26px ${FT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('洛森 星海店', 14, 20); g.font = `700 20px ${FB}`; rows.slice(-6).forEach(([n, p], i) => { g.fillStyle = '#cfeaff'; g.textAlign = 'left'; g.fillText(n, 14, 62 + i * 25, 250); g.textAlign = 'right'; g.fillText(p === '' ? '' : '¥' + p, 370, 62 + i * 25); });
  g.fillStyle = done ? '#7affb0' : '#ff4f9e'; g.font = `44px ${FT}`; g.textAlign = 'right'; g.fillText(sum ? '¥' + sum : rows.length ? '' : '待机中', 370, 228); t.needsUpdate = true;
}

// ———————————————— 喝 / 吃
const abvOf = (it) => it ? (it.type.cup ? GM.cupAbv(it) : it.type.abv || 0) : 0, nameOf = (it) => it.name || it.type.name; let hugN = 0;
function consume() {
  if (GM.mini) return GM.key('KeyF'); const it = S.held; if (S.busy || hero.act) return; if (!it) return toast('手里是空的。先去拿一瓶'); const t = it.type;
  if (t.cat === 'toy') { hero.emote('happy', 2); return say('她', ['……软的。', '你也没地方去，是吧。', '今晚你坐我旁边。'][hugN++ % 3], 2600); } if (t.cup && !it.mix.length) return toast('空冰杯。放到台面上，再拿一瓶酒倒进去');
  if (!t.abv && !t.liquid && !t.food && !t.cup) return toast(t.cat === 'mag' ? '灯太暗了，看不清字' : '这个不能吃'); if (it.fill <= .01) return toast('空了。投进回收桶返 ¥5'); openItem(sip);
}
function openItem(cb) { // 扫芯片、记账、拉环，然后再干别的
  const it = S.held, t = it.type; if (abvOf(it) && !S.id) return runId(() => S.held === it && openItem(cb));
  if (!it.paid) { it.paid = true; S.owed += t.price; say('小森 R-7', '喝了就算卖了。¥' + t.price + '，记你账上。', 3000); hud(); }
  if (!it.opened) { it.opened = true; if (t.abv || t.liquid) { t.metal ? A.openCan() : A.openBottle(t.geo === 'spirit' || t.geo === 'sake'); S.busy = true; return void setTimeout(() => { S.busy = false; if (S.held === it) cb(); }, t.neck ? 720 : 520); } A.chew(); }
  cb();
}
function sip() {
  const it = S.held; if (!it || hero.act) return; const t = it.type, abv = abvOf(it), liquid = t.abv || t.liquid || t.cup; const big = t.cup ? .335 : t.geo === 'spirit' ? .125 : t.geo === 'sake' ? .167 : t.food ? .34 : .25; hero.idle = 0; hero.play(liquid ? 'drink' : 'eat', liquid ? 1.9 : 1.5, { fill: it.fill, reach: false }); if (liquid) setTimeout(A.gulp, 520); else setTimeout(A.chew, 330);
  setTimeout(() => {
    it.fill = Math.max(0, it.fill - big); if (it.fill < .02) it.fill = 0; if (hero.sitting) GM.goal('sit'); if (abv) { S.alc = Math.min(1.05, S.alc + .012 + abv * .0024); A.sigh(); hero.emote(abv > 25 ? 'wow' : S.alc > .4 ? 'laugh' : 'happy', 1.3); } else { S.alc = Math.max(0, S.alc - (t.sober || 0) * .4); hero.emote('happy', 1.2); }
    if (t.cup) { if (!it.named) { it.named = 1; GM.tasteCup(it); } GM.cupLiquid(it); if (it.fill === 0) { GM.cupEmpty(it); toast('冰还没化，可以再调一杯'); } hud(); if (S.alc >= 1) setTimeout(blackout, 1500); return; }
    if (t.abv && !S.tasted.has(t.id)) { S.tasted.add(t.id); try { localStorage.setItem('losen-tasted', JSON.stringify([...S.tasted])); } catch { } card(t); if (S.tasted.size === DRINKS.length) setTimeout(dawn, 6500); } else if (!it.said) { it.said = 1; if (t.note) say('她', t.note, 2800); } if (it.fill === 0) toast(t.abv || t.liquid ? '喝完了。空瓶可以投进回收桶，一个返 ¥5' : '吃完了'); hud(); if (S.alc >= 1) setTimeout(blackout, 1500);
  }, liquid ? 1450 : 1200);
}
let cardT; function card(t, tag = `${S.tasted.size} / ${DRINKS.length}`) { $('card').innerHTML = `<i style="--c:${t.color}"></i><div><b>${esc(t.name)}</b><small>${esc(t.en)} · ${t.abv}%</small><p>${esc(t.note)}</p><q>${esc(t.mem)}</q></div><em>${esc(tag)}</em>`; $('card').classList.add('on'); A.card(); clearTimeout(cardT); cardT = setTimeout(() => $('card').classList.remove('on'), 7200); }
function blackout() {
  if (S.mode !== 'play') return; if (GM.mini) GM.end(); S.mode = 'cut'; S.busy = true; hero.emote('closed', 6); fade(0, 1300); setTimeout(() => say('', '……', 1400), 900); setTimeout(() => {
    if (S.held) drop(); if (hero.sitting) standUp(true); putSeat(3); S.alc = .42; S.clock += 47; const w = P.addItem('water', hero.pos.x + .16, BAR.y + .112, BAR.front + .2); w.paid = true; S.mode = 'play'; S.busy = false; fade(1, 2200); S.sitView = 1; hud(); setTimeout(() => say('小森 R-7', '醒了？你趴在这儿睡了四十七分钟。热……热水没有了，喝这个，算我的。', 5600), 1500);
  }, 2700);
}
function dawn() { if (S.cleared) return; S.cleared = true; say('她', '……你听。', 2600); rainT = .0; A.music?.play('dawn'); setTimeout(() => say('小森 R-7', '雨停了。第四十一天。', 4200), 5200); setTimeout(() => say('老周', '我说过吧。等着，它就会停。', 4600), 10500); setTimeout(() => toast('夜饮单 12 / 12。今晚的故事喝完了，店会一直开着'), 16000); }
let rainT = 1;

// ———————————————— 坐 / 起
function putSeat(i) {
  const x = BAR.slots[i]; let st = store.stools[i]; const p = st.body.translation(); if (Math.hypot(p.x - x, p.z - BAR.seatZ) > .7 || st.locked) { st = store.stools.filter(s => !s.locked).sort((a, b) => { const q = (s) => { const t = s.body.translation(); return Math.hypot(t.x - x, t.z - BAR.seatZ); }; return q(a) - q(b); })[0]; }
  st.body.setBodyType(P.R.RigidBodyType.KinematicPositionBased, true); st.body.setTranslation({ x, y: .372, z: BAR.seatZ - .02 }, true); st.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); st.mesh.position.set(x, .372, BAR.seatZ - .02); st.mesh.quaternion.set(0, 0, 0, 1); st.locked = true; hero.stool = st;
  cur.set(x, 0, BAR.seatZ); prev.copy(cur); pbody.setTranslation({ x, y: .76, z: BAR.seatZ }, true); pcol.setEnabled(false); vel.set(0, 0, 0); hero.yaw = 0; hero.sitting = true; hero.seatY = BAR.seatY; hero.leftRest = V(x + .19, BAR.y + .03, BAR.front + .09); hero.braids.reset();
}
function sitDown() { if (seat === null || S.busy) return; putSeat(seat); hero.sit = .15; A.hit('soft', .3); S.sitView = 0; cam.yaw = .55; cam.pitch = .10; cam.want = 1.9; toast(touch ? '「镜头」切换视角，摇杆起身' : 'C 换镜头 · F 喝 · 动一下 WASD 就起身'); sitT = 0; }
function standUp(quiet) { if (!hero.sitting) return; hero.sitting = false; const s = hero.stool; if (s) { s.locked = false; s.body.setBodyType(P.R.RigidBodyType.Dynamic, true); } cur.z = 3.30; prev.copy(cur); pbody.setTranslation({ x: cur.x, y: .76, z: 3.30 }, true); pcol.setEnabled(true); vy = 0; cam.want = 2.5; S.sitView = 0; if (!quiet) A.hit('soft', .2); }
let sitT = 0, sitN = 0; const SOLO = ['玻璃上的每一颗水珠里，都装着一整条街。', '冷柜在哼歌。跑调了，但很真诚。', '那条鲸鱼又游过去了。它不知道自己是光。', '要是记忆也能像价签一样，撕下来就好了。', '今晚没有人找我。挺好。……挺好的。', '201 快来了吧。末班车总是比末班的人准时。', '小时候我以为大人喝酒是因为好喝。', '这座城市一下雨，就好看得不像真的。'];

// ———————————————— 老周
const ZH = ['……坐。这几个位子是留给不想回家的人的。', '我在港口吊了四十年集装箱。退役那天，他们送我一瓶酒，忘了给我装味觉。', '我喝，是为了杯子碰在一起的声音。你听——就是这个。', '看见那条鲸鱼没有？以前海里真有。现在只在天上游，按小时算电费。', '那趟电车一九三五年造的，比我老。它还认得路，我已经不认得家了。', '有人问我，仿生人会不会醉。会。我就是不知道该怎么醒。', '雨会停的。我等到过三次。', '行了，这口敬你。别学我，喝完记得回家。'];
function talkZhou() {
  if (S.busy || hero.act) return; const holding = abvOf(S.held) && S.held.fill > 0; zhou.lookW = 1;
  if (holding) { if (!S.held.opened) return consume(); const a = V(hero.pos.x, 0, hero.pos.z), z = zhou.pos; const m = V((a.x + z.x) / 2, 1.32, (a.z + z.z) / 2 + .20); const d = V(a.x - z.x, 0, a.z - z.z).normalize(); hero.play('cheers', 1.5, { reach: false, target: m.clone().addScaledVector(d, .045) }); zhou.play('cheers', 1.5, { target: m.clone().addScaledVector(d, -.045) }); setTimeout(() => { A.clink(); hero.emote('smile', 1.6); GM.goal('zhou'); }, 520); setTimeout(() => zhou.play('drink', 1.9, { fill: .55 }), 1700); }
  setTimeout(() => { say('老周', holding ? ZH[Math.min(S.zhou, ZH.length - 1)] : S.zhou ? '空着手怎么聊。去拿一瓶，记得是带酒精的。' : '……新来的？手里没酒，话就短。去拿一瓶再来。', 5600); if (holding) S.zhou = Math.min(S.zhou + 1, ZH.length); }, holding ? 900 : 60);
}

// ———————————————— 界面
let sayT, toastT; function say(who, s, ms = 3000) { const e = $('say'); e.innerHTML = (who ? `<b>${esc(who)}</b>` : '') + `<span>${esc(s)}</span>`; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), ms); }
function toast(s) { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 4200); }
const LV = [[0, '清醒'], [.10, '微醺'], [.30, '上头'], [.55, '飘了'], [.80, '快断片了']];
function hud() { $('money').textContent = '¥' + S.money; $('owed').textContent = S.owed ? '欠 ¥' + S.owed : ''; $('cnt').textContent = S.tasted.size + '/' + DRINKS.length; const h = S.held; $('held').innerHTML = h ? `${esc(nameOf(h))}${h.paid ? '' : ` <s>未付 ¥${h.type.price}</s>`}${h.opened && h.fill > 0 ? ` <u><i style="width:${h.fill * 100}%;background:${h.color || h.type.color || '#ffb03a'}"></i></u>` : ''}` : ''; }
function buildMenu() { $('list').innerHTML = DRINKS.map(t => { const k = S.tasted.has(t.id); return `<li class="${k ? 'k' : ''}" style="--c:${t.color}"><b>${k ? esc(t.name) : '还没喝过'}</b><small>${k ? esc(t.en) + ' · ' : ''}${t.abv}% · ¥${t.price}</small><p>${k ? esc(t.mem) : '在' + ({ beer: '后墙冷柜', spirit: '中岛烈酒架' }[t.cat]) + '里找找看'}</p></li>`; }).join(''); $('mcount').textContent = S.tasted.size + ' / ' + DRINKS.length; GM.menu(esc); }
let pLast = ''; function prompt() {
  let s = ''; const key = (k, l) => `<span><kbd>${k}</kbd>${esc(l)}</span>`; const T = touch; if (S.mode === 'play' && !S.photo && !paused() && !GM.mini) {
    if (target) { const t = target.type; s = `<div class="nm">${esc(nameOf(target))} <em>${t.cat === 'toy' || t.cup ? '' : target.paid ? '已付' : '¥' + t.price}${t.abv ? ' · ' + t.abv + '%' : ''}</em></div>` + key(T ? '用' : 'E', '拿起'); }
    else if (spotI) s = key(T ? '用' : 'E', spotI.lb); else if (S.held && !hero.sitting) s = key(T ? '用' : 'E', '放下');
    if (S.held) { const t = S.held.type; if (t.cat === 'toy') s += key(T ? '喝' : 'F', '抱一下'); else if (S.held.fill > 0 && (t.abv || t.liquid || t.food || t.cup)) s += key(T ? '喝' : 'F', t.cup ? '喝一口' : S.held.opened ? (t.food ? '再吃一口' : '再喝一口') : t.food ? '吃' : '打开喝'); if (!hero.sitting) s += key(T ? '扔' : K.nolock ? 'G' : '左键', '按住蓄力扔'); }
  } if (s !== pLast) { pLast = s; $('prompt').innerHTML = s; }
}

// ———————————————— 灯光跟着她走
const cA = new THREE.Color(), cB = new THREE.Color(); function light(rig, p, k) {
  const inn = k, win = sstep(2.6, 4.4, p.z) * inn; const fl = U.flash.value, dw = U.dawn.value * (1 - inn * .55), pk = lerp(1, .16 + .84 * store.power, inn); rig.keyDir.value.set(lerp(.10, .35, inn), lerp(.55, .86, inn), lerp(-.80, .42 + win * .2, inn)).normalize(); rig.keyCol.value.setRGB(lerp(.24, .66 - win * .16, inn) + fl * .4, lerp(.33, .68 - win * .14, inn) + fl * .5, lerp(.46, .73 - win * .08, inn) + fl * .6); rig.amb.value.setRGB(lerp(.045, .095, inn), lerp(.062, .115, inn), lerp(.09, .165, inn)); rig.keyCol.value.multiplyScalar(pk); rig.amb.value.multiplyScalar(pk); if (dw > .001) { rig.keyCol.value.r += dw * .40; rig.keyCol.value.g += dw * .30; rig.keyCol.value.b += dw * .26; rig.amb.value.r += dw * .07; rig.amb.value.g += dw * .08; rig.amb.value.b += dw * .11; }
  const st = sstep(6, 1, Math.hypot(p.x + 11.2, p.z - 6.5)); const s = Math.sin(p.x * .5) * .5 + .5; cA.set(0x38c8ff).lerp(cB.set(0x7a5cff), s * .5 * (1 - inn)).lerp(cB.set(0xff7a2a), st); rig.rimColA.value.copy(cA).multiplyScalar(lerp(1.35, 1.0 + win * .5, inn)); cA.set(0xff4f9e).lerp(cB.set(0xff8a3a), sstep(4, 16, p.x) * (1 - inn)); rig.rimColB.value.copy(cA).multiplyScalar(lerp(1.35, 1.0 + win * .6, inn)); const bm = sweep ? sweep.at(p) : 0; if (bm > .02) { rig.rimColA.value.lerp(cA.setRGB(1.9, 2.3, 2.6), bm); rig.rimColB.value.lerp(cA.setRGB(1.4, 1.8, 2.1), bm); } if (win > .1) { rig.rimDirA.value.set(-.8, .2, .3 * win).normalize(); rig.rimDirB.value.set(.8, .15, .35 * win).normalize(); } else { rig.rimDirA.value.set(-1, .25, -.3).normalize(); rig.rimDirB.value.set(1, .15, -.2).normalize(); }
}

// ———————————————— 主循环
let last = 0, stepAcc = 0, hicT = 8, binT = 0, wasIn = false; const X = V(), Y = V();
function loop() { const n = performance.now(); const raw = (n - last) / 1000; last = n; requestAnimationFrame(loop); try { frame(Math.min(raw, .05)); } catch (e) { if (!loop.e) { loop.e = 1; console.error(e); window.__err = e.stack; } } core.adapt(raw); }
function frame(dt) {
  if (paused()) dt *= .0001; time += dt; U.time.value = time; const play = S.mode === 'play'; hero.idle = (hero.idle || 0) + dt;
  // 输入 → 期望方向
  let ix = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + (K.sx || 0), iy = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + (K.sy || 0); if (K.ArrowLeft) cam.yaw += dt * 1.9; if (K.ArrowRight) cam.yaw -= dt * 1.9; if (K.ArrowUp) cam.pitch = clamp(cam.pitch - dt * 1.1, -.85, 1.05); if (K.ArrowDown) cam.pitch = clamp(cam.pitch + dt * 1.1, -.85, 1.05);
  const rx = ix, ry = iy; if (!play || paused() || GM.mini) ix = iy = 0; const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; } if (hero.sitting && play && il > .4 && !hero.act && hero.sit > .9) standUp();
  const alc = S.alc; const wob = Math.sin(time * .9) * .7 + Math.sin(time * 1.73 + 1) * .5; const yw = cam.yaw + wob * alc * .55 * (il > .1 ? 1 : 0); wish.set(Math.sin(yw) * iy - Math.cos(yw) * ix, 0, Math.cos(yw) * iy + Math.sin(yw) * ix); inp.run = (K.ShiftLeft || K.ShiftRight || K.srun) && !charging; if (K.Space && grounded && play && !hero.sitting && !GM.mini) { inp.jump = true; K.Space = false; }
  P.step(dt); const al = clamp(P.acc / P.world.timestep); hero.pos.lerpVectors(prev, cur, al); hero.pos.y = Math.max(0, hero.pos.y); const sp = Math.hypot(vel.x, vel.z); hero.speed = hero.sitting ? 0 : sp; hero.airborne = !grounded && !hero.sitting && vy > -20 && Math.abs(vy) > 1.6;
  if (!hero.sitting && play) { if (charging) hero.yaw = dampAngle(hero.yaw, cam.yaw, 14, dt); else if (sp > .3 && il > .05) hero.yaw = dampAngle(hero.yaw, Math.atan2(vel.x, vel.z), 11, dt); }
  if (charging) charging = Math.min(1, charging + dt / .95); hero.charge = damp(hero.charge, charging > .12 ? .35 + charging * .65 : 0, charging ? 9 : 26, dt); $('chg').style.transform = `scaleX(${charging > .1 ? charging : 0})`;
  // 脚步
  if (sp > .4 && grounded && !hero.sitting) { stepAcc += sp * dt; const L = inp.run ? 1.05 : .56; if (stepAcc > L) { stepAcc = 0; A.step(!store.isInside(cur), inp.run); } }
  const inNow = store.isInside(hero.pos); inside = damp(inside, inNow ? 1 : 0, 5, dt);
  if (play && inNow !== wasIn) { wasIn = inNow; if (inNow) { A.chime(); if (!S.greeted) { S.greeted = true; clerk.wave = 1.8; setTimeout(() => say('小森 R-7', '欢迎光临，洛森星海店。外面雨大吧？酒在最里面的冷柜。', 4600), 700); } } else if (S.held && !S.held.paid) { S.held.paid = true; S.owed += S.held.type.price; A.deny(); say('小森 R-7', '客人——那个还没扫！……算了，记账上了。', 3800); hud(); } }
  const dd = Math.hypot(hero.pos.x - 3.1, (hero.pos.z - 5) * .9); const want = S.mode !== 'title' && (dd < 2.0 || GM.doorWant); if (want !== store.door.want) { store.door.want = want; A.slide(); }

  // 醉
  if (play) { S.alc = Math.max(0, S.alc - dt * .0011); S.clock += dt * .066; } hero.drunk = damp(hero.drunk, S.mode === 'title' ? .12 : S.alc, 2, dt); core.final.uniforms.drunk.value = reduce ? 0 : hero.drunk * hero.drunk * .55 + hero.drunk * .35; if (play && S.alc > .28 && (hicT -= dt) < 0) { hicT = 7 + Math.random() * 12 - S.alc * 5; A.hic(); hero.emote('wow', .3); cam.shake = .006; }
  // 镜头视线（她会看你看的地方）
  camera.getWorldDirection(X); X.applyAxisAngle(V(0, 1, 0), -hero.yaw); if (S.mode === 'title' || (hero.sitting && S.sitView)) X.set(Math.sin(time * .23) * .35, .02, 1).normalize(); hero.look.copy(X); hero.lookW = X.z < -.25 ? .15 : hero.sitting ? .6 : .75;
  Y.copy(hero.pos).setY(1.4); for (const n of [clerk, zhou]) { X.copy(Y).sub(tmp.copy(n.pos).setY(1.4)); const d = X.length(); X.normalize().applyAxisAngle(V(0, 1, 0), -n.yaw); n.look.copy(X); n.lookW = damp(n.lookW, (n === clerk ? d < 6 && X.z > -.1 : d < 1.9 && time % 14 < 6) ? 1 : 0, 3, dt); if (n.lookW < .05) n.look.set(0, 0, 1); }
  if (S.mode === 'title' && !hero.act && time > (hero.nx || 5)) { hero.nx = time + 11; hero.play('drink', 2.1, { fill: .6 }); }
  zhou.idle = 0; if (!zhou.act && time > (zhou.nx || 6)) { zhou.nx = time + 13 + Math.random() * 12; zhou.play('drink', 2.1, { fill: .6 }); }
  light(hero.rig, hero.pos, inside); light(clerk.rig, clerk.pos, 1); light(zhou.rig, zhou.pos, 1);
  hero.update(dt); clerk.update(dt); zhou.update(dt); if (GM.insp) { light(GM.insp.rig, GM.insp.pos, GM.insp.pos.z < 5 ? 1 : 0); GM.insp.update(dt); }
  // 手中物品
  if (S.held) { const it = S.held; let m = hero.itemMatrix(); if (it.from && it.from.t < 1) { it.from.t = Math.min(1, it.from.t + dt / .26); const k = sstep(0, 1, it.from.t); const p = V(), q = new THREE.Quaternion(), s = V(); m.decompose(p, q, s); p.lerpVectors(it.from.p, p, k); q.slerpQuaternions(it.from.q, q, k); m = new THREE.Matrix4().compose(p, q, s); } P.setMatrix(it, GM.holdPose(it, m, dt)); }
  if (zhou.item) P.setMatrix(zhou.item, zhou.itemMatrix()); GM.update(time, dt, rx, ry);
  for (const p of puddles) if (p.visible && p.userData.s < 1) { p.userData.s = Math.min(1, p.userData.s + dt * 1.4); p.scale.setScalar(p.userData.r * (1 - Math.pow(1 - p.userData.s, 3))); }

  // 回收桶
  if (play && (binT -= dt) < 0) {
    binT = .25; for (const it of P.items) { if (it.gone || it.held || it.binned || it.home && it.body.isSleeping()) continue; const p = it.body.translation(); for (const b of store.bins) if (Math.abs(p.x - b.x) < .19 && Math.abs(p.z - b.z) < .19 && p.y < .62 && p.y > 0) { it.binned = true; if (it.type.cat === 'toy') { toast('……它还在桶里看着你'); continue; } if (it.type.cup) { toast('冰杯不回收，但谢谢你没乱扔'); continue; } const empty = it.fill <= .01; const far = it.thrown ? Math.hypot(it.thrown.x - b.x, it.thrown.z - b.z) : 0; if (empty) { const r = 5 + (far > 2 ? Math.round(far) * 2 : 0); S.money += r; S.baskets++; A.pay(); toast(far > 2 ? `${far.toFixed(1)} 米投进！+¥${r}` : `回收 +¥${r}`); if (far >= 4) { GM.goal('shot'); hero.emote('laugh', 1.6); clerk.setFace('! ! !', '#ffd23a'); setTimeout(() => clerk.setFace('^ _ ^'), 2000); } } else { toast('还没喝完就扔了？老周会心疼的'); } hud(); } }
    $('lv').textContent = LV.filter(l => S.alc >= l[0]).pop()[1]; $('alc').style.transform = `scaleX(${clamp(S.alc)})`; const c = Math.floor(S.clock) % 1440; $('clock').textContent = String(c / 60 | 0).padStart(2, '0') + ':' + String(c % 60).padStart(2, '0'); $('alcw').classList.toggle('hot', S.alc > .55);
  }
  if (hero.sitting && play && !GM.mini && !GM.insp) { sitT += dt; if (sitT > 16 && !$('say').classList.contains('on')) { sitT = -10; say('她', SOLO[sitN++ % SOLO.length], 5000); } }
  store.update(time, dt); city.update(time, dt, hero.pos, { bell: () => A.bell(), thunder: () => A.thunder() }); U.rain.value = damp(U.rain.value, rainT, .35, dt); U.dawn.value = damp(U.dawn.value, S.cleared ? 1 : 0, .09, dt); scene.fog.color.r = U.dawn.value; const T = city.tram; A.tram(T.wait > 0 ? 0 : clamp(1.15 - Math.hypot(T.x - hero.pos.x, 11.5 - hero.pos.z) / 34) * clamp(T.v / 5 + .15)); A.update(inside, hero.drunk, U.rain.value, hero.sitting ? 1 : 0, store.power);
  sweep.update(time, dt, store.power, U.rain.value); core.volume = sweep.vol;
  updateCamera(dt); optics(dt); if (play && !GM.mini) findTarget(); else { target = null; spotI = null; } prompt(); if (target) { hl.visible = true; hl.geometry = target.type.g; const p = target.body.translation(), r = target.body.rotation(); hl.matrix.compose(tmp.set(p.x, p.y, p.z), new THREE.Quaternion(r.x, r.y, r.z, r.w), V(1, 1, 1)); hl.matrixWorld.copy(hl.matrix); } else hl.visible = false;
  store.glassMat.uniforms.fogK.value = damp(store.glassMat.uniforms.fogK.value, S.mode === 'title' || GM.mini?.cine || (hero.sitting && S.sitView) ? .24 : .52, 3, dt);
  // 跟随的投影灯
  const sx = hero.pos.x, sz = hero.pos.z; spot.position.set(sx + .5, 6.2, sz + (inside > .5 ? -.7 : .8)); spot.target.position.set(sx, 0, sz); spot.intensity = lerp(18, 20 * store.power + 1.5, inside); spot.color.setRGB(lerp(.45, .92, inside), lerp(.72, .97, inside), 1);
  // 停电：这盏灯变成她手里的手电
  const torch = GM.dark && inside > .5 && play; if (torch !== torchOn) { torchOn = torch; spot.angle = torch ? .44 : .95; spot.penumbra = torch ? .85 : .6; spot.decay = torch ? .75 : 1.4; spot.shadow.camera.near = torch ? .2 : 3.3; spot.shadow.camera.updateProjectionMatrix(); }
  if (torch) { const ty = hero.sitting || GM.mini ? hero.yaw : cam.yaw, tp = hero.sitting || GM.mini ? .06 : cam.pitch + .03; tmp2.set(Math.sin(ty) * Math.cos(tp), -Math.sin(tp), Math.cos(ty) * Math.cos(tp)); spot.position.set(sx, 1.22, sz).addScaledVector(tmp2, .36).add(tmp.set(-Math.cos(ty) * .20, 0, Math.sin(ty) * .20)); spot.target.position.copy(spot.position).addScaledVector(tmp2, 5); if (GM.mini?.torch) { spot.position.copy(GM.mini.torch[0]); spot.target.position.copy(GM.mini.torch[1]); } spot.intensity = 8.5 * (1 - store.power * .8); spot.color.setRGB(1, .95, .86); core.spot = spot; core.volume = .05; } else core.spot = sweep.spot;
  if (fadeV !== fadeT) { const d = dt * 1000 / fadeK; fadeV = fadeV < fadeT ? Math.min(fadeT, fadeV + d) : Math.max(fadeT, fadeV - d); } core.final.uniforms.fade.value = fadeV; core.final.uniforms.bars.value = damp(core.final.uniforms.bars.value, S.mode === 'title' || S.photo || GM.mini?.cine || (hero.sitting && S.sitView) ? 1 : 0, 4, dt);
  core.backNeeded = true; core.render();
}
// 对焦、光圈、镜头雨滴
function optics(dt) {
  const cineV = S.mode === 'title' || GM.mini?.cine || (hero.sitting && S.sitView > 0 && !GM.mini); X.copy(hero.pos).setY(hero.pos.y + (hero.sitting ? 1.24 : 1.35)); const f = GM.mini && !GM.mini.cine ? cpS.distanceTo(clS) : Math.max(.3, X.sub(camera.position).dot(camera.getWorldDirection(Y)));
  core.focus = damp(core.focus, f, 6, dt); const ap = cineV ? 1.15 : S.photo ? 1.0 : hero.sitting ? .42 : .20; core.aperture = damp(core.aperture, reduce ? 0 : ap + hero.drunk * .35, 3, dt);
  const c = camera.position, out = c.z > 5.95 && !cineV; const w = core.final.uniforms.wetLens; w.value = damp(w.value, out && !reduce ? U.rain.value * .85 : 0, out ? 1.2 : 2.5, dt);
}
const cp = V(), cl = V(), cpS = V(), clS = V(), LIFTS = [0, .70]; let cine = -1;
function updateCamera(dt) {
  const hx = hero.pos.x, al = hero.drunk; cam.shake *= Math.exp(-dt * 9); const mode = S.mode === 'title' ? 9 : GM.mini ? 8 : hero.sitting && S.sitView ? S.sitView : 0;
  if (mode) {
    const t = reduce ? 0 : time; if (mode === 9) { const wide = innerWidth > innerHeight; cp.set(hx + .5 + Math.sin(t * .11) * .22, 1.50 + Math.sin(t * .17) * .05, wide ? 6.75 : 6.62); cl.set(hx + (wide ? -.62 : .02), 1.24, 4.0); if (!wide) cl.y = .98; } else if (mode === 8) { const [a, b] = GM.mini.cam(t); cp.copy(a).sub(b).multiplyScalar(clamp(.78 / camera.aspect, 1, 1.65)).add(b); cl.copy(b); if (cam.shake > .001) { cp.x += (Math.random() - .5) * cam.shake; cp.y += (Math.random() - .5) * cam.shake; } }
    else if (mode === 1) { const o = [-.95, .6, .6, -.95, .5][BAR.slots.indexOf(hx)] ?? .6; cp.set(hx + o + Math.sin(t * .1) * .3, 1.45, 6.75); cl.set(hx + .06, 1.24, 4.0); } else { cp.set(hx + 1.25, 1.30 + Math.sin(t * .13) * .05, 4.42 + Math.sin(t * .1) * .12); cl.set(hx - .1, 1.24, 4.02); }
    if (cine !== mode) { cpS.copy(cp); clS.copy(cl); } else { cpS.lerp(cp, 1 - Math.exp(-dt * 3)); clS.lerp(cl, 1 - Math.exp(-dt * 3)); } cine = mode; camera.position.copy(cpS); camera.up.set(0, 1, 0); camera.lookAt(clS); cam.cur = cpS.distanceTo(clS); return;
  }
  const sway = reduce ? 0 : al; const yaw = cam.yaw + Math.sin(time * .7) * .05 * sway, pit = cam.pitch + Math.sin(time * .93) * .035 * sway; dcam.set(Math.sin(yaw) * Math.cos(pit), -Math.sin(pit), Math.cos(yaw) * Math.cos(pit)); rcam.set(-Math.cos(yaw), 0, Math.sin(yaw));
  const py = hero.sitting ? 1.27 : 1.36; if (cine) { cam.pivot.copy(hero.pos).setY(py); cine = 0; } cam.pivot.x = damp(cam.pivot.x, hero.pos.x, 16, dt); cam.pivot.z = damp(cam.pivot.z, hero.pos.z, 16, dt); cam.pivot.y = damp(cam.pivot.y, hero.pos.y + py, 12, dt); if (cam.pivot.distanceTo(hero.pos) > 4) cam.pivot.copy(hero.pos).setY(py);
  const side = charging ? .46 : .36, wd = (charging ? Math.min(cam.want, 1.7) : cam.want) * (inside > .5 ? .88 : 1.12); X.copy(cam.pivot); let h = P.ray(X, rcam, side + .15, G.STATIC); const sd = h ? Math.max(0, h.t - .15) : side; X.addScaledVector(rcam, sd); Y.copy(dcam).negate();
  // 后面被货架挡住：先抬高镜头越过去，再考虑贴近
  let d = 0, lf = 0, t0 = 9; for (const l of LIFTS) { tmp.copy(X); tmp.y += l; h = P.ray(tmp, Y, wd + .25, G.STATIC | G.DOOR); let q = h ? Math.max(.35, h.t - .22) : wd; if (l) q = Math.min(q, clamp(t0 + .12, .85, 1.5)); else if (h) t0 = h.t; if (q > d + .35) { d = q; lf = l; } if (d > Math.min(wd, 1.5) - .01) break; }
  cam.lift = damp(cam.lift || 0, lf, 7, dt); X.y += cam.lift; if (cam.lift < lf - .12) d = Math.max(.35, Math.min(d, cam.cur));
  cam.cur = d < cam.cur ? damp(cam.cur, d, 28, dt) : damp(cam.cur, d, 5, dt); camera.position.copy(X).addScaledVector(Y, cam.cur); if (camera.position.y < .12) camera.position.y = .12; if (cam.shake > .0004 && !reduce) { camera.position.x += (Math.random() - .5) * cam.shake * 2; camera.position.y += (Math.random() - .5) * cam.shake * 2; }
  camera.up.set(Math.sin(Math.sin(time * .6) * .07 * sway) * Math.cos(yaw), 1, -Math.sin(Math.sin(time * .6) * .07 * sway) * Math.sin(yaw)).normalize(); camera.lookAt(X.copy(camera.position).add(dcam).setY(camera.position.y + dcam.y - cam.lift * .30));
}
