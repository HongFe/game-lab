// Terrain and unit definitions are shared by movement, combat and the inspection UI.
const tiles = {
  plain: ["평지", "#a6bd75", 1, "전 병종 이동 가능"],
  road: ["다진 길", "#d9bb81", 0.78, "평지보다 빠른 행군"],
  forest: ["소나무 숲", "#78945a", 1.48, "기병·수레는 특히 느려짐"],
  rock: ["절벽", "#858d78", 0, "통행 불가"],
  pass: ["산등성이", "#c3ac85", 1.5, "보병과 궁병만 통행 · 궁병 사거리 +2"],
  house: ["마을 가옥", "#bf9864", 0, "가옥 사이의 골목을 이용"],
  alley: ["좁은 골목", "#ddbf8e", 1.25, "자동 종대 · 기병 전투력 절반"],
  river: ["깊은 강", "#438f9e", 0, "돌다리나 여울로 건너기"],
  sand: ["범람원", "#bab878", 1.2, "범람하면 진흙이 되어 이동 지연"],
  ford: [
    "얕은 여울",
    "#7bb8b5",
    1.55,
    "범람 중 폐쇄 · 진입 부대는 강변으로 이동",
  ],
  bridge: ["돌다리", "#cfc1a4", 0.94, "범람 중에도 통행 · 자동 종대"],
  fort: [
    "청운 토성",
    "#b58951",
    1,
    "아군 피해 40% 감소 · 군량 보충 · 장무가 보수 가능",
  ],
};
const troops = {
  horse: {
    name: "하린",
    type: "경기병",
    speed: 2.25,
    hp: 90,
    atk: 4.7,
    range: 1.6,
    skill: "질주",
    desc: "8초간 이동 속도 두 배",
    color: "#68d8dc",
  },
  guard: {
    name: "장무",
    type: "방패병",
    speed: 1.18,
    hp: 145,
    atk: 5,
    range: 1.65,
    skill: "결속",
    desc: "10초간 받는 피해 65% 감소",
    color: "#e8b56b",
  },
  bow: {
    name: "연소",
    type: "궁병",
    speed: 1.36,
    hp: 72,
    atk: 3.8,
    range: 4.4,
    skill: "집중",
    desc: "8초간 공격 속도 증가 · 산길에서 사거리 +2",
    color: "#aacb8a",
  },
  cart: {
    name: "문겸",
    type: "수송대",
    speed: 1.05,
    hp: 75,
    atk: 0,
    range: 0,
    skill: "전방 보급",
    desc: "주변 5칸에 군량 보급과 병력 20 회복 · 본성에서 재적재",
    color: "#eb9968",
  },
};
const NX = 44,
  NY = 30,
  T = 32,
  W = NX * T,
  H = NY * T,
  base = { x: 5, y: 15 },
  key = (x, y) => y * NX + x,
  pt = (n) => ({ x: n % NX, y: Math.floor(n / NX) }),
  idx = (p) => key(Math.round(p.x), Math.round(p.y)),
  len = (p, q) => Math.hypot(p.x - q.x, p.y - q.y),
  riverX = (y) => 29 + Math.round(1.6 * Math.sin(y * 0.32)),
  ridge = (y) => 16 + Math.round(1.4 * Math.sin(0.5 * y));
const options = { pass: "pass", river: "season", fort: "earth" };
const map = [];
function buildMap() {
  map.length = 0;
  const stone = options.fort === "stone";
  tiles.fort = [
    stone ? "청운 석성" : "청운 토성",
    stone ? "#9fa6a2" : "#b58951",
    1,
    "아군 피해 " + (stone ? 55 : 40) + "% 감소 · 군량 보충 · 장무가 보수 가능",
  ];
  tiles.ford[3] =
    options.river === "dry"
      ? "전 병종 이동 가능"
      : "범람 중 폐쇄 · 진입 부대는 강변으로 이동";
  tiles.sand[3] =
    options.river === "dry"
      ? "마른 강변 · 이동 비용 1.2배"
      : "범람하면 진흙이 되어 이동 지연";
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      let m = Math.abs(x - ridge(y)),
        r = Math.abs(x - riverX(y)),
        t = "plain";
      if (Math.sin(x * 0.72 + y * 0.31) + Math.cos(y * 0.89 - x * 0.26) > 1.18)
        t = "forest";
      if (
        y === 8 ||
        y === 21 ||
        (x === 5 && y >= 8 && y <= 21) ||
        (x === 23 && y >= 8 && y <= 21)
      )
        t = "road";
      if (m <= 2)
        t = y === 8 ? options.pass : Math.abs(y - 21) <= 2 ? "road" : "rock";
      if (y >= 19 && y <= 23 && x >= 12 && x <= 19)
        t = y === 21 ? "alley" : "house";
      if (r <= 3) t = "sand";
      if (r <= 1) t = y === 8 ? "ford" : y === 21 ? "bridge" : "river";
      if (Math.abs(x - 5) <= 1 && Math.abs(y - 15) <= 1) t = "fort";
      map.push(t);
    }
}
const terrain = (p) => map[idx(p)],
  floodAt = 45,
  dryAt = 105;
