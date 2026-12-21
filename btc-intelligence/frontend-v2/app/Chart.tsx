import { observePlot } from "./resizePlot";
import { useEffect, useMemo, useRef, useState } from "react";
import * as ec from "echarts/core";
import { CustomChart, LineChart } from "echarts/charts";
import {
  GridComponent,
  DataZoomComponent,
  TooltipComponent,
  MarkAreaComponent,
  MarkLineComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { type Point, format } from "./data";
ec.use([
  CustomChart,
  LineChart,
  GridComponent,
  DataZoomComponent,
  TooltipComponent,
  MarkAreaComponent,
  MarkLineComponent,
  CanvasRenderer,
]);
import { printValue } from "./catalog";
import { points as parsePoints } from "./data";
import { BTC, RP, DISCOUNT, discountPeriods, discountSeries } from "./discount";

const MA200_BAND_COLORS = {
  below: "#FCECEC",
  atOrAbove: "#E8F5EF",
} as const;
import { latestRealizedPrice, weeklyData, pressureSeries, pressureValue, PRESSURE, PRESSURE_FACTOR } from "./pressure";

function dailyRatios(history: Point[], seed: Point[], mayer: Point[]) {
  const ratios = new Map(mayer);
  const prices = [...seed, ...history.slice(0, 199)];
  for (let i = 199; i < prices.length; i++) {
    const [day, close] = prices[i];
    if (ratios.has(day) || Date.parse(day) - Date.parse(prices[i - 199][0]) !== 199 * 86400000)
      continue;
    const total = prices.slice(i - 199, i + 1).reduce((sum, [, v]) => sum + v, 0);
    ratios.set(day, close * 200 / total);
  }
  return ratios;
}

function backgroundBands(rows: Point[], ratios: Map<string, number>) {
  const bands: { xAxis: string; itemStyle: { color: string } }[][] = [];
  let color = "";
  for (const [day] of rows) {
    const v = ratios.get(day),
      next = v == null
        ? ""
        : v < 1 ? MA200_BAND_COLORS.below : MA200_BAND_COLORS.atOrAbove;
    // Share the transition date without bridging missing MA200 data.
    if (color && next) bands[bands.length - 1][1].xAxis = day;
    if (next !== color && next)
      bands.push([
        { xAxis: day, itemStyle: { color: next } },
        { xAxis: day, itemStyle: { color: next } },
      ]);
    color = next;
  }
  return bands;
}

const grid = { left: 10, right: 84, top: 15, bottom: 40 };
type Props = {
  liveDay?: string;
  livePrice?: number;
  currentPrice?: number;
  metric?: { name: string; unit: string };
  rows: Point[];
  mayer: Point[];
  detail: boolean;
};
export default function Chart({
  rows: history,
  mayer,
  detail,
  metric,
  liveDay,
  livePrice,
  currentPrice,
}: Props) {
  const rows = useMemo<Point[]>(() =>
    liveDay && livePrice ? [...history, [liveDay, livePrice]] : history,
    [history, liveDay, livePrice]);
  const ref = useRef<HTMLDivElement>(null),
    chart = useRef<ec.EChartsType | null>(null);
  const [range, setRange] = useState(0),
    [logScale, setLogScale] = useState(true),
    [manualMeasure, toggle] = useState(false),
    [bounds, setBounds] = useState<[number, number] | null>(null);
  const priceChart = !detail && !metric;
  const measure = priceChart || manualMeasure;
  const [weekly, setWeekly] = useState(true);
  const averageLabel = weekly ? "MA200W" : "MA200D";
  const [showBands, setShowBands] = useState(true);
  const [showDiscount, setShowDiscount] = useState(true);
  const [showRealized, setShowRealized] = useState(true);
  const [dailySeed, setDailySeed] = useState<Point[]>([]);
  const [seed, setSeed] = useState<Point[]>([]);
  const [costs, setCosts] = useState<Point[]>([]);
  const [pinned, pin] = useState<number | null>(null);
  const pressX = useRef(0);
  const [cursor, setCursor] = useState<number | null>(null);
  useEffect(() => {
    if (!priceChart || !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
    const controller = new AbortController();
    fetch("/data/local/series/home_weekly_seed.json", { signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(series => {
        if (!controller.signal.aborted) setSeed(parsePoints(series));
      }).catch(() => { /* Coinbase-only history remains available. */ });
    fetch("/data/local/series/home_daily_seed.json", { signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(series => {
        if (!controller.signal.aborted) setDailySeed(parsePoints(series));
      }).catch(() => { /* Coinbase-only history remains available. */ });
    fetch("/data/local/series/home_realized_price.json", {
      signal: controller.signal, cache: "no-store",
    }).then(res => res.ok ? res.json() : null).then(series => {
      if (controller.signal.aborted) return;
      const points = parsePoints(series);
      setCosts(points);
    }).catch(() => { /* Leave missing local data blank. */ });
    return () => controller.abort();
  }, [priceChart]);
  const realized = useMemo(() => {
    const map = new Map(costs);
    const values = history.map(([day]) => map.get(day) ?? null);
    if (liveDay) values.push(map.get(liveDay) ?? null);
    return values;
  }, [history, costs, liveDay]);
  const [showPressure, setPressure] = useState(true);
  const preference = "btc.home.extremePressure";
  useEffect(() => {
    if (!priceChart) return;
    try { setPressure(localStorage.getItem(preference) !== "off"); } catch { /* storage disabled */ }
  }, [priceChart]);
  const today = new Date().toISOString().slice(0,10);
  const weeks = useMemo(() => weeklyData(priceChart && history.length
    ? [...seed.filter(([day]) => day < history[0][0]), ...history] : [], today),
    [priceChart, seed, history, today]);
  const latestCost = latestRealizedPrice(costs, today);
  const pressure = useMemo(() => pressureValue(costs, weeks.average,
    currentPrice ?? livePrice ?? history.at(-1)?.[1], today),
    [costs, weeks, currentPrice, livePrice, history, today]);
  const verticalAxis = (log: boolean) => ({
    type: log ? "log" : "value",
    scale: true,
    position: "right",
    splitLine: { lineStyle: { color: "#e9ebef" } },
    axisLabel: {
      formatter: (v: number) =>
        metric
          ? v.toLocaleString("zh-CN")
          : detail
            ? v.toFixed(2)
            : "$" + v.toLocaleString("en-US"),
    },
  });
  useEffect(() => {
    const el = ref.current!,
      c = ec.init(el);
    chart.current = c;
    const ratios = priceChart ? weeks.ratios : new Map(mayer);
    const bands = backgroundBands(rows, ratios);
    c.setOption({
      animation: false,
      grid,
      xAxis: {
        type: "category",
        data: rows.map((r) => r[0]),
        boundaryGap: false,
        axisLabel: { hideOverlap: true },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: verticalAxis(!detail && logScale),
      tooltip: {
        trigger: "axis",
        showContent: detail,
        axisPointer: priceChart
          ? { type: "line", axis: "x", lineStyle: { type: "dashed" } }
          : { type: detail ? "cross" : "line" },
        ...(!priceChart && {
          valueFormatter: (n: number) =>
            !Number.isFinite(n) ? "—" : metric ? printValue(n, metric.unit) : format(n, detail),
        }),
      },
      dataZoom: [
        {
          type: "inside",
          minValueSpan: 1,
          filterMode: "filter",
          zoomOnMouseWheel: navigator.platform.includes("Mac")
            ? "meta"
            : "ctrl",
        },
      ],
      series: [
        {
          type: "line",
          name: metric ? metric.name : detail ? "梅耶倍数" : "美元",
          data: rows.map((x) => x[1]),
          showSymbol: false,
          lineStyle: { width: priceChart ? 2 : 1.7 },
          ...(priceChart && { z: 5, emphasis: { disabled: true } }),
          color: priceChart ? BTC : "#f68b18",
          markArea: { silent: true, data: bands },
          markLine:
            !metric && detail
              ? { silent: true, symbol: "none", data: [{ yAxis: 1 }] }
              : undefined,
        },
        ...(priceChart ? [{
          id: "realized_price",
          type: "line",
          name: "Realized Price",
          color: RP, z: 4, emphasis: { disabled: true },
          lineStyle: { width: 1.5, opacity: showRealized ? 1 : 0 },
          showSymbol: false,
          data: realized,
        }, discountSeries(rows, realized, showDiscount), pressureSeries(rows, realized, null)] : []),
      ],
    });
    if (priceChart) {
      setCursor(null);
      c.on("updateAxisPointer", (event: { axesInfo?: { axisDim: string; value: number }[] }) => {
        const i = event.axesInfo?.find(axis => axis.axisDim === "x")?.value;
        setCursor(Number.isInteger(i) ? i : null);
      });
      c.on("globalout", () => setCursor(null));
    }
    const observer = observePlot(el, c);
    return () => {
      observer.disconnect();
      c.dispose();
    };
  }, [history, mayer, detail, liveDay]);
  useEffect(() => {
    if (priceChart) chart.current?.setOption({
      series: [
        { id: "realized_price", data: realized, lineStyle: { opacity: showRealized ? 1 : 0 } },
        discountSeries(rows, realized, showDiscount),
      ],
    });
  }, [priceChart, showRealized, realized, showDiscount, livePrice, mayer]);
  useEffect(() => {
    if (!priceChart || !history.length) return;
    // The Mayer multiple is the daily close divided by its 200-day average.
    const ratios = weekly ? weeks.ratios : dailyRatios(history, dailySeed, mayer);
    chart.current?.setOption({
      series: [{ markArea: { silent: true, data: showBands ? backgroundBands(history, ratios) : [] } }],
    });
  }, [priceChart, weeks, dailySeed, history, liveDay, mayer, showBands, weekly]);
  useEffect(() => {
    if (priceChart) chart.current?.setOption({
      series: [pressureSeries(rows, realized, showPressure ? pressure : null, showRealized)],
    });
  }, [priceChart, rows, realized, pressure, showPressure, showRealized, mayer]);
  // Update the last marker without recreating the chart or resetting zoom.
  useEffect(() => {
    if (!liveDay || !livePrice) return;
    chart.current?.setOption({
      series: [
        {
          data: [
            ...history.map((p) => p[1]),
            {
              value: livePrice,
              symbol: "circle",
              symbolSize: 10,
              itemStyle: {
                color: priceChart ? BTC : "#f68b18",
                borderWidth: 2,
                borderColor: "#fff",
              },
            },
          ],
          showSymbol: true,
          symbolSize: 0,
        },
      ],
    });
  }, [history, liveDay, livePrice]);
  useEffect(() => {
    const c = chart.current;
    c?.setOption({ dataZoom: [{ moveOnMouseMove: priceChart ? "shift" : !measure }] });
    start.current = null;
    setBounds(null);
    if (!priceChart || !c) return;
    const clearSelection = () => {
      pin(null);
      start.current = null;
      setBounds(null);
    };
    c.on("datazoom", clearSelection);
    return () => { if (!c.isDisposed()) c.off("datazoom", clearSelection); };
  }, [measure, history, liveDay, priceChart, mayer]);
  useEffect(() => {
    const c = chart.current;
    if (!priceChart || !c) return;
    const date = pinned == null ? null : rows[pinned]?.[0];
    const x = date ? Number(c.convertToPixel({ xAxisIndex: 0 }, pinned)) : 0;
    c.setOption({
      tooltip: { triggerOn: date ? "none" : "mousemove|click" },
      series: [{ markLine: {
        silent: true, symbol: "none", z: 10,
        lineStyle: { type: "solid", color: "#1769ff", width: 2 },
        label: {
          position: "end", distance: -28,
          align: x < 60 ? "left" : "center",
          backgroundColor: "#1949df", color: "#fff", padding: [5, 8],
          borderRadius: 4, fontSize: 12, formatter: date ?? "",
        },
        data: date ? [{ xAxis: date }] : [],
      } }],
    });
    if (date) c.dispatchAction({ type: "hideTip" });
  }, [pinned, priceChart, history, liveDay, mayer]);
  function changeScale(log: boolean) {
    if (detail || metric || log === logScale) return;
    chart.current?.setOption({ yAxis: verticalAxis(log) });
    setLogScale(log);
  }
  function zoom(n: number) {
    changeScale(n === 0 || n === 1460);
    pin(null);
    setCursor(null);
    setRange(n);
    start.current = null;
    setBounds(null);
    chart.current?.dispatchAction({
      type: "dataZoom",
      startValue: n
        ? Math.max(
            0,
            rows.findIndex(
              ([d]) =>
                Date.parse(d) >=
                Date.parse(rows[rows.length - 1][0]) - n * 86400000,
            ),
          )
        : 0,
      endValue: rows.length - 1,
    });
  }
  const start = useRef<number | null>(null);
  function pick(x: number) {
    const c = chart.current!;
    const clamped = Math.max(grid.left, Math.min(c.getWidth() - grid.right, x));
    const i = Number(c.convertFromPixel({ xAxisIndex: 0 }, clamped));
    return Math.min(rows.length - 1, Math.max(0, Math.round(i)));
  }
  function updateBounds(x: number) {
    if (start.current == null) return;
    const end = pick(x);
    setBounds([Math.min(start.current, end), Math.max(start.current, end)]);
  }
  function selection() {
    const c = chart.current;
    if (!measure || !bounds || !c || c.isDisposed()) return;
    const [first, last] = bounds;
    const a = rows[first], b = rows[last];
    if (!a || !b) return;
    // Fractions of the plot width keep the band aligned on resize.
    const position = (i: number) =>
      (Number(c.convertToPixel({ xAxisIndex: 0 }, i)) - grid.left) /
      (c.getWidth() - grid.left - grid.right);
    const left = position(first), right = position(last);
    const value = (v: number) => metric ? printValue(v, metric.unit) : format(v, detail);
    const change = metric
      ? printValue(b[1] - a[1], metric.unit === "percent" ? "" : metric.unit) +
        (metric.unit === "percent" ? " 个百分点" : "")
      : ((b[1] / a[1] - 1) * 100).toFixed(2) + "%";
    return {
      left, right,
      dates: first === last ? a[0] : a[0] + " 至 " + b[0],
      summary: first === last ? value(a[1]) : value(a[1]) + " → " + value(b[1]) + "　区间变化 " + change,
    };
  }
  const selected = selection();
  const latestCommon = useMemo(() => {
    for (let i = realized.length - 1; i >= 0; i--) {
      if (realized[i] != null) return i;
    }
    return history.length - 1;
  }, [realized, history]);
  const periods = useMemo(() => priceChart ? discountPeriods(rows, realized) : [],
    [priceChart, rows, realized]);
  const active = pinned ?? cursor;
  const index = active != null && rows[active] ? active : latestCommon;
  const period = active != null ? periods[active] : null;
  const current = rows[index];
  const cost = realized[index];
  const ratio = cost && Number.isFinite(current?.[1]) ? current[1] / cost : null;
  const gap = ratio == null ? null : (ratio - 1) * 100;
  return (
    <div id="chart" className="scroll-mt-28">
      {(!priceChart || !liveDay) && (
        <div className="row bar">
          {(metric || detail || !liveDay) && (
            <b>
              {metric ? metric.name : detail ? "梅耶倍数走势" : logScale ? "历史价格 · 对数坐标" : "历史价格 · 线性坐标"}
            </b>
          )}
          {!priceChart && (
            <div>
              {[30, 90, 365, 1460, 0].map((n, i) => (
                <button key={n} aria-pressed={range === n} onClick={() => zoom(n)}>
                  {["30D", "90D", "1Y", "4Y", "All"][i]}
                </button>
              ))}
            </div>
          )}
          {!priceChart && (
            <div>
              <button aria-pressed={!measure} onClick={() => toggle(false)}>
                平移
              </button>
              <button aria-pressed={measure} onClick={() => toggle(true)}>
                框选涨跌
              </button>
            </div>
          )}
        </div>
      )}
      {priceChart && current && (
        <div className="btc-toolbar">
          <div className="btc-readout" role="group" aria-label="价格对照">
            <b>{current[0]}{current[0] === liveDay ? " · 实时" : ""}</b>
            <span><i style={{ backgroundColor: BTC }} />BTC <b>{format(current[1], false)}</b></span>
            <span><i style={{ backgroundColor: RP }} />Realized Price <b>{format(cost, false)}</b></span>
            <span title="相对实现价格偏离率">偏离率
              <b style={{ color: !gap ? undefined : gap > 0 ? "#15803d" : "#d53543" }}>
                {gap == null ? "—" : (gap > 0 ? "+" : gap < 0 ? "−" : "") + Math.abs(gap).toFixed(2) + "%"}
              </b>
            </span>
            <span>MVRV <b>{ratio == null ? "—" : ratio.toFixed(4)}</b></span>
            {period && <span>折价区间 <b>{period}</b></span>}
          </div>
          <div className="btc-scale" role="group" aria-label="背景均线周期">
            <button type="button" aria-pressed={!weekly} onClick={() => setWeekly(false)}>
              200 日
            </button>
            <button type="button" aria-pressed={weekly} onClick={() => setWeekly(true)}>
              200 周
            </button>
          </div>
          <div className="btc-scale" role="group" aria-label="价格坐标">
            <button aria-pressed={!logScale} onClick={() => changeScale(false)}>
              线性
            </button>
            <button aria-pressed={logScale} onClick={() => changeScale(true)}>
              对数
            </button>
          </div>
        </div>
      )}
      <div
        onPointerLeave={() => setCursor(null)}
        className={measure ? "relative touch-none select-none" : "relative"}
        onDoubleClick={() => zoom(0)}
        onPointerDown={(e) => {
          if (!measure || !e.isPrimary || e.button !== 0 || (priceChart && e.shiftKey)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          if (!chart.current?.containPixel("grid", [x, e.clientY - rect.top])) return;
          pressX.current = x;
          start.current = pick(x);
          if (priceChart) setBounds(null);
          else updateBounds(x);
          e.currentTarget.setPointerCapture(e.pointerId);
          chart.current.dispatchAction({ type: "hideTip" });
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || start.current == null) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          if (priceChart && Math.abs(x - pressX.current) < 4) return;
          pin(null);
          updateBounds(x);
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary || start.current == null) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          if (priceChart && Math.abs(x - pressX.current) < 4) {
            setBounds(null);
            setCursor(start.current);
            pin(start.current);
          } else {
            pin(null);
            updateBounds(x);
          }
          start.current = null;
        }}
        onLostPointerCapture={() => (start.current = null)}
      >
        <div ref={ref} className="btc-plot h-80 md:h-96" />
        {measure && !priceChart && <div className="absolute inset-0 cursor-crosshair" />}
        {selected && (
          <div className="absolute pointer-events-none" style={grid}>
            <div className="absolute inset-y-0 border-x border-blue-600 bg-blue-500/15"
              style={{ left: selected.left * 100 + "%", width: (selected.right - selected.left) * 100 + "%" }} />
            <span className="absolute top-1 whitespace-nowrap rounded bg-blue-700 px-2 py-1 text-xs text-white"
              style={{
                left: (selected.left + selected.right) * 50 + "%",
                transform: "translateX(-" + (selected.left + selected.right) * 50 + "%)",
              }}>
              {selected.dates}
            </span>
          </div>
        )}
      </div>
      <div className="row">
        {metric ? (
          <small>{rows[0][0]} 至 {rows[rows.length - 1][0]}</small>
        ) : (
          <small className="ma200-legend flex-wrap">
            {priceChart ? (
              <>
                <span className="ma200-legend-item">
                  <span aria-hidden="true" style={{ width: 16, height: 2, backgroundColor: BTC }} />
                  BTC 价格
                </span>
                <button type="button" aria-pressed={showRealized}
                  title="Realized Price · Coin Metrics（PriceUSD ÷ CapMVRVCur）"
                  className="ma200-legend-item aria-[pressed=false]:opacity-50"
                  onClick={() => setShowRealized(v => !v)}>
                  <span aria-hidden="true" style={{ width: 16, height: 2, backgroundColor: RP }} />
                  Realized Price
                </button>
                <button type="button" aria-pressed={showPressure}
                  className="ma200-legend-item pressure-key"
                  aria-describedby="pressure-help"
                  onClick={() => {
                    setPressure(!showPressure);
                    try { localStorage.setItem(preference, showPressure ? "off" : "on"); } catch { /* session only */ }
                  }}>
                  <svg width="17" height="4" aria-hidden="true">
                    <path d="M0 2H17" stroke={PRESSURE} strokeWidth="1.5" strokeDasharray="6 5" />
                  </svg>
                  极端压力线
                  <span role="tooltip" id="pressure-help">
                    <span>最新实现价格 <b>{format(latestCost, false)}</b></span>
                    <span>实现价格 × {PRESSURE_FACTOR} <b>{format(latestCost == null ? null : latestCost * PRESSURE_FACTOR, false)}</b></span>
                    <span>200 周均线（MA200W）<b>{format(weeks.average, false)}</b></span>
                    计算公式：Min（实现价格 × {PRESSURE_FACTOR}，200 周均线）
                  </span>
                </button>
                {[
                  { label: "价格 ≥ " + averageLabel, color: MA200_BAND_COLORS.atOrAbove },
                  { label: "价格 < " + averageLabel, color: MA200_BAND_COLORS.below },
                  { label: "价格 < Realized Price", color: DISCOUNT },
                ].map(({ label, color }) => (
                  <button key={label} type="button"
                    aria-pressed={color === DISCOUNT ? showDiscount : showBands}
                    className="ma200-legend-item aria-[pressed=false]:opacity-50"
                    onClick={() => color === DISCOUNT ? setShowDiscount(v => !v) : setShowBands(v => !v)}>
                    <span className="ma200-legend-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </>
            ) : (
              <>
                <span className="ma200-legend-item">
                  <span className="ma200-legend-swatch" style={{ backgroundColor: MA200_BAND_COLORS.atOrAbove }} aria-hidden="true" />
                  价格 ≥ MA200
                </span>
                <span className="ma200-legend-item">
                  <span className="ma200-legend-swatch" style={{ backgroundColor: MA200_BAND_COLORS.below }} aria-hidden="true" />
                  价格 &lt; MA200
                </span>
              </>
            )}
          </small>
        )}
        {priceChart && (
          <small>按住 ⌘ 或 Ctrl 滚轮缩放 · 双击复位</small>
        )}
        {(!priceChart || selected) && <small>
          {selected ? selected.dates + "　" + selected.summary :
            (measure ? "拖动选择区间" : "按住 ⌘ 或 Ctrl 滚轮缩放 · 双击复位")}
        </small>}
      </div>
    </div>
  );
}
