let w,
  h,
  z,
  scale = 1,
  cx = W / 2,
  cy = H / 2,
  hover = null,
  inspect = null,
  drag,
  layer = false,
  cache,
  cacheKey = "",
  lastPic,
  notice = "",
  until = 0;
const clock = (t) =>
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(Math.floor(t % 60)).padStart(2, "0"),
  mark = (u) => (u.enemy ? "#ce4232" : "#1674bc"),
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function report(msg) {
  logs.unshift("<p><b>" + clock(seconds) + "</b>　" + msg + "</p>");
  $("reports").innerHTML = logs.slice(0, 4).join("");
}
function flash(msg) {
  notice = msg;
  until = performance.now() + 2600;
}
function tree() {
  let k = [active.id, idx(active), flood].join();
  if (k !== cacheKey) {
    cacheKey = k;
    cache = routes(active);
  }
  return cache;
}
function camera() {
  z = Math.min(w / W, h / H) * scale;
  cx = clamp(
    cx,
    Math.min(W / 2, w / (2 * z)),
    Math.max(W / 2, W - w / (2 * z)),
  );
  cy = clamp(
    cy,
    Math.min(H / 2, h / (2 * z)),
    Math.max(H / 2, H - h / (2 * z)),
  );
}
function resize() {
  w = cv.clientWidth;
  h = cv.clientHeight;
  let d = Math.min(devicePixelRatio, 2);
  cv.width = w * d;
  cv.height = h * d;
  camera();
}
function zoom(v, x = w / 2, y = h / 2) {
  let old = z;
  scale = clamp(v, 1, 5.5);
  z = Math.min(w / W, h / H) * scale;
  cx += (x - w / 2) * (1 / old - 1 / z);
  cy += (y - h / 2) * (1 / old - 1 / z);
  camera();
}
function jump(u) {
  cx = X(u);
  cy = Y(u);
  scale = Math.max(scale, 2.7);
  camera();
}
function select(u) {
  if (!alive(u)) return;
  active = u;
  hover = inspect = null;
  until = 0;
  ui();
}
function setRate(v) {
  if (over) return;
  rate = v;
  until = 0;
  ui();
}
function command(p) {
  inspect = p;
  const t = terrain(p);
  if (!alive(active)) return;
  if (!order(active, p)) {
    flash(
      tiles[t][0] +
        " · " +
        (t === "ford" && flood ? "범람으로 폐쇄" : tiles[t][3]),
    );
    return;
  }
  report(troops[active.k].name + " → " + tiles[t][0]);
  if (!rate) flash("경로 지정 완료 · 스페이스 또는 ▶ 진행");
  ui();
}
function stance(s) {
  if (over || !alive(active)) return;
  if (s === "withdraw") {
    if (!order(active, home(active))) return;
    active.stance = s;
  } else {
    active.route = [];
    active.goal = null;
    active.stance = s;
  }
  ui();
}
function label(x, y, text, color = "#c7b785", size = 12, fill = "#102229ed") {
  c.save();
  c.translate(x, y);
  c.scale(1 / z, 1 / z);
  c.font = "bold " + size + "px sans-serif";
  let r = c.measureText(text).width / 2 + 8;
  c.beginPath();
  c.roundRect(-r, -size / 2 - 5, r * 2, size + 10, 4);
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = color;
  c.lineWidth = 1.3;
  c.stroke();
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#fff6dc";
  c.fillText(text, 0, 1);
  c.restore();
}
function circle(x, y, r, col, dash = false) {
  c.setLineDash(dash ? [6 / z, 4 / z] : []);
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.strokeStyle = col;
  c.lineWidth = 1.7 / z;
  c.stroke();
  c.setLineDash([]);
}
function drawUnit(u, now) {
  let x = X(u),
    y = Y(u),
    col = mark(u),
    close = scale >= 1.9,
    sel = u === active,
    t = terrain(u),
    tight = ["alley", "bridge", "pass", "ford"].includes(t);
  if (sel && close) {
    circle(x, y, T * (u.k === "cart" ? 5 : reach(u)), "#feef997f", true);
  }
  if (sel || u.buff) {
    oval(c, x, y, 25, 13, "#ffe38352");
    circle(x, y, 21, "#fff3a0");
  }
  let num = Math.max(
    1,
    Math.ceil(
      ((close ? (u.k === "cart" ? 4 : tight ? 6 : 12) : 5) * u.hp) / u.max,
    ),
  );
  let rows = tight ? 2 : u.stance === "hold" ? 5 : 3;
  for (let j = 0; j < num; j++) {
    let f = (j % rows) - (rows - 1) / 2,
      back = Math.floor(j / rows) - (Math.ceil(num / rows) - 1) / 2;
    let dx = back * (u.k === "horse" ? 19 : 13),
      dy = f * 12;
    if (!close) {
      dx *= 0.63;
      dy *= 0.7;
    }
    if (
      u.route[0] &&
      Math.abs(u.route[0].y - u.y) > Math.abs(u.route[0].x - u.x)
    )
      [dx, dy] = [dy, dx];
    let bob = u.walking ? Math.sin(seconds * 15 + j * 1.5) : 0;
    c.save();
    c.translate(x + dx, y + dy + bob);
    let s = close ? 1 : 0.9;
    c.scale(s, s);
    soldier(c, u.k, col, u.face, bob * 2, j === Math.floor(num / 2));
    c.restore();
  }
  if (u.focus && u.k === "bow") {
    let p = (seconds * 1.6) % 1;
    oval(
      c,
      x + (X(u.focus) - x) * p,
      y + (Y(u.focus) - y) * p - Math.sin(p * Math.PI) * 18,
      2.5,
      2.5,
      "#ffe999",
    );
  }
  if (u.hit) circle(x, y, 24, "#ff997b");
  let text =
    (u.enemy ? "적 " + troops[u.k].type : troops[u.k].name) +
    (close ? " " + Math.ceil(u.hp) : "");
  let ly = y - (close ? 32 : 22) - 17 / z;
  label(
    x,
    ly,
    text,
    sel ? "#ffe091" : u.enemy ? "#fa8a67" : "#83d5ee",
    12,
    u.enemy ? "#732d24ed" : sel ? "#164b6a" : "#123a4ded",
  );
  rect(c, x - 20 / z, ly + 12 / z, 40 / z, 3 / z, "#172426");
  rect(
    c,
    x - 20 / z,
    ly + 12 / z,
    ((u.hp / u.max) * 40) / z,
    3 / z,
    u.enemy ? "#fc9171" : "#85e6b5",
  );
}
function routeLine(u, r, color) {
  if (!r?.length) return;
  let pts = [[X(u), Y(u)], ...r.map((q) => [X(q), Y(q)])];
  shape(c, pts, null, "#10232b66", 5 / z);
  c.setLineDash([7 / z, 5 / z]);
  shape(c, pts, null, color, 2.5 / z);
  c.setLineDash([]);
  circle(...pts.at(-1), 8 / z, color);
}
function draw(now) {
  c.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
  rect(c, 0, 0, w, h, "#213936");
  c.translate(w / 2 - cx * z, h / 2 - cy * z);
  c.scale(z, z);
  c.drawImage(land, 0, 0, W, H);
  if (layer)
    map.forEach((t, i) => {
      let p = pt(i);
      rect(
        c,
        p.x * T,
        p.y * T,
        T,
        T,
        !isFinite(tree().d[i])
          ? "#5718279c"
          : cost(active.k, t) > 1.4
            ? "#d8942366"
            : "#38eab434",
      );
    });
  if (flood)
    for (let j = 0; j < 110; j++) {
      let y = (j * 47 + seconds * 68) % H,
        x = (riverX(Math.floor(y / T)) + 0.5) * T + Math.sin(j * 12) * 39;
      if (Math.floor(y / T) !== 21)
        shape(
          c,
          [
            [x, y],
            [x + 2, y + 10],
          ],
          null,
          "#d9fffd88",
          2,
        );
    }
  for (let u of units.filter(alive))
    if (!u.enemy || scale < 1.9)
      routeLine(
        u,
        u.enemy ? u.route.slice(0, 8) : u.route,
        u.enemy ? "#ee7858" : u === active ? "#ffe36b" : "#d2efff",
      );
  let prev = hover && path(tree(), hover);
  if (hover) {
    if (prev) routeLine(active, prev, "#fff6c5");
    c.strokeStyle = prev ? "#fffacd" : "#ed6255";
    c.lineWidth = 2 / z;
    c.strokeRect(hover.x * T, hover.y * T, T, T);
  }
  for (let [x, y, name] of [
    [5, 17.7, tiles.fort[0]],
    [16, 6.3, options.pass === "pass" ? "솔재 산길" : "솔재 고개"],
    [16, 24.5, "남문 골목"],
    [30, 6.1, flood ? "여울 폐쇄" : "북쪽 여울"],
    [30, 23, "청석교"],
  ])
    label(X({ x }), Y({ y }), name, "#e1c68b", 12);
  for (let u of units.filter(alive).sort((a, b) => a.y - b.y)) drawUnit(u, now);
  if (hover && prev?.length) {
    let d = tree().d[idx(hover)];
    label(
      X(hover),
      Y(hover) + 17 + 11 / z,
      "약 " + Math.ceil(d / troops[active.k].speed) + "초",
      "#ffdf8c",
    );
  }
  mini.drawImage(land, 0, 0, 528, 280);
  for (let u of units.filter(alive))
    oval(
      mini,
      (X(u) / W) * 528,
      (Y(u) / H) * 280,
      7,
      6,
      u === active ? "#fff8a6" : mark(u),
    );
  mini.lineWidth = 3;
  mini.strokeStyle = "white";
  mini.strokeRect(
    ((cx - w / 2 / z) / W) * 528,
    ((cy - h / 2 / z) / H) * 280,
    (w / z / W) * 528,
    (h / z / H) * 280,
  );
}
const stances = {
  march: "행군",
  hold: "진형 유지",
  withdraw: "복귀",
  repair: "보수",
};
function ui() {
  let u = active,
    a = troops[u.k],
    t = terrain(u),
    left = flood ? dryAt - seconds : floodAt - seconds;
  $("clock").textContent = clock(seconds);
  $("weather").textContent =
    seconds >= dryAt
      ? "수위 안정"
      : (flood ? "해제 " : "범람 ") + Math.ceil(left) + "초 전";
  $("resources").innerHTML =
    "<b>성벽 " +
    Math.max(0, Math.ceil(wall)) +
    " / 160</b><span>군량 " +
    Math.floor(stock) +
    "</span>";
  $("notice").textContent = flood
    ? "여울 폐쇄 · 돌다리 통행 가능"
    : seconds < 45
      ? "☂  " + Math.ceil(left) + "초 뒤 북쪽 여울 범람"
      : "여울 개방 · 남은 시간 " + clock(180 - seconds);
  if (options.river !== "season") {
    $("weather").textContent = flood ? "상시 범람" : "갈수기";
    $("notice").textContent = flood
      ? "여울 폐쇄 · 돌다리 이용"
      : "여울 상시 개방";
  }
  $("mode").textContent = scale < 1.9 ? "전역" : "지휘";
  $("layer").classList.toggle("active", layer);
  $("banner").textContent =
    performance.now() < until
      ? notice
      : layer
        ? "청록 통행 · 황색 지연 · 적색 불가"
        : !rate
          ? "Ⅱ 작전 정지　·　땅 클릭으로 경로 지정　·　▶ 진행"
          : scale < 1.9
            ? "휠 확대　·　드래그 이동　·　스페이스 정지"
            : "클릭 이동　·　Q 특기　·　S 진형 유지　·　R 복귀";
  if (lastPic !== u) {
    portrait(u);
    lastPic = u;
  }
  $("identity").innerHTML =
    "<small>" +
    a.type +
    "　" +
    (u.focus
      ? "교전"
      : u.route.length
        ? stances[u.stance]
        : u.stance === "march"
          ? "대기"
          : stances[u.stance]) +
    "</small><h2>" +
    a.name +
    " <small>" +
    Math.max(0, Math.ceil(u.hp)) +
    " / " +
    u.max +
    "</small></h2>" +
    (u.k === "cart"
      ? "적재 " + u.load + " / 3"
      : "군량 " +
        Math.ceil(u.food) +
        "초" +
        (u.food <= 0 ? " · 공격력 절반" : ""));
  $("trait").textContent = a.desc;
  $("power").textContent =
    "Q　" +
    a.skill +
    (u.buff
      ? " · " + Math.ceil(u.buff) + "초 지속"
      : u.cd
        ? " · " + Math.ceil(u.cd) + "초 후"
        : "");
  $("power").disabled = over || !alive(u) || u.cd > 0;
  let q = hover || inspect || u,
    k = terrain(q),
    ok = isFinite(tree().d[idx(q)]);
  $("ins").innerHTML =
    "<section><b>" +
    tiles[k][0] +
    "</b><span>" +
    (ok ? "통행 가능" : "통행 불가") +
    "</span></section><p>" +
    (k === "ford" && flood
      ? "여울이 잠겼습니다"
      : k === "sand" && flood
        ? "진흙 · 이동 비용 3.6배"
        : tiles[k][3]) +
    "</p><small>현재 위치 · " +
    tiles[t][0] +
    "　" +
    (["alley", "bridge", "pass", "ford"].includes(t) ? "종대" : "") +
    "</small>";
  for (let [i, b] of [...$("roster").children].entries()) {
    let v = units[i];
    b.disabled = !alive(v);
    b.classList.toggle("chosen", v === u);
    b.querySelector("span").textContent = alive(v)
      ? v.focus
        ? "교전"
        : v.route.length
          ? "이동"
          : v.food <= 0
            ? "고갈"
            : Math.ceil(v.hp) + "명"
      : "이탈";
    b.querySelector("i").style.width = Math.max(0, (v.hp / v.max) * 100) + "%";
  }
  for (let b of $("skills").children) {
    b.classList.toggle("active", b.dataset.s === u.stance);
    b.hidden = b.dataset.s === "repair" && u.k !== "guard";
    b.disabled =
      over || !alive(u) || (b.dataset.s === "repair" && t !== "fort");
  }
  for (let b of $("speeds").children)
    b.classList.toggle("active", Number(b.dataset.v) === rate);
}
function tileAt(e) {
  let x = Math.floor(((e.offsetX - w / 2) / z + cx) / T),
    y = Math.floor(((e.offsetY - h / 2) / z + cy) / T);
  return x >= 0 && y >= 0 && x < NX && y < NY ? { x, y } : null;
}
cv.onwheel = (e) => {
  e.preventDefault();
  zoom(
    scale * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0028),
    e.offsetX,
    e.offsetY,
  );
  hover = tileAt(e);
  ui();
};
cv.onpointerdown = (e) => {
  cv.setPointerCapture(e.pointerId);
  drag = { x: e.offsetX, y: e.offsetY, cx, cy, moved: false };
};
cv.onpointermove = (e) => {
  if (drag) {
    let dx = e.offsetX - drag.x,
      dy = e.offsetY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) {
      cx = drag.cx - dx / z;
      cy = drag.cy - dy / z;
      camera();
      hover = null;
    }
  } else hover = tileAt(e);
};
cv.onpointerleave = () => {
  hover = null;
  inspect = null;
};
cv.onpointercancel = () => (drag = null);
cv.onpointerup = (e) => {
  if (!drag) return;
  let moved = drag.moved;
  drag = null;
  if (moved || over) return;
  let p = tileAt(e);
  if (!p) return;
  let x = (e.offsetX - w / 2) / z + cx,
    y = (e.offsetY - h / 2) / z + cy;
  let hit = units.find(
    (u) =>
      alive(u) &&
      !u.enemy &&
      Math.abs(x - X(u)) < Math.max(19, 25 / z) &&
      y - Y(u) > -25 - 29 / z &&
      y - Y(u) < 17,
  );
  if (hit && e.button === 0) {
    if (hit === active) jump(hit);
    select(hit);
  } else command(p);
};
cv.oncontextmenu = (e) => e.preventDefault();
$("mini").onclick = (e) => {
  cx = (e.offsetX / $("mini").clientWidth) * W;
  cy = (e.offsetY / $("mini").clientHeight) * H;
  scale = Math.max(2, scale);
  camera();
};
$("full").onclick = () => zoom(1);
$("plus").onclick = () => (scale === 1 ? jump(active) : zoom(scale * 1.35));
$("out").onclick = () => zoom(scale / 1.35);
$("layer").onclick = () => {
  layer = !layer;
  ui();
};
$("power").onclick = () => {
  skill(active);
  ui();
};
function modal(title, body, again = false) {
  rate = 0;
  ui();
  $("box").innerHTML =
    "<h2>" +
    title +
    "</h2><p>" +
    body +
    '</p><button class="primary" onclick="document.getElementById(\'box\').close();' +
    (again ? "start()" : "") +
    '">' +
    (again ? "새 전투" : "닫기") +
    "</button>" +
    (again
      ? "<button onclick=\"document.getElementById('box').close()\">전장 보기</button>"
      : "");
  $("box").showModal();
}
function endGame(win) {
  modal(
    win ? "승리 · 청운성 방어" : "패배 · 청운성 함락",
    clock(seconds) +
      " 경과　남은 성벽 " +
      Math.max(0, Math.ceil(wall)) +
      "　생존 부대 " +
      units.filter((u) => !u.enemy && alive(u)).length +
      "개",
    true,
  );
}
$("help").onclick = () =>
  modal(
    "비가 오기 전에",
    "3분 동안 청운성을 지키세요. 정지 중 각 부대를 선택하고 목적지를 클릭한 뒤 ▶로 진행합니다. 적과 만나면 자동 교전합니다.<br><br>1~4 부대 선택 · 같은 부대 재선택으로 확대 · 휠 확대 · 드래그 이동 · 스페이스 일시정지<br><br>통행 보기는 선택 부대 기준입니다. 기본 설정에서는 45초에 물이 불어 105초까지 여울이 닫힙니다. 여울 안에 있으면 병력 12를 잃고 강변으로 밀립니다. 경로 예측은 현재 지형에서 전투와 특기를 제외한 시간입니다.<br><br>Q 특기 · S 제자리 수비로 받는 피해 20% 감소 · R 교전을 벗어나 본성 복귀. 장무는 성 안에서 보수합니다. 성벽 1당 토성은 군량 1, 석성은 2가 듭니다.<br><br>아군 군량은 90초분입니다. 성 근처에서 자동 보충하며 수레는 군량 25로 한 번분을 싣습니다. 처음에는 연소를 산길 위에, 장무를 골목에 두고 하린으로 빈 곳을 지원해 보세요.",
  );
