// 图表层：ECharts 价格主图与因子历史图。
// 数据只来自 public/data/series/*.json 的真实序列；缺失点断开，不插值，不生成模拟曲线。
(function () {
  const RANGE_DAYS = { "1m": 31, "3m": 92, "1y": 366, "all": null };
  const COLOR = {
    price: "#D99843",
    liquidity: "#5485BC",
    onchain: "#398F7B",
    cex: "#BB8D50",
    technical: "#8D7BB8",
    fundamental: "#698D9C",
  };

  let priceChart = null;
  let priceState = { points: [], range: "all", log: false };

  function hasEcharts() {
    return typeof window.echarts !== "undefined";
  }

  function message(el, text) {
    if (el) el.innerHTML = '<div class="empty-state">' + text + "</div>";
  }

  function filterRange(points, range) {
    const days = RANGE_DAYS[range];
    if (!points.length || !days) return points;
    const last = new Date(points[points.length - 1][0] + "T00:00:00Z");
    const cutoff = new Date(last.getTime() - days * 86400000).toISOString().slice(0, 10);
    return points.filter(function (p) { return p[0] >= cutoff; });
  }

  function coverageText(points) {
    if (!points.length) return "";
    return "覆盖区间：" + points[0][0] + " 至 " + points[points.length - 1][0];
  }

  function baseOption(points, opts) {
    return {
      animation: false,
      grid: { left: 60, right: 16, top: 16, bottom: 36 },
      tooltip: { trigger: "axis" },
      xAxis: {
        type: "category",
        data: points.map(function (p) { return p[0]; }),
        axisLabel: { color: "#64748B", hideOverlap: true },
        axisLine: { lineStyle: { color: "#E2E8F0" } },
      },
      yAxis: {
        type: opts.log ? "log" : "value",
        scale: true,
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
    const chart = window.echarts.init(el, null, { renderer: "svg" });
    chart.setOption(option);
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
    if (info) info.textContent = coverageText(pts);
  }

  function setActiveRange(range) {
    document.querySelectorAll(".range-buttons button[data-range]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-range") === range);
    });
  }

  window.Charts = {
    initPrice: function (points) {
      priceState.points = points || [];
      renderPriceChart();
    },
    setPriceRange: function (range) {
      priceState.range = range;
      setActiveRange(range);
      renderPriceChart();
    },
    setPriceLog: function (flag) {
      priceState.log = !!flag;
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
      const chart = draw(el, baseOption(points, {
        color: COLOR[dimension] || COLOR.price,
        log: false,
        thresholds: thresholds,
      }));
      if (chart) window.addEventListener("resize", function () { chart.resize(); });
    },
    rangeDays: RANGE_DAYS,
  };
})();
