// FightShip v3 — 소리 (SFX: Web Audio 합성, 소리 파일 없음)
// 추출: template_v2.9_frozen.html lines 3244~3329

let ac = null, noiseBuf = null, master = null;
let _save = { mute: 0 };   // Phase 3: save 주입용

export function setSaveRef(s) { _save = s; }

export function audio() {
  if (ac) return ac;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = _save.mute ? 0 : .7;
    master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate);
    setTimeout(() => { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }, 0);
  } catch (e) { ac = null; }
  return ac;
}

const vary = (k = .08) => 1 + (Math.random() - .5) * 2 * k;

function tone(f, d, type = "sine", v = .05, w = 0, f2) {
  if (!ac) return;
  try {
    const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02);
  } catch (e) {}
}

function noise(d, v = .08, lp = 1200, w = 0, lp2) {
  if (!ac) return;
  try {
    const t = ac.currentTime + w, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = "lowpass"; f.frequency.setValueAtTime(lp, t);
    if (lp2) f.frequency.exponentialRampToValueAtTime(lp2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + d + .02);
  } catch (e) {}
}

export const SFX = {
  gun(v) { noise(.05, .05 * v, 2400 * vary()); tone(120 * vary(), .08, "sine", .07 * v, 0, 60); },
  torp(v) { noise(.35, .05 * v, 500, 0, 140); tone(70 * vary(), .3, "sine", .05 * v, 0, 45); },
  msl(v) { tone(380 * vary(), .16, "sawtooth", .025 * v, 0, 900); noise(.12, .03 * v, 3000); },
  mine(v) { tone(300 * vary(), .1, "triangle", .05 * v, 0, 180); },
  hit(v, strong) { noise(.12, .09 * v, strong ? 1800 : 900); tone((strong ? 240 : 160) * vary(.1), .1, "square", .03 * v, 0, 80); },
  boom(v) { noise(.6, .16 * v, 900, 0, 80); tone(70 * vary(), .5, "sine", .14 * v, 0, 30); },
  kill() { SFX.boom(1); tone(523, .12, "triangle", .05, .12); tone(784, .18, "triangle", .05, .2); },
  hurt() { noise(.2, .14, 700, 0, 200); tone(110, .2, "square", .04, 0, 55); },
  skill(k) { if (k === "dash") { noise(.3, .06, 600, 0, 3000); tone(300, .25, "sawtooth", .03, 0, 900); } else if (k === "heal") { [523, 659, 784].forEach((f, i) => tone(f, .14, "triangle", .05, i * .07)); } else if (k === "wall") { tone(220, .35, "triangle", .06, 0, 440); tone(660, .3, "sine", .03, .05); } else { tone(300, .5, "sine", .06, 0, 90); noise(.4, .05, 400, 0, 120); } },
  splash() { noise(.18, .05, 1400, 0, 300); },
  respawn() { tone(392, .1, "triangle", .05); tone(523, .14, "triangle", .05, .08); },
  ready() { tone(880, .06, "triangle", .04); },
  crate() { [660, 880, 1320].forEach((f, i) => tone(f, .1, "triangle", .05, i * .05)); },
  cap() { [392, 523, 659, 784].forEach((f, i) => tone(f, .16, "triangle", .06, i * .08)); noise(.4, .04, 1600, 0, 400); },
  lose1() { tone(330, .18, "triangle", .05); tone(247, .26, "triangle", .05, .12); },
  whistle() { tone(1500 * vary(.05), .55, "sine", .022, 0, 520); },
  lock() { tone(1180, .05, "square", .02); tone(1180, .05, "square", .02, .09); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, "triangle", .07, i * .12)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, .28, "triangle", .06, i * .16)); },
  tick() { tone(1200, .04, "square", .02); },
  click() { tone(660, .04, "triangle", .04); },
  buy() { [880, 1320].forEach((f, i) => tone(f, .09, "triangle", .05, i * .06)); noise(.05, .03, 4000); },
  equip() { tone(420, .05, "square", .035); tone(840, .07, "triangle", .04, .045); noise(.03, .025, 2400); },
  pop() { tone(520, .12, "sine", .05, 0, 1300); noise(.05, .03, 3000); },
  zap(v) { noise(.14, .05 * v, 5000); tone(1400 * vary(), .12, "square", .015 * v, 0, 300); },
  aa() { tone(1600 * vary(), .05, "square", .02); noise(.06, .03, 3200); },
  shot(v) { noise(.08, .05 * v, 1800 * vary()); tone(150 * vary(), .06, "sine", .04 * v, 0, 80); },
  mg(v) { noise(.03, .025 * v, 3200 * vary()); },
  arc(v) { tone(240 * vary(), .25, "sine", .04 * v, 0, 560); noise(.06, .03 * v, 2000); },
  snipe(v) { noise(.12, .06 * v, 1700); tone(170, .2, "sine", .07 * v, 0, 55); },
  fish(v) { tone(900, .22, "sine", .03 * v, 0, 1900); },
  clam(v) { tone(200, .4, "sine", .04 * v, 0, 90); },
  rkt(v) { noise(.16, .045 * v, 2600 * vary(), 0, 600); tone(260 * vary(), .12, "sawtooth", .02 * v, 0, 700); },
  laser(v) { tone(1900 * vary(.04), .42, "sawtooth", .018 * v, 0, 1500); tone(950, .42, "square", .012 * v, 0, 760); noise(.4, .02 * v, 6000, 0, 2500); },
  rail(v) { noise(.25, .12 * v, 5200, 0, 400); tone(95, .35, "sine", .11 * v, 0, 38); tone(2600, .09, "square", .025 * v, 0, 900); },
  charge(u) { tone(300 + 900 * u, .08, "sine", .012 + .015 * u); },
  jet(v) { noise(.7, .04 * v, 900, 0, 3200); tone(140 * vary(), .6, "sawtooth", .012 * v, 0, 260); },
  air(v) { noise(.5, .05 * v, 1500, 0, 300); tone(600, .5, "sine", .02 * v, 0, 160); },
  nukeL() { tone(90, 1.8, "sawtooth", .03, 0, 260); noise(1.6, .04, 400, 0, 2200); },
  nuke() { noise(1.2, .3, 700, 0, 40); tone(55, 1.2, "sine", .22, 0, 22); tone(110, .5, "triangle", .06, .05, 40); },
  ram() { noise(.3, .14, 600, 0, 120); tone(90, .3, "square", .05, 0, 45); },
  flame(v) { noise(.6, .07 * v, 700 * vary(), 0, 300); tone(70 * vary(), .5, "sawtooth", .014 * v, 0, 55); noise(.25, .03 * v, 3200, .05, 900); },
  harp(v) { tone(420 * vary(), .09, "square", .03 * v, 0, 1500); noise(.08, .04 * v, 2600); tone(180, .3, "triangle", .02 * v, .05, 120); },
  harpHit(v) { tone(1100, .06, "square", .03 * v); tone(700, .12, "triangle", .03 * v, .03, 420); noise(.06, .05 * v, 4000); },
  drone(v) { tone(240 * vary(), .55, "sawtooth", .013 * v, 0, 360); tone(480, .5, "square", .005 * v, .02, 700); },
  plasma(v) { tone(160 * vary(), .38, "sine", .06 * v, 0, 640); tone(900, .32, "triangle", .022 * v, 0, 260); noise(.12, .02 * v, 5000); },
  atorp(v) { noise(.2, .05 * v, 900, 0, 200); tone(1350, .1, "sine", .03 * v, .1); tone(1350, .08, "sine", .015 * v, .32); },
  cruise(v) { noise(.7, .07 * v, 1100, 0, 3200); tone(170 * vary(), .7, "sawtooth", .014 * v, 0, 460); },
  cluster(v) { tone(150 * vary(), .22, "sine", .06 * v, 0, 60); noise(.1, .04 * v, 1500); },
  split(v) { noise(.09, .05 * v, 3000); [0, .04, .08].forEach(w => tone(900 * vary(.1), .05, "square", .012 * v, w)); },
  howz(v) { noise(.55, .13 * v, 480, 0, 60); tone(52, .55, "sine", .13 * v, 0, 28); },
  smoke(v) { noise(.9, .06 * v, 520, 0, 180); noise(.3, .03 * v, 2400, 0, 700); },
  jam(v) { [700, 1100, 700, 1100, 820].forEach((f, i) => tone(f * vary(.03), .06, "square", .014 * v, i * .06)); noise(.35, .025 * v, 6000, 0, 1500); },
  jammed(v) { tone(2000 * vary(), .1, "square", .012 * v, 0, 500); },
  sonar(v) { tone(1450, .9, "sine", .055 * v, 0, 1380); tone(1450, .6, "sine", .022 * v, .38, 1400); tone(1450, .4, "sine", .01 * v, .7, 1420); },
  repd(v) { tone(520, .1, "triangle", .035 * v, 0, 780); tone(780, .14, "triangle", .03 * v, .08); },
  heal() { [659, 880, 1175].forEach((f, i) => tone(f, .12, "triangle", .045, i * .06)); },
  cen() { [523, 784, 1047, 1568].forEach((f, i) => tone(f, .2, "triangle", .06, i * .09)); noise(.5, .03, 3000, 0, 800); },
  sboost(v) { tone(330, .45, "sine", .06 * v, 0, 990); tone(660, .4, "triangle", .025 * v, .05, 1320); noise(.3, .025 * v, 5000, 0, 1500); },
  capk(v) { tone(1250 * vary(.05), .06, "square", .016 * v, 0, 1900); },
  afterb(v) { noise(.45, .07 * v, 1300, 0, 3200); tone(110, .4, "sawtooth", .03 * v, 0, 260); },
  magk(v) { tone(2400 * vary(.08), .025, "square", .008 * v); },
  coil(v) { tone(500, .3, "sawtooth", .02 * v, 0, 2600); tone(1000, .3, "sine", .03 * v, 0, 4200); noise(.3, .02 * v, 7000, 0, 3000); },
  horn() { tone(98, 1.1, "sawtooth", .035, 0, 96); tone(147, 1.1, "sawtooth", .022, 0, 145); tone(196, 1, "triangle", .02, .05); noise(.9, .02, 500, 0, 300); },
  whoosh() { noise(.7, .05, 900, 0, 2600); },
};

export function setMute(v) {
  _save.mute = v ? 1 : 0;
  if (master && ac) {
    try { master.gain.setTargetAtTime(_save.mute ? 0 : .7, ac.currentTime, .02); }
    catch (e) { master.gain.value = _save.mute ? 0 : .7; }
  }
}

export const buzz = ms => {
  if (!ac || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return;
  try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {}
};
