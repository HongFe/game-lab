const $ = (id) => document.getElementById(id),
  cv = $("field"),
  c = cv.getContext("2d"),
  land = document.createElement("canvas"),
  g = land.getContext("2d"),
  mini = $("mini").getContext("2d"),
  X = (u) => (u.x + 0.5) * T,
  Y = (u) => (u.y + 0.5) * T;
let seed,
  random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function shape(a, p, color, stroke, w = 1) {
  a.beginPath();
  p.forEach(([x, y], i) => (i ? a.lineTo(x, y) : a.moveTo(x, y)));
  if (color) {
    a.closePath();
    a.fillStyle = color;
    a.fill();
  }
  if (stroke) {
    a.strokeStyle = stroke;
    a.lineWidth = w;
    a.stroke();
  }
}
function oval(a, x, y, rx, ry, col) {
  a.fillStyle = col;
  a.beginPath();
  a.ellipse(x, y, rx, ry, 0, 0, 7);
  a.fill();
}
function rect(a, x, y, w, h, col) {
  a.fillStyle = col;
  a.fillRect(x, y, w, h);
}
function flag(a, x, y, col, h = 30) {
  shape(
    a,
    [
      [x, y],
      [x, y - h],
    ],
    null,
    "#4d3827",
    1.6,
  );
  shape(
    a,
    [
      [x, y - h],
      [x + 17, y - h + 3],
      [x + 14, y - h + 8],
      [x + 17, y - h + 13],
      [x, y - h + 11],
    ],
    col,
    "#fce499",
    1,
  );
  oval(a, x + 7, y - h + 6, 2, 2, "#ffdc97");
}
function roof(a, x, y, s, cl = "#344c52") {
  a.save();
  a.translate(x, y);
  a.scale(s, s);
  rect(a, -12, -10, 24, 12, "#f2d8a1");
  rect(a, 3, -10, 9, 12, "#b98d57");
  rect(a, -8, -7, 6, 9, "#624530");
  shape(
    a,
    [
      [-17, -10],
      [-9, -19],
      [10, -19],
      [17, -10],
      [0, -7],
    ],
    cl,
    "#413932",
  );
  for (let i = -3; i <= 3; i++)
    shape(
      a,
      [
        [i * 3, -18],
        [i * 4, -10],
      ],
      null,
      "#ffffff50",
    );
  shape(
    a,
    [
      [-12, -21],
      [-9, -19],
      [9, -19],
      [12, -21],
    ],
    null,
    "#dca958",
    1.5,
  );
  a.restore();
}
function paint() {
  seed = 611;
  land.width = W * 2;
  land.height = H * 2;
  g.scale(2, 2);
  rect(g, 0, 0, W, H, "#a7bc74");
  map.forEach((t, i) => {
    let { x, y } = pt(i);
    if (["plain", "river", "sand", "forest", "rock", "ford"].includes(t))
      return;
    rect(g, x * T, y * T, T, T, tiles[t][1]);
  });
  for (let i = 0; i < 3200; i++) {
    let x = random() * W,
      y = random() * H;
    let t = map[key(Math.floor(x / T), Math.floor(y / T))];
    if (["plain", "forest", "sand"].includes(t))
      oval(
        g,
        x,
        y,
        random() * 41,
        random() * 23,
        random() > 0.45 ? "#f6de7620" : "#3066571c",
      );
  }
  // Interpolate the banks between cell centres, retaining the logical crossing tiles.
  let river = [];
  for (let j = 0; j <= H; j += 3) {
    let row = Math.max(0, j / T - 0.5),
      l = Math.floor(row),
      f = row - l;
    let x =
      (riverX(l) * (1 - f) + riverX(Math.min(NY - 1, l + 1)) * f + 0.5) * T;
    river.push([x + Math.sin(j * 0.075) * 2, j]);
  }
  g.lineJoin = "round";
  for (let [size, color] of [
    [221, "#b5b776"],
    [178, "#bfc17e"],
    [129, "#d3c583"],
    [108, "#efda99"],
    [102, "#9cd5bd"],
    [94, "#56a3a7"],
    [72, "#4495a4"],
    [49, "#39889b"],
  ])
    shape(g, river, null, color, size);
  for (let [x, y] of river) {
    for (let side of [-1, 1]) {
      let b = x + side * (56 + random() * 43);
      if (random() < 0.15)
        oval(g, b, y, random() * 5 + 1, random() * 3 + 1, "#847b5480");
      if (random() < 0.45)
        for (let j = -1; j <= 1; j++)
          shape(
            g,
            [
              [b + j * 2, y],
              [b + j * 4, y - random() * 8],
            ],
            null,
            "#64724299",
            1.5,
          );
    }
  }
  for (let y of [8, 21]) {
    let x = riverX(y) * T;
    rect(g, x - 3 * T, y * T, 2 * T, T, "#dbbd83");
    rect(g, x + 2 * T, y * T, 2 * T, T, "#dbbd83");
    if (y === 8) rect(g, x - T, y * T, 3 * T, T, flood ? "#428a97" : "#86c7b5");
  }
  for (let i = 0; i < NY; i++) {
    if (i === 8 || Math.abs(i - 21) <= 2) continue;
    oval(g, (ridge(i) + 0.5) * T, (i + 0.5) * T, 86, 19, "#6e8360");
  }
  for (let i = 0; i < 26000; i++) {
    let x = random() * W,
      y = random() * H;
    shape(
      g,
      [
        [x, y],
        [x + random() * 5, y - 2],
      ],
      null,
      random() < 0.5 ? "#ffffff30" : "#2a421e28",
    );
  }
  map.forEach((t, i) => {
    let p = pt(i),
      x = X(p),
      y = Y(p);
    g.save();
    g.translate(x, y);
    if (t === "river" || t === "ford" || (t === "sand" && flood)) {
      if (t === "sand") rect(g, -16, -16, 32, 32, "#548d8877");
      if (t === "ford" && flood) rect(g, -16, -16, 32, 32, "#377b8f");
      for (let j = 0; j < 10; j++) {
        let a = random() * 29 - 15,
          b = random() * 30 - 15;
        shape(
          g,
          [
            [a, b],
            [a + 2, b + 4],
            [a + 1, b + 7],
          ],
          null,
          "#dbffea69",
        );
      }
      if (t === "ford" && !flood)
        for (let j = -2; j <= 2; j++)
          oval(g, j * 7, random() * 8 - 4, 3, 2, "#e4d7a8");
    }
    if (t === "road" || t === "alley" || t === "pass") {
      for (let j of [-6, 6])
        shape(
          g,
          [
            [-16, j],
            [16, j],
          ],
          null,
          "#76572c3c",
          1.4,
        );
      if (t === "pass")
        for (let j = 0; j < 5; j++)
          shape(
            g,
            [
              [-13 + j * 6, -10],
              [-13 + j * 6, 10],
            ],
            null,
            "#fbe6b986",
            2,
          );
    }
    if (t === "bridge") {
      for (let j = -16; j < 16; j += 8) rect(g, j, -16, 7, 32, "#eee0bb");
      for (let j of [-16, 12]) {
        rect(g, -16, j, 32, 4, "#735c4a");
        rect(g, -16, j, 32, 2, "#f5d8a5");
      }
    }
    if (t === "forest")
      for (let j = 0; j < 12; j++) {
        let a = random() * 31 - 15,
          b = j * 2.6 - 12,
          h = 12 + random() * 15;
        oval(g, a + 3, b, 9, 4, "#253b2d55");
        rect(g, a - 1, b - 5, 2, 6, "#573b25");
        shape(
          g,
          [
            [a - 8, b - 4],
            [a - 4, b - 10],
            [a - 6, b - 9],
            [a, b - h],
            [a + 7, b - 9],
            [a + 4, b - 10],
            [a + 8, b - 4],
            [a, b - 2],
          ],
          "#225544",
        );
        shape(
          g,
          [
            [a - 8, b - 4],
            [a - 4, b - 10],
            [a - 6, b - 9],
            [a, b - h],
            [a, b - 10],
            [a - 2, b - 8],
            [a, b - 7],
          ],
          j % 2 ? "#62874a" : "#81a954",
        );
      }
    if (t === "rock") {
      let h = map[i - NX] === "pass" ? 16 : 18 + random() * 46;
      if (Math.abs(p.x - ridge(p.y)) === 2) h *= 0.68;
      g.translate(random() * 11 - 5, random() * 8 - 4);
      g.scale(0.93 + random() * 0.36, 1);
      shape(
        g,
        [
          [-21, 13],
          [-12, -h * 0.52],
          [-4, -h],
          [8, -h * 0.48],
          [21, 16],
          [0, 18],
        ],
        "#627064",
        "#586056",
      );
      shape(
        g,
        [
          [-21, 13],
          [-12, -h * 0.52],
          [-4, -h],
          [-2, -h * 0.36],
          [-7, -7],
          [-6, 7],
        ],
        "#b9b794",
      );
      shape(
        g,
        [
          [-4, -h],
          [8, -h * 0.48],
          [21, 16],
          [8, 8],
          [2, -h * 0.4],
        ],
        "#435a50",
      );
      shape(
        g,
        [
          [-11, -h * 0.55],
          [-4, -h],
          [2, -h * 0.74],
          [-3, -h * 0.78],
        ],
        "#ece0be",
      );
    }
    if (t === "house") {
      rect(g, -15, -6, 32, 21, "#68422955");
      roof(
        g,
        0,
        10 + random() * 4,
        0.72 + random() * 0.34,
        random() > 0.45 ? "#4b5653" : "#874d34",
      );
      if (i % 5 === 0) flag(g, 9, 5, "#ba5132", 20);
    }
    g.restore();
  });
  g.save();
  g.translate(X(base), Y(base));
  let stone = options.fort === "stone";
  rect(g, -49, -49, 98, 98, stone ? "#3c5056" : "#886239");
  rect(g, -48, -48, 96, 96, stone ? "#c0cdca" : "#e5c286");
  rect(g, -37, -37, 74, 74, stone ? "#809698" : "#b69865");
  for (let j = -46; j <= 46; j += 6)
    for (let a of [-1, 1]) {
      rect(g, j, a * 44, 4, 3, stone ? "#5e7076" : "#977447");
      rect(g, a * 44, j, 3, 4, stone ? "#5e7076" : "#977447");
    }
  for (let i = -1; i <= 1; i++)
    for (let j of [-1, 1]) roof(g, i * 34, j * 37 + 3, 0.91);
  roof(g, 0, 10, 1.75);
  roof(g, 0, -9, 1.18);
  flag(g, 0, -30, "#136399", 26);
  g.restore();
}
function soldier(a, k, col, face, step, leader) {
  a.save();
  a.scale(face, 1);
  oval(a, 0, 1, k === "horse" ? 10 : 6, 3, "#1e2a3066");
  if (k === "cart") {
    rect(a, -11, -10, 19, 9, "#693f25");
    rect(a, -12, -9, 22, 4, "#d99547");
    for (let i of [-7, 5]) {
      oval(a, i, 0, 4, 4, "#433127");
      oval(a, i, 0, 2, 2, "#dbbc76");
      oval(a, i, -11, 5, 4, "#ffdc88");
    }
    rect(a, -2, -15, 3, 10, col);
    a.restore();
    return;
  }
  for (let j of [-1, 1])
    shape(
      a,
      [
        [j * 2, -6],
        [j * (2 + step), 0],
      ],
      null,
      "#242c30",
      2,
    );
  if (k === "horse") {
    oval(a, 0, -6, 9, 4, "#744730");
    shape(
      a,
      [
        [3, -6],
        [7, -15],
        [13, -12],
        [13, -9],
        [9, -10],
        [8, -5],
      ],
      "#8e5a36",
      "#4d3324",
    );
    rect(a, -7, -9, 10, 5, col);
    a.translate(0, -6);
  }
  a.translate(0, Math.abs(step) * -0.5);
  shape(
    a,
    [
      [-3, -11],
      [-5, -4],
      [4, -4],
      [3, -11],
    ],
    col,
    "#132a35",
    0.8,
  );
  oval(a, 0, -13, 3.3, 3.5, "#efbb83");
  oval(a, -0.5, -15, 3.9, 2.9, leader ? "#f6cb55" : "#334657");
  rect(a, -4, -15, 8, 1.4, leader ? "#f6cb55" : col);
  if (k === "guard") {
    rect(a, 0, -10, 7, 9, "#e3b963");
    rect(a, 1, -9, 5, 7, col);
    oval(a, 3.5, -6, 1.4, 1.4, "#ffd98b");
  }
  if (k === "bow")
    shape(
      a,
      [
        [4, -14],
        [8, -8],
        [4, -2],
        [4, -14],
      ],
      null,
      "#704329",
      1.25,
    );
  if (leader) flag(a, -4, -6, col, 22);
  a.restore();
}
function portrait(u) {
  let a = $("portrait").getContext("2d"),
    t = troops[u.k],
    old = u.k === "guard" || u.k === "cart";
  a.save();
  a.translate(72, 76);
  rect(a, -75, -80, 150, 160, "#152b37");
  oval(a, 0, -5, 61, 61, t.color + "55");
  oval(a, 0, 6, 42, 56, "#162533");
  oval(a, 0, 69, 72, 38, t.color);
  shape(
    a,
    [
      [-40, 30],
      [0, 67],
      [40, 30],
      [16, 76],
      [-18, 76],
    ],
    "#253b4a",
    "#eac270",
    4,
  );
  shape(
    a,
    [
      [-29, -25],
      [26, -25],
      [27, 9],
      [15, 26],
      [0, 34],
      [-23, 20],
    ],
    "#edbc87",
  );
  shape(
    a,
    [
      [7, -24],
      [26, -22],
      [27, 9],
      [14, 26],
      [1, 33],
      [13, 12],
    ],
    "#d7986f",
  );
  for (let i of [-1, 1]) {
    shape(
      a,
      [
        [i * 5, -4],
        [i * 21, -10],
      ],
      null,
      "#332426",
      4,
    );
    oval(a, i * 12, 1, 3, 2.5, "#19202a");
  }
  shape(
    a,
    [
      [-6, 17],
      [7, 17],
    ],
    null,
    "#853f35",
    2,
  );
  if (old)
    shape(
      a,
      [
        [-27, 8],
        [0, 24],
        [26, 8],
        [16, 36],
        [0, 54],
        [-17, 34],
      ],
      u.k === "guard" ? "#abb5b2" : "#202c30",
    );
  shape(
    a,
    [
      [-37, -10],
      [-30, -42],
      [0, -60],
      [30, -42],
      [37, -10],
      [0, -20],
    ],
    "#27465a",
    "#e4b668",
    4,
  );
  shape(
    a,
    [
      [-9, -26],
      [0, -49],
      [9, -26],
      [0, -14],
    ],
    t.color,
    "#f7c566",
    3,
  );
  a.restore();
}
