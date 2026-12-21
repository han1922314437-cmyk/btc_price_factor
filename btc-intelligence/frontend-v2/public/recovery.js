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

function study({
  start,
  updated,
  pullback,
  filled = {},
  data: d,
  events,
  config: cfg,
}) {
  const N = d.length - 1,
    specs = cfg.signals,
    total = specs.length,
    [short, long] = cfg.horizons;
  if (cfg.id !== "D" || !pullback)
    throw Error(
      "请在 frontend-v2 运行 python3 recovery.py --rebuild 更新复苏模型",
    );
  const Q = total + 1;
  const days = Array.from({ length: total + 2 }, (_, k) => k),
    colors = ["#F7931A", ...specs.map((s) => s.color), "#3268DC"];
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
  const pullRule = cfg.pullback,
    depth = format(pullRule.depth * 100, 0) + "%";
  const models = [
    {
      name: "深度熊市复苏",
      color: "#07835F",
      events,
      states: d.map((r) => r[15]),
    },
    { name: "阶段性回调复苏", color: "#3268DC", ...pullback },
  ];
  for (const m of models) {
    m.stats = studyStats(d, m.events, cfg.horizons);
    m.dates = m.events.map((e) => e.t);
    m.signs = m.states.flatMap((s, i) => (s.first ? [i] : []));
  }
  let selected = 0;
  const deepDates = new Set(models[0].dates);
  const blueDates = models[1].dates.filter((i) => !deepDates.has(i));
  for (const id of ["models", "historyModels"]) {
    models.forEach((m, j) => {
      const button = document.createElement("button");
      button.textContent = m.name;
      button.style.setProperty("--tone", m.color);
      button.onclick = () => {
        switchModel(j);
        draw();
      };
      $(id).append(button);
    });
  }
  const phaseNames = {
    idle: "未进入观察期",
    waiting: "等待复苏",
    sign: "出现复苏迹象",
    confirmed: "复苏确认",
    window: "复苏确认 · 观察期",
    next: "等待下一轮观察",
    unknown: "数据不足，暂无法确认",
  };
  const count = (r) => r[12].filter(Boolean).length;
  const gap = (r) => r[12].includes(null);
  // Panel 9 is the daily count, but source column 9 is the long address MA.
  const quantities = d.map((r) => (gap(r) ? null : count(r)));
  const point = (k, i) => (k === Q ? quantities[i] : d[i][k]);

  $("limit").textContent = "门槛 " + cfg.minimum + " 项";
  const show = [true, true, true, true, true, true],
    openP = days.map((k) => !k || k === Q),
    cache = [];
  const homeStart = (Date.parse("2015-07-20") - Date.parse(start)) / 86400000;
  const defaultLeft = homeStart > 0 && homeStart < N ? homeStart : 0;
  let L = defaultLeft,
    R = N,
    I = N,
    active = -1,
    pinned = false,
    log = true;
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
    section.open = false;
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
    if (j % 2 === 0)
      $("signals").insertAdjacentHTML(
        "beforeend",
        '<div class="pair"><small>' + cfg.groups[j / 2] + "</small></div>",
      );
    $("signals").lastElementChild.insertAdjacentHTML(
      "beforeend",
      `<div class="signal"><div class="signal-name">${dot(k)}${k === 4 ? "矿工手续费 Z 分数" : k === 3 ? "活跃地址（30日均值）" : k === 8 ? "盈利供应量变化（30日）" : s.name}</div><div class="reading"><strong id="val${k}"></strong><i aria-hidden="true" id="ok${k}"></i></div><small id="why${k}"></small></div>`,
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
  const canv = days.map((k) => $(k === Q ? "quantity" : k ? "p" + k : "chart"));
  $("expand").onclick = () => {
    const open = groups.some((g) => !g.open);
    groups.forEach((g) => (g.open = open));
  };
  $("policy").textContent =
    `深度熊市复苏要求近 ${cfg.lookback} 天（含当天）MVRV 曾低于 1，说明币价曾跌破市场平均成本，可过滤持续上涨中的普通波动。至少 ${cfg.minimum} 项达标代表多数指标改善，连续 ${cfg.confirm} 天可过滤短暂反弹。仅第 ${cfg.confirm} 天确认。绿色窗口含确认日共 ${cfg.cooldown} 天，不预测涨跌。再次确认须相隔超过 ${cfg.cooldown} 天，且上次确认后重新跌破成本并开始新的达标序列。达标数不代表复苏概率。`;
  $("sources").textContent = Object.entries(filled)
    .map(([k, dates]) => specs[k - 1].name + "补充 " + dates.length + " 天")
    .join(" · ");
  $("pullbackPolicy").textContent =
    `阶段性回调复苏将观察前提换成近 ${pullRule.lookback} 天内，至少有一天收盘价比当天往前 ${pullRule.peakDays} 天（含当天）的最高收盘价低 ${depth} 或更多。连续达标与冷却规则相同，上次确认后须再次满足回撤条件。两组统计独立计算，不能相加。同日确认只画绿点。黄色迹象与浅绿观察窗口跟随所选模型。`;
  function switchModel(j) {
    selected = j;
    active = -1;
    const { stats, events, states } = models[j];
    for (const id of ["models", "historyModels"])
      Array.from($(id).children).forEach((b, k) =>
        b.setAttribute("aria-pressed", String(k === j)),
      );
    $("rows").replaceChildren();
    const missingDays = states.filter((s) => s.phase === "unknown").length;
    $("coverage").innerHTML =
      `<p>${date(0)} 至 ${date(N)} 共 ${d.length} 天，其中 ${missingDays} 天无法确定复苏状态。模型更新于 ${updated.slice(0, 16).replace("T", " ")} UTC。下表按每项可判断的日期统计，区间内缺失天数不包括预热期和末尾未发布的日期。</p>` +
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
      ["历史确认次数", stats.complete + " 次"],
      [short + " 天正收益率", pct(stats.early)],
      ["平均最大再跌", pct(stats.avg)],
      ["最差最大再跌", pct(stats.worst)],
    ]
      .map(
        ([name, v]) => `<div><small>${name}</small><strong>${v}</strong></div>`,
      )
      .join("");
    $("samples").textContent =
      `完整确认 ${stats.complete} 次 · 另有 ${events.length - stats.complete} 次缺项推算，未计入汇总 · 90 天收益样本 ${stats.samples[0]} 次，跌幅样本 ${stats.samples[1]} 次`;
    $("columns").innerHTML = [
      "复苏迹象日期",
      "复苏确认日期",
      "确认日 BTC 价格",
      "30天收益率",
      "90天收益率",
      "180天收益率",
      "90天最大再跌",
      "数据完整性",
    ]
      .map((t) => "<th>" + t + "</th>")
      .join("");
    for (const r of stats.records.slice().reverse()) {
      const row = $("rows").insertRow();
      row.id = "event" + r.j;
      row.innerHTML = [
        date(r.sign),
        "<button>" + date(r.t) + "</button>",
        usd(r.price),
        pct(r.month),
        pct(r.early),
        pct(r.late),
        pct(r.drop),
        r.partial ? "缺项推算" : "完整",
      ]
        .map((v) => "<td>" + v + "</td>")
        .join("");
      row.onclick = () => {
        focus(r.t);
        $("home").scrollIntoView({ block: "start" });
      };
    }
  }
  switchModel(0);
  function focus(i) {
    I = i;
    active = models[selected].dates.indexOf(i);
    L = Math.max(0, i - short);
    R = Math.min(N, i + short);
    pinned = true;
    draw();
  }
  function readout() {
    const row = d[I],
      n = count(row),
      missing = row[12].filter((v) => v == null).length;
    const { phase, loss, window } = models[selected].states[I],
      m = cfg.minimum,
      c = cfg.confirm,
      len = row[14];
    $("phase").textContent = phaseNames[phase];
    $("flag").dataset.phase = phase;
    $("flag").innerHTML =
      phaseNames[phase] +
      (missing ? "<small>缺 " + missing + " 项</small>" : "");
    $("daily").textContent = missing
      ? `已知 ${n} 项达标 · 缺 ${missing} 项`
      : n + "/" + total;
    const msg = window
      ? "复苏信号已确认"
      : phase === "unknown"
        ? "数据不足，暂无法确认"
        : !loss
          ? "尚未进入复苏观察期"
          : phase === "next"
            ? "等待下一轮观察"
            : n < m
              ? `距离复苏门槛还差 ${m - n} 项`
              : len >= c
                ? "等待新一轮连续达标"
                : `已连续达标 ${len} 天，还需 ${c - len} 天确认`;
    const summary = document.createElement("b");
    summary.textContent = msg;
    $("progress").replaceChildren(summary);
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
      const el = $("val" + k);
      const comparison = (limit, up, down, equal) =>
        state == null
          ? "数据缺失"
          : state
            ? up
            : value === limit
              ? equal
              : down;
      let reading = fmt(k, value),
        reason,
        detail = rule(s, k);
      if (k <= 2) {
        const base = k === 1 ? "平均成本" : s.window + "日均线";
        reading = usd(row[k + 9]);
        reason = comparison(
          s.threshold,
          "币价高于" + base,
          "币价低于" + base,
          "币价等于" + base,
        );
      } else if (k === 3) {
        const average = `${s.window} 日均值（${fmt(k, row[9])}）`;
        reason = comparison(
          row[9],
          "高于 " + average,
          "低于 " + average,
          "与 " + average + " 持平",
        );
      } else if (k === 4) {
        reason = comparison(
          s.threshold,
          "手续费高于两年均值",
          "手续费低于两年均值",
          "与两年均值持平",
        );
      } else if (k === 5) {
        reason = comparison(
          s.threshold,
          "转移的币整体盈利",
          "转移的币整体亏损",
          "整体盈亏平衡",
        );
      } else if (k === 6) {
        reason = comparison(
          s.threshold,
          "利润金额更大",
          "亏损金额更大",
          "利润和亏损相等",
        );
      } else if (k === 7) {
        reason = comparison(s.threshold, "动量为正", "动量为负", "动量为零");
      } else {
        reason = comparison(
          s.threshold,
          "盈利的币增加",
          "盈利的币减少",
          "盈利的币数量不变",
        );
        if (value != null)
          reading =
            (Math.abs(value) >= 10000
              ? format(value / 10000) + " 万"
              : format(value, 0)) + " BTC";
        detail += " · " + fmt(k, value) + " BTC";
      }
      el.textContent = state == null ? "—" : reading;
      if (k !== 3) el.closest(".signal").title = "达标条件 " + detail;
      $("why" + k).textContent = reason;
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
        "BTC 价格",
        "复苏迹象",
        models[0].name,
        "确认后" + cfg.cooldown + "天",
        "数据缺失",
        models[1].name,
      ].map((s, k) => {
        const b = document.createElement("button");
        b.classList.toggle("off", !show[k]);
        b.setAttribute("aria-pressed", String(show[k]));
        b.innerHTML =
          '<i class="' +
          ["price", "sign", "confirm", "window", "hatch", "pullback"][k] +
          '"></i>' +
          s;
        b.onclick = () => {
          show[k] = !show[k];
          draw();
        };
        return b;
      }),
    );
    $("legend").insertAdjacentHTML(
      "beforeend",
      '<span class="hint">单击锁定日期 · 拖动平移 · Ctrl 或 ⌘ + 滚轮缩放 · 双击复位</span>',
    );
    document.querySelector("#rows .sel")?.classList.remove("sel");
    if (active >= 0) $("event" + active).classList.add("sel");
  }
  function plot(k) {
    const c = canv[k],
      w = c.clientWidth,
      h = k ? (w >= 1200 ? 190 : 155) : w >= 1400 ? 490 : w >= 1200 ? 440 : w < 600 ? 275 : 358,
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
    const ref = (i) =>
      k === Q ? cfg.minimum : k === 3 ? d[i][9] : specs[k - 1].threshold;
    const values = d
      .slice(L, R + 1)
      .map((_, j) => point(k, L + j))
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
    if (k === Q) values.push(0, total);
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
    g.font = w >= 1400 ? "14px Arial" : w >= 1200 ? "13px Arial" : "12px Arial";
    g.fillStyle = "#717784";
    const steps = k === Q ? 4 : k ? 2 : 4;
    for (let j = 0; j <= steps; j++) {
      const step = floor + (span * j) / steps,
        v = logReturn ? Math.expm1(step) : logged ? Math.exp(step) : step,
        yy = y(v);
      line(10, yy, W, yy, "#edf0f3");
      let label =
        k === Q
          ? String(v)
          : k === 7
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
    function shade(match, hatch) {
      for (let i = L; i <= R;) {
        if (!match(i)) {
          i++;
          continue;
        }
        const left = x(i) - dx / 2;
        do {
          i++;
        } while (i <= R && match(i));
        const width = x(i) - dx / 2 - left;
        g.fillStyle = hatch ? "rgba(150,160,170,.045)" : "#e5f5ee";
        g.fillRect(left, 5, width, H - 5);
        if (hatch) {
          g.save();
          g.beginPath();
          g.rect(left, 5, width, H - 5);
          g.clip();
          for (let u = left; u < left + width + H; u += 7)
            line(u, H, u - H, 0, "rgba(130,145,160,.16)");
          g.restore();
        }
      }
    }
    if (!k && show[3]) shade((i) => models[selected].states[i].window, false);
    if (k || show[4])
      shade(
        (i) => (!k || k === Q ? gap(d[i]) : d[i][k] == null || ref(i) == null),
        true,
      );
    // Intersect consecutive line segments in plot coordinates, including log scales.
    if (k) {
      g.beginPath();
      for (let i = L + 1; i <= R; i++) {
        let a = point(k, i - 1),
          b = point(k, i),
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
      g.fillStyle = k === Q ? "#059669" : colors[k];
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
    function curve(series, color, width) {
      g.beginPath();
      let start = true;
      for (let i = L; i <= R; i++) {
        const v = series(i);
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
    if (k === 3) curve(ref, "#9299a3", 1.5);
    if (k || show[0]) curve((i) => point(k, i), colors[k], k ? 1.5 : 2.3);
    g.restore();
    if (!k) {
      cache[0].hits = [];
      [models[selected].signs, blueDates, models[0].dates].forEach(
        (list, j) => {
          if (!show[[1, 5, 2][j]]) return;
          for (const i of list) {
            if (i < L || i > R || d[i][0] == null) continue;
            const a = x(i),
              b = y(d[i][0]);
            cache[0].hits.push({ a, b, i, model: j === 0 ? selected : 2 - j });
            g.beginPath();
            g.arc(a, b, j ? 5 : 4, 0, Math.PI * 2);
            g.lineWidth = 2;
            g.fillStyle = j ? models[2 - j].color : "white";
            g.fill();
            g.strokeStyle = j ? "white" : "#ECAF32";
            g.stroke();
          }
        },
      );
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
    L = defaultLeft;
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
      if (I < L || I > R) return;
      g.save();
      g.scale(s, s);
      g.setLineDash(pinned ? [] : [4, 4]);
      g.lineWidth = pinned ? 2 : 1;
      g.strokeStyle = pinned ? "#1769ff" : "#79828d";
      g.beginPath();
      g.moveTo(x(I), 5);
      g.lineTo(x(I), H);
      g.stroke();
      if (
        point(k, I) != null &&
        (k || (show[0] && !cache[0].hits.some((h) => h.i === I)))
      ) {
        g.beginPath();
        g.arc(x(I), y(point(k, I)), 4, 0, 7);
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
  for (const c of canv)
    c.onpointerleave = () => {
      if (!pinned) {
        I = N;
        paint();
      }
    };
  const chart = canv[0],
    up = chart.onpointerup;
  let down;
  chart.addEventListener("pointerdown", (e) => (down = e.clientX));
  chart.onpointerup = (e) => {
    const box = chart.getBoundingClientRect();
    const hit = cache[0].hits
      .slice()
      .reverse()
      .find(
        ({ a, b }) =>
          Math.hypot(e.clientX - box.left - a, e.clientY - box.top - b) <= 7,
      );
    up(e);
    if (hit && Math.abs(e.clientX - down) <= 4) {
      if (hit.model !== selected) switchModel(hit.model);
      focus(hit.i);
    }
  };
  window.onresize = draw;
  reset();
}
