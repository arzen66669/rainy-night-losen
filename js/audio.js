// 全部声音由 WebAudio 现场合成：雨、霓虹嗡鸣、合成器配乐、开罐、碎玻璃、电车铃
import { createMusic } from './music.js';
export function createAudio() {
  let C, master, sfx, music, verb, room, rainF, rainG, rainHi, roofG, humG, cityG, noise, on = false, muted = false;
  const A = { inside: 0, drunk: 0 };
  const now = () => C.currentTime;

  function impulse(sec, decay, lp) {
    const n = C.sampleRate * sec | 0, b = C.createBuffer(2, n, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; const x = (Math.random() * 2 - 1) * Math.pow(1 - t, decay); y += (x - y) * (lp * (1 - t * .7)); d[i] = y; } }
    return b;
  }
  const gain = (v, to) => { const g = C.createGain(); g.gain.value = v; to && g.connect(to); return g; };
  const filt = (type, f, q, to) => { const n = C.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || .7; to && n.connect(to); return n; };

  A.start = () => {
    if (on) { C.resume(); return; }
    try { C = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    on = true; C.resume();
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(C.destination);
    master = gain(muted ? 0 : .9, comp); sfx = gain(.9, master); music = gain(.62, master); A.music = createMusic(C, music); A.music.start(.6);
    verb = C.createConvolver(); verb.buffer = impulse(5.2, 2.4, .5); verb.connect(gain(.9, master));
    room = C.createConvolver(); room.buffer = impulse(.7, 3, .6); room.connect(gain(.32, master));
    noise = C.createBuffer(1, C.sampleRate * 4, C.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    // 雨：主体 + 高频细节 + 屋顶闷响
    const loop = (rate = 1) => { const s = C.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 3); return s; };
    rainG = gain(.0, master); rainF = filt('lowpass', 5200, .3, rainG); const bp = filt('highpass', 380, .3, rainF); { const a = loop(.93), b = loop(1.02), pa = C.createStereoPanner(), pb = C.createStereoPanner(); pa.pan.value = -.8; pb.pan.value = .8; a.connect(pa); b.connect(pb); pa.connect(bp); pb.connect(bp); }
    rainHi = gain(0, master); const h2 = filt('bandpass', 7600, .5, rainHi); loop(1.31).connect(h2);
    const drip = C.createBuffer(1, C.sampleRate * 5, C.sampleRate); { const d = drip.getChannelData(0); for (let k = 0; k < 1500; k++) { const o = Math.random() * d.length | 0, f = 900 + Math.random() * 3200, a = Math.pow(Math.random(), 3) * .5; for (let i = 0; i < 420 && o + i < d.length; i++) d[o + i] += Math.sin(i / C.sampleRate * 6.283 * f) * a * Math.exp(-i / 70); } }
    roofG = gain(0, master); const ds = C.createBufferSource(); ds.buffer = drip; ds.loop = true; ds.connect(filt('lowpass', 2600, .4, roofG)); ds.start();
    // 冷柜电流声 / 城市低频
    humG = gain(0, master); for (const [f, g] of [[50, .5], [100, .32], [200, .10], [301, .03]]) { const o = C.createOscillator(); o.frequency.value = f; o.type = f > 150 ? 'triangle' : 'sine'; o.connect(gain(g, humG)); o.start(); }
    cityG = gain(0, master); loop(.22).connect(filt('lowpass', 150, .8, cityG)); { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 36.7; o.connect(filt('lowpass', 120, 1, gain(.25, cityG))); o.start(); }
    // 贴近耳边的雨点、远处的雾号和飞过的警用飞行车
    setInterval(near, 90); nextHorn = now() + 24; nextCar = now() + 11;
  };
  let nextHorn = 0, nextCar = 0, rainNow = 1;
  function near() {
    if (C.state !== 'running') return; const t = now(), ins = A.inside > .5; const n = rainNow * (ins ? (A.sit ? 1.5 : .5) : 2.6); let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    while (k-- > 0) { const q = t + Math.random() * .09, fr = ins ? 700 + Math.random() * 1500 : 1400 + Math.random() * 4200, v = Math.pow(Math.random(), 2.2) * (ins ? .030 : .040); const o = C.createOscillator(), g = gain(0), p = C.createStereoPanner(); p.pan.value = Math.random() * 1.8 - .9; o.frequency.setValueAtTime(fr * 1.5, q); o.frequency.exponentialRampToValueAtTime(fr, q + .012); g.gain.setValueAtTime(0, q); g.gain.linearRampToValueAtTime(v, q + .001); g.gain.exponentialRampToValueAtTime(.0001, q + .03 + Math.random() * .05); o.connect(g); g.connect(p); p.connect(master); if (Math.random() < .3) p.connect(room); o.start(q); o.stop(q + .1); o.onended = () => { o.disconnect(); g.disconnect(); p.disconnect(); }; }
    if (t > nextHorn) { nextHorn = t + 55 + Math.random() * 50; const L = 3.6, lv = ins ? .035 : .070; for (const [fr, a] of [[87.3, 1], [110, .7], [174.6, .3]]) { const o = C.createOscillator(), g = gain(0), l = filt('lowpass', ins ? 180 : 420, .8, g); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr * .97, t); o.frequency.linearRampToValueAtTime(fr, t + .5); o.connect(l); g.connect(verb); g.connect(gain(.3, master)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv * a, t + .7); g.gain.setValueAtTime(lv * a, t + L); g.gain.linearRampToValueAtTime(0, t + L + .8); o.start(t); o.stop(t + L + 1); } }
    if (t > nextCar) { nextCar = t + 20 + Math.random() * 26; A.flyby(); }
  }
  // 飞行车掠过：多普勒 + 立体声横移
  A.flyby = () => { if (!on) return; const t = now(), L = 6.5, s = Math.random() < .5 ? -1 : 1, lv = A.inside > .5 ? .045 : .10; const p = C.createStereoPanner(), g = gain(0, p), l = filt('lowpass', A.inside > .5 ? 420 : 1500, .6, g); p.connect(master); p.connect(gain(.5, verb)); p.pan.setValueAtTime(-.9 * s, t); p.pan.linearRampToValueAtTime(.9 * s, t + L); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + L * .48); g.gain.linearRampToValueAtTime(0, t + L); for (const fr of [92, 139, 231]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr * 1.09, t); o.frequency.setValueAtTime(fr * 1.09, t + L * .36); o.frequency.exponentialRampToValueAtTime(fr * .91, t + L * .62); o.connect(l); o.start(t); o.stop(t + L); } const n = C.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(filt('bandpass', 700, .7, gain(.8, l))); n.start(t); n.stop(t + L); };
  A.mute = () => { muted = !muted; if (on) master.gain.setTargetAtTime(muted ? 0 : .9, now(), .05); return muted; };
  A.update = (inside, drunk, rain, sit = 0, power = 1) => {
    if (!on) return; const t = now(), k = .25; A.inside = inside; A.drunk = drunk; A.sit = sit; rainNow = rain; A.music.update(inside, drunk, sit);
    rainG.gain.setTargetAtTime((.20 - inside * .105) * rain, t, k); rainF.frequency.setTargetAtTime((inside > .5 ? 850 : 5200) * (1 - drunk * .55), t, k); rainHi.gain.setTargetAtTime((1 - inside) * .035 * rain, t, k); roofG.gain.setTargetAtTime((.05 + inside * .13) * rain, t, k);
    humG.gain.setTargetAtTime(inside * .020 * power, t, k); cityG.gain.setTargetAtTime(.30 - inside * .16, t, k);
  };

  const m2f = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function bell(f, t, v) { const o = C.createOscillator(), g = gain(0, verb); o.frequency.value = f; o.connect(g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0002, t + 2.4); o.start(t); o.stop(t + 2.5); }

  // ———————————————— 音效积木
  const wrap = (f) => (...a) => { if (on && C.state === 'running') f(...a); };
  function tone(f0, f1, dur, v, type = 'sine', t = now(), to = sfx, att = .003) { const o = C.createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0003, t + dur); o.connect(g); o.start(t); o.stop(t + dur + .02); return g; }
  function burst(dur, v, type, f, q = 1, t = now(), f1 = f, to = sfx, att = .002) { const s = C.createBufferSource(); s.buffer = noise; const g = gain(0, to), b = filt(type, f, q, g); b.frequency.setValueAtTime(f, t); if (f1 !== f) b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0003, t + dur); s.connect(b); s.start(t, Math.random() * 3); s.stop(t + dur + .02); return g; }
  let last = {}; const thr = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return true; last[k] = n; return false; };

  A.hit = wrap((kind, v) => {
    if (thr(kind, 34)) return; v = Math.min(1, v); const t = now();
    if (kind === 'can') { for (const [f, a] of [[1450, .20], [2620, .13], [4100, .08]]) tone(f * (.94 + Math.random() * .12), f * .9, .09 + v * .09, a * v, 'triangle', t); burst(.03, .22 * v, 'bandpass', 3200, .8, t); }
    else if (kind === 'glass') { const f = 2300 + Math.random() * 500; for (const [k, a] of [[1, .16], [2.32, .08], [3.9, .04]]) tone(f * k, f * k, .22 + v * .16, a * v, 'sine', t, room); tone(f, f, .16, .13 * v, 'sine', t); burst(.012, .2 * v, 'highpass', 5000, .7, t); }
    else if (kind === 'pet') { tone(340, 170, .09, .26 * v, 'triangle', t); burst(.05, .24 * v, 'bandpass', 900, .7, t); }
    else if (kind === 'metal') { for (const f of [310, 742, 1190, 2050]) tone(f, f * .985, .5, .10 * v, 'triangle', t); burst(.05, .3 * v, 'bandpass', 1500, .6, t); }
    else { tone(150, 62, .11, .34 * v, 'sine', t); burst(.06, .22 * v, 'lowpass', 900, .5, t); }
  });
  A.smash = wrap(() => { const t = now(); burst(.05, .7, 'highpass', 2400, .6, t); burst(.45, .30, 'highpass', 5200, .5, t + .01); tone(180, 70, .12, .4, 'sine', t); for (let i = 0; i < 16; i++) { const f = 2400 + Math.random() * 5200; tone(f, f * .98, .08 + Math.random() * .3, .10 * Math.random(), 'sine', t + Math.random() * .32, i % 2 ? room : sfx); } });
  A.openCan = wrap(() => { const t = now(); tone(2100, 1300, .03, .3, 'square', t); burst(.03, .5, 'bandpass', 3800, 1.4, t); burst(.55, .30, 'highpass', 3600, .5, t + .035, 7600); tone(900, 420, .05, .18, 'triangle', t + .16); });
  A.openBottle = wrap((cork) => { const t = now(); if (cork) { tone(210, 760, .055, .6, 'sine', t); burst(.03, .25, 'lowpass', 1200, 1, t); for (let i = 0; i < 6; i++) tone(260 + i * 30, 190 + i * 30, .07, .12, 'sine', t + .25 + i * .085); } else { tone(3100, 2500, .10, .16, 'triangle', t); burst(.24, .24, 'highpass', 3000, .5, t + .01, 6500); tone(4200, 4100, .25, .06, 'sine', t + .12, room); } });
  A.gulp = wrap(() => { const t = now(); for (let i = 0; i < 3; i++) { tone(190, 92, .10, .30, 'sine', t + i * .27); burst(.05, .09, 'bandpass', 480, 2, t + i * .27 + .03); } });
  A.sigh = wrap(() => { burst(.7, .045, 'bandpass', 1250, .8, now() + .05, 620, sfx, .16); });
  A.chew = wrap(() => { const t = now(); for (let i = 0; i < 4; i++) burst(.07, .15, 'bandpass', 1700 + Math.random() * 900, 1, t + i * .2); });
  A.clink = wrap(() => { const t = now(); for (const [f, a] of [[2637, .18], [3951, .12], [5274, .08], [7040, .04]]) { tone(f, f, .9, a, 'sine', t, room); tone(f, f, .5, a * .6, 'sine', t); } });
  A.chime = wrap(() => { const t = now(); [[76, 0], [83, .19], [81, .38], [76, .57], [78, .78], [71, 1.0]].forEach(([m, d]) => { const f = m2f(m); tone(f, f, .7, .085, 'triangle', t + d, sfx, .006); tone(f * 2, f * 2, .5, .03, 'sine', t + d, room); }); });
  A.slide = wrap(() => { burst(.55, .10, 'bandpass', 620, .8, now(), 1300, sfx, .16); });
  A.fridge = wrap((o) => { const t = now(); if (o) { burst(.10, .24, 'lowpass', 500, 1, t); burst(.5, .06, 'highpass', 2600, .4, t + .05); } else { tone(110, 55, .13, .42, 'sine', t + .16); burst(.05, .24, 'lowpass', 800, 1, t + .16); } });
  A.step = wrap((wet, run) => { const t = now(), v = run ? 1.25 : .8; if (wet) { burst(.10, .10 * v, 'bandpass', 1500 + Math.random() * 700, .7, t, 3400); burst(.05, .12 * v, 'lowpass', 420, 1, t); } else { tone(150 + Math.random() * 25, 70, .05, .15 * v, 'sine', t); burst(.028, .07 * v, 'bandpass', 2300, .9, t); } });
  A.beep = wrap(() => { tone(1960, 1960, .075, .12, 'square'); });
  A.pay = wrap(() => { const t = now(); tone(1568, 1568, .1, .12, 'triangle', t); tone(2093, 2093, .28, .13, 'triangle', t + .1); tone(4186, 4186, .3, .03, 'sine', t + .1, room); });
  A.deny = wrap(() => { const t = now(); tone(220, 200, .14, .14, 'square', t); tone(165, 150, .22, .14, 'square', t + .16); });
  A.scan = wrap(() => { const t = now(); tone(320, 2400, 1.1, .05, 'sawtooth', t, room); for (let i = 0; i < 9; i++) tone(1200 + i * 130, 1200 + i * 130, .04, .05, 'square', t + i * .12); });
  A.whoosh = wrap((v = 1) => { burst(.22, .22 * v, 'bandpass', 500, .8, now(), 1900, sfx, .06); });
  A.pick = wrap(() => { burst(.04, .11, 'bandpass', 1500, .8); tone(520, 700, .05, .05, 'sine'); });
  A.ui = wrap(() => { tone(1250, 1250, .035, .05, 'triangle'); });
  A.card = wrap(() => { const t = now(); [62, 69, 74, 77].forEach((m, i) => bell(m2f(m + 12), t + i * .11, .045)); });
  A.hic = wrap(() => { const t = now(); tone(420, 900, .06, .16, 'triangle', t); burst(.03, .10, 'bandpass', 1300, 1, t); });
  A.kick = wrap(() => { tone(130, 48, .13, .4, 'sine'); burst(.07, .14, 'lowpass', 700, .7); });
  A.bell = wrap(() => { const t = now(); for (let i = 0; i < 4; i++) for (const [f, a] of [[1180, .11], [2230, .06], [3480, .035]]) { tone(f, f * .995, .42, a, 'triangle', t + i * .24, room); tone(f, f * .995, .24, a * .5, 'triangle', t + i * .24); } });
  A.thunder = wrap(() => { const t = now() + .7 + Math.random(); burst(4.8, .50 - A.inside * .2, 'lowpass', 240, .7, t, 60, sfx, .22); burst(1.2, .24, 'lowpass', 520, .6, t + .1, 110, sfx, .05); });
  A.ice = wrap(() => { const t = now(); for (let i = 0; i < 4; i++) { const f0 = 2900 + Math.random() * 2400; tone(f0, f0 * .99, .06 + Math.random() * .08, .07, 'sine', t + i * .05 + Math.random() * .03); tone(f0 * 1.52, f0 * 1.5, .05, .03, 'triangle', t + i * .05); } });
  A.pour = wrap(() => { const t = now(); burst(1.15, .09, 'bandpass', 900, 1.6, t, 2300, sfx, .12); for (let i = 0; i < 16; i++) { const f0 = 420 + i * 38 + Math.random() * 160; tone(f0, f0 * 1.5, .035, .035, 'sine', t + .06 + i * .065); } });
  A.dice = wrap((v = 1) => { if (thr('dice', 30)) return; const t = now(), f0 = 1500 + Math.random() * 900; tone(f0, f0 * .8, .035, .16 * v, 'triangle', t); burst(.02, .20 * v, 'bandpass', 2600, 1.2, t); });
  let mot = null; A.motor = (v) => { if (!on) return; if (!mot) { const g = gain(0, sfx), o = C.createOscillator(), l = filt('lowpass', 900, 2, g); o.type = 'square'; o.connect(l); o.start(); mot = { g, o }; } mot.g.gain.setTargetAtTime(v ? .028 : 0, now(), .04); mot.o.frequency.setTargetAtTime(88 + v * 52, now(), .06); };
  A.win = wrap(() => { const t = now(); [72, 76, 79, 84, 88].forEach((m, i) => { tone(m2f(m), m2f(m), .22, .07, 'square', t + i * .085); tone(m2f(m + 12), m2f(m + 12), .4, .04, 'triangle', t + i * .085, room); }); });
  A.lose = wrap(() => { const t = now(); [67, 63, 60].forEach((m, i) => tone(m2f(m), m2f(m) * .97, .22, .07, 'triangle', t + i * .15)); });
  A.down = wrap(() => { const t = now(); burst(.08, .5, 'bandpass', 1800, .6, t); tone(120, 28, 2.6, .30, 'sawtooth', t, room); tone(980, 60, 1.6, .06, 'square', t); tone(62, 40, .5, .6, 'sine', t); });
  A.up = wrap(() => { const t = now(); burst(.05, .5, 'bandpass', 1500, .8, t); tone(50, 200, 1.0, .12, 'sawtooth', t, room); for (let i = 0; i < 5; i++) { const q = t + .15 + i * .13 + Math.random() * .08; burst(.03, .13, 'highpass', 4200, .6, q); tone(100, 100, .06, .10, 'square', q); } });
  A.zap = wrap(() => { const t = now(); for (let i = 0; i < 5; i++) burst(.03, .2 + Math.random() * .2, 'highpass', 2500, .5, t + i * .045); });
  A.heart = wrap(() => { const t = now(); tone(62, 40, .16, .5, 'sine', t); tone(54, 36, .18, .36, 'sine', t + .24); });
  A.reel = wrap(() => { const t = now(); burst(.03, .3, 'bandpass', 2200, 2, t); burst(.4, .05, 'bandpass', 900, 1, t + .04, 2400); burst(.03, .3, 'bandpass', 1500, 2, t + .46); });
  A.type = wrap(() => { tone(1700 + Math.random() * 300, 1500, .018, .025, 'square'); });
  let tr = null; A.tram = (vol) => { if (!on) return; if (!tr) { const g = gain(0, master); const s = C.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = .4; s.connect(filt('lowpass', 190, 1.4, g)); s.start(); const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74; o.connect(filt('lowpass', 420, 2, gain(.10, g))); o.start(); tr = { g, o }; } tr.g.gain.setTargetAtTime(vol * (.85 - A.inside * .5), now(), .15); tr.o.frequency.setTargetAtTime(58 + vol * 34, now(), .3); };
  return A;
}
