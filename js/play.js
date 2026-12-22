// 店里能玩的东西：冰杯特调、和老周掷骰子、抓娃娃机、点唱机、停电、共情测试、今晚清单
import * as THREE from 'three';
import { BY } from './products.js';
import { G, grp } from './physics.js';
import { BAR } from './store.js';
import { createNPC } from './character.js';
import { TRACKS } from './music.js';
import { V, clamp, lerp, sstep, damp, dampAngle, hdr, tex, neonText, noiseFill, plane, Batch, rng, FT, FB, FD } from './util.js';

const $ = (id) => document.getElementById(id);
const store0 = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const save = (k, set) => { try { localStorage.setItem(k, JSON.stringify([...set])); } catch { } };

// ———————————————— 今晚清单
export const GOALS = [
  ['sit', '坐到窗边喝一口', '雨景不收钱'], ['zhou', '和老周碰一次杯', '他坐在靠左的位子'], ['mix', '用冰杯调出一杯有名字的酒', '冰柜在右后角'], ['dice', '掷骰子赢老周一把', '骰盘就在他手边'],
  ['claw', '抓到一只公仔', '机器在门口右手边'], ['juke', '在点唱机点一首歌', '店最里面，冷柜旁边'], ['shot', '站在四米外，把空罐投进回收桶', '一个返五块，越远越多'], ['power', '停电的时候，把灯修回来', '总会停一次的'],
  ['exam', '做完一次共情测试', '坐着等，会有人来找你'], ['tram', '在窗边等到 201 路经过', '它开得很慢'], ['uni', '看一眼那只锡纸折的动物', '在吧台最右边'], ['pile', '一脚踢飞二十五件货', '小森会记住你'],
];

// ———————————————— 特调配方
export const MIXES = [
  { id: 'gaoqiu', k: ['whisky', 'soda'], name: '星海高球', en: 'XINGHAI HIGHBALL', note: '气泡托着泥煤，一路往上升。', mem: '广场上的人都散了，喷泉还在给空气表演。' },
  { id: 'blacktiger', k: ['reef', 'tiger'], name: '黑虎', en: 'BLACK TIGER', note: '上半杯是白天，下半杯是夜里。', mem: '他们说这两样不能兑在一起。他们也这么说过我们。' },
  { id: 'dock', k: ['reef', 'coffee'], name: '夜班船坞', en: 'NIGHT DOCK', note: '苦上加苦，反而有点甜。', mem: '焊花落进海里的时候，会「嗤」地叹一口气。' },
  { id: 'fogport', k: ['sake', 'umeshu'], name: '雾锁军港', en: 'FOGBOUND PORT', note: '先是米香，然后什么都看不见了。', mem: '雾最大的那天，我和一个人并排走了很久，谁也没认出谁。' },
  { id: 'whale', k: ['cherry', 'milk'], name: '粉色鲸鱼', en: 'PINK WHALE', note: '像把一场晚霞搅进牛奶里。', mem: '小时候我坚信鲸鱼是粉色的。没有人纠正我。' },
  { id: 'esheep', k: ['synth', 'energy'], name: '仿生人的梦', en: 'ELECTRIC DREAM', note: '舌头在发光。这正常吗？', mem: '梦里有一片草地，草一根一根都标着价。' },
  { id: 'dockice', k: ['baijiu', 'tea'], name: '老码头冰茶', en: 'OLD PIER ICED TEA', note: '看着像茶。只是看着像。', mem: '码头工人管这个叫「凉水」。喝完凉水，他们能扛起整个冬天。' },
  { id: 'july', k: ['fujia', 'umeshu'], name: '傅家庄七月', en: 'JULY AT FUJIA', note: '沙子、西瓜皮、没写完的作业。', mem: '那个夏天很长，长到我以为它会一直在。' },
  { id: 'watch', k: ['whisky', 'coffee'], name: '守夜人', en: 'THE NIGHT WATCH', note: '醒着，但不清醒。', mem: '凌晨四点的城市只归两种人：没睡的，和不敢睡的。' },
  { id: 'reboot', k: ['synth', 'baijiu'], name: '强制重启', en: 'HARD REBOOT', note: '视野左下角弹出一个确认框。', mem: '「是否保存今晚的更改？」——我犹豫了很久。' },
  { id: 'lasttram', k: ['tram201', 'milk'], name: '末班车奶盖', en: 'LAST TRAM LATTE', note: '焦糖、奶沫，座椅的绒布味。', mem: '司机从后视镜里看了我一眼，把暖气调高了两度。' },
];

const EXAM = [
  { q: '退潮了。礁石缝里卡着一只海胆，你手里正好有一把勺子。', o: [['把它放回水里', 14, '……它不会谢你的。你知道吧。'], ['蒜蓉，粉丝，上锅蒸', 9, '很诚实。诚实的人不多了。'], ['先问问它怎么想', 3, '你在等一只海胆的答案。记下了。']] },
  { q: '你爸打来电话，只说了一句「没事，打错了」，就挂了。', o: [['马上打回去', 16, '心率上去了。这一项很难装。'], ['明天买张票回家', 14, '明天。人总是说明天。'], ['核对一下来电是不是合成音', -9, '谨慎。太谨慎了。']] },
  { q: '有人在起雾的玻璃上写了你的名字，又擦掉了。', o: [['想知道那是谁', 12, '瞳孔扩了零点三毫米。'], ['把他的名字也写上去', 15, '那如果他是我们要找的人呢？'], ['检查玻璃擦得干不干净', -10, '便利店会喜欢你的。']] },
  { q: '这瓶酒里的回忆是租来的，今晚十二点到期。', o: [['续费', 6, '很多人都续。续到最后，忘了哪段是自己的。'], ['让它走', 13, '嗯。'], ['倒掉一半，留一半', 10, '合同里没有这一条。人才会这么干。']] },
  { q: '雨停了。你做的第一件事是什么？', o: [['有点舍不得', 17, '……我也是。这句不要写进报告。'], ['把伞还给别人', 11, '你还记得是谁的伞。'], ['更新天气数据', -14, '你刚才的停顿是零毫秒。']] },
];

