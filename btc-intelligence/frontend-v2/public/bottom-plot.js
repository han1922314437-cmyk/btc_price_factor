const { start, d, events } = window.studyData;
const $ = (s) => document.getElementById(s),
  N = d.length - 1,
  date = (i) =>
    new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
  usd = (v) =>
    v == null
      ? "—"
      : "$" +
        v.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
  names = ["BTC", "亏损供应占比", "SOPR 7日均值", "MVRV"],
  colors = ["#f7931a", "#3975D5", "#D96B4B", "#8958C5"],
  threshold = [0, 50, 0.98, 0.8],
  rules = ["", "≥ 50%", "< 0.98", "< 0.8"],
  bg = ["white", "#f2f4f6", "#fff0c8", "#c0efdb"],
  fmt = (k, v) =>
    v == null ? "—" : k == 1 ? v.toFixed(2) + "%" : v.toFixed(4),
  days = [0, 1, 2, 3],
  cnt = (i) => (d[i][4] < 0 ? -1 : [0, 1, 1, 2, 1, 2, 2, 3][d[i][4]]),
  pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%";
const streak = new Uint32Array(d.length);
for (let i = 0; i < d.length; i++) {
  if (cnt(i) === 3) streak[i] = 1 + (i ? streak[i - 1] : 0);
}
let pinned = false;
let L,
  R,
  I,
  log = true,
  active = 2,
  show = [true, true, true, true, true],
  openP = [true, true, true, true],
  drag = null;
const dot = (k) => '<i class=dot style="background:' + colors[k] + '"></i>';
const latest = d.findLastIndex((r) => r[4] >= 0);
if (latest < 0) throw Error("没有完整样本");
const index = (day) =>
  Math.round((Date.parse(day) - Date.parse(start)) / 86400000);
const bottoms = ["2015-01-14", "2018-12-15", "2022-11-21"].map(index);
const records = events.map((t, j) => {
  const near = bottoms.reduce((a, b) =>
    Math.abs(t - a) < Math.abs(t - b) ? a : b,
  );
  const delta = t - near,
    special = date(t).startsWith("2020-03");
  const scored = t >= index("2015-01-01") && !special;
  const hit = scored && Math.abs(delta) <= 30;
  const p = d[t][0],
    prices = d.slice(t, t + 91).map((r) => r[0]);
  const full = prices.length === 91 && prices.every((v) => v > 0);
  const drop = full ? (1 - Math.min(...prices) / p) * 100 : null;
  const change = full ? (prices[90] / p - 1) * 100 : null;
  return { t, j, near, delta, scored, hit, p, drop, change, special };
});
const main = records.filter((r) => r.scored),
  hits = main.filter((r) => r.hit);
const drops = main.map((r) => r.drop).filter((v) => v != null);
const metric = (title, value, sub = "") =>
  "<div><small>" +
  title +
  "</small><strong>" +
  value +
  " <small>" +
  sub +
  "</small></strong></div>";
$("metrics").innerHTML =
  metric(
    "底部区域命中率",
    main.length ? +((100 * hits.length) / main.length).toFixed(1) + "%" : "—",
    hits.length + " / " + main.length + " 次",
  ) +
  metric(
    "覆盖熊市底部",
    new Set(hits.map((r) => r.near)).size + " / " + bottoms.length,
    "轮",
  ) +
  metric(
    "90 天平均再跌幅度",
    drops.length
      ? (drops.reduce((a, b) => a + b, 0) / drops.length).toFixed(2) + "%"
      : "—",
  ) +
  metric(
    "90 天最深跌幅",
    drops.length ? Math.max(...drops).toFixed(2) + "%" : "—",
  );
const march = index("2020-03-01"),
  counts = d.slice(march, march + 31).map((_, i) => cnt(i + march));
const peak = Math.max(...counts);
$("special").textContent =
  "单独观察 · 2020 年 3 月　" +
  (counts.includes(-1)
    ? "数据不完整"
    : "最多满足 " +
      peak +
      " / 3 项，" +
      (peak === 3 ? "达到触发条件" : "未触发")) +
  "　查看区间 →";