let units, active, seconds, flood, rate, wall, stock, over, wave, logs, serial;
const waves = [
  [0, "guard", 8, 88],
  [0, "horse", 21, 95],
  [24, "bow", 8, 68],
  [42, "horse", 21, 82],
  [62, "guard", 21, 104],
  [88, "bow", 21, 82],
  [108, "guard", 8, 120],
  [124, "horse", 21, 105],
  [140, "guard", 8, 85],
];
function spawn(k, x, y, enemy = false, hp = troops[k].hp) {
  let u = {
    k,
    x,
    y,
    enemy,
    hp,
    max: hp,
    id: serial++,
    food: 90,
    load: 3,
    cd: 0,
    buff: 0,
    stance: "march",
    route: [],
    goal: null,
    face: enemy ? -1 : 1,
    walking: false,
    hit: 0,
    focus: null,
  };
  units.push(u);
  return u;
}
function resetGame() {
  buildMap();
  units = [];
  serial = 0;
  seconds = 0;
  wave = 0;
  flood = options.river === "wet";
  rate = 0;
  wall = 160;
  stock = 220;
  over = false;
  logs = [];
  active = spawn("horse", 9, 11);
  spawn("guard", 11, 21);
  spawn("bow", 13, 8);
  spawn("cart", 7, 17);
  reinforce();
  report("적 선발대 출현 · 북쪽 여울과 남쪽 돌다리");
}
function cost(k, t, wet = flood) {
  if ((t === "pass" && ["horse", "cart"].includes(k)) || (t === "ford" && wet))
    return 0;
  if (t === "sand" && wet) return 3.6;
  if (t === "forest" && ["horse", "cart"].includes(k)) return 2.25;
  return tiles[t][2];
}
// Eight neighbours with no diagonal shortcut through a blocked corner.
function routes(u, wet = flood) {
  const start = idx(u),
    d = new Float64Array(map.length).fill(Infinity),
    prev = new Int32Array(map.length).fill(-1),
    open = new Set([start]);
  d[start] = 0;
  while (open.size) {
    let cur = -1;
    for (const j of open) if (cur < 0 || d[j] < d[cur]) cur = j;
    open.delete(cur);
    let { x, y } = pt(cur);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        if ((!a && !b) || x + a < 0 || y + b < 0 || x + a >= NX || y + b >= NY)
          continue;
        let n = key(x + a, y + b),
          w = cost(u.k, map[n], wet);
        if (!w) continue;
        if (
          a &&
          b &&
          (!cost(u.k, map[key(x + a, y)], wet) ||
            !cost(u.k, map[key(x, y + b)], wet))
        )
          continue;
        let next = d[cur] + w * (a && b ? Math.SQRT2 : 1);
        if (next >= d[n]) continue;
        d[n] = next;
        prev[n] = cur;
        open.add(n);
      }
  }
  return { d, prev, start };
}
function path(tree, to) {
  let n = idx(to),
    out = [];
  if (!isFinite(tree.d[n])) return null;
  while (n !== tree.start) {
    out.push(pt(n));
    n = tree.prev[n];
  }
  return out.reverse();
}
function home(u) {
  return [
    { x: 6, y: 14 },
    { x: 6, y: 16 },
    { x: 5, y: 15 },
    { x: 4, y: 16 },
  ][u.id];
}
function order(u, to) {
  let r = path(routes(u), to);
  if (!r) return false;
  u.route = r;
  u.goal = r.length ? to : null;
  u.stance = "march";
  return true;
}
function reinforce() {
  while (wave < waves.length && seconds >= waves[wave][0]) {
    let [t, k, y, h] = waves[wave++],
      u = spawn(k, 41, y, true, h);
    order(u, base);
    if (t)
      report("적 " + troops[k].type + " 출현 · " + (y === 8 ? "북쪽" : "남쪽"));
  }
}
function changeWater(wet) {
  flood = wet;
  report(wet ? "범람 · 여울 폐쇄, 행군로 재계산" : "수위 하강 · 여울 개방");
  for (let u of units.filter((a) => a.hp > 0)) {
    if (wet && terrain(u) === "ford") {
      let c = riverX(8);
      u.x = c + (u.x < c ? -2 : 2);
      u.y = 8;
      u.hp = Math.max(1, u.hp - 12);
    }
    if (u.goal) {
      let s = u.stance;
      if (!order(u, u.goal)) {
        u.goal = null;
        u.route = [];
      }
      u.stance = s;
    }
  }
}
const nearBase = (u) => len(u, base) < 3,
  alive = (u) => u.hp > 0;
