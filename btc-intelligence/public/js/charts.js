// 图表层：ECharts 价格主图与因子历史图。
// 数据只来自 public/data/series/*.json 的真实序列；缺失点断开，不插值，不生成模拟曲线。
(function () {
  const RANGE_MONTHS = { "1m": 1, "3m": 3, "6m": 6, "1y": 12, "3y": 36 };
  const COLOR = {
    price: "#D3912F",
    liquidity: "#3978D4",
    onchain: "#39917A",
    cex: "#B84A6B",
    technical: "#8D7BB8",
  };

  let priceChart = null;
  let detailChart = null;
  // log：当前是否对数轴；logTouched：用户是否手动切换过（手动后不再随区间自动改变）
  let priceState = { points: [], range: "all", log: false, logTouched: false };

  function syncLogButton() {
    const b = document.querySelector("#log-toggle");
    if (!b) return;
    b.setAttribute("aria-pressed", priceState.log ? "true" : "false");
    b.textContent = "对数轴：" + (priceState.log ? "开" : "关");
  }

  function hasEcharts() {
    return typeof window.echarts !== "undefined";
  }

  function message(el, text) {
    if (el) el.innerHTML = '<div class="empty-state">' + text + "</div>";
  }

  function filterRange(points, range) {
    const months = RANGE_MONTHS[range];
    if (!points.length || !months) return points;
    const last = new Date(points[points.length - 1][0] + "T00:00:00Z");
    const year = last.getUTCFullYear();
    const month = last.getUTCMonth() - months;
    const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const start = new Date(Date.UTC(year, month, Math.min(last.getUTCDate(), monthEnd)));
    const cutoff = start.toISOString().slice(0, 10);
    return points.filter(function (p) { return p[0] >= cutoff; });
  }

  function coverageText(points) {
    if (!points.length) return "";
    return "覆盖区间：" + points[0][0] + " 至 " + points[points.length - 1][0];
  }

  function baseOption(points, opts) {
    return {
      animation: false,
      grid: { left: 8, right: 24, top: 16, bottom: 10, containLabel: true },
      tooltip: { trigger: "axis" },
      xAxis: {
        type: "category",
        data: points.map(function (p) { return p[0]; }),
        axisLabel: { color: "#64748B", hideOverlap: true },
        axisLine: { lineStyle: { color: "#E2E8F0" } },
      },
      yAxis: opts.log
        ? { type: "log", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#E2E8F0" } } }
        : {
          type: "value",
          // 线性模式贴合真实数据范围，不从 0 开始，避免大量空白
          min: "dataMin",
          max: "dataMax",
          axisLabel: { color: "#64748B" },
          splitLine: { lineStyle: { color: "#E2E8F0" } },
        },
      series: [{
        type: "line",
        showSymbol: false,
        connectNulls: false,
        data: points.map(function (p) { return p[1]; }),
        lineStyle: { color: opts.color, width: 1.5 },
        itemStyle: { color: opts.color },
        markLine: opts.thresholds && opts.thresholds.length ? {
          symbol: "none",
          silent: true,
          lineStyle: { color: "#94A3B8", type: "dashed" },
          label: { color: "#64748B", fontSize: 11 },
          data: opts.thresholds.map(function (t) {
            return { yAxis: t.value, name: t.label };
          }),
        } : undefined,
      }],
    };
  }

  function draw(el, option) {
    if (!el) return null;
    if (!hasEcharts()) {
      message(el, "图表库未加载（需要网络访问 cdnjs）。数据已就绪，但无法绘制图表。");
      return null;
    }
    // 切换显示方式时需要先销毁旧实例；否则 echarts 会复用已失效的实例，图表变空
    const old = window.echarts.getInstanceByDom(el);
    if (old) old.dispose();
    // 清空占位文字（如“加载中…”），否则它会残留在图表上方
    el.innerHTML = "";
    const chart = window.echarts.init(el, null, { renderer: "svg" });
    // notMerge：每次都用完整配置替换，避免序列和纵轴数量变化时残留旧配置
    chart.setOption(option, true);
    return chart;
  }

  function renderPriceChart() {
    const el = document.querySelector("#price-chart");
    const info = document.querySelector("#price-info");
    if (!el) return;
    const pts = filterRange(priceState.points, priceState.range);
    if (!pts.length) {
      message(el, "等待价格数据");
      if (info) info.textContent = "";
      return;
    }
    if (priceChart) { priceChart.dispose(); priceChart = null; }
    priceChart = draw(el, baseOption(pts, { color: COLOR.price, log: priceState.log }));
    if (info) {
      const first = pts[0][1];
      const last = pts[pts.length - 1][1];
      info.textContent = coverageText(pts);
      if (first > 0 && last != null) {
        const change = (last / first - 1) * 100;
        info.textContent += "　区间涨跌 " + (change > 0 ? "+" : "") + change.toFixed(2) + "%";
      }
    }
  }

  function setActiveRange(range) {
    const sel = document.querySelector("#range-select");
    if (sel && sel.value !== range) sel.value = range;
  }

  window.Charts = {
    initPrice: function (points) {
      priceState.points = points || [];
      renderPriceChart();
    },
    setPriceRange: function (range) {
      priceState.range = range;
      // 跨度长的"全部"默认对数轴；用户手动切换过则保持其选择
      if (!priceState.logTouched) priceState.log = range === "all";
      syncLogButton();
      setActiveRange(range);
      renderPriceChart();
    },
    setPriceLog: function (flag) {
      priceState.log = !!flag;
      priceState.logTouched = true;
      syncLogButton();
      renderPriceChart();
    },
    renderFactor: function (el, points, factor, dimension) {
      if (!el) return;
      if (!points || !points.length) {
        message(el, "等待历史数据");
        return;
      }
      const thresholds = (factor.thresholds || []).map(function (t) {
        return { value: t.value, label: String(t.value) };
      });
      if (priceChart) { /* 价格图独立，不受影响 */ }
      const option = baseOption(points, {
        color: COLOR[dimension] || COLOR.price,
        log: false,
        thresholds: thresholds,
      });
      if (factor.id === "long_liquidation_intensity") {
        Object.assign(option.series[0], {type:"bar", name:"多头强平强度", barMaxWidth:36,
          tooltip:{valueFormatter:v => v == null ? "缺数" : v.toFixed(4)+"%"}});
        Object.assign(option.yAxis, {min:0, max:undefined, axisLabel:{formatter:"{value}%"}});
      }
      detailChart = draw(el, option);
    },
    // 价格对照：以因子的观测日为横轴，价格只取同一天的值（精确对齐，缺失断开，不插值）
    renderOverlay: function (el, pricePts, factorPts, factor, dimension, mode) {
      if (!el) return;
      if (!factorPts || !factorPts.length) { message(el, "等待历史数据"); return; }
      if (!pricePts || !pricePts.length) { message(el, "价格序列暂不可用"); return; }
      const priceMap = {};
      pricePts.forEach(function (p) { priceMap[p[0]] = p[1]; });
      const dates = factorPts.map(function (p) { return p[0]; });
      const priceVals = dates.map(function (d) { return priceMap[d] === undefined ? null : priceMap[d]; });
      const factorVals = factorPts.map(function (p) { return p[1]; });
      const positive = priceVals.filter(v => Number.isFinite(v) && v > 0);
      const logarithmic = positive.length > 0 && Math.max(...positive) / Math.min(...positive) >= 10;
      const sameYear = dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4);
      const priceLabel = "BTC 价格（USD）";
      const option = {
        animation: false,
        grid: { left: 12, right: 18, top: 48, bottom: 12, containLabel: true },
        legend: { top: 0, textStyle: { color: "#475569" } },
        tooltip: { trigger: "axis", confine: true },
        xAxis: {
          type: "category", boundaryGap: false,
          data: dates,
          axisLabel: { color: "#64748B", hideOverlap: true,
            formatter: d => sameYear ? d.slice(5) : d },
          axisTick: { show: false },
          axisLine: { lineStyle: { color: "#CBD5E1" } },
        },
        yAxis: [
          { type: logarithmic ? "log" : "value", scale: true, splitNumber: 4,
            name: logarithmic ? "USD · 对数" : "USD", nameTextStyle: { color: "#64748B" },
            axisLabel: { color: "#64748B", formatter: v => v.toLocaleString("en-US") },
            splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } } },
          { type: "value", name: factor.name_zh, min: "dataMin", max: "dataMax",
            nameTextStyle: { color: "#64748B" }, axisLabel: { color: "#64748B" }, splitLine: { show: false } },
        ],
        series: [
          { name: priceLabel, tooltip: { valueFormatter: v => v == null ? "缺数" : v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " USD" }, type: "line", yAxisIndex: 0, showSymbol: false, connectNulls: false,
            data: priceVals, lineStyle: { color: COLOR.price, width: 2.3 }, itemStyle: { color: COLOR.price } },
          { name: factor.name_zh, type: "line", yAxisIndex: 1, showSymbol: false, connectNulls: false,
            data: factorVals, lineStyle: { color: COLOR[dimension] || COLOR.price, width: 1.5 },
            itemStyle: { color: COLOR[dimension] || COLOR.price },
            // 与上方历史走势一致：同样标出 factors.json 中的参考阈值
            markLine: (factor.thresholds && factor.thresholds.length) ? {
              symbol: "none", silent: true,
              lineStyle: { color: "#94A3B8", type: "dashed" },
              label: { color: "#64748B", fontSize: 11 },
              data: factor.thresholds.map(function (t) { return { yAxis: t.value, name: String(t.value) }; }),
            } : undefined },
        ],
      };
      // 显示方式：两者都看（默认）/ 仅 BTC / 仅指标（指标单独使用自己的纵轴，读数更清楚）
      if (mode === "btc") {
        option.yAxis = [option.yAxis[0]];
        option.series = [option.series[0]];
      } else if (mode === "factor") {
        option.yAxis = [option.yAxis[1]];
        option.series = [Object.assign({}, option.series[1], { yAxisIndex: 0 })];
      }
      detailChart = draw(el, option);
    },
    // 卡片迷你图：近1年真实序列的 SVG 折线；缺失点断开，不插值，不模拟
    spark: function (el, points, color) {
      if (!el) return;
      const raw = (points || []).slice(-366);
      const vals = raw.map(function (p) { return p[1]; }).filter(function (v) { return v != null; });
      if (vals.length < 2) { el.innerHTML = '<div class="spark-empty">历史点不足</div>'; return; }
      const w = Math.max(el.clientWidth, 200);
      const h = 40;
      const min = Math.min.apply(null, vals);
      const max = Math.max.apply(null, vals);
      const span = max - min || 1;
      const n = raw.length;
      let d = "";
      let pen = false;
      raw.forEach(function (p, i) {
        if (p[1] == null) { pen = false; return; }
        const x = (i / Math.max(n - 1, 1)) * w;
        const y = h - 2 - ((p[1] - min) / span) * (h - 4);
        d += (pen ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
        pen = true;
      });
      el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" width="100%" height="' + h + '">'
        + '<path d="' + d + '" fill="none" stroke="' + (COLOR[color] || COLOR.price) + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>';
    },
    disposeDetail: function () {
      if (detailChart) detailChart.dispose();
      detailChart = null;
    },
    resize: function () {
      if (detailChart) detailChart.resize();
      if (priceChart) priceChart.resize();
    },
  };
})();