$("special").onclick = () => {
  active = -1;
  pinned = true;
  I = march + counts.indexOf(peak);
  L = march - 75;
  R = march + 105;
  draw();
  $("home").scrollIntoView();
};
const visibleRecords = records.filter(({ t }) => date(t) !== "2011-10-07");
$("rows").innerHTML = visibleRecords
  .map(({ t, j, p, scored, special, delta, drop, change, hit }) => {
    const timing = !scored
      ? "—"
      : delta === 0
        ? "当天"
        : (delta > 0 ? "滞后 " : "提前 ") + Math.abs(delta) + " 天";
    return `<tr onclick="focusEvent(${j});$('home').scrollIntoView()"><td><button>${date(t)}</button></td><td>${usd(p)}</td><td>${timing}</td><td>${drop == null ? "—" : pct(-drop)}</td><td>${change == null ? "—" : pct(change)}</td><td>${special ? "单列" : !scored ? "未评分" : hit ? "命中" : "未命中"}</td><td>查看区间</td></tr>`;
  })
  .join("");
for (let k = 1; k <= 3; k++)
  $("panels").insertAdjacentHTML(
    "beforeend",
    '<section class=panel><button class=row aria-expanded="true" aria-controls="p' + k + '" onclick="toggle(' +
      k +
      ')"><b>' +
      dot(k) +
      names[k] +
      "<small>阈值 " +
      rules[k] +
      '</small></b><span id="v' +
      k +
      '"></span></button><canvas id="p' +
      k +
      '" tabindex="0" aria-label="' + names[k] + ' 历史走势"></canvas></section>',
  );
function toggle(k) {
  openP[k] = !openP[k];
  $("p" + k).hidden = !openP[k];
  $("v" + k).parentElement.setAttribute("aria-expanded", String(openP[k]));
  draw();
}
function focusEvent(j) {
  active = j;
  pinned = true;
  I = events[j];
  L = Math.max(0, I - 180);
  R = Math.min(N, I + 180);
  draw();
}
function range(n) {
  active = -1;
  R = N;
  pinned = false;
  I = latest;
  L = Math.max(0, N - n + 1);
  I = Math.max(I, L);
  draw();
}
function buttons() {
  $("scales").innerHTML = ["线性", "对数"]
    .map(
      (s, j) =>
        '<button class="' +
        (+log == j ? "active" : "") +
        '" onclick="log=' +
        j +
        ';draw()">' +
        s +
        "</button>",
    )
    .join("");
  $("legend").innerHTML =
    ["", "满足 1 项", "满足 2 项", "满足 3 项", "首次触发"]
      .map((s, k) =>
        k
          ? '<button class="' +
            (show[k] ? "" : "off") +
            '" onclick="show[' +
            k +
            "]=!show[" +
            k +
            '];draw()"><i style="background:' +
            (bg[k] || "#078258;border-radius:50%") +
            '"></i>' +
            s +
            "</button>"
          : "",
      )
      .join("") +
    "<span class=hint>单击锁定日期 · 拖动平移 · Ctrl 或 ⌘ + 滚轮缩放 · 双击查看全部</span>";
  Array.from($("rows").children).forEach(
    (e, j) => (e.className = visibleRecords[j].j === active ? "sel" : ""),
  );
}
// Keep the indicator nodes mounted so arc transitions survive pointer movement.
$("flag").textContent = "";
for (const k of [1, 2, 3]) {
  $("signals").insertAdjacentHTML("beforeend", `
    <div class="signal">
      <div class="signal-name">${dot(k)}${names[k]}</div>
      <div class="reading">
        <strong id="value${k}"></strong>
        <i id="check${k}" aria-hidden="true"></i>
        <small>${rules[k]}</small>
      </div>
    </div>`);
}
function readout() {
  const n = cnt(I);
  $("count").textContent = n < 0 ? "—" : n + "/3";
  $("ring").setAttribute("aria-label", n < 0 ? "数据不完整" : "满足 " + n + " 项，共 3 项");
  $("read-date").textContent = date(I);
  $("streak").textContent = n < 0 ? "—" : streak[I] + " 天";
  $("quote").textContent = usd(d[I][0]);
  for (const k of [1, 2, 3]) {
    const v = d[I][k];
    const met = v != null && (k === 1 ? v >= threshold[k] : v < threshold[k]);
    $("arc" + k).setAttribute("class", v == null ? "unknown" : met ? "met" : "");
    $("check" + k).classList.toggle("met", met);
    const value = $("value" + k);
    value.textContent = fmt(k, v);
    value.title = v == null ? "数据缺失" : k === 1 && d[I][5] === "estimate" ? "估算" : "";
    value.setAttribute("aria-label", names[k] + " " + value.textContent + (v == null ? " 数据缺失" : met ? " 达标" : " 未达标"));
    $("v" + k).innerHTML =
      (v == null ? "数据缺失" : fmt(k, v)) + "<em>" + (openP[k] ? "−" : "+") + "</em>";
  }
}
const canv = days.map((k) => $(k ? "p" + k : "chart")),
  cache = [];
