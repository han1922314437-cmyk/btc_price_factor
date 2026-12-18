// BTC 资金策略研究：收益—风险散点、策略对照、规则详情与研究档案
// 所有数值来自 research/results 的真实回测结果（经 export_dashboard_data.py 导出），本文件不生成任何模拟数据。
// 参数区分：策略触发阈值 D_s 只在已完成的 14 个网格结果中选取（固定结果筛选，未重新回测）；
//          账户最大回撤容忍度 D_a 只用于风险线与达标判断，不改变任何回测。
(function () {
  "use strict";

  const C = { ink: "#1E293B", muted: "#64748B", research: "#18181B", bench: "#A1A1AA", risk: "#B91C1C", border: "#E2E8F0" };
  const STATUS_COLOR = { "待研究": "#71717A", "验证中": "#18181B", "获得支持": "#15803D", "已证伪": "#B91C1C", "证据不足": "#B45309" };
  const ACCOUNT_LABEL = { "100000": "$100K", "500000": "$500K", "1000000": "$1M" };
  const SAMPLE_KEY = { dev: "开发集", val: "验证集" };
  const SAMPLE_LABEL = { dev: "开发集 2015–2019", val: "验证集 2020–2022" };
  const LATEX = {
    R1: "w_t=\\mathrm{clip}\\!\\left(1-\\frac{dd_t}{D_s},\\,0,\\,1\\right),\\qquad dd_t=1-\\frac{P_t}{\\max_{s\\le t}P_s}",
    R2: "I_m=\\frac{C}{36}\\cdot\\mathbf{1}\\left[dd_{t_m-1}\\le D_s\\right]",
    R3: "w_t=\\mathbf{1}\\left[P_t>\\mathrm{SMA}_{200,t}\\right]\\cdot\\mathbf{1}\\left[dd_t<D_s\\right]",
    R4: "s_t=\\begin{cases}0 & dd_t\\ge D_s\\\\ 1 & s_{t-1}=0\\ \\land\\ dd_t\\le D_s/2\\\\ s_{t-1} & \\text{otherwise}\\end{cases}",
    B1: "w_t=1",
    B2: "I_m=\\frac{C}{36}",
  };
  const NAME = { R1: "R1 回撤比例减仓", R2: "R2 定投暂停", R3: "R3 均线趋势+回撤上限", R4: "R4 清仓后回补" };

  let data = null, archive = null, chart = null, ro = null;
  const st = { ds: "dev", ds_i: 4, da_i: 4, cap: "100000", sel: "R1" };

  const $ = function (s) { return document.querySelector(s); };
  const pct = function (x, d) { return x == null || isNaN(x) ? "—" : (x * 100).toFixed(d == null ? 1 : d) + "%"; };
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  const grid = function () { return data.grid_keys.map(parseFloat); };
  const key = function () { return data.grid_keys[st.ds_i]; };
  const Ds = function () { return grid()[st.ds_i]; };
  const Da = function () { return grid()[st.da_i]; };
  const metric = function (id, ds, k) {
    const g = data.grid[k || key()];
    const m = (id === "B1" || id === "B2") ? data.benchmarks[id === "B1" ? "B1_一次性买入" : "B2_36月定投"] : g[id];
    return m ? m[SAMPLE_KEY[ds]] : null;
  };

  function fmtCap(n) { return ACCOUNT_LABEL[String(n)] || String(n); }

  /* ---------- 参数区 ---------- */
  function renderParams() {
    $("#dd-ds-val").textContent = Math.round(Ds() * 100) + "%";
    $("#dd-da-val").textContent = Math.round(Da() * 100) + "%";
    $("#dd-ds").value = String(st.ds_i);
    $("#dd-da").value = String(st.da_i);
    document.querySelectorAll("[data-ds]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.ds === st.ds)); });
    document.querySelectorAll("[data-cap]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.cap === st.cap)); });
    $("#dd-sample-note").textContent = SAMPLE_LABEL[st.ds] + " · 测试集已锁定";
    const mult = (+st.cap) / 100000;
    $("#dd-cap-note").textContent = "" + fmtCap(st.cap) + " · 仅换算金额，收益率与回撤按同一比例模型计算。";
    void mult;
  }

  /* ---------- 收益—风险散点（候选集、Pareto 前沿、风险限制） ---------- */
  // 注意：D_s（策略价格回撤触发阈值）与 D_a（账户净值最大回撤筛选上限）是两个参数，本图仅用 D_a 做风险判断。
  const flags = { onlyRisk: false, frontier: true };
  st.hl = null;

  function candidatesNow() { return Pareto.buildCandidates(data, st.ds, Da()); }

  function scatterOption(cands) {
    const visible = flags.onlyRisk ? cands.filter(function (c) { return c.inRisk; }) : cands;
    const front = flags.frontier ? Pareto.frontier(visible) : [];
    const Dsv = Ds();
    const series = [];
    // 研究策略路径：遍历 data.strategies，新增策略自动接入；“仅显示符合风险限制”时不合规点断开
    data.strategies.forEach(function (s) {
      const pts = data.grid_keys.map(function (k) {
        const c = cands.find(function (q) { return q.key === s.id + "@" + k; });
        if (!c || (flags.onlyRisk && !c.inRisk)) return null;
        return { value: [c.x * 100, c.y * 100], cand: c };
      });
      series.push({ name: s.id + " 路径", type: "line", data: pts, symbol: "none", connectNulls: false, z: 2,
        lineStyle: { color: C.research, width: 1, opacity: 0.3 }, silent: true, tooltip: { show: false } });
    });
    // 当前触发阈值下的研究策略点（蓝色）
    const selPts = cands.filter(function (c) {
      return !c.isBench && Math.abs(c.thresholdDs - Dsv) < 1e-9 && (!flags.onlyRisk || c.inRisk);
    }).map(function (c) {
      return { value: [c.x * 100, c.y * 100], name: c.label, cand: c,
        symbolSize: c.id === st.hl ? 18 : 13, label: { show: true, formatter: c.id, position: "right", color: C.ink, fontSize: 11 } };
    });
    // 基准策略点（灰色），由 data.benchmarks 自动生成
    const benchPts = cands.filter(function (c) { return c.isBench && (!flags.onlyRisk || c.inRisk); }).map(function (c) {
      return { value: [c.x * 100, c.y * 100], name: c.label, cand: c, symbolSize: c.id === st.hl ? 16 : 11,
        label: { show: true, formatter: c.id, position: "right", color: C.muted, fontSize: 11 } };
    });
    series.push({ name: "研究策略（当前触发阈值）", type: "scatter", data: selPts, z: 5,
      itemStyle: { color: C.research, borderColor: "#fff", borderWidth: 1 },
      // 账户风险限制：红色虚线，只与 D_a 联动
      markLine: { symbol: "none", silent: true, animation: false,
        lineStyle: { color: C.risk, type: "dashed", width: 1.5 },
        label: { formatter: "账户容忍 D_a " + Math.round(Da() * 100) + "%", color: C.risk, position: "end", fontSize: 11 },
        data: [{ xAxis: Da() * 100 }] } });
    series.push({ name: "基准策略", type: "scatter", data: benchPts, z: 4,
      itemStyle: { color: C.bench, borderColor: "#fff", borderWidth: 1 } });
    if (front.length) {
      // 有效前沿：只连接真实的非支配点，不拟合、不插值
      series.push({ name: "有效前沿（Pareto 非支配）", type: "line", data: front.map(function (p) { return { value: [p.x * 100, p.y * 100], cand: p }; }),
        symbol: "circle", symbolSize: 5, z: 6,
        lineStyle: { color: "#71717A", type: "dashed", width: 1.5 }, itemStyle: { color: "#71717A" } });
    }
    return {
      animation: false,
      grid: { left: 52, right: 18, top: 28, bottom: 46 },
      tooltip: {
        trigger: "item", confine: true,
        formatter: function (p) {
          const c = p.data && p.data.cand;
          if (!c) return "";
          const ds = c.dataset === "val" ? "验证集" : "开发集";
          const lines = ["<b>" + esc(c.label) + "</b>",
            "编号：" + esc(c.id) + (c.isBench ? "（基准）" : "，D_s " + Math.round(c.thresholdDs * 100) + "%"),
            "数据集：" + ds,
            "年化收益 CAGR：" + pct(c.cagr),
            "最大回撤 MDD：" + pct(c.mddAbs),
            "Calmar：" + (c.calmar == null || isNaN(c.calmar) ? "—" : c.calmar.toFixed(2)),
            "风险检验（D_a " + Math.round(Da() * 100) + "%）：开发 " + (c.riskDev ? "通过" : "未通过") + "，验证 " + (c.riskVal ? "通过" : "未通过"),
            "参数版本：注册表 " + String(data.registry_sha256 || "").slice(0, 8) + "，结果 " + String(data.generated_from || "").replace("drawdown_strategies_", ""),
          ];
          return lines.join("<br/>");
        },
      },
      xAxis: { type: "value", name: "账户最大回撤幅度（%）", nameLocation: "middle", nameGap: 28, min: 0,
        nameTextStyle: { color: C.muted, fontSize: 12 }, axisLabel: { color: C.muted, formatter: "{value}%" },
        splitLine: { lineStyle: { color: C.border } } },
      yAxis: { type: "value", name: "年化收益率 CAGR（%）", nameLocation: "middle", nameGap: 38,
        nameTextStyle: { color: C.muted, fontSize: 12 }, axisLabel: { color: C.muted, formatter: "{value}%" },
        splitLine: { lineStyle: { color: C.border } } },
      series: series,
    };
  }

  // 顶部摘要：候选数量、符合风险限制的数量、其中历史 CAGR 最高者（只描述历史回测）
  function renderSummary(cands) {
    const ok = cands.filter(function (c) { return c.inRisk; });
    const best = ok.slice().sort(function (a, b) { return b.y - a.y; })[0];
    const ds = st.ds === "val" ? "验证集" : "开发集";
    let text = "候选 " + cands.length + " 个（" + ds + "）· 符合风险限制（MDD ≤ D_a " + Math.round(Da() * 100) + "%）" + ok.length + " 个";
    text += best ? "，其中历史 CAGR 最高为 " + pct(best.cagr) + "（" + best.label + (best.isBench ? "" : "，D_s " + Math.round(best.thresholdDs * 100) + "%") + "）。" : "。";
    text += "这些是历史回测结果，不代表未来最优，也不构成投资建议。";
    $("#dd-sum").textContent = text;
  }

  function ensureChart() {
    const el = $("#dd-scatter");
    if (!el || !el.clientWidth || !window.echarts) return null;
    if (!chart || chart.isDisposed()) {
      chart = window.echarts.init(el, null, { renderer: "svg" });
      chart.on("click", function (p) {
        const c = p.data && p.data.cand;
        if (!c) return;
        st.hl = c.id;
        renderScatter();
        highlightRow(c.id);
        if (!c.isBench) openDrawer(c.id);
      });
    }
    return chart;
  }

  // 图表只在容器可见后初始化（见 show）；隐藏时不初始化，避免宽度为 0
  function renderScatter() {
    if (!chart || chart.isDisposed()) return;
    const cands = candidatesNow();
    chart.setOption(scatterOption(cands), true);
    renderSummary(cands);
  }

  function highlightRow(id) {
    document.querySelectorAll("#dd-rows tr").forEach(function (tr) {
      tr.classList.toggle("dd-hl", tr.dataset.id === id);
    });
  }

  /* ---------- 对照表 ---------- */
  function renderTable() {
    const da = Da();
    const rows = [
      { id: "B1", label: "B1 一次性买入", rule: "满仓，不做回撤控制", bench: true },
      { id: "B2", label: "B2 36 个月定投", rule: "不做回撤控制", bench: true },
      { id: "R1", label: NAME.R1.slice(3), rule: "", bench: false },
      { id: "R2", label: NAME.R2.slice(3), rule: "", bench: false },
      { id: "R3", label: NAME.R3.slice(3), rule: "", bench: false },
      { id: "R4", label: NAME.R4.slice(3), rule: "", bench: false },
    ];
    const html = rows.map(function (r) {
      const d = metric(r.id, "dev"), v = metric(r.id, "val");
      let check;
      if (r.bench) {
        check = '<span class="dd-pill">基准</span>';
      } else {
        const ok = Math.abs(d.max_drawdown) <= da + 1e-9 && Math.abs(v.max_drawdown) <= da + 1e-9;
        check = ok ? '<span class="dd-pill dd-ok">双集达标</span>' : '<span class="dd-pill dd-bad">超出 D_a</span>';
      }
      return '<tr class="' + (r.bench ? "dd-bench" : "dd-row") + (r.id === st.hl ? " dd-hl" : "") + '" data-id="' + r.id + '" tabindex="0">' +
        '<td><div class="dd-name">' + esc(r.label) + '</div></td>' +
        '<td>' + pct(d.cagr) + '</td><td>' + pct(d.max_drawdown) + '</td>' +
        '<td>' + pct(v.cagr) + '</td><td>' + pct(v.max_drawdown) + '</td>' +
        '<td>' + check + '</td></tr>';
    }).join("");
    $("#dd-rows").innerHTML = html;
    $("#dd-table-note").textContent = "双数据集风险检验：开发集与验证集的最大回撤都不超过账户容忍度 D_a。它只检查历史样本，不代表未来。";
  }

  /* ---------- 详情抽屉 ---------- */
  function openDrawer(id) {
    st.sel = id;
    const meta = data.strategies.find(function (s) { return s.id === id; });
    if (!meta) return;
    const b = data.benchmark_meta;
    void b;
    const d = metric(id, "dev"), v = metric(id, "val");
    const tex = LATEX[id];
    let math = '<code>' + esc(meta.formula) + '</code>';
    try { if (window.katex && tex) math = window.katex.renderToString(tex, { throwOnError: false, displayMode: true }); } catch (e) { /* 保留纯文本公式 */ }
    $("#dd-drawer-body").innerHTML =
      '<h3 class="dd-dh">' + esc(NAME[id]) + '</h3>' +
      '<div class="dd-sec"><div class="dd-lab">当前参数</div>' +
        '<div class="dd-kv"><span>策略触发阈值 D_s</span><b>' + Math.round(Ds() * 100) + '%</b></div>' +
        '<div class="dd-kv"><span>账户容忍 D_a</span><b>' + Math.round(Da() * 100) + '%</b></div>' +
        '<div class="dd-kv"><span>开发集 CAGR / MDD</span><b>' + pct(d.cagr) + ' / ' + pct(d.max_drawdown) + '</b></div>' +
        '<div class="dd-kv"><span>验证集 CAGR / MDD</span><b>' + pct(v.cagr) + ' / ' + pct(v.max_drawdown) + '</b></div>' +
      '</div>' +
      '<div class="dd-sec"><div class="dd-lab">数学公式</div><div class="dd-math">' + math + '</div></div>' +
      '<div class="dd-sec"><div class="dd-lab">执行逻辑</div><p>' + esc(meta.logic_zh) + '</p><p class="dd-muted">' + esc(data.exec_zh) + '</p></div>' +
      '<div class="dd-sec"><div class="dd-lab">参数依据</div><p>' + esc(meta.params_zh) + '</p></div>' +
      '<div class="dd-sec"><div class="dd-lab">研究局限</div><ul>' + meta.limits_zh.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("") + '</ul></div>' +
      '<p class="dd-muted">' + esc(data.param_note_zh) + '</p>';
    $("#dd-drawer").hidden = false;
    $("#dd-drawer-close").focus();
  }
  function closeDrawer() { $("#dd-drawer").hidden = true; }

  /* ---------- 研究档案 ---------- */
  function renderArchive() {
    if (!archive) return;
    const grp = function (list) {
      return list.map(function (h) {
        const c = STATUS_COLOR[h.status] || C.muted;
        return '<li class="dd-arc-item"><span class="dd-status" style="color:' + c + ';border-color:' + c + '">' + esc(h.status) + '</span>' +
          '<div><b>' + esc(h.id) + '</b> ' + esc(h.title_zh) + '<div class="dd-muted">' + esc(h.basis_zh || '') + '</div></div></li>';
      }).join("");
    };
    $("#dd-archive").innerHTML =
      '<div class="dd-lab">假设（HYPOTHESIS_REGISTRY）· 测试运行 ' + esc(archive.hypothesis_run) + '</div><ul class="dd-arc">' + grp(archive.hypotheses) + '</ul>' +
      '<div class="dd-lab" style="margin-top:12px">研究队列（RESEARCH_QUEUE）</div><ul class="dd-arc">' + grp(archive.queue) + '</ul>' +
      '<p class="dd-muted">' + esc(archive.note_zh) + ' 图例：待研究 / 验证中 / 获得支持 / 已证伪 / 证据不足。当前未接入 AI 接口，不自动生成建议。</p>';
  }


  /* ---------- 历史路径（真实回测导出，联动图） ---------- */
  const PATH_LABEL = { R1: "R1 回撤比例减仓", R2: "R2 定投暂停", R3: "R3 均线趋势+回撤上限", R4: "R4 清仓后回补", B1: "B1 一次性买入", B2: "B2 36 个月定投" };
  const pathCache = {};
  let pathCharts = null, pathSel = "R1", pathDates = null, lastZoomDs = null;

  function ensurePathCharts() {
    if (pathCharts || !window.echarts) return pathCharts;
    const ids = ["dd-p-eq", "dd-p-pos", "dd-p-dd"];
    pathCharts = ids.map(function (id) {
      const el = document.getElementById(id);
      const c = window.echarts.init(el, null, { renderer: "svg" });
      c.group = "dd-paths";
      return c;
    });
    window.echarts.connect("dd-paths");
    return pathCharts;
  }

  function loadPath(i) {
    const k = Math.round(parseFloat(data.grid_keys[i]) * 100);
    const name = "d" + String(k).padStart(2, "0") + ".json";
    if (!pathCache[name]) {
      pathCache[name] = fetch("data/paths/" + name).then(function (r) { return r.json(); });
    }
    return pathCache[name];
  }

  function zoomRange(ds) {
    // 默认缩放到所选数据集的区间（日期闭区间）
    const r = ds === "dev" ? ["2015-07-20", "2019-12-31"] : ["2020-01-01", "2022-12-31"];
    const start = pathDates.findIndex(function (d) { return d >= r[0]; });
    let end = -1;
    pathDates.forEach(function (d, j) { if (d <= r[1]) end = j; });
    return { start: Math.max(start, 0), end: Math.max(end, 0) };
  }

  function renderPaths() {
    const card = document.getElementById("dd-path-card");
    if (!card || !data) return;
    const charts = ensurePathCharts();
    if (!charts) return;
    const i = st.ds_i;
    loadPath(i).then(function (pj) {
      pathDates = pj.dates;
      const cap = +st.cap;
      const s = pj.series[pathSel];
      const b1 = pj.series.B1;
      const isBench = pathSel === "B1" || pathSel === "B2";
      const color = isBench ? C.bench : C.research;
      const usd = function (arr) { return arr.map(function (v) { return v == null ? null : Math.round(v * cap); }); };
      const pctArr = function (arr, neg) { return arr.map(function (v) { return v == null ? null : +((neg ? -v : v) * 100).toFixed(2); }); };
      const axis = { type: "time", min: pj.dates[0], max: pj.dates.at(-1), minInterval: ChartAxes.day, axisLabel: { formatter: ChartAxes.timeLabels, color: C.muted, hideOverlap: true },
        axisLine: { lineStyle: { color: C.border } }, axisPointer: { snap: true } };
      const grid = { left: 78, right: 16, top: 14, bottom: 8 };
      const tipAxis = { trigger: "axis", confine: true, axisPointer: { type: "line" } };
      const dz = [{ type: "inside", xAxisIndex: 0, filterMode: "none" }];
      const zr = zoomRange(st.ds);
      const dzWithSlider = dz.concat([{ type: "slider", xAxisIndex: 0, height: 18, bottom: 0, filterMode: "none", borderColor: C.border, textStyle: { color: C.muted } }]);
      const base = function (extraSeries, yfmt, yname, extra) {
        return Object.assign({
          animation: false, useUTC: true, grid: grid, tooltip: tipAxis, xAxis: axis,
          yAxis: { type: "value", axisLabel: { color: C.muted, formatter: yfmt }, splitLine: { lineStyle: { color: C.border } }, name: yname, nameTextStyle: { color: C.muted, fontSize: 11 } },
          dataZoom: dz, series: extraSeries.map(series => ({ ...series,
            data: series.data.map((value, i) => [Date.parse(pj.dates[i]), value]),
            encode: { x: 0, y: 1, tooltip: [1] }
          })),
        }, extra || {});
      };
      // 1. 账户净值
      const eqSeries = [{ name: PATH_LABEL[pathSel], type: "line", showSymbol: false, data: usd(s.eq), lineStyle: { color: color, width: 1.6 }, itemStyle: { color: color } }];
      if (pathSel !== "B1") eqSeries.push({ name: PATH_LABEL.B1, type: "line", showSymbol: false, data: usd(b1.eq), lineStyle: { color: C.bench, width: 1.2, type: "dashed" }, itemStyle: { color: C.bench } });
      charts[0].setOption(base(eqSeries, ChartAxes.money, "美元"), true);
      // 2. BTC 仓位
      charts[1].setOption(base([{ name: PATH_LABEL[pathSel] + " BTC 仓位", type: "line", step: "end", showSymbol: false, data: pctArr(s.frac, false),
        lineStyle: { color: color, width: 1.2 }, areaStyle: { color: color, opacity: 0.12 }, itemStyle: { color: color } }],
        function (v) { return v + "%"; }, "仓位", { yAxis: { type: "value", min: 0, max: 100, axisLabel: { color: C.muted, formatter: "{value}%" }, splitLine: { lineStyle: { color: C.border } } } }), true);
      // 3. 账户回撤 + 账户容忍线
      const da = Da() * 100;
      charts[2].setOption(base([{ name: PATH_LABEL[pathSel] + " 账户回撤", type: "line", showSymbol: false, data: pctArr(s.dd, true),
        lineStyle: { color: C.risk, width: 1.2 }, areaStyle: { color: C.risk, opacity: 0.1 }, itemStyle: { color: C.risk },
        markLine: { symbol: "none", silent: true, animation: false, lineStyle: { color: C.risk, type: "dashed" },
          label: { formatter: "D_a −" + Math.round(da) + "%", color: C.risk, fontSize: 11 }, data: [{ yAxis: -da }] } }],
        function (v) { return v + "%"; }, "回撤", { yAxis: { type: "value", max: 0, axisLabel: { color: C.muted, formatter: "{value}%" }, splitLine: { lineStyle: { color: C.border } } } }), true);
      // 底部图加滑块，其余图通过 connect 同步缩放
      charts[2].setOption({ dataZoom: dzWithSlider, grid: { left: 78, right: 16, top: 14, bottom: 34 } });
      // 只在切换数据集时重置缩放，调整参数时保留用户当前的缩放位置
      if (lastZoomDs !== st.ds) {
        charts[0].dispatchAction({ type: "dataZoom", startValue: pj.dates[zr.start], endValue: pj.dates[zr.end] });
        lastZoomDs = st.ds;
      }
      document.querySelectorAll("[data-path]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.path === pathSel)); });
      document.getElementById("dd-path-note").textContent =
        PATH_LABEL[pathSel] + "；资金 " + fmtCap(st.cap) + "；D_s = " + Math.round(Ds() * 100) + "%（真实回测导出，已与结果文件逐项核对）。" +
        "净值为账户口径，仓位为 BTC 占账户比例，回撤为相对历史高点的跌幅。";
    });
  }

  function resetPathZoom() {
    if (pathCharts && pathDates) {
      const zr = zoomRange(st.ds);
      pathCharts[0].dispatchAction({ type: "dataZoom", startValue: pathDates[zr.start], endValue: pathDates[zr.end] });
    }
  }

  /* ---------- 控件绑定 ---------- */
  function refreshAll() {
    renderParams();
    renderTable();
    renderScatter();
    if (pathCharts) renderPaths();
  }

  function bind() {
    $("#dd-ds").addEventListener("input", function (e) { st.ds_i = +e.target.value; refreshAll(); });
    $("#dd-da").addEventListener("input", function (e) { st.da_i = +e.target.value; refreshAll(); });
    document.querySelectorAll("[data-ds]").forEach(function (b) {
      b.addEventListener("click", function () { st.ds = b.dataset.ds; refreshAll(); });
    });
    document.querySelectorAll("[data-cap]").forEach(function (b) {
      b.addEventListener("click", function () { st.cap = b.dataset.cap; renderParams(); renderPaths(); });
    });
    document.querySelectorAll("[data-path]").forEach(function (b) {
      b.addEventListener("click", function () { pathSel = b.dataset.path; renderPaths(); });
    });
    $("#dd-rows").addEventListener("click", function (e) {
      const tr = e.target.closest("tr.dd-row");
      if (tr) openDrawer(tr.dataset.id);
    });
    $("#dd-rows").addEventListener("keydown", function (e) {
      const tr = e.target.closest && e.target.closest("tr.dd-row");
      if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDrawer(tr.dataset.id); }
    });
    $("#dd-onlyrisk").addEventListener("change", function (e) { flags.onlyRisk = e.target.checked; renderScatter(); });
    $("#dd-frontier").addEventListener("change", function (e) { flags.frontier = e.target.checked; renderScatter(); });
    $("#dd-drawer-close").addEventListener("click", closeDrawer);
    $("#dd-drawer-overlay").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#dd-drawer").hidden) closeDrawer(); });
  }

  function load() {
    return Promise.all([
      fetch("data/drawdown_strategies.json").then(function (r) { return r.json(); }),
      fetch("data/research_archive.json").then(function (r) { return r.json(); }).catch(function () { return null; }),
    ]).then(function (arr) {
      data = arr[0];
      archive = arr[1];
      $("#dd-ds").max = String(data.grid_keys.length - 1);
      $("#dd-da").max = String(data.grid_keys.length - 1);
      refreshAll();
      renderArchive();
      // 若页面是直接以 #drawdown 打开的，show() 在数据加载前已执行并被跳过，这里补一次
      if (window.location.hash === "#drawdown") show();
    }).catch(function () {
      $("#dd-rows").innerHTML = '<tr><td colspan="6">数据读取失败，请刷新页面。</td></tr>';
    });
  }

  // 页面切换到本视图时调用：容器可见后再初始化图表，并按实际尺寸 resize
  function show() {
    if ($("#lab-compare").hidden || !data) return;
    const c = ensureChart();
    if (!c) return;
    renderScatter();
    c.resize();
    if (window.echarts) { ensurePathCharts().forEach(function (x) { x.resize(); }); renderPaths(); }
    if (!ro && window.ResizeObserver) {
      ro = new ResizeObserver(function () { if (chart && !chart.isDisposed()) chart.resize(); });
      ro.observe($("#dd-scatter"));
    }
  }

  function init() {
    if (!$("#dd-root") || init.done) return;
    init.done = true;
    bind();
    load();
  }

  window.Drawdown = { init: init, show: show };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