export function createPlay(g) {
  const { core, scene, P, store, hero, zhou, clerk, cam, S, A, U, say, toast, hud, SPOTS, K, env, card } = g;
  const X = { mini: null, dark: false, doorWant: false, cups: [], goals: new Set(store0('losen-goals')), mixes: new Set(store0('losen-mix')), plush: 0, human: null, t: 0, insp: null };
  const R = P.R, W = P.world, root = new THREE.Group(); scene.add(root); const B = new Batch(); const later = (ms, f) => setTimeout(f, ms);

  // ———— 材质，跟着店里的电一起亮灭
  const glows = [], solids = [];
  const std = (o) => { const m = new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: .5, roughness: .45, ...o }); solids.push([m, m.envMapIntensity, m.emissiveIntensity]); return m; };
  const glow = (o, k, opt = {}) => { const m = new THREE.MeshBasicMaterial(o.isTexture ? { map: o, ...opt } : opt); const c = o.isTexture ? new THREE.Color(k, k, k) : hdr(o, k); m.color.copy(c); glows.push([m, c]); return m; };
  let pw = -1; const power = () => { const k = store.power; if (Math.abs(k - pw) < .004) return; pw = k; for (const [m, c] of glows) m.color.copy(c).multiplyScalar(.012 + .988 * k); for (const [m, a, b] of solids) { m.envMapIntensity = a * (.12 + .88 * k); if (!m.userData.live) m.emissiveIntensity = b * k; } };
  const M = { dark: std({ color: 0x12161d, metalness: .5, roughness: .4 }), steel: std({ color: 0x8d99a6, metalness: .8, roughness: .28 }), pink: std({ color: 0xd8387c, roughness: .3 }), wood: std({ color: 0x3a1c12, roughness: .22, envMapIntensity: .9 }), felt: std({ color: 0x10261f, roughness: .95, envMapIntensity: .15 }) };

  // ———— 迷你游戏的界面
  const box = $('mini'); let uiKey = '';
  function ui(title, text, keys = [], gauge = null) {
    const k = title + '|' + text + '|' + keys.join('|') + !!gauge; if (k !== uiKey) {
      uiKey = k; box.innerHTML = `<b></b><p></p>${gauge ? '<div class="ga"><u></u><i></i></div>' : ''}<div class="k"></div>`; box.querySelector('b').textContent = title; box.querySelector('p').textContent = text;
      const kk = box.querySelector('.k'); for (const [code, label] of keys) { const b = document.createElement('button'); b.innerHTML = '<kbd></kbd>'; b.firstChild.textContent = code.replace(/^Key|^Digit/, ''); b.append(label); b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); X.key(code); }; kk.append(b); }
    }
    if (gauge) { const u = box.querySelector('.ga u'), i = box.querySelector('.ga i'); u.style.left = gauge.a * 100 + '%'; u.style.width = (gauge.b - gauge.a) * 100 + '%'; i.style.left = gauge.v * 100 + '%'; }
  }
  X.begin = (m) => { X.mini = m; uiKey = ''; if (!m.cine && !m.quiet) box.classList.add('on'); document.body.classList.add('inmini'); };
  X.end = () => { const m = X.mini; if (!m) return; X.mini = null; box.classList.remove('on'); document.body.classList.remove('inmini'); $('exam').classList.remove('on'); m.exit?.(); };
  X.key = (c) => { if (X.mini && (c === 'Escape' || c === 'KeyQ') && !X.mini.stay) { if (!X.mini.busy) { X.end(); A.ui(); } return; } X.mini?.key?.(c === 'Space' || c === 'Enter' ? 'KeyE' : c); };

  X.goal = (id) => { if (X.goals.has(id)) return; const d = GOALS.find(q => q[0] === id); X.goals.add(id); save('losen-goals', X.goals); S.money += 10; later(1500, () => { toast(`今晚清单：${d[1]}，完成。+¥10（${X.goals.size} / ${GOALS.length}）`); A.card(); hud(); }); };

  // ———————————————— 一、冰杯特调
  const icePos = V(5.05, .95, -4.25), iceG = new THREE.BoxGeometry(.021, .020, .021), iceM = new THREE.MeshStandardMaterial({ color: 0xe8f7ff, transparent: true, opacity: .55, roughness: .08, envMap: env, envMapIntensity: 1.6, depthWrite: false });
  { const s = plane(2.0, .46, glow(tex(800, 184, (c, w, h) => { neonText(c, '自助冰杯 ¥3', w / 2, h * .38, 92, '#5fe9ff'); c.fillStyle = '#dff6ff'; c.font = `700 30px ${FB}`; c.textAlign = 'center'; c.fillText('倒什么都行，后果自负', w / 2, h * .86); }), 1.5, { transparent: true, depthWrite: false }), 5.6, 1.72, -4.97); root.add(s); }
  for (const [x, n] of [[4.72, 9], [4.84, 6]]) for (let i = 0; i < n; i++) { const m = new THREE.Mesh(BY.icecup.g, BY.icecup.m); m.position.set(x, .90 + i * .013, -4.72); m.renderOrder = 2; root.add(m); }
  SPOTS.push({ p: () => icePos, r: 1.7, f: .80, pri: .2, label: () => S.held || hero.sitting ? null : '拿一个冰杯 ¥3', act: () => {
    if (S.money < 3) { A.deny(); return toast('余额不够买冰杯'); } S.money -= 3; const it = P.addItem('icecup', 5.05, 1.0, -4.28); it.paid = it.opened = true; it.fill = 0; it.mix = []; X.cups = X.cups.filter(c => !c.gone); X.cups.push(it); liquid(it); A.ice(); g.grab(it); hud();
    if (!X.cupHint) { X.cupHint = 1; toast('把冰杯放到台面上，再拿一瓶酒靠近它，按 ' + (g.touch ? '「用」' : 'E ') + '倒进去'); }
  } });
  const LIQ = { reef: '#2c130a', tiger: '#e9a328', xinghai: '#e6b548', tram201: '#40200f', fujia: '#f0c860', highball: '#ff5aa6', cherry: '#c4183a', sake: '#eef7ff', umeshu: '#eab040', whisky: '#cf7a1e', baijiu: '#f2faff', synth: '#1fffc0', water: '#eef8ff', tea: '#b8621e', coffee: '#24100a', soda: '#e4f6ff', energy: '#c6ff3a', milk: '#ffffff' };
  function liquid(it) { // 液面和冰块
    const v = it.viz ||= (() => { const o = new THREE.Group(); o.liq = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: .08, envMap: env, envMapIntensity: .9, transparent: true, opacity: .92, depthWrite: false })); /* 不写深度，免得环境遮蔽把酒染黑 */ o.liq.renderOrder = 1; o.add(o.liq); o.ice = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(iceG, iceM); m.rotation.set(i * 1.3, i * 2.1, i * .7); o.add(m); return m; }); o.matrixAutoUpdate = false; scene.add(o); return o; })();
    const f = it.fill, h = .088 * f; v.liq.visible = f > .02; if (f > .02) { v.liq.geometry.dispose(); v.liq.geometry = new THREE.CylinderGeometry(lerp(.0292, .0372, f), .0288, h, 22).translate(0, -.044 + h / 2, 0); const c = new THREE.Color(0, 0, 0), q = new THREE.Color(); let ws = 0; it.mix.forEach(t => { q.set(LIQ[t.id] || t.color); const hi = Math.max(q.r, q.g, q.b), w = t.id === 'milk' ? .9 : .10 + hi - Math.min(q.r, q.g, q.b) + (1 - hi) * .7; ws += w; c.add(q.multiplyScalar(w)); }); c.multiplyScalar(1 / Math.max(.01, ws)); /* 越鲜艳的酒越占颜色，汽水只会冲淡一点 */ v.liq.material.color.copy(c).multiplyScalar(.75); v.liq.material.emissive.copy(c); v.liq.material.emissiveIntensity = it.mix.some(t => t.glow) ? 1.1 : .46; it.color = '#' + c.getHexString(); }
    const top = f > .02 ? -.044 + h : -.030; v.ice.forEach((m, i) => { const a = i * 2.2 + .4; m.position.set(Math.cos(a) * .013, Math.max(-.032, top - .004 + (i > 1 ? .010 : -.004)) + (f > .02 ? 0 : i * .009), Math.sin(a) * .013); });
  }
  const upv = V(), qt = new THREE.Quaternion(), mt = new THREE.Matrix4();
  function cupsUpdate() {
    for (const c of X.cups) {
      if (!c.viz) continue; c.viz.visible = !c.gone; if (c.gone) continue; if (S.held === c) c.viz.matrix.copy(hero.itemMatrix()); else { const p = c.body.translation(), r = c.body.rotation(); c.viz.matrix.compose(upv.set(p.x, p.y, p.z), qt.set(r.x, r.y, r.z, r.w), ONE); }
      if (S.held !== c && c.fill > .02 && Math.abs(c.body.linvel().y) < .35) { upv.set(0, 1, 0).applyQuaternion(qt); if (upv.y < .45) { const p = c.body.translation(); g.puddle(p.x, p.z, c.color, .20, p.y - .035); c.fill = 0; c.mix = []; c.name = null; liquid(c); A.pour(); toast('洒了。敬今晚的地板'); } }
    }
  }
  const ONE = V(1, 1, 1), hp = V(), hq = new THREE.Quaternion(), hs = V(), hm = new THREE.Matrix4();
  X.holdPose = (it, m, dt) => { // 倒酒时酒瓶停在杯口上方
    const o = X.pose; if (!o || o.it !== it) return m; o.t += dt; if (o.t > 2.0) { X.pose = null; return m; }
    const k = sstep(.05, .50, o.t) * sstep(2.0, 1.55, o.t); m.decompose(hp, hq, hs); hp.lerp(o.p, k); hq.slerp(o.q, k); return hm.compose(hp, hq, hs);
  };
  X.cupAbv = (it) => it.mix?.length ? it.mix.reduce((a, t) => a + (t.abv || 0), 0) / it.mix.length : 0;
  const cupNear = () => { let b = null, bd = 1.35; for (const c of X.cups) { if (c.gone || c.held) continue; const p = c.body.translation(), d = Math.hypot(p.x - hero.pos.x, p.z - hero.pos.z); if (d < bd && p.y > .6) { bd = d; b = c; } } return b; };
  SPOTS.push({ p: () => { const h = S.held; if (!h || h.type.cup || !(h.type.abv || h.type.liquid) || h.fill <= .01) return null; X.cn = cupNear(); if (!X.cn) return null; const p = X.cn.body.translation(); return V(p.x, p.y + .05, p.z); }, r: 1.4, f: .84, pri: .95, label: () => X.cn.mix.length >= 3 ? null : `倒进冰杯（第 ${X.cn.mix.length + 1} 份，最多 3 份）`, act: () => pour(X.cn) });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(.0032, .0022, 1, 7).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: .85 })); stream.visible = false; root.add(stream);
  function pour(c) {
    if (S.busy || hero.act) return; const it = S.held, t = it.type; g.open(() => {
      if (S.held !== it || c.gone) return; S.busy = true; const p = c.body.translation(), d = V(p.x - hero.pos.x, 0, p.z - hero.pos.z).normalize(), h = t.half[1]; const tip = V(p.x, p.y + .135, p.z), side = V(-d.z, 0, d.x), eye = V(p.x, p.y + .16, p.z), clear = (s) => { const q = P.ray(eye, side.clone().multiplyScalar(s), .7, G.STATIC | G.ITEM); return q ? q.t : .7; }; if (clear(-1) > clear(1)) side.negate(); const cl = V(p.x, p.y + .085, p.z).addScaledVector(d, -.035), cp = eye.clone().addScaledVector(side, Math.min(.60, clear(1) - .06)).addScaledVector(d, .10).add(V(0, .03, 0)); X.begin({ id: 'pour', stay: true, busy: true, quiet: true, cam: () => [cp, cl] }); later(2050, () => { if (X.mini?.id === 'pour') X.end(); }); const u = d.clone().multiplyScalar(.90).add(V(0, -.44, 0)).normalize(); X.pose = { it, t: 0, p: tip.clone().addScaledVector(u, -h - .004), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u) };
      hero.play('pour', 2.1, { target: tip.clone().addScaledVector(u, -h), tilt: u, reach: false }); later(620, () => { A.pour(); stream.material.color.set(LIQ[t.id] || t.color).multiplyScalar(1.3); stream.position.copy(tip).y -= .005; stream.scale.y = .001; stream.visible = true; stream.t = 0; });
      later(1300, () => { stream.visible = false; S.busy = false; it.fill = Math.max(0, it.fill - (t.geo === 'spirit' ? .125 : .25)); if (it.fill < .02) it.fill = 0; c.mix.push(t); c.fill = Math.min(1, c.fill + .335); c.said = 0; c.named = 0; const m = mixOf(c); c.name = m.name; liquid(c); A.ice(); hud(); toast(c.mix.length < 2 ? '再倒一样别的进去试试' : `「${m.name}」。放下酒瓶，拿起冰杯尝尝`); });
    });
  }
  function mixOf(c) {
    const ids = [...new Set(c.mix.map(t => t.id))]; const r = MIXES.find(m => m.k.length === ids.length && m.k.every(k => ids.includes(k))); if (r) return r; if (ids.length === 1) return { name: '加冰' + c.mix[0].name, plain: 1 };
    const a = c.mix[0], b = c.mix[c.mix.length - 1], h = ids.join('').length % 4; return { name: a.name.slice(0, 2) + '与' + b.name.slice(-2), fb: 1, en: 'UNTITLED', note: ['没有人给这种搭配起过名字。有原因的。', '老周看了一眼，把头转过去了。', '味道在吵架，谁也不让谁。', '意外地……不，还是算了。'][h], mem: ['有些组合只会发生一次，比如今晚。', '记不住也没关系，记住了反而麻烦。', '小森说：「我帮您记成『不明液体』了。」', '下次换一个顺序试试。人生也是。'][h] };
  }
  X.tasteCup = (it) => { const m = mixOf(it); if (m.plain) return say('她', '加了冰，时间就慢一点。', 2800); if (!m.fb) { X.goal('mix'); X.mixes.add(m.id); save('losen-mix', X.mixes); } card({ ...m, abv: Math.round(X.cupAbv(it) * 10) / 10, color: it.color }, m.fb ? '自创' : `特调 ${X.mixes.size} / ${MIXES.length}`); };
  X.cupEmpty = (it) => { it.mix = []; it.name = null; it.named = 0; liquid(it); }; X.cupLiquid = liquid;

  // ———————————————— 二、和老周掷骰子
  const DT = { x: -3.60, z: 4.585, s: .30 }; const dice = [];
  {
    B.box(M.felt, DT.x, BAR.y + .002, DT.z, DT.s, .004, DT.s); for (const [a, b, w, d] of [[-1, 0, .012, DT.s + .024], [1, 0, .012, DT.s + .024], [0, -1, DT.s + .024, .012], [0, 1, DT.s + .024, .012]]) B.box(M.wood, DT.x + a * (DT.s / 2 + .006), BAR.y + .014, DT.z + b * (DT.s / 2 + .006), w, .028, d);
    B.box(glow(0xffa14a, 1.8), DT.x, BAR.y + .0285, DT.z - DT.s / 2 - .006, DT.s, .002, .004);
    const wall = grp(64, 128); for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) W.createCollider(R.ColliderDesc.cuboid(a ? .02 : .19, .35, b ? .02 : .19).setTranslation(DT.x + a * (DT.s / 2 + .02), BAR.y + .33, DT.z + b * (DT.s / 2 + .02)).setCollisionGroups(wall).setRestitution(.5));
    const val = [1, 6, 2, 5, 3, 4]; const mk = (bg, fg) => tex(384, 64, (c) => { val.forEach((v, i) => { c.fillStyle = bg; c.fillRect(i * 64, 0, 64, 64); c.fillStyle = v === 1 ? '#ff3f6a' : fg; const P0 = { 1: [[32, 32]], 2: [[17, 17], [47, 47]], 3: [[15, 15], [32, 32], [49, 49]], 4: [[17, 17], [47, 17], [17, 47], [47, 47]], 5: [[16, 16], [48, 16], [16, 48], [48, 48], [32, 32]], 6: [[17, 14], [17, 32], [17, 50], [47, 14], [47, 32], [47, 50]] }[v]; for (const [x, y] of P0) { c.beginPath(); c.arc(i * 64 + x, y, v === 1 ? 11 : 7.2, 0, 7); c.fill(); } }); });
    const geo = new THREE.BoxGeometry(.038, .038, .038), u = geo.attributes.uv; for (let i = 0; i < 24; i++) u.setX(i, (Math.floor(i / 4) + u.getX(i)) / 6);
    for (let i = 0; i < 6; i++) {
      const mine = i > 2, t = mine ? mk('#0a3a4a', '#9ff4ff') : mk('#e9d7b0', '#2a1a10'); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: mine ? .85 : .22, roughness: .25, envMap: env, envMapIntensity: .6 })); m.castShadow = true; root.add(m);
      const b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(DT.x + (i % 3 - 1) * .05, BAR.y + .020, DT.z + (mine ? -.07 : .07)).setAngularDamping(.6).setLinearDamping(.2)); const c = W.createCollider(R.ColliderDesc.roundCuboid(.0165, .0165, .0165, .0025).setMass(.012).setRestitution(.38).setFriction(.45).setCollisionGroups(grp(128, G.STATIC | 64 | 128)).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(.4), b); P.byCollider.set(c.handle, { dice: true }); dice.push({ m, b, mine });
    }
  }
  const dieUp = (q) => { upv.set(0, 1, 0).applyQuaternion(qt.set(q.x, q.y, q.z, q.w).invert()); const a = [upv.x, -upv.x, upv.y, -upv.y, upv.z, -upv.z]; let k = 0; for (let i = 1; i < 6; i++) if (a[i] > a[k]) k = i; return [[1, 6, 2, 5, 3, 4][k], a[k]]; };
  const throwDice = (mine) => { dice.forEach((d, i) => { if (d.mine !== mine) return; const s = mine ? 1 : -1; d.park = null; d.b.setEnabled(true); d.b.setTranslation({ x: DT.x + s * .09, y: BAR.y + .20 + (i % 3) * .045, z: DT.z + (i % 3 - 1) * .05 }, true); qt.set(Math.random() - .5, Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); d.b.setRotation(qt, true); d.b.setLinvel({ x: -s * (.6 + Math.random() * .7), y: -.8, z: (Math.random() - .5) * .8 }, true); const w = () => (Math.random() - .5) * 60; d.b.setAngvel({ x: w(), y: w(), z: w() }, true); }); A.whoosh(.35); };
  const parkDice = (mine) => dice.forEach((d, i) => { if (d.mine !== mine) return; const r = d.b.rotation(), p = d.b.translation(); d.b.setEnabled(false); d.park = { p: V(DT.x + (mine ? 1 : -1) * .200, BAR.y + .0195, DT.z + (i % 3 - 1) * .056), f: V(p.x, p.y, p.z), q: new THREE.Quaternion(r.x, r.y, r.z, r.w), t: 0 }; });
  const sumDice = (mine) => { const v = dice.filter(d => d.mine === mine).map(d => dieUp(d.b.rotation())[0]); return { v, s: v[0] + v[1] + v[2], tri: v[0] === v[1] && v[1] === v[2] }; };
  const calm = (mine) => dice.every(d => { if (d.mine !== mine) return true; const l = d.b.linvel(), a = d.b.angvel(); return Math.hypot(l.x, l.y, l.z) < .03 && Math.hypot(a.x, a.y, a.z) < .25; });
  const show = (r) => r.v.join(' · ') + ' = ' + r.s + (r.tri ? '，豹子！' : '');
  SPOTS.push({ p: () => V(DT.x, BAR.y + .04, DT.z), r: 1.6, f: .955, pri: .97, label: () => S.held || X.dark ? null : '和老周掷骰子 ¥10', act: () => diceStart() });
  function diceStart() {
    if (S.money < 10) { A.deny(); return say('老周', '没钱就别上桌。去捡两个空罐子吧。', 3200); } if (!hero.sitting) g.sit(2); g.fresh(); S.sitView = 0;
    const cp = V(DT.x + .28, 1.56, 4.06), cl = V(DT.x + .01, 1.09, 4.62); let st = 'zhou', t = 0, still = 0, z, me, re = false; const T = '三颗骰子，比大小';
    const deal = () => { S.money -= 10; hud(); st = 'zhou'; t = 0; still = 0; re = false; me = z = null; parkDice(true); zhou.play('reach', .9, { target: V(DT.x - .10, BAR.y + .16, DT.z - .02) }); later(330, () => throwDice(false)); };
    const settle = (mine) => { still = calm(mine) ? still + 1 : 0; if (still > 12 || t > 4) { const bad = dice.find(d => d.mine === mine && dieUp(d.b.rotation())[1] < .93); if (bad && t < 6) { bad.b.setLinvel({ x: 0, y: .9, z: 0 }, true); bad.b.setAngvel({ x: 9, y: 3, z: 7 }, true); still = 0; return null; } return sumDice(mine); } return null; };
    const better = () => me.tri !== z.tri ? me.tri : me.s > z.s, even = () => me.tri === z.tri && me.s === z.s;
    X.begin({
      id: 'dice', cam: () => [cp, cl], exit: () => { cam.yaw = -.55; cam.pitch = .12; }, update(dt) {
        t += dt; if (st === 'zhou') { ui(T, '老周先来……', []); if (t > .6) { const r = settle(false); if (r) { z = r; parkDice(false); st = 'you'; say('老周', r.tri ? '嘿。今天手气有点吓人。' : r.s > 12 ? '还行。到你了。' : r.s > 8 ? '马马虎虎。到你了。' : '……今天湿气重，骰子发沉。', 2600); } } }
        else if (st === 'you') ui(T, `老周：${show(z)}`, [['KeyE', '掷'], ['KeyQ', '不玩了']]);
        else if (st === 'roll') { ui(T, `老周：${show(z)}`, []); if (t > .5) { const r = settle(true); if (r) { me = r; judge(); } } }
        else if (st === 'lose') ui(T, `你：${show(me)}　老周：${show(z)}`, [['KeyF', '喝一口，重掷一次'], ['KeyE', '认输']]);
        else if (st === 'end') ui(T, `你：${show(me)}　老周：${show(z)}`, [['KeyE', '再来一把 ¥10'], ['KeyQ', '不玩了']]);
      }, key(c) {
        if (c === 'KeyE' && st === 'you') { st = 'roll'; t = 0; still = 0; X.mini.busy = true; hero.play('reach', .8, { target: V(DT.x + .10, BAR.y + .15, DT.z - .02), reach: true }); later(260, () => throwDice(true)); }
        else if (st === 'lose' && c === 'KeyF') { re = true; st = 'wait'; S.alc = Math.min(.95, S.alc + .055); hero.emote('wow', 1.2); A.gulp(); say('老周', '痛快。再来。', 2000); later(900, () => { if (X.mini?.id !== 'dice') return; st = 'roll'; t = 0; still = 0; throwDice(true); }); }
        else if (st === 'lose' && c === 'KeyE') { over(-1); } else if (st === 'end' && c === 'KeyE') { if (S.money < 10) { A.deny(); return toast('钱不够了'); } deal(); }
      }
    });
    const judge = () => { X.mini.busy = false; if (better()) over(1); else if (even()) over(0); else if (!re) { st = 'lose'; A.lose(); } else over(-1); };
    const over = (r) => { st = 'end'; if (r > 0) { const w = me.tri ? 60 : 20; S.money += w; A.win(); hero.emote('laugh', 2); say('老周', me.tri ? '豹子……我四十年没见过豹子了。拿去，都拿去。' : ['算你狠。', '年轻就是手稳。', '再来。我还没输够。'][X.dn = ((X.dn || 0) + 1) % 3], 3200); toast(`赢了 +¥${w - 10}`); X.goal('dice'); } else if (r < 0) { A.lose(); hero.emote('side', 1.6); say('老周', ['承让。这钱我存着，给电车买票。', '输钱比输人强。', '骰子是老的灵。人也是。'][X.dl = ((X.dl || 0) + 1) % 3], 3200); } else { S.money += 10; A.clink(); S.alc = Math.min(.95, S.alc + .03); say('老周', '平。规矩是各喝一口。', 2800); } hud(); };
    deal();
  }
  function diceUpdate(dt) { for (const d of dice) { if (d.park) { d.park.t = Math.min(1, d.park.t + dt / .5); d.m.position.lerpVectors(d.park.f, d.park.p, sstep(0, 1, d.park.t)); d.m.position.y += Math.sin(d.park.t * Math.PI) * .05; d.m.quaternion.copy(d.park.q); } else { const p = d.b.translation(), r = d.b.rotation(); d.m.position.set(p.x, p.y, p.z); d.m.quaternion.set(r.x, r.y, r.z, r.w); if (p.y < BAR.y - .1) { d.b.setTranslation({ x: DT.x, y: BAR.y + .1, z: DT.z }, true); d.b.setLinvel({ x: 0, y: 0, z: 0 }, true); } } } }

  // ———————————————— 三、抓娃娃机（公仔全是真刚体）
  const C = { x: 6.42, z: 3.15, h: .43, fl: .88 }, claw = new THREE.Group(), prizes = []; let clawB;
  {
    P.fixed(C.x, .25, C.z, .86, .5, .86); for (const s of [-1, 1]) { P.fixed(C.x + s * .43, 1.15, C.z, .02, 1.3, .86); P.fixed(C.x, 1.15, C.z + s * .43, .86, 1.3, .02); } P.fixed(C.x, 1.95, C.z, .86, .34, .86);
    P.fixed(C.x, .87, 3.02, .86, .02, .60, { friction: .8 }); P.fixed(6.55, .87, 3.45, .60, .02, .26, { friction: .8 }); P.fixed(6.12, .935, 3.32, .26, .11, .012); P.fixed(6.25, .935, 3.45, .012, .11, .26);
    B.box(M.pink, C.x, .41, C.z, .86, .82, .86); B.box(M.dark, C.x, .845, 3.02, .86, .07, .60); B.box(M.dark, 6.55, .845, 3.45, .60, .07, .26); const starT = tex(256, 256, (c, w, h) => { c.fillStyle = '#1a1140'; c.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 70; i++) { c.fillStyle = ['#ff7fb8', '#7fe8ff', '#ffe08a'][i % 3]; const s = 2 + r() * 5; c.fillRect(r() * w, r() * h, s, s); } }); const fl = plane(.84, .84, glow(starT, .45), C.x, .8815, C.z); fl.rotation.x = -Math.PI / 2; root.add(fl); const hole = plane(.225, .235, new THREE.MeshBasicMaterial({ color: 0x020305 }), 6.125, .883, 3.448); hole.rotation.x = -Math.PI / 2; root.add(hole);
    const acr = glow(0xff4f9e, .9, { transparent: true, opacity: .5 }); B.box(acr, 6.12, .935, 3.32, .25, .11, .008); B.box(acr, 6.25, .935, 3.45, .008, .11, .25);
    const cy = glow(0x38d6ff, 3.0), pk = glow(0xff3f9c, 3.0), wh = glow(0xfff0e0, 3.2); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { B.box(M.dark, C.x + a * .415, 1.32, C.z + b * .415, .035, .92, .035); B.box(b > 0 ? pk : cy, C.x + a * .436, 1.32, C.z + b * .436, .008, .90, .008); }
    B.box(M.pink, C.x, 1.95, C.z, .90, .34, .90); B.box(M.dark, C.x, 1.765, C.z, .86, .03, .86); for (const s of [-1, 1]) { B.box(wh, C.x, 1.746, C.z + s * .36, .70, .010, .025); } B.box(wh, C.x + .36, 1.746, C.z, .025, .010, .70);
    B.box(cy, C.x - .455, 1.785, C.z, .006, .010, .88); B.box(cy, C.x - .435, .03, C.z, .010, .02, .84);
    const sign = tex(720, 260, (c, w, h) => { const q = c.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#ff3f8f'); q.addColorStop(1, '#7a3cff'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `124px ${FT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('抓一只回家', w / 2, h * .42); c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = `700 34px ${FB}`; c.textAlign = 'center'; c.fillText('¥5 一次 · 它们也想出去看看', w / 2, h * .86); }); root.add(plane(.88, .32, glow(sign, .72), C.x - .452, 1.95, C.z, -Math.PI / 2), plane(.88, .32, glow(sign, .72), C.x, 1.95, C.z + .452, 0), plane(.88, .32, glow(sign, .72), C.x, 1.95, C.z - .452, Math.PI));
    const art = tex(512, 480, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#3a1470'); q.addColorStop(1, '#0a1c4a'); c.fillStyle = q; c.fillRect(0, 0, w, h); const r = rng(11); for (let i = 0; i < 60; i++) { c.fillStyle = '#ffffff' + ['66', 'aa', 'ff'][i % 3]; c.fillRect(r() * w, r() * h, 3, 3); } c.strokeStyle = '#4fe6ff'; c.lineWidth = 7; c.shadowColor = '#4fe6ff'; c.shadowBlur = 18; c.beginPath(); c.moveTo(70, 270); c.quadraticCurveTo(120, 140, 280, 170); c.quadraticCurveTo(390, 190, 420, 250); c.lineTo(470, 200); c.moveTo(420, 250); c.lineTo(478, 276); c.moveTo(420, 250); c.quadraticCurveTo(330, 350, 180, 330); c.quadraticCurveTo(90, 320, 70, 270); c.stroke(); c.beginPath(); c.arc(140, 250, 7, 0, 7); c.stroke(); c.strokeStyle = c.shadowColor = '#ff5a9d'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(190 + i * 40, 128 - i * 8); c.quadraticCurveTo(196 + i * 40, 92, 176 + i * 52, 76); c.stroke(); } c.shadowBlur = 0; });
    root.add(plane(.84, .78, glow(art, .8), C.x - .4315, .41, C.z, -Math.PI / 2)); for (const s of [-1, 1]) root.add(plane(.84, .78, glow(art, .5), C.x, .41, C.z + s * .4315, s > 0 ? 0 : Math.PI)); root.add(plane(.25, .24, glow(tex(128, 128, (c, w, h) => { c.fillStyle = '#05080c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffb83a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#ffb83a'; c.font = `34px ${FT}`; c.textAlign = 'center'; c.fillText('取货口', w / 2, 76); }), 1.2), C.x - .434, .24, 3.42, -Math.PI / 2));
    B.box(M.dark, 5.93, .845, C.z, .16, .06, .62); B.cyl(M.steel, 5.92, .91, C.z - .12, .006, .09); B.at(pk, new THREE.SphereGeometry(.020, 14, 10), 5.92, .96, C.z - .12); B.cyl(cy, 5.92, .882, C.z + .12, .030, .016, { seg: 20 });
    root.add(plane(.80, .86, glow(tex(400, 430, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5a1f8a'); q.addColorStop(1, '#12306a'); c.fillStyle = q; c.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff8'; const s = 1 + r() * 4; c.beginPath(); c.arc(r() * w, r() * h, s, 0, 7); c.fill(); } c.fillStyle = '#ffd98a'; c.beginPath(); c.arc(300, 90, 34, 0, 7); c.fill(); }), .38), C.x + .412, 1.32, C.z, -Math.PI / 2));
    const gm = std({ color: 0x9fd0ff, transparent: true, opacity: .07, roughness: .05, envMapIntensity: 1.2, depthWrite: false }); const gp = (x, z, ry) => { const m = plane(.80, .88, gm, x, 1.32, z, ry); m.renderOrder = 3; root.add(m); core.noReflect.push(m); }; gp(C.x - .43, C.z, -Math.PI / 2); gp(C.x, C.z + .43, 0); gp(C.x, C.z - .43, Math.PI);
    // 爪子
    const st = M.steel; claw.rail = new THREE.Mesh(new THREE.BoxGeometry(.03, .022, .80), M.dark); claw.tro = new THREE.Mesh(new THREE.BoxGeometry(.09, .045, .09), M.pink); claw.cab = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, 1, 6).translate(0, -.5, 0), M.dark); root.add(claw.rail, claw.tro, claw.cab, claw);
    claw.add(new THREE.Mesh(new THREE.SphereGeometry(.030, 18, 12, 0, 6.3, 0, 1.6), M.pink), new THREE.Mesh(new THREE.CylinderGeometry(.031, .026, .018, 18).translate(0, -.008, 0), st)); claw.f = [0, 1, 2].map(i => { const h = new THREE.Group(), k = new THREE.Group(); h.rotation.y = i * 2.0944 + .5; k.position.set(.016, -.012, 0); const a = new THREE.Mesh(new THREE.CylinderGeometry(.0050, .0050, .068, 7), st); a.position.set(.024, -.023, 0); a.rotation.z = .80; const b = new THREE.Mesh(new THREE.CylinderGeometry(.0050, .0028, .072, 7), st); b.position.set(.036, -.079, 0); b.rotation.z = -.36; const e = new THREE.Mesh(new THREE.SphereGeometry(.0062, 8, 6), st); e.position.set(.048, -.046, 0); k.add(a, b, e); h.add(k); claw.add(h); return k; }); claw.traverse(o => { o.castShadow = true; });
    Object.assign(claw, { px: 6.12, pz: 3.0, vx: 0, vz: 0, ox: 0, oz: 0, wx: 0, wz: 0, y: 1.58, open: .55, want: .55 });
    clawB = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(6.12, 1.58, 3.0)); W.createCollider(R.ColliderDesc.ball(.026).setCollisionGroups(grp(G.DOOR, G.ITEM)), clawB);
    const kinds = ['plWhale', 'plSheep', 'plUrchin', 'plBot', 'plUni'], r = rng(77); X.addPrize = (i) => { const it = P.addItem(kinds[i % 5], 6.32 + r() * .44, 1.00 + Math.floor((i % 40) / 6) * .115, 2.80 + r() * .44, r() * 6, { rx: (r() - .5) * 1.4 }); it.caged = it.paid = true; prizes.push(it); }; for (let i = 0; i < 36; i++) X.addPrize(i); X.claw = claw; X.prizes = prizes;
  }
  const NOTE = { plWhale: 1 }; void NOTE;
  SPOTS.push({ p: () => V(5.98, 1.15, C.z), r: 1.45, f: .72, pri: .3, label: () => S.held ? null : X.dark ? null : '抓娃娃 ¥5', act: () => clawStart() });
  function clawStart() {
    if (S.money < 5) { A.deny(); return toast('余额不够'); } g.tp(5.52, 2.60, Math.PI / 2); g.fresh(); const cp = V(5.24, 1.56, 3.30), cl = V(6.46, innerWidth > innerHeight ? 1.12 : 1.02, 3.14); let st = 'end', t = 0, hold = null, slip = 0, res = '', tries = 0, first = true; const T = '抓娃娃';
    const pay = () => { if (S.money < 5) { A.deny(); toast('余额不够'); return; } S.money -= 5; hud(); A.pay(); st = 'aim'; t = 0; res = ''; claw.want = .55; X.mini.busy = true; };
    X.begin({
      id: 'claw', cam: () => [cp, cl], exit: () => { A.motor(0); if (hold) { hold.body.setGravityScale(1, true); hold = null; } claw.want = .55; }, update(dt, ix, iy) {
        t += dt; let mx = 0, mz = 0, ty = 1.58;
        if (st === 'aim') { mx = iy; mz = ix; ui(T, `还有 ${Math.max(0, Math.ceil(18 - t))} 秒。爪子会晃，等它稳了再放`, [['KeyE', '下爪']]); if (t > 18) drop(); }
        else if (st === 'down') { ty = claw.ty; if (Math.abs(claw.y - ty) < .004) { st = 'close'; t = 0; claw.want = .02; A.hit('metal', .25); pick(); } }
        else if (st === 'close') { ty = claw.ty; if (t > .55) { st = 'up'; t = 0; } }
        else if (st === 'up') { if (claw.y > 1.565) { st = 'carry'; t = 0; } }
        else if (st === 'carry') { const dx = 6.125 - claw.px, dz = 3.45 - claw.pz; mx = clamp(dx * 9, -1, 1); mz = clamp(dz * 9, -1, 1); if (Math.hypot(dx, dz) < .012 && Math.hypot(claw.wx, claw.wz) < .05 || t > 5) { st = 'open'; t = 0; claw.want = .55; if (hold) { hold.body.setGravityScale(1, true); hold = null; } A.hit('metal', .2); } }
        else if (st === 'open') { if (t > 1.5) { st = 'end'; X.mini.busy = false; tries++; res = tries > 2 && Math.random() < .5 ? '小森说，它昨晚刚给爪子拧过螺丝。' : ['差一点点。', '它又掉回去了。', '它对你眨了一下眼。大概。'][tries % 3]; A.lose(); hero.emote('side', 1.4); } }
        else if (st === 'end') ui(T, first ? '一次五块，爪子由你操纵。' + (g.touch ? '左边摇杆移动' : 'W A S D 移动') : res, [['KeyE', first ? '投币' : '再来 ¥5'], ['KeyQ', '不抓了']]);
        if (st !== 'aim' && st !== 'end' && st !== 'won') ui(T, { down: '……', close: '抓住了吗', up: hold ? '别晃，别晃' : '……', carry: hold ? '就差一步' : '空的', open: '……' }[st] || '', []);
        // 小车和钟摆
        const sp = .30, lvx = claw.vx, lvz = claw.vz; claw.vx = damp(claw.vx, mx * sp, 7, dt); claw.vz = damp(claw.vz, mz * sp, 7, dt); claw.px = clamp(claw.px + claw.vx * dt, 6.10, 6.76); claw.pz = clamp(claw.pz + claw.vz * dt, 2.81, 3.49); const L = Math.max(.14, 1.74 - claw.y), k = 9.81 / L * .30; claw.wx += (-k * claw.ox - 1.9 * claw.wx) * dt - (claw.vx - lvx) * .55; claw.wz += (-k * claw.oz - 1.9 * claw.wz) * dt - (claw.vz - lvz) * .55; claw.ox = clamp(claw.ox + claw.wx * dt, -.08, .08); claw.oz = clamp(claw.oz + claw.wz * dt, -.08, .08);
        claw.y += clamp(ty - claw.y, -.42 * dt, .36 * dt); A.motor(st === 'down' || st === 'up' ? 1 : Math.min(1, Math.hypot(claw.vx, claw.vz) / sp));
        if (hold) { const p = hold.body.translation(), q = V(claw.px + claw.ox - p.x, claw.y - .080 - p.y, claw.pz + claw.oz - p.z); const v = q.multiplyScalar(16); if (v.length() > 2) v.setLength(2); hold.body.setLinvel(v, true); if (slip && (slip -= dt) <= 0) { hold.body.setGravityScale(1, true); hold = null; slip = 0; A.whoosh(.3); hero.emote('wow', 1); } }
        for (const it of prizes) if (it.caged && !it.gone && it.body.translation().y < .79) return win(it);
      }, key(c) { if (c === 'KeyE') { if (st === 'end') { first = false; pay(); } else if (st === 'aim') drop(); } }
    });
    const drop = () => { st = 'down'; t = 0; let top = 0; const x = claw.px + claw.ox, z = claw.pz + claw.oz; for (const it of prizes) { if (!it.caged || it.gone) continue; const p = it.body.translation(); if (Math.hypot(p.x - x, p.z - z) < .066) top = Math.max(top, p.y); } claw.ty = clamp((top || .93) + .086, 1.0, 1.45); };
    const pick = () => { const x = claw.px + claw.ox, z = claw.pz + claw.oz, y = claw.y - .080; let b = null, bd = 1; for (const it of prizes) { if (!it.caged || it.gone) continue; const p = it.body.translation(), d = Math.hypot(p.x - x, p.z - z); if (d < .058 && Math.abs(p.y - y) < .05 && d < bd) { bd = d; b = it; } } if (!b) return; hold = b; b.body.setGravityScale(0, true); const q = 1 - bd / .058 + tries * .10 + Math.random() * .30; slip = q > .48 ? 0 : .7 + Math.random() * 1.6; };
    const win = (it) => { st = 'won'; it.caged = false; prizes.splice(prizes.indexOf(it), 1); X.plush++; A.motor(0); A.win(); hero.emote('laugh', 2.6); ui(T, `是「${it.type.name}」！`, []); it.body.setTranslation({ x: 5.84, y: .30, z: 3.42 }, true); it.body.setLinvel({ x: -.5, y: .6, z: 0 }, true); X.goal('claw'); if (prizes.length < 22) for (let i = 0; i < 8; i++) X.addPrize(i); later(1500, () => { X.end(); cam.yaw = Math.PI * .75; if (!S.held && !it.gone) g.grab(it); say('她', it.type.note, 3600); hud(); }); };
  }
  function clawDraw(dt) { claw.open = damp(claw.open, claw.want, 9, dt); for (const k of claw.f) k.rotation.z = claw.open; const x = claw.px + claw.ox, z = claw.pz + claw.oz; claw.position.set(x, claw.y, z); claw.rail.position.set(claw.px, 1.735, C.z); claw.tro.position.set(claw.px, 1.715, claw.pz); claw.cab.position.set(claw.px, 1.70, claw.pz); upv.set(x - claw.px, claw.y + .02 - 1.70, z - claw.pz); const l = upv.length(); claw.cab.scale.y = l; claw.cab.quaternion.setFromUnitVectors(DOWN, upv.divideScalar(l)); claw.quaternion.copy(claw.cab.quaternion); clawB.setNextKinematicTranslation({ x, y: claw.y - .01, z }); }
  const DOWN = V(0, -1, 0);

  // ———————————————— 四、点唱机
  const J = { x: 4.07, z: -4.66, i: 0, t: 0 }; let discM, scrT, tubes;
  {
    const arch = (w, h, y0 = 0) => { const s = new THREE.Shape(); s.moveTo(-w, y0); s.lineTo(-w, h); s.absarc(0, h, w, Math.PI, 0, true); s.lineTo(w, y0); s.closePath(); return s; }; const body = new THREE.ExtrudeGeometry(arch(.36, 1.12), { depth: .40, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 3, curveSegments: 22 }); body.translate(J.x, .02, J.z - .20); B.add(M.wood, body); P.fixed(J.x, .74, J.z, .74, 1.48, .44);
    const face = new THREE.ShapeGeometry(arch(.235, 1.10, .74), 24); const fz = J.z + .218; const bg = new THREE.Mesh(face, glow(0x2a0a38, 1)); bg.position.set(J.x, .02, fz); root.add(bg);
    discM = new THREE.Mesh(new THREE.CircleGeometry(.175, 40), std({ roughness: .22, envMapIntensity: 1.4, map: tex(256, 256, (c, w) => { c.fillStyle = '#0a0a0d'; c.fillRect(0, 0, w, w); c.strokeStyle = '#24242c'; for (let r = 46; r < 126; r += 4) { c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); } c.fillStyle = '#ff3f8f'; c.beginPath(); c.arc(128, 128, 42, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `26px ${FT}`; c.textAlign = 'center'; c.fillText('洛森唱片', 128, 116, 76); c.fillStyle = '#0a0a0d'; c.beginPath(); c.arc(128, 128, 5, 0, 7); c.fill(); }) })); discM.position.set(J.x, 1.18, fz + .012); root.add(discM);
    scrT = tex(512, 190, () => { }); root.add(plane(.46, .17, glow(scrT, 1.35), J.x, .845, fz + .010)); root.add(plane(.50, .13, glow(tex(400, 104, (c, w, h) => { neonText(c, '点 唱 机', w / 2, h / 2, 74, '#ffb83a'); }), 1.5, { transparent: true, depthWrite: false }), J.x, 1.58, J.z + .05));
    tubes = [.335, .295, .255].map((r, i) => { const pts = []; for (let k = 0; k <= 10; k++) pts.push(V(-r, .10 + k * .102, 0)); for (let k = 1; k < 24; k++) { const a = Math.PI - k / 24 * Math.PI; pts.push(V(Math.cos(a) * r, 1.12 + Math.sin(a) * r, 0)); } for (let k = 10; k >= 0; k--) pts.push(V(r, .10 + k * .102, 0)); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .0125, 8), new THREE.MeshBasicMaterial()); m.position.set(J.x, .02, J.z + .222); root.add(m); return m; });
    for (let i = 0; i < 9; i++) B.box(M.steel, J.x - .18 + i * .045, .42, J.z + .216, .010, .40, .012); for (let i = 0; i < 4; i++) B.box(glow([0x4fe6ff, 0xffb83a, 0xff4f9e, 0x9a6bff][i], 2.2), J.x - .12 + i * .08, .70, J.z + .222, .05, .025, .016);
  }
  const songs = () => TRACKS.filter(t => t.id !== 'dawn'); const curSong = () => TRACKS.find(t => t.id === (A.music?.id0 || A.music?.id || 'rain')) || TRACKS[0];
  SPOTS.push({ p: () => V(J.x, 1.12, -4.35), r: 1.9, f: .78, pri: .25, label: () => { if (X.dark || S.held && !S.held.paid) return null; const s = songs(); return `点一首《${s[(s.indexOf(curSong()) + 1) % s.length].name}》`; }, act: () => { if (!A.music) return; const s = songs(), n = s[(s.indexOf(curSong()) + 1) % s.length]; A.reel(); A.music.play(n.id); J.t = 0; hero.emote('happy', 1.4); toast(`正在播放《${n.name}》 · ${n.sub}`); X.goal('juke'); } });
  function jukeUpdate(time, dt) {
    const k = store.power; discM.rotation.z -= dt * 3.4 * k; tubes.forEach((m, i) => m.material.color.setHSL((time * .05 + i * .16) % 1, 1, .55).multiplyScalar(2.6 * k * (.85 + .15 * Math.sin(time * 3 + i)) + .01)); if ((J.t -= dt) > 0) return; J.t = .16; const c = scrT.userData.ctx, s = curSong(); c.fillStyle = '#14060a'; c.fillRect(0, 0, 512, 190); c.fillStyle = '#ffb83a'; c.font = `52px ${FT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(s.name, 24, 52, 464); c.fillStyle = '#ff8fb8'; c.font = `700 24px ${FB}`; c.fillText(s.sub, 24, 98); c.fillStyle = '#4fe6ff'; for (let i = 0; i < 24; i++) { const h = 6 + Math.abs(Math.sin(time * (2 + i % 5) + i * 1.7)) * 44; c.fillRect(24 + i * 19.5, 180 - h, 12, h); } scrT.needsUpdate = true;
  }

  // ———————————————— 五、停电
  const E = { x: 5.25, y: 1.42, z: -2.80, lv: [], n: 0 }; let ledR, emg;
  {
    B.box(M.dark, E.x, E.y, E.z + .02, .62, .62, .08); root.add(plane(.60, .60, std({ roughness: .6, map: tex(420, 420, (c, w, h) => { c.fillStyle = '#56636e'; c.fillRect(0, 0, w, h); noiseFill(c, w, h, 400, ['#6d7b87', '#3e4852'], 3, 22, .3); c.fillStyle = '#ffd23a'; c.fillRect(0, 0, w, 62); c.fillStyle = '#14181c'; c.font = `40px ${FT}`; c.textAlign = 'center'; c.fillText('配电箱 · 小心触电', w / 2, 44); c.fillStyle = '#e8eef2'; c.font = `34px ${FT}`; ['冷柜', '照明', '招牌'].forEach((s, i) => c.fillText(s, 84 + i * 126, 392)); c.fillStyle = '#14181c'; for (let i = 0; i < 3; i++) c.fillRect(54 + i * 126, 116, 60, 220); }) }), E.x, E.y, E.z - .022, Math.PI));
    for (let i = 0; i < 3; i++) { const p = new THREE.Group(); p.position.set(E.x + .18 - i * .18, E.y - .01, E.z - .03); const m = new THREE.Mesh(new THREE.BoxGeometry(.045, .12, .035).translate(0, .055, -.02), std({ color: 0xc02a1a, roughness: .35 })); m.castShadow = true; p.add(m); const l = new THREE.Mesh(new THREE.SphereGeometry(.011, 10, 8), new THREE.MeshBasicMaterial()); l.position.set(0, .195, 0); p.add(l); p.rotation.x = 0; p.led = l; root.add(p); E.lv.push(p); }
    emg = plane(.62, .20, new THREE.MeshBasicMaterial({ map: tex(300, 96, (c, w, h) => { c.fillStyle = '#06351c'; c.fillRect(0, 0, w, h); c.fillStyle = '#6dffa8'; c.font = `54px ${FT}`; c.textAlign = 'center'; c.fillText('安全出口', w / 2, 66); }) }), 3.1, 2.28, 4.86, Math.PI); emg.material.color.setScalar(1.3); root.add(emg);
  }
  const breakers = () => { E.lv.forEach((p, i) => { const on = !X.dark || i < E.n; p.rotation.x = damp(p.rotation.x, on ? 0 : -2.2, 10, 1 / 60); p.led.material.color.copy(hdr(on ? 0x3dff8a : 0xff2a1a, on ? 2.4 : (Math.sin(performance.now() * .008) > 0 ? 5 : .4))); }); };
  X.blackout = () => {
    if (X.dark || X.mini) return; X.dark = true; X.hadDark = true; E.n = 0; U.flash.value = 1.2; A.thunder(); const seq = [[60, .15], [150, .9], [240, .25], [330, .7], [520, 0]]; for (const [t, p] of seq) later(t, () => { store.power = p; }); later(480, () => { A.down(); A.music?.halt(); cam.shake = .02; hero.emote('wow', 2.2); });
    clerk.setFace('- _ -', '#ff8a3a'); later(2400, () => say('小森 R-7', '主、电、源、丢、失。我只剩百分之九的电了……', 4600)); later(7600, () => { say('小森 R-7', '能麻烦你去最里面，员工门旁边，把电闸推上去吗？', 5600); toast('去右后角的配电箱。拿着手电走，光会跟着你看的方向'); }); later(15000, () => { if (X.dark && !X.mini) say('老周', '不急。四十年前的晚上都是这么黑的。……你看，窗外多亮。', 5600); });
  };
  SPOTS.push({ p: () => V(E.x, E.y, E.z - .05), r: 2.0, f: .70, pri: .98, label: () => X.dark ? '合上电闸' : null, act: () => breakStart() });
  function breakStart() {
    if (S.held) g.drop(); g.tp(5.72, -3.36, .5); g.fresh(); const cp = V(5.10, 1.54, -3.98), cl = V(5.25, 1.36, -2.8); let v = 0, ph = 0, a = .42, b = .60, wait = 0; const zone = () => { const w = [.20, .15, .115][E.n] ?? .12; a = .12 + Math.random() * (.76 - w); b = a + w; }; zone();
    X.begin({ id: 'power', torch: [V(5.62, 1.72, -3.75), V(5.22, 1.38, -2.8)], cam: () => [cp, cl], exit: () => { cam.yaw = Math.PI; }, update(dt) { if (wait > 0) { wait -= dt; if (wait <= 0 && E.n >= 3) return X.end(); } else { ph += dt * (1.25 + E.n * .55); v = .5 - .5 * Math.cos(ph * Math.PI); } ui('配电箱', E.n >= 3 ? '电回来了' : ['先合冷柜。指针走到绿色里再推', '再合照明', '最后是招牌。稳住'][E.n], E.n >= 3 ? [] : [['KeyE', '推上去'], ['KeyQ', '先等等']], { a, b, v }); },
      key(c) { if (c !== 'KeyE' || wait > 0 || E.n >= 3) return; hero.play('reach', .5, { target: V(E.x + .18 - E.n * .18, E.y + .02, E.z - .08), reach: true }); if (v > a - .008 && v < b + .008) { E.n++; A.up(); const to = [.30, .66, 1][E.n - 1], fr = store.power; [40, 110, 200, 320].forEach((ms, i) => later(ms, () => { store.power = i % 2 ? fr + (to - fr) * .3 : to; })); later(430, () => { store.power = to; }); wait = E.n >= 3 ? 1.6 : .8; if (E.n >= 3) later(700, restore); else zone(); } else { A.zap(); U.flash.value = .5; cam.shake = .03; hero.emote('wow', .8); wait = .7; zone(); } } });
  }
  function restore() { X.dark = false; store.power = 1; A.music?.resume(); clerk.setFace('^ o ^', '#7affb0'); clerk.wave = 1.8; S.money += 30; hud(); later(1300, () => say('小森 R-7', '开机完成！我刚才做了个梦，梦里有人举着手电来找我。……这是工钱，¥30。', 5600)); later(4200, () => clerk.setFace('^ _ ^')); X.goal('power'); }

  // ———————————————— 六、共情测试
  X.exam = () => {
    if (X.mini || X.insp || X.dark || !hero.sitting) return; const n = X.inspN ||= createNPC(scene, 'insp'); n.root.visible = true; n.pos.set(3.1, 0, 7.4); n.yaw = Math.PI; n.speed = 0; n.lookW = 0; X.insp = n; X.hadExam = true; const hx = hero.pos.x; n.path = [[3.1, 6.0], [3.1, 4.35], [.66, 4.15], [.28, 3.2], [hx + .74, 3.30]].map(p => V(p[0], 0, p[1])); n.st = 'in'; n.hx = hx; later(2600, () => A.chime());
  };
  const eyeUI = $('exam');
  function inspUpdate(dt) {
    const n = X.insp; if (!n) return; X.doorWant = Math.hypot(n.pos.x - 3.1, n.pos.z - 5) < 1.7;
    if (n.path.length) { const p = n.path[0], dx = p.x - n.pos.x, dz = p.z - n.pos.z, d = Math.hypot(dx, dz); n.speed = damp(n.speed, 1.25, 5, dt); n.yaw = dampAngle(n.yaw, Math.atan2(dx, dz), 7, dt); const s = Math.min(d, n.speed * dt); n.pos.x += dx / (d || 1) * s; n.pos.z += dz / (d || 1) * s; n.sw = (n.sw || 0) + s; if (n.sw > .58) { n.sw = 0; if (Math.hypot(n.pos.x - hero.pos.x, n.pos.z - hero.pos.z) < 9) A.step(n.pos.z > 5); } if (d < .06) n.path.shift(); return; }
    n.speed = damp(n.speed, 0, 9, dt);
    if (n.st === 'in') { n.yaw = dampAngle(n.yaw, Math.atan2(hero.pos.x - n.pos.x, hero.pos.z - n.pos.z), 6, dt); n.look.set(0, 0, 1); if (!hero.sitting || X.mini) { n.idle2 = (n.idle2 || 0) + dt; if (n.idle2 > 6) leave('……算了。改天再来。'); return; } n.st = 'test'; examStart(n); }
    else if (n.st === 'out') { n.root.visible = false; X.insp = null; X.doorWant = false; }
  }
  const leave = (s) => { const n = X.insp; if (!n) return; if (s) say('巡查员', s, 4200); n.st = 'out'; n.path = [[.28, 3.2], [.66, 4.15], [3.1, 4.35], [3.1, 6.4], [4.6, 7.2]].map(p => V(p[0], 0, p[1])); };
  function examStart(n) {
    const hx = hero.pos.x; let i = -1, t = 0, st = 'pre', score = 46, line = '', pupil = .4, wide = .4; g.fresh(); if (S.held && !hero.act) hero.idle = 0; const cp = V(), cl = V(); document.exitPointerLock?.();
    say('巡查员', '例行检查。记忆警察，滨城分局。别紧张，看着玻璃就好。', 4600);
    const draw = () => { const q = EXAM[i]; eyeUI.querySelector('p').textContent = q.q; eyeUI.querySelector('small').textContent = `共情测试　第 ${i + 1} 题，共 ${EXAM.length} 题`; const o = eyeUI.querySelector('.op'); o.innerHTML = ''; q.o.forEach((x, k) => { const b = document.createElement('button'); b.innerHTML = '<kbd></kbd>'; b.firstChild.textContent = k + 1; b.append(x[0]); b.onclick = () => X.mini?.key('Digit' + (k + 1)); o.append(b); }); eyeUI.classList.add('on'); [...q.q].forEach((_, k) => k % 3 === 0 && later(k * 26, A.type)); };
    const next = () => { i++; if (i >= EXAM.length) return done(); st = 'ask'; t = 0; wide = .35 + Math.random() * .2; draw(); }; const ans = (k) => { const q = EXAM[i]; let w = k < 0 ? -8 : q.o[k][1]; line = k < 0 ? '沉默。……沉默也是一种答案。' : q.o[k][2]; if (k >= 0 && t < .9) { w -= 6; line = '答得太快了。人会犹豫。'; } score += w; st = 'say'; t = 0; wide = w > 9 ? .9 : w < 0 ? .12 : .55; eyeUI.classList.remove('on'); A.ui(); say('巡查员', line, 2600); };
    const done = () => { st = 'done'; t = 0; const p = X.human = clamp(Math.round(score), 4, 98.6); S.human = p; eyeUI.classList.remove('on'); hero.emote(p > 60 ? 'smile' : 'wow', 2); A.scan(); const L = p >= 75 ? [`人类概率 ${p}%。`, '恭喜。……其实我也说不好，这算不算一件好事。'] : p >= 45 ? [`人类概率 ${p}%。仪器说它拿不准。`, '干了三十年，头一回见它拿不准。你比报告有意思。'] : [`人类概率 ${p}%。`, '……雨太大，仪器受潮了。我什么也没看见，你也没见过我。']; later(700, () => say('巡查员', L[0], 3000)); later(4000, () => say('巡查员', L[1], 4600)); later(8800, () => { S.money += 20; hud(); say('巡查员', '这杯我请。喝完早点回家——不管家在哪儿。', 4400); X.end(); leave(); X.goal('exam'); S.sitView = 1; g.lock(); }); };
    X.begin({
      id: 'exam', stay: true, cine: true, cam: (time) => { cp.set(hx + .52 + Math.sin(time * .13) * .16, 1.47, 6.55); cl.set(hx + .34, 1.27, 3.9); return [cp, cl]; }, update(dt, ix, iy, time) {
        t += dt; if (st === 'pre' && t > 4.8) next(); else if (st === 'ask') { eyeUI.querySelector('.tm').style.transform = `scaleX(${clamp(1 - t / 14)})`; if (t > 14) ans(-1); else if (Math.floor(t * 1.2) !== Math.floor((t - dt) * 1.2) && t > 7) A.heart(); } else if (st === 'say' && t > 2.9) next();
        pupil = damp(pupil, wide + Math.sin(time * 2.3) * .04, 3, dt); eyeUI.querySelector('.pu').setAttribute('r', (9 + pupil * 15).toFixed(1)); n.yaw = dampAngle(n.yaw, Math.atan2(hero.pos.x - n.pos.x, hero.pos.z - n.pos.z), 6, dt);
      }, key(c) { if (st !== 'ask') return; const k = ['Digit1', 'Digit2', 'Digit3'].indexOf(c.replace('Numpad', 'Digit')); if (k >= 0) ans(k); }
    });
  }

  B.flush(root, { cast: true });
  X.noPower = () => { if (!X.dark) return false; say('小森 R-7', ['收银机没电了……先帮帮我。', '我现在只能动嘴。电闸在最里面。'][X.np = ((X.np || 0) + 1) % 2], 3400); return true; };

  // ———————————————— 每帧
  let evT = 0; const fog = core.atmos.lights; const fgC = fog[28], fgJ = fog[29]; if (fgC) { fgC.p.set(C.x - .2, 1.35, C.z); fgC.c.set('#ff5ab0'); fgJ.p.set(J.x, 1.1, J.z + .4); }
  X.update = (time, dt, ix, iy) => {
    X.t += S.mode === 'play' && dt > .001 ? dt : 0; power(); X.mini?.update?.(dt, ix, iy, time); diceUpdate(dt); clawDraw(dt); cupsUpdate(); jukeUpdate(time, dt); breakers(); inspUpdate(dt);
    if (stream.visible) { stream.t += dt; const c = X.cn, y = c && !c.gone ? c.body.translation().y : 1; stream.scale.y = Math.min(stream.t * 2.2, stream.position.y - y + .03); stream.scale.x = stream.scale.z = 1 + Math.sin(time * 40) * .12; }
    if (fgC) { fgC.k = .012 * store.power; fgJ.k = .013 * store.power; fgJ.c.setHSL((time * .05) % 1, .9, .55); } emg.material.color.setScalar(X.dark ? 1.6 : 1.1);
    if (S.mode !== 'play' || (evT -= dt) > 0) return; evT = 1; const inn = store.isInside(hero.pos), T = g.city.tram;
    if (hero.sitting && T.wait <= 0 && Math.abs(T.x - hero.pos.x) < 5) X.goal('tram');
    if (!X.hadDark && !X.mini && !S.busy && inn && !X.insp && !S.cleared && (X.t > 420 || (X.t > 170 && S.tasted.size - (X.t0 ??= S.tasted.size) >= 3))) X.blackout();
    else if (!X.hadExam && !X.mini && !S.busy && S.id && hero.sitting && !X.dark && !S.cleared && X.hadDark && (X.sitS = (X.sitS || 0) + 1) > 24) X.exam(); else if (!hero.sitting) X.sitS = 0;
  };
  X.menu = (esc) => { $('goals').innerHTML = GOALS.map(([id, a, b]) => `<li class="${X.goals.has(id) ? 'k' : ''}"><b>${esc(a)}</b><small>${X.goals.has(id) ? '完成' : esc(b)}</small></li>`).join(''); $('gcount').textContent = X.goals.size + ' / ' + GOALS.length; $('mixes').innerHTML = MIXES.map(m => { const k = X.mixes.has(m.id); return `<li class="${k ? 'k' : ''}"><b>${k ? esc(m.name) : '？？？'}</b><small>${k ? m.k.map(i => esc(BY[i].name)).join(' + ') : esc(BY[m.k[0]].name) + ' + ？'}</small></li>`; }).join(''); $('xcount').textContent = X.mixes.size + ' / ' + MIXES.length; const h = $('human'); h.textContent = X.human ? `最近一次共情测试：人类概率 ${X.human}%` : ''; };
  return X;
}