$("restart").onclick = () =>
  modal(
    "전투를 다시 시작할까요?",
    "현재 부대 배치와 전투 기록이 초기화됩니다.",
    true,
  );
onkeydown = (e) => {
  if ($("setup").open || $("box").open || over || e.metaKey || e.ctrlKey)
    return;
  if (e.code === "Space") {
    e.preventDefault();
    setRate(rate ? 0 : 1);
  }
  if (["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code))
    $("roster").children[+e.code.at(-1) - 1].click();
  if (e.code === "KeyQ") $("power").click();
  if (e.code === "KeyS") stance("hold");
  if (e.code === "KeyR") stance("withdraw");
};
for (let v of [0, 1, 2, 4]) {
  let b = document.createElement("button");
  b.textContent = ["Ⅱ", "▶", "2×", "", "4×"][v];
  b.dataset.v = v;
  b.onclick = () => setRate(v);
  $("speeds").append(b);
}
for (let s of ["hold", "withdraw", "repair"]) {
  let b = document.createElement("button");
  b.dataset.s = s;
  b.textContent = stances[s];
  b.onclick = () => stance(s);
  $("skills").append(b);
}
for (let [i, k] of Object.keys(troops).entries()) {
  let b = document.createElement("button");
  b.innerHTML =
    "<small>0" +
    (i + 1) +
    "　" +
    troops[k].type +
    "</small><br>" +
    troops[k].name +
    " <span></span><i></i>";
  b.onclick = () => {
    let v = units[i];
    if (v === active || scale >= 1.9) jump(v);
    select(v);
  };
  $("roster").append(b);
}
$("config").onclick = () => {
  rate = 0;
  ui();
  for (let k in options) $(k + "Type").value = options[k];
  $("setup").showModal();
};
$("apply").onclick = () => {
  for (let k in options) options[k] = $(k + "Type").value;
  $("setup").close();
  start();
};
function start() {
  resetGame();
  $("mission").textContent = tiles.fort[0] + "을 지켜라";
  cacheKey = "";
  hover = inspect = null;
  until = 0;
  scale = 1;
  layer = false;
  resize();
  paint();
  ui();
}
let last = 0,
  up = 0;
function loop(now) {
  let dt = Math.min(0.2, (now - last) / 1000) * rate,
    old = flood;
  last = now;
  while (dt > 0) {
    let t = Math.min(dt, 0.05);
    tick(t);
    dt -= t;
  }
  if (old !== flood) paint();
  if (now - up > 120) {
    ui();
    up = now;
  }
  draw(now);
  requestAnimationFrame(loop);
}
onresize = resize;
start();
requestAnimationFrame(loop);