function plot(k) {
  let c = canv[k],
    w = c.clientWidth,
    h = k ? 155 : w < 600 ? 275 : 358,
    W = w - 78,
    H = h - 33,
    s = devicePixelRatio || 1,
    z = document.createElement("canvas");
  z.width = c.width = w * s;
  z.height = c.height = h * s;
  c.style.height = h + "px";
  let g = z.getContext("2d");
  g.scale(s, s);
  let dx = (W - 10) / (R - L),
    x = (i) => 10 + (i - L) * dx,
    a = d
      .slice(L, R + 1)
      .map((r) => r[k])
      .filter((v) => v != null),
    useLog = k === 0 ? log : k === 3 && Math.min(...a) > 0 && Math.max(...a) / Math.min(...a) > 30,
    tr = (v) => (useLog ? Math.log(v) : v);
  const empty = !a.length;
  if (k === 3) $("v3").parentElement.querySelector("small").textContent =
    "阈值 " + rules[k] + (useLog ? " · 对数" : "");
  if (k) a.push(threshold[k]);
  let lo = tr(Math.min(...a)),
    hi = tr(Math.max(...a));
  if (!a.length) {
    lo = 0;
    hi = 1;
  }
  if (hi == lo) {
    lo -= 0.1;
    hi += 0.1;
  }
  let y = (v) => H - 7 - ((tr(v) - lo) / (hi - lo)) * (H - 25);
  function line(a, b, c, e, color) {
    g.beginPath();
    g.strokeStyle = color;
    g.moveTo(a, b);
    g.lineTo(c, e);
    g.stroke();
  }
  g.font = "12px Arial";
  g.fillStyle = "#717784";
  for (let j = 0; j <= (k ? 2 : 4); j++) {
    let v = lo + ((hi - lo) * j) / (k ? 2 : 4);
    if (useLog) v = Math.exp(v);
    let yy = y(v);
    line(10, yy, W, yy, "#edf0f3");
    g.fillText(
      k
        ? v.toFixed(k == 1 ? 1 : 3) + (k == 1 ? "%" : "")
        : "$" +
            v.toLocaleString("en-US", {
              maximumFractionDigits: v < 10 ? 3 : 0,
            }),
      W + 8,
      yy + 4,
    );
  }
  g.save();
  g.beginPath();
  g.rect(10, 5, W - 10, H - 5);
  g.clip();
  for (let i = L; i <= R; i++) {
    let n = cnt(i),
      b = x(i) - dx / 2;
    if (!k && n > 0 && show[n]) {
      g.fillStyle = bg[n];
      g.fillRect(b, 5, Math.max(dx + 0.45, 1), H - 5);
    }
    if ((!k && n < 0) || d[i][k] == null) {
      g.fillStyle = "#f6f6f7";
      g.fillRect(b, 5, dx + 0.4, H - 5);
      if (i % Math.max(1, Math.round(7 / dx)) == 0)
        line(b, H, b - H, 0, "#e1e4e9");
    }
  }
  if (k) {
    const limit = threshold[k], baseline = y(limit);
    // Close each uninterrupted segment against the threshold, then clip
    // the path to its qualifying side. The stroke uses the same vertices.
    g.save();
    g.beginPath();
    if (k === 1) g.rect(10, 5, W - 10, baseline - 5);
    else g.rect(10, baseline, W - 10, H - baseline);
    g.clip();
    g.fillStyle = colors[k];
    g.globalAlpha = 0.18;
    let i = L;
    while (i <= R) {
      if (d[i][k] == null) { i++; continue; }
      g.beginPath();
      g.moveTo(x(i), baseline);
      while (i <= R && d[i][k] != null) {
        g.lineTo(x(i), y(d[i][k]));
        i++;
      }
      g.lineTo(x(i - 1), baseline);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.setLineDash([4, 4]);
    line(10, baseline, W, baseline, "#8c929b");
    g.setLineDash([]);
    if (empty) {
      g.fillStyle = "#626b78";
      g.fillText("此区间数据缺失", 20, 24);
    }
  }
  g.beginPath();
  let start = true;
  for (let i = L; i <= R; i++) {
    let v = d[i][k];
    if (v == null) {
      start = true;
      continue;
    }
    g[start ? "moveTo" : "lineTo"](x(i), y(v));
    start = false;
  }
  g.lineJoin = "round";
  g.lineWidth = k ? 1.5 : 2.3;
  g.strokeStyle = colors[k];
  g.stroke();
  g.restore();
  if (!k && show[4])
    for (let t of events)
      if (t >= L && t <= R) {
        let yy = y(d[t][0]);
        g.fillStyle = "#087957";
        g.beginPath();
        g.arc(x(t), yy, 6, 0, 7);
        g.fill();
        g.strokeStyle = "white";
        g.lineWidth = 2;
        g.stroke();
        if (t === events[active]) {
          line(x(t), yy - 6, x(t), yy - 30, "#087957");
          let b = Math.min(W - 101, Math.max(10, x(t) - 49));
          g.fillRect(b, yy - 52, 99, 23);
          g.fillStyle = "white";
          g.fillText("首次触发 " + date(t).slice(5), b + 8, yy - 36);
        }
      }
  g.fillStyle = "#737985";
  let m = Math.max(2, Math.floor(W / 125));
  for (let j = 0; j <= m; j++) {
    let i = Math.round(L + (j * (R - L)) / m);
    g.textAlign = j == 0 ? "left" : j == m ? "right" : "center";
    g.fillText(date(i).slice(...(R - L > 500 ? [0, 7] : [5])), x(i), h - 10);
  }
  cache[k] = { z, s, x, y, H, dx };
}
function paint() {
  readout();
  days.forEach((k) => {
    if (!openP[k]) return;
    let { z, s, x, y, H } = cache[k],
      g = canv[k].getContext("2d");
    g.clearRect(0, 0, z.width, z.height);
    g.drawImage(z, 0, 0);
    g.save();
    g.scale(s, s);
    g.setLineDash(pinned ? [] : [4, 4]);
    g.lineWidth = pinned ? 2 : 1;
    g.strokeStyle = pinned ? "#1769ff" : "#79828d";
    g.beginPath();
    g.moveTo(x(I), 5);
    g.lineTo(x(I), H);
    g.stroke();
    if (d[I][k] != null) {
      g.beginPath();
      g.arc(
        x(I),
        y(d[I][k]),
        !k && show[4] && events.includes(I) ? 5 : 4,
        0,
        7,
      );
      g.fillStyle = colors[k];
      g.fill();
    }
    if (!k && pinned) {
      const left = Math.max(10, Math.min(x(I) - 46, canv[k].clientWidth - 170));
      g.fillStyle = "#1949df";
      g.beginPath();
      g.roundRect(left, 10, 92, 24, 4);
      g.fill();
      g.fillStyle = "#fff";
      g.font = "12px Arial";
      g.textAlign = "center";
      g.fillText(date(I), left + 46, 26);
    }
    g.restore();
  });
}
function draw() {
  buttons();
  days.forEach((k) => {
    if (openP[k]) plot(k);
  });
  paint();
}
function move(l, size) {
  L = Math.max(0, Math.min(N - size, Math.round(l)));
  R = L + size;
  if (I < L || I > R) pinned = false;
  I = Math.max(L, Math.min(I, R));
  active = -1;
  draw();
}
canv.forEach((c, k) => {
  let pos = (e) =>
    Math.max(
      L,
      Math.min(
        R,
        Math.round(
          (e.clientX - c.getBoundingClientRect().left - 10) / cache[k].dx + L,
        ),
      ),
    );
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, left: L, moved: false };
  };
  c.onpointermove = (e) => {
    if (drag) {
      if (Math.abs(drag.x - e.clientX) > 4) drag.moved = true;
      if (drag.moved) move(drag.left + (drag.x - e.clientX) / cache[k].dx, R - L);
    } else if (!pinned && I !== pos(e)) {
      I = pos(e);
      paint();
    }
  };
  c.onpointerup = (e) => {
    if (drag && !drag.moved && Math.abs(drag.x - e.clientX) <= 4) {
      I = pos(e);
      pinned = true;
      paint();
    }
    drag = null;
  };
  c.onlostpointercapture = c.onpointercancel = () => (drag = null);
  c.ondblclick = () => range(9999);
  c.onwheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    let i = pos(e),
      size = Math.max(
        14,
        Math.min(N, Math.round((R - L) * (e.deltaY > 0 ? 1.25 : 0.8))),
      );
    move(i - ((i - L) * size) / (R - L), size);
  };
  c.onkeydown = (e) => {
    if (e.key === "Escape") {
      pinned = false;
      paint();
    }
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      pinned = true;
      I = Math.min(R, Math.max(L, I + (e.key == "ArrowLeft" ? -1 : 1)));
      paint();
    }
  };
});
window.onresize = draw;
range(9999);
