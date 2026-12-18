// 图表层：ECharts 价格主图与因子历史图。
// 数据只来自 public/data/series/*.json 的真实序列；缺失点断开，不插值，不生成模拟曲线。
(function () {
  const RANGE_MONTHS = { "1m": 1, "3m": 3, "6m": 6, "1y": 12, "3y": 36 };
  const COLOR = {
    price: "#E8780A",
    liquidity: "#52525B",
    onchain: "#52525B",
    cex: "#52525B",
    technical: "#52525B",
  };

  // 全站 ECharts 提示框统一为白底、细边框、小圆角（shadcn 风格）；各图表自带的 tooltip 配置只补缺省，不覆盖。
  if (window.echarts && !window.echarts.__nova) {
    const init = window.echarts.init;
    window.echarts.init = function () {
      const chart = init.apply(this, arguments);
      const set = chart.setOption;
      chart.setOption = function (opt) {
        for (const key of ["xAxis", "yAxis"]) {
          const axis = opt?.[key];
          for (const item of (Array.isArray(axis) ? axis : axis ? [axis] : [])) {
            item.axisTick = { ...item.axisTick, show: false };
            item.axisLabel = { ...item.axisLabel, color: ChartAxes.ink, fontSize: 11, hideOverlap: true };
            if (item.splitLine) item.splitLine.lineStyle = { ...item.splitLine.lineStyle, color: ChartAxes.grid, type: "dashed" };
          }
        }
        const t = opt && opt.tooltip;
        if (t && !Array.isArray(t)) {
          opt.tooltip = Object.assign({
            backgroundColor: "#FFFFFF", borderColor: "#E4E4E7", borderWidth: 1, padding: 10,
            textStyle: { color: "#18181B", fontSize: 12 },
            extraCssText: "box-shadow:0 4px 12px rgba(24,24,27,.12);border-radius:8px;",
          }, t);
        }
        return set.apply(this, arguments);
      };
      return chart;
    };
    window.echarts.__nova = true;
  }

  let priceChart = null;
  let detailChart = null;
  let pricePoints = [];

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
      yAxis: { type: "value", scale: true, axisLabel: { formatter: ChartAxes.money },
        splitLine: { show: true } },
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

  function showPriceWindow(start, end) {
    const first = pricePoints[start], last = pricePoints[end];
    if (!first || !last) return;
    const days = pricePoints.slice(start, end + 1).map(p => p[0]);
    const labels = new Set(ChartAxes.dateTicks(days, priceChart.getWidth() < 600 ? 4 : 7));
    priceChart.setOption({ xAxis: { axisLabel: { interval: (_, d) => labels.has(d), formatter: d => ChartAxes.dateLabel(d, days.length) } } });
    const info = document.querySelector("#price-info");
    info.textContent = coverageText([first, last]);
    if (first[1] > 0 && Number.isFinite(last[1])) {
      const change = (last[1] / first[1] - 1) * 100;
      info.textContent += "　区间涨跌 " + (change > 0 ? "+" : "") + change.toFixed(2) + "%";
    }
  }

  function setPriceRange(range) {
    if (!priceChart || !pricePoints.length) return;
    const start = pricePoints.length - filterRange(pricePoints, range).length;
    const end = pricePoints.length - 1;
    priceChart.dispatchAction({ type: "dataZoom", dataZoomIndex: 0, startValue: start, endValue: end }, { silent: true });
    showPriceWindow(start, end);
  }

  let detailRequest = 0;
  let detailElement = null;

  async function renderDetailChart(el, points, factor, dimension, price, mode) {
    const request = ++detailRequest;
    if (!el) return;
    if (detailElement !== el || !points?.length) {
      detailChart?.dispose();
      detailChart = null;
      detailElement = null;
    }
    if (!points?.length) {
      message(el, "等待历史数据");
      return;
    }
    try {
      const { mount } = await import("./detail-chart.bundle.js?v=47");
      if (request !== detailRequest || !el.isConnected) return;
      if (!detailChart) {
        detailChart = mount(el);
        detailElement = el;
      }
      detailChart.render({ points, price, factor, mode, color: COLOR[dimension] || COLOR.price,
        format: window.Components.formatValue });
    } catch (error) {
      if (request === detailRequest && el.isConnected) {
        console.error("指标历史图加载失败", error);
        message(el, "历史图加载失败，请刷新重试");
      }
    }
  }

  window.Charts = {
    initPrice: function (points) {
      const el = document.querySelector("#price-chart");
      const rows = new Map(points || []);
      const dates = [...rows.keys()].sort();
      pricePoints = ChartAxes.calendar(dates[0], dates.at(-1)).map(date => [date, rows.get(date) ?? null]);
      if (priceChart) { priceChart.dispose(); priceChart = null; }
      if (!pricePoints.length) {
        message(el, "等待价格数据");
        document.querySelector("#price-info").textContent = "";
        return;
      }
      const option = baseOption(pricePoints, { color: COLOR.price });
      option.grid.bottom = 48;
      option.dataZoom = [
        { type: "inside", xAxisIndex: 0, zoomOnMouseWheel: true, moveOnMouseMove: true, minValueSpan: 1 },
        { type: "slider", xAxisIndex: 0, bottom: 5, height: 22, brushSelect: false, minValueSpan: 1 },
      ];
      priceChart = draw(el, option);
      if (!priceChart) return;
      setPriceRange("1y");
      priceChart.on("datazoom", function () {
        const zoom = priceChart.getOption().dataZoom[0];
        const max = pricePoints.length - 1;
        const start = Math.round(zoom.start * max / 100);
        const end = Math.round(zoom.end * max / 100);
        showPriceWindow(start, end);
      });
    },
    setPriceRange: setPriceRange,
    renderFactor(el, points, factor, dimension) {
      renderDetailChart(el, points, factor, dimension, [], "factor");
    },
    renderOverlay(el, price, points, factor, dimension, mode) {
      renderDetailChart(el, points, factor, dimension, price, mode);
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
      const firstDay = Date.parse(raw[0][0]);
      const duration = Math.max(1, Date.parse(raw.at(-1)[0]) - firstDay);
      let d = "";
      let pen = false;
      raw.forEach(function (p) {
        if (p[1] == null) { pen = false; return; }
        const x = (Date.parse(p[0]) - firstDay) / duration * w;
        const y = h - 2 - ((p[1] - min) / span) * (h - 4);
        d += (pen ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
        pen = true;
      });
      el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" width="100%" height="' + h + '">'
        + '<path d="' + d + '" fill="none" stroke="' + (COLOR[color] || COLOR.price) + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>';
    },
    disposeDetail: function () {
      ++detailRequest;
      detailElement = null;
      if (detailChart) detailChart.dispose();
      detailChart = null;
    },
    resize: function () {
      if (priceChart) priceChart.resize();
    },
  };
})();
