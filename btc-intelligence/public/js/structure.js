// 市场结构页：同一张宽卡内，从上到下对照 BTC 美元价格、每日多头强平强度。
// 两层共用 UTC 日期轴，按真实日期绘制；缺失日保持空缺，不插值。数据全部来自已加载的真实序列。
(function () {
  const DAY = 86400000;
  const COLOR = { price: "#E8780A", liq: "#BE4B5C" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toDate = ts => new Date(ts).toISOString().slice(0, 10);
  const toTs = d => Date.parse(d + "T00:00:00Z");
  const finite = v => typeof v === "number" && Number.isFinite(v);

  function money(v) {
    if (!finite(v)) return "—";
    const a = Math.abs(v);
    if (a >= 1e12) return "$" + (v / 1e12).toFixed(2) + " 万亿";
    if (a >= 1e8) return "$" + (v / 1e8).toFixed(2) + " 亿";
    if (a >= 1e4) return "$" + (v / 1e4).toFixed(2) + " 万";
    return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  const pct = (v, d) => (finite(v) ? v.toFixed(d) + "%" : "缺数");

  let S = null; // 当前页面状态

  // 把三类原始数据整理成 “日期 → 值” 的映射。杠杆类指标按 UTC 统计日对齐：窗口结束时刻的前一天。
  function build(price, liqRows) {
    const priceMap = new Map(), liqMap = new Map();
    (price || []).forEach(p => { if (p && finite(p[1])) priceMap.set(String(p[0]).slice(0, 10), p[1]); });
    (liqRows || []).forEach(r => { if (r && finite(r.value) && finite(r.end_ms)) liqMap.set(toDate(r.end_ms - DAY), r); });
    const lev = [...liqMap.keys()].sort();
    const all = [...lev, ...priceMap.keys()].sort();
    return {
      priceMap, liqMap,
      levStart: lev[0] || null,
      first: all[0] || null,
      last: all[all.length - 1] || null,
    };
  }

  function seriesFor(range) {
    const d = S.data, days = [];
    for (let t = range.start; t <= range.end; t += DAY) days.push(toDate(t));
    const price = days.map(x => [x, d.priceMap.has(x) ? d.priceMap.get(x) : null]);
    const liq = days.map(x => [x, d.liqMap.has(x) ? d.liqMap.get(x).value : null]);
    const valid = arr => arr.filter(p => p[1] != null).length;
    return { days, price, liq, valid: { price: valid(price), liq: valid(liq) } };
  }

  // 孤立点（前后都缺数）折线画不出来，需要显式画出圆点；有效点很少时每个点都画。
  function symbolFn(arr, showAll) {
    const isolated = new Set();
    arr.forEach((p, i) => {
      if (p[1] != null && (i === 0 || arr[i - 1][1] == null) && (i === arr.length - 1 || arr[i + 1][1] == null)) isolated.add(i);
    });
    return (_v, params) => (showAll || isolated.has(params.dataIndex) ? 7 : 0);
  }

  function tooltipHtml(ts) {
    const date = toDate(Math.round(ts / DAY) * DAY), d = S.data;
    const price = d.priceMap.get(date), liq = d.liqMap.get(date);
    const row = (color, name, value, note, extra) =>
      '<div class="tt-row"><i style="background:' + color + '"></i><div><div class="tt-line"><span>' + esc(name) + '</span><b>' + esc(value) + '</b></div>'
      + '<div class="tt-note">' + esc(note) + (extra ? "<br>" + esc(extra) : "") + '</div></div></div>';
    return '<div class="tt"><div class="tt-date">' + date + '（UTC）</div>'
      + row(COLOR.price, "BTC 价格", finite(price) ? "$" + price.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "缺数", "单位 USD · Coinbase 日线收盘")
      + row(COLOR.liq, "多头强平强度", liq ? pct(liq.value, 4) : "缺数",
        "单位 % · 24 小时多头强平金额 ÷ 期初持仓，UTC 全天",
        liq ? "强平金额 " + money(liq.numerator) + " · 期初持仓 " + money(liq.denominator) : "")
      + "</div>";
  }

  function option(sx, compact) {
    const el = S.chartEl, H = el.clientHeight || 600;
    const top0 = 30, labelH = 62, gap = 38;
    const avail = H - top0 - labelH - gap;
    const h0 = Math.round(avail * 0.58), h1 = avail - h0;
    const tops = [top0, top0 + h0 + gap];
    const hs = [h0, h1];
    const left = compact ? 52 : 66, right = compact ? 12 : 20;
    const grid = tops.map((t, i) => ({ left: left, right: right, top: t, height: hs[i] }));
    const common = i => ({
      type: "time", gridIndex: i, min: sx.days[0], max: sx.days[sx.days.length - 1],
      axisLine: { lineStyle: { color: "#D4D4D8" } }, axisTick: { show: i === 1 },
      axisLabel: { formatter: ChartAxes.timeLabels, show: i === 1, color: "#71717A", hideOverlap: true, fontSize: 11 },
      splitLine: { show: true, lineStyle: { color: "#F4F4F5" } },
      axisPointer: { show: true, snap: true, lineStyle: { color: "#71717A", type: "dashed" }, label: { show: i === 1, backgroundColor: "#18181B", fontSize: 11 } },
    });
    const yAxis = (i, extra) => Object.assign({
      type: "value", gridIndex: i, splitNumber: 3, scale: true,
      axisLabel: { color: "#71717A", fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false },
      splitLine: { lineStyle: { color: "#F4F4F5" } },
    }, extra);
    const titles = [
      ["BTC 价格", "美元", COLOR.price],
      ["每日多头强平强度", "%", COLOR.liq],
    ].map((t, i) => ({
      left: left, top: tops[i] - 24, itemGap: 6,
      text: t[0] + "  {u|" + t[1] + "}", textStyle: { fontSize: 12, fontWeight: 600, color: "#18181B", rich: { u: { fontSize: 11, fontWeight: 400, color: "#71717A" } } },
    }));
    return {
      animation: false, useUTC: true,
      title: titles, grid: grid,
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      tooltip: {
        trigger: "axis", triggerOn: "mousemove|click", confine: true, enterable: false,
        backgroundColor: "#FFFFFF", borderColor: "#E4E4E7", borderWidth: 1, padding: 10, extraCssText: "box-shadow:0 4px 12px rgba(24,24,27,.12);border-radius:8px;",
        textStyle: { color: "#18181B", fontSize: 12 },
        axisPointer: { type: "line", snap: true },
        formatter: params => (params && params.length ? tooltipHtml(params[0].axisValue) : ""),
      },
      dataZoom: sx.days.length < 2 ? [] : [
        { type: "inside", xAxisIndex: [0, 1], minValueSpan: DAY },
        { type: "slider", xAxisIndex: [0, 1], left, right, bottom: 4, height: 22, minValueSpan: DAY, brushSelect: false },
      ],
      xAxis: [common(0), common(1)],
      yAxis: [
        yAxis(0, { type: "value", axisLabel: { color: "#71717A", fontSize: 11, formatter: ChartAxes.money } }),
        yAxis(1, { min: 0, scale: false, axisLabel: { color: "#71717A", fontSize: 11, formatter: ChartAxes.percent } }),
      ],
      series: [
        { name: "BTC 价格", type: "line", xAxisIndex: 0, yAxisIndex: 0, data: sx.price, connectNulls: false, showSymbol: true, symbolSize: symbolFn(sx.price, false),
          lineStyle: { color: COLOR.price, width: 1.8 }, itemStyle: { color: COLOR.price } },
        { name: "多头强平强度", type: "bar", xAxisIndex: 1, yAxisIndex: 1, data: sx.liq, barMinWidth: 1.5, barMaxWidth: 10,
          itemStyle: { color: COLOR.liq } },
      ],
    };
  }

  function draw() {
    if (!S || !S.chartEl) return;
    if (!window.echarts) { S.chartEl.innerHTML = '<div class="state-error">图表库未加载（需要访问 cdnjs）。数据已就绪，但无法绘制。</div>'; return; }
    const el = S.chartEl;
    if (el.clientWidth === 0) return; // 页面隐藏时宽度为 0，显示后由 ResizeObserver 再次触发
    const range = { start: toTs(S.data.levStart || S.data.first), end: toTs(S.data.last) };
    const sx = seriesFor(range);
    S.last = { range: range, sx: sx };
    if (S.chart) { S.chart.dispose(); S.chart = null; }
    el.innerHTML = "";
    S.chart = window.echarts.init(el, null, { renderer: "svg" });
    S.chart.setOption(option(sx, el.clientWidth < 560), true);
    const chart = S.chart;
    function refreshReading(){
      const zoom=chart.getOption().dataZoom?.[0];
      const start=zoom?.startValue ?? range.start, end=zoom?.endValue ?? range.end;
      const points=sx.liq.filter(([day,value])=>Number.isFinite(value)&&toTs(day)>=start&&toTs(day)<=end);
      const target=S.root.querySelector(".liq-reading");
      if(!points.length){target.textContent="所选区间暂无有效爆仓读数。";return;}
      const peak=points.reduce((a,b)=>a[1]>=b[1]?a:b), last=points.at(-1);
      target.textContent="看涨 BTC 的人，如果账户里的钱不够维持这笔合约，交易所就会替他把仓位关掉，这叫多头爆仓。最后一天，每 1 万美元当天开始时还开着的合约中，有相当于 "+(last[1]*100).toFixed(2)+" 美元的看涨仓位被迫关掉。"+(last[1]<peak[1]?"相对区间峰值，被迫平仓的压力已有所减轻。":"期末处于区间最高强平强度。")+points[0][0]+" 至 "+last[0]+"，共 "+points.length+" 天有效读数。"+peak[0]+" 的多头爆仓强度最高，相当于日初总持仓的 "+peak[1].toFixed(2)+"%。期末强度为 "+last[1].toFixed(2)+"%。";
    }
    chart.off("datazoom");
    chart.on("datazoom",refreshReading);
    refreshReading();

  }

  function dispose() {
    S?.ro?.disconnect();
    S?.chart?.dispose();
    S = null;
  }

  function mount(root, input) {
    if (!root) return;
    dispose();
    const data = build(input.price, input.liq);
    if (!data.last) {
      root.innerHTML = '<section class="structure card"><div class="structure-head"><div><h3>价格 · 强平对照</h3></div></div><div class="empty-state">暂无数据</div></section>';
      return;
    }
    root.innerHTML = '<section class="structure card" aria-labelledby="structure-title">'
      + '<div class="structure-head"><div><h3 id="structure-title">价格 · 强平对照</h3>'
      + '</div></div>'
      + '<div class="structure-legend"><span><i style="background:' + COLOR.price + '"></i>BTC 价格（橙）</span>'
      + '<span><i style="background:' + COLOR.liq + '"></i>多头强平强度（红）</span></div>'
      + '<aside class="chart-reading"><b>怎么看这张图？</b><p class="liq-reading"></p></aside>'
      + '<div class="structure-chart" role="img" aria-label="价格与多头强平强度的两层联动图"></div>'
      + '</section>';
    S = {
      root, data, chart: null,
      chartEl: root.querySelector(".structure-chart"),
    };
    let lastW = 0;
    S.ro = new ResizeObserver(() => {
      if (S?.root !== root) return;
      const w = S.chartEl.clientWidth;
      if (w === 0) return;
      if (!S.chart || Math.abs(w - lastW) > 1) { lastW = w; draw(); } else S.chart.resize();
    });
    S.ro.observe(S.chartEl);
    draw();
  }

  function loading(root) {
    if (root) root.innerHTML = '<section class="structure card"><div class="skeleton" style="height:24px;width:220px"></div><div class="skeleton" style="height:520px;margin-top:16px"></div></section>';
  }

  function failed(root, message) {
    if (root) root.innerHTML = '<section class="structure card"><div class="state-error">' + esc(message) + '</div></section>';
  }

  // 方便验证：读取当前展示范围与三条序列的有效天数
  function snapshot() {
    return S && S.last ? { start: toDate(S.last.range.start), end: toDate(S.last.range.end), days: S.last.sx.days.length, valid: S.last.sx.valid, range: "all" } : null;
  }

  window.Structure = { dispose, mount: mount, loading: loading, failed: failed, snapshot: snapshot, _tooltip: ts => (S ? tooltipHtml(ts) : "") };
})();
