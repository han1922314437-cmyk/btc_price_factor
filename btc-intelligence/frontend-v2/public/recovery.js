import { studyStats } from "./recovery-stats.mjs";
const $ = (id) => document.getElementById(id);
async function load() {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))
    throw Error("本机研究数据仅在本地提供");
  const response = await fetch("/data/local/series/recovery.json", {
    cache: "no-store",
  });
  if (!response.ok) throw Error("复苏数据尚未生成，请稍后重试");
  study(await response.json());
}
load().catch((e) => {
  console.error(e);
  $("flag").textContent = e.message;

  document
    .querySelectorAll("main > :not(.top)")
    .forEach((el) => (el.style.display = "none"));
});

function study({ start, data: d, events, config: cfg }) {
  const N = d.length - 1,
    specs = cfg.signals,
    total = specs.length,
    [short, long] = cfg.horizons;
  const days = Array.from({ length: total + 1 }, (_, k) => k),
    colors = ["#F7931A", ...specs.map((s) => s.color)];
  const date = (i) =>
    new Date(Date.parse(start) + 86400000 * i).toISOString().slice(0, 10);
  const format = (v, digits = 2) =>
    v == null
      ? "—"
      : v.toLocaleString("en-US", {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        });
  const usd = (v) => (v == null ? "—" : "$" + format(v));
  const pct = (v) => (v == null ? "—" : format(v * 100) + "%");
  const fmt = (k, v) =>
    v == null
      ? "—"
      : k === 7
        ? pct(v)
        : k === 8 || k === 3
          ? format(v, 0)
          : format(v, 4);
  const stats = studyStats(d, events, cfg.horizons);
  const bg = ["#fff", "#E5F5EE", "#C2EBD9"],
    marker = "#087D60";
  const show = [true, true, true, true, true],
    openP = days.map(() => true),
    cache = [];
  let L = 0,
    R = N,
    I = N,
    active = -1,
    pinned = false,
    log = true;
  const count = (r) => r[12].filter(Boolean).length;
  const bucket = (r) =>
    r[13] == null ? 3 : !r[13] ? 0 : count(r) >= cfg.strong ? 2 : 1;
  const rule = (s, k) =>
    k === 1
      ? "BTC > 实现价"
      : k === 2
        ? "BTC > MA" + s.window
        : k === 3
          ? "MA" + s.short + " > MA" + s.window
          : (k === 4 ? "Z > " : "> ") +
            s.threshold +
            (k === 7 ? "%" : k === 8 ? " BTC" : "");
  const panels = [
    "BTC / Realized Price",
    "BTC / MA" + specs[1].window,
    "活跃地址数量",
    "矿工手续费 Z-Score",
    "aSOPR",
    "已实现盈亏比",
    "RHODL 动量",
    "盈利供应量 " + specs[7].lag + " 日变化",
  ];
  const dot = (k) => '<i class="dot" style="background:' + colors[k] + '"></i>';
  const groups = cfg.groups.map((name, j) => {
    const section = document.createElement("details");
    section.open = true;
    section.className = "dimension";
    section.innerHTML = "<summary>" + name + "</summary>";
    $("panels").appendChild(section);
    section.ontoggle = () => {
      openP[j * 2 + 1] = openP[j * 2 + 2] = section.open;
      draw();
    };
    return section;
  });
  specs.forEach((s, j) => {
    const k = j + 1;
    $("count").parentElement.insertAdjacentHTML(
      "beforeend",
      '<i id="seg' +
        k +
        '" style="transform:rotate(' +
        ((j + 0.5) * 360) / total +
        'deg)"></i>',
    );
    $("signals").insertAdjacentHTML(
      "beforeend",
      `<div class="signal"><div class="signal-name">${dot(k)}${s.name}</div><div class="reading"><strong id="val${k}"></strong><i aria-hidden="true" id="ok${k}"></i><small>${rule(s, k)}</small></div></div>`,
    );
    groups[Math.floor(j / 2)].insertAdjacentHTML(
      "beforeend",
      `<section class="panel"><div class="row"><b>${dot(k)}${panels[j]}<small>${
        k === 3
          ? rule(s, k) + " · 灰线 MA" + s.window
          : "阈值 > " + s.threshold + (k === 7 ? "%" : k === 8 ? " BTC" : "")
      }</small></b><span id="v${k}"></span></div><canvas id="p${k}" tabindex="0" aria-label="${panels[j]}"></canvas></section>`,
    );
  });
  const canv = days.map((k) => $(k ? "p" + k : "chart"));
  $("expand").onclick = () => {
    const open = groups.some((g) => !g.open);
    groups.forEach((g) => (g.open = open));
  };
  $("explain").textContent =
    "当 " +
    total +
    " 个指标中至少 " +
    cfg.minimum +
    " 个同时满足时，市场进入复苏观察区间。达标越多，说明改善涉及的维度越广，不能直接换算为复苏概率。";
  $("policy").textContent =
    `从明确不足 ${cfg.minimum} 项变为至少 ${cfg.minimum} 项时记录首次触发，之后 ${cfg.cooldown} 天内不重复提醒。已达标数加上缺失数仍不足 ${cfg.minimum} 时判为未触发。其余无法判定的日期保留上次明确状态，不产生新提醒。灰色虚线圆弧代表缺失，深浅绿色仅区分达标数量。`;
  const missingDays = d.filter((row) => row[13] == null).length;
  $("coverage").innerHTML =
    `<p>${date(0)} 至 ${date(N)} 共 ${d.length} 天，其中 ${missingDays} 天无法确定复苏状态。下表按每项可判断的日期统计，区间内缺失天数不包括预热期和末尾未发布的日期。</p>` +
    "<table><thead><tr><th>指标可判断范围</th><th>首次</th><th>最近</th><th>区间内缺失天数</th></tr></thead><tbody>" +
    specs
      .map((s, j) => {
        const valid = d
          .map((r, i) => (r[12][j] == null ? null : i))
          .filter(Number.isFinite);
        return (
          "<tr><td>" +
          s.name +
          "</td>" +
          (valid.length
            ? "<td>" +
              date(valid[0]) +
              "</td><td>" +
              date(valid.at(-1)) +
              "</td><td>" +
              (valid.at(-1) - valid[0] + 1 - valid.length) +
              "</td>"
            : '<td colspan="3">暂无数据</td>') +
          "</tr>"
        );
      })
      .join("") +
    "</tbody></table>";
  $("metrics").innerHTML = [
    ["历史触发次数", events.length + " 次"],
    [short + " 天正收益率", pct(stats.early)],
    ["平均后续下跌空间", pct(stats.avg)],
    ["历史最深后续跌幅", pct(stats.worst)],
    [long + " 天正收益率", pct(stats.late)],
  ]
    .map(
      ([title, v]) =>
        "<div><small>" + title + "</small><strong>" + v + "</strong></div>",
    )
    .join("");
  $("samples").textContent =
    `${short} 天收益样本 ${stats.samples[0]} 次 · ${long} 天收益样本 ${stats.samples[1]} 次 · ${short} 天跌幅样本 ${stats.samples[2]} 次`;
  $("columns").innerHTML = [
    "首次触发日期",
    "BTC 价格",
    "满足项数",
    "连续满足",
    short + " 天最大跌幅",
    short + " 天涨跌",
    long + " 天涨跌",
    "",
  ]
    .map((t) => "<th>" + t + "</th>")
    .join("");
  for (const r of stats.records.slice().reverse()) {
    const row = $("rows").insertRow();
    row.id = "event" + r.j;
    row.innerHTML = [
      date(r.t),
      usd(r.price),
      r.count + "/" + total,
      r.length + " 天" + (r.ongoing ? "（至今）" : ""),
      pct(r.drop),
      pct(r.early),
      pct(r.late),
      "<button>查看区间</button>",
    ]
      .map((v) => "<td>" + v + "</td>")
      .join("");
    row.onclick = () => {
      I = r.t;
      active = r.j;
      L = Math.max(0, I - long);
      R = Math.min(N, I + long);
      pinned = true;
      openP.fill(true);
      groups.forEach((g) => (g.open = true));
      draw();
      $("home").scrollIntoView();
    };
  }
  function readout() {
    const row = d[I],
      n = count(row),
      missing = row[12].filter((v) => v == null).length;
    $("flag").textContent =
      (row[13] == null
        ? "数据不足，无法判断"
        : row[13]
          ? "复苏信号已触发"
          : "复苏条件不足") + (missing ? " · 缺 " + missing + " 项" : "");
    $("flag").classList.toggle("on", !!row[13]);
    $("total").textContent = $("count").textContent = n + "/" + total;
    $("count").parentElement.setAttribute(
      "aria-label",
      n + " 项满足，" + missing + " 项缺失",
    );
    $("read-date").textContent = date(I);
    $("quote").textContent = usd(row[0]);
    $("streak").textContent = row[14] == null ? "—" : row[14] + " 天";
    specs.forEach((s, j) => {
      const k = j + 1,
        state = row[12][j],
        value = row[k];
      $("seg" + k).className = state == null ? "gap" : state ? "pass" : "";
      $("ok" + k).classList.toggle("met", !!state);
      $("val" + k).textContent = k < 3 ? usd(row[k + 9]) : fmt(k, value);
      $("val" + k).title =
        k === 3
          ? `MA${specs[2].short} / MA${specs[2].window}：` +
            fmt(3, value) +
            " / " +
            fmt(3, row[9])
          : k === 8
            ? "单位 BTC"
            : panels[j];
      $("v" + k).textContent =
        k === 3
          ? `MA${specs[2].short} ` +
            fmt(k, value) +
            `　MA${specs[2].window} ` +
            fmt(k, row[9])
          : value == null
            ? "数据缺失"
            : fmt(k, value) + (k === 8 ? " BTC" : "");
    });
  }
  function buttons() {
    $("expand").textContent = groups.every((g) => g.open)
      ? "全部收起"
      : "全部展开";
    $("scales").replaceChildren(
      ...["线性", "对数"].map((s, j) => {
        const b = document.createElement("button");
        b.textContent = s;
        b.classList.toggle("active", !!j === log);
        b.onclick = () => {
          log = !!j;
          draw();
        };
        return b;
      }),
    );
    $("legend").replaceChildren(
      ...[
        cfg.minimum + "～" + (cfg.strong - 1) + " 项",
        cfg.strong + "～" + total + " 项",
        "数据不足",
        cfg.id + " 首次触发",
      ].map((s, j) => {
        const k = j + 1,
          b = document.createElement("button");
        b.classList.toggle("off", !show[k]);
        b.setAttribute("aria-pressed", String(show[k]));
        b.innerHTML =
          (k === 3
            ? '<i class="hatch"></i>'
            : '<i style="background:' +
              (bg[k] || marker + ";border-radius:50%") +
              '"></i>') + s;
        b.onclick = () => {
          show[k] = !show[k];
          draw();
        };
        return b;
      }),
    );
    $("legend").insertAdjacentHTML(
      "beforeend",
      '<span class="hint">单击锁定日期 · 拖动平移 · Ctrl 或 ⌘ + 滚轮缩放 · 双击查看全部</span>',
    );
    document.querySelector("#rows .sel")?.classList.remove("sel");
    if (active >= 0) $("event" + active).classList.add("sel");
  }
  function plot(k) {
    const c = canv[k],
      w = c.clientWidth,
      h = k ? 155 : w < 600 ? 275 : 358,
      s = devicePixelRatio || 1;
    const W = w - 78,
      H = h - 33,
      dx = (W - 10) / (R - L),
      x = (i) => 10 + (i - L) * dx;
    const z = document.createElement("canvas");
    z.width = c.width = w * s;
    z.height = c.height = h * s;
    c.style.height = h + "px";
    const g = z.getContext("2d");
    g.scale(s, s);
    const ref = (i) => (k === 3 ? d[i][9] : specs[k - 1].threshold);
    const values = d
      .slice(L, R + 1)
      .map((r) => r[k])
      .filter(Number.isFinite);
    if (k === 3)
      values.push(
        ...d
          .slice(L, R + 1)
          .map((r) => r[9])
          .filter(Number.isFinite),
      );
    const empty = !values.length;
    if (k && k !== 3) values.push(ref(L));
    if (empty) values.push(0, 1);
    const lo = Math.min(...values),
      hi = Math.max(...values);
    const logged = k === 0 ? log && lo > 0 : lo > 0 && hi / lo > 30;
    const logReturn = k === 7 && lo > -1 && hi > 5;
    const tr = logReturn ? Math.log1p : logged ? Math.log : (v) => v;
    const floor = tr(lo) - (hi === lo ? 0.1 : 0),
      span = tr(hi) - floor || 1;
    const y = (v) => H - 7 - ((tr(v) - floor) / span) * (H - 25);
    cache[k] = { z, s, x, y, H, dx };
    function line(a, b, c, e, color) {
      g.beginPath();
      g.strokeStyle = color;
      g.moveTo(a, b);
      g.lineTo(c, e);
      g.stroke();
    }
    g.font = "12px Arial";
    g.fillStyle = "#717784";
    const steps = k ? 2 : 4;
    for (let j = 0; j <= steps; j++) {
      const step = floor + (span * j) / steps,
        v = logReturn ? Math.expm1(step) : logged ? Math.exp(step) : step,
        yy = y(v);
      line(10, yy, W, yy, "#edf0f3");
      let label =
        k === 7
          ? pct(v)
          : Math.abs(v) >= 1e6
            ? format(v / 1e6, 2) + "M"
            : Math.abs(v) >= 1000 && k
              ? format(v / 1000, 1) + "k"
              : format(v, k ? 3 : v < 10 ? 3 : 0);
      g.fillText((k ? "" : "$") + label, W + 6, yy + 4, 70);
    }
    if (k)
      canv[k].previousElementSibling.querySelector("small").dataset.scale =
        logReturn ? " · 对数（1 + 动量）" : logged ? " · 对数" : "";
    g.save();
    g.beginPath();
    g.rect(10, 5, W - 10, H - 5);
    g.clip();
    const missing = (i) =>
      k ? (d[i][k] == null || ref(i) == null ? 3 : 0) : bucket(d[i]);
    for (let i = L; i <= R;) {
      const state = missing(i),
        left = x(i) - dx / 2;
      do {
        i++;
      } while (i <= R && missing(i) === state);
      if (!state || (!k && !show[state])) continue;
      const width = Math.max(1, x(i) - dx / 2 - left);
      g.fillStyle = state === 3 ? "#f5f6f7" : bg[state];
      g.fillRect(left, 5, width, H - 5);
      if (state === 3) {
        g.save();
        g.beginPath();
        g.rect(left, 5, width, H - 5);
        g.clip();
        for (let u = left; u < left + width + H; u += 7)
          line(u, H, u - H, 0, "#dfe3e7");
        g.restore();
      }
    }
    // Intersect consecutive line segments in plot coordinates, including log scales.
    if (k) {
      g.beginPath();
      for (let i = L + 1; i <= R; i++) {
        let a = d[i - 1][k],
          b = d[i][k],
          u = ref(i - 1),
          v = ref(i);
        if ([a, b, u, v].some((z) => z == null) || (a <= u && b <= v)) continue;
        let x0 = x(i - 1),
          x1 = x(i),
          y0 = y(a),
          y1 = y(b),
          r0 = y(u),
          r1 = y(v);
        if (a <= u || b <= v) {
          const t = (r0 - y0) / (r0 - y0 - (r1 - y1)),
            cross = x0 + t * dx,
            h = y0 + t * (y1 - y0);
          if (a <= u) {
            x0 = cross;
            y0 = r0 = h;
          } else {
            x1 = cross;
            y1 = r1 = h;
          }
        }
        g.moveTo(x0, r0);
        g.lineTo(x0, y0);
        g.lineTo(x1, y1);
        g.lineTo(x1, r1);
        g.closePath();
      }
      g.fillStyle = colors[k];
      g.globalAlpha = 0.18;
      g.fill();
      g.globalAlpha = 1;
      if (k !== 3) {
        g.setLineDash([4, 4]);
        line(10, y(ref(L)), W, y(ref(L)), "#8c929b");
        g.setLineDash([]);
      }
      if (empty) {
        g.fillStyle = "#626b78";
        g.fillText("此区间数据缺失", 20, 24);
      }
    }
    function curve(col, color, width) {
      g.beginPath();
      let start = true;
      for (let i = L; i <= R; i++) {
        const v = d[i][col];
        if (v == null) {
          start = true;
          continue;
        }
        g[start ? "moveTo" : "lineTo"](x(i), y(v));
        start = false;
      }
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineJoin = "round";
      g.stroke();
    }
    if (k === 3) curve(9, "#9299a3", 1.5);
    curve(k, colors[k], k ? 1.5 : 2.3);
    g.restore();
    if (!k && show[4])
      for (const i of events)
        if (i >= L && i <= R && d[i][0] != null) {
          g.beginPath();
          g.arc(x(i), y(d[i][0]), i === events[active] ? 6 : 4, 0, 2 * Math.PI);
          g.fillStyle = marker;
          g.fill();
          g.strokeStyle = "white";
          g.stroke();
        }
    g.fillStyle = "#737985";
    const ticks = Math.max(2, Math.floor(W / 125));
    for (let j = 0; j <= ticks; j++) {
      const i = Math.round(L + (j * (R - L)) / ticks);
      g.textAlign = j === 0 ? "left" : j === ticks ? "right" : "center";
      g.fillText(
        R - L > 500 ? date(i).slice(0, 7) : date(i).slice(5),
        x(i),
        h - 10,
      );
    }
  }
  function reset() {
    L = 0;
    R = N;
    I = N;
    active = -1;
    pinned = false;
    draw();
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
      if (k === 3 && d[I][9] != null) {
        g.beginPath();
        g.arc(x(I), y(d[I][9]), 4, 0, Math.PI * 2);
        g.fillStyle = "#9299a3";
        g.fill();
      }
      if (!k && pinned) {
        const left = Math.max(
          10,
          Math.min(x(I) - 46, canv[k].clientWidth - 170),
        );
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
  bindStudyInput(canv, cache, {
    bounds: () => ({ L, R, I, N, pinned }),
    select: (i, lock) => {
      I = i;
      pinned = lock;
      paint();
    },
    move,
    reset: () => reset(),
  });
  window.onresize = draw;
  reset();
}