function skill(u) {
  if (over || !alive(u) || u.cd > 0) return;
  if (u.k === "cart") {
    let friends = units.filter(
      (v) => !v.enemy && alive(v) && v !== u && len(u, v) <= 5,
    );
    if (!u.load || !friends.length) {
      report(
        !u.load ? "본성 주변에서 수레 재적재" : "5칸 안에 아군이 필요합니다",
      );
      return;
    }
    u.load--;
    for (let v of friends) {
      v.food = 90;
      v.hp = Math.min(v.max, v.hp + 20);
    }
    report(friends.length + "개 부대 보급 완료");
  }
  u.buff = u.k === "guard" ? 10 : 8;
  u.cd = 26;
  report(troops[u.k].name + " · " + troops[u.k].skill);
}
function move(u, dt) {
  let q = u.route[0];
  if (!q) return;
  let d = len(q, u),
    s =
      (troops[u.k].speed * (u.k === "horse" && u.buff ? 2 : 1) * dt) /
      cost(u.k, terrain(q));
  u.walking = true;
  if (Math.abs(q.x - u.x) > 0.05) u.face = Math.sign(q.x - u.x);
  if (d <= s) {
    u.x = q.x;
    u.y = q.y;
    u.route.shift();
    if (!u.route.length) u.goal = null;
  } else {
    u.x += ((q.x - u.x) * s) / d;
    u.y += ((q.y - u.y) * s) / d;
  }
}
const reach = (u) =>
  troops[u.k].range + (u.k === "bow" && terrain(u) === "pass" ? 2 : 0);
function clearView(u, v) {
  let n = Math.ceil(len(u, v) * 3);
  for (let i = 1; i < n; i++)
    if (
      ["rock", "house"].includes(
        terrain({
          x: u.x + ((v.x - u.x) * i) / n,
          y: u.y + ((v.y - u.y) * i) / n,
        }),
      )
    )
      return false;
  return true;
}
function tick(dt) {
  if (over || !dt) return;
  seconds += dt;
  reinforce();
  let wet =
    options.river === "wet" ||
    (options.river === "season" && seconds >= floodAt && seconds < dryAt);
  if (wet !== flood) changeWater(wet);
  for (let u of units.filter(alive)) {
    let t = terrain(u),
      a = troops[u.k];
    u.walking = false;
    u.cd = Math.max(0, u.cd - dt);
    u.buff = Math.max(0, u.buff - dt);
    u.hit = Math.max(0, u.hit - dt);
    u.focus = null;
    if (!u.enemy) {
      if (nearBase(u) && stock > 0) {
        if (u.k === "cart" && u.load < 3 && stock >= 25) {
          stock -= 25;
          u.load++;
        }
        if (u.k !== "cart") {
          let f = Math.min(stock, 90 - u.food, dt * 8);
          stock -= f;
          u.food += f;
        }
      } else u.food = Math.max(0, u.food - dt);
      if (u.stance === "repair" && t === "fort" && wall < 160 && stock > 0) {
        let unitCost = options.fort === "stone" ? 2 : 1,
          n = Math.min(dt * 5, stock / unitCost, 160 - wall);
        wall += n;
        stock -= n * unitCost;
      }
    }
    let targets = units
      .filter(
        (v) =>
          alive(v) &&
          v.enemy !== u.enemy &&
          len(v, u) <= reach(u) &&
          clearView(u, v),
      )
      .sort((v, w) => len(v, u) - len(w, u));
    let v = a.atk ? targets[0] : null;
    if (v && (u.stance !== "withdraw" || !u.route.length)) {
      u.focus = v;
      u.face = v.x >= u.x ? 1 : -1;
      let hit =
        a.atk *
        dt *
        (u.food <= 0 ? 0.5 : 1) *
        (u.k === "bow" && u.buff ? 1.8 : 1) *
        (u.k === "horse" && t === "alley" ? 0.5 : 1);
      if (!v.enemy && terrain(v) === "fort")
        hit *= options.fort === "stone" ? 0.45 : 0.6;
      if (v.stance === "hold") hit *= 0.8;
      if (v.k === "guard" && v.buff) hit *= 0.35;
      v.hp -= hit;
      v.hit = 0.22;
      if (v.hp <= 0)
        report(
          (v.enemy ? "적 " + troops[v.k].type : troops[v.k].name + " 부대") +
            " 이탈",
        );
    } else if (u.enemy && len(base, u) < 1.55) {
      wall -= dt * 5.2;
      u.focus = base;
    } else if (u.route.length) move(u, dt);
  }
  if (!alive(active))
    active = units.find((u) => alive(u) && !u.enemy) || active;
  if (wall <= 0 || seconds >= 180) {
    over = true;
    rate = 0;
    endGame(wall > 0);
  }
}
