import { useEffect, useRef, useState } from "react";
import * as ec from "echarts/core";
import { LineChart } from "echarts/charts";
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
  LineChart,
  GridComponent,
  DataZoomComponent,
  TooltipComponent,
  MarkAreaComponent,
  MarkLineComponent,
  CanvasRenderer,
]);
import { printValue } from "./catalog";
type Props = {
  liveDay?: string;
  livePrice?: number;
  metric?: { name: string; unit: string };
  rows: Point[];
  mayer: Point[];
  detail: boolean;
  select: (p?: Point) => void;
};
export default function Chart({
  rows: history,
  mayer,
  detail,
  select,
  metric,
  liveDay,
  livePrice,
}: Props) {
  const rows: Point[] =
    liveDay && livePrice ? [...history, [liveDay, livePrice]] : history;
  const ref = useRef<HTMLDivElement>(null),
    chart = useRef<ec.EChartsType | null>(null);
  const [range, setRange] = useState(0),
    [measure, toggle] = useState(false),
    [result, show] = useState("");
  useEffect(() => {
    const el = ref.current!,
      c = ec.init(el);
    chart.current = c;
    const ratios = new Map(mayer);
    const bands: { xAxis: string; itemStyle: { color: string } }[][] = [];
    let color = "";
    for (const [day] of rows) {
      const v = ratios.get(day),
        next = v == null ? "" : v < 1 ? "#eaf8f4" : "#fff5e8";
      if (next !== color && next)
        bands.push([
          { xAxis: day, itemStyle: { color: next } },
          { xAxis: day, itemStyle: { color: next } },
        ]);
      if (next) bands[bands.length - 1][1].xAxis = day;
      color = next;
    }
    c.setOption({
      animation: false,
      grid: { left: 10, right: 84, top: 15, bottom: 40 },
      xAxis: {
        type: "category",
        data: rows.map((r) => r[0]),
        boundaryGap: false,
        axisLabel: { hideOverlap: true },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: detail ? "value" : "log",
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
      },
      tooltip: {
        trigger: "axis",
        showContent: detail,
        axisPointer: { type: detail ? "cross" : "line" },
        valueFormatter: (n: number) =>
          metric ? printValue(n, metric.unit) : format(n, detail),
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
          lineStyle: { width: 1.7 },
          color: "#f68b18",
          markArea: { silent: true, data: bands },
          markLine:
            !metric && detail
              ? { silent: true, symbol: "none", data: [{ yAxis: 1 }] }
              : undefined,
        },
      ],
    });
    const index = (x: number) =>
      Math.min(
        rows.length - 1,
        Math.max(
          0,
          Math.round(c.convertFromPixel({ xAxisIndex: 0 }, x) as number),
        ),
      );
    function hover(e: PointerEvent) {
      if (!detail && c.containPixel("grid", [e.offsetX, e.offsetY]))
        select(history[index(e.offsetX)]);
      else if (!detail) select();
    }
    const clear = () => select();
    el.addEventListener("pointermove", hover);
    el.addEventListener("pointerleave", clear);
    const observer = new ResizeObserver(() => c.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeEventListener("pointermove", hover);
      el.removeEventListener("pointerleave", clear);
      c.dispose();
    };
  }, [history, mayer, detail, select, liveDay]);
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
                color: "#f68b18",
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
    chart.current?.setOption({ dataZoom: [{ moveOnMouseMove: !measure }] });
    show("");
  }, [measure, history, liveDay]);
  function zoom(n: number) {
    setRange(n);
    show("");
    select();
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
    const i = Number(chart.current?.convertFromPixel({ xAxisIndex: 0 }, x));
    return Math.min(rows.length - 1, Math.max(0, Math.round(i)));
  }
  return (
    <div id="chart" className="scroll-mt-28">
      <div className="row bar">
        <b>
          {metric
            ? metric.name
            : detail
              ? "梅耶倍数走势"
              : liveDay
                ? "历史价格 · 末点为实时价"
                : "历史价格 · 对数坐标"}
        </b>
        <div>
          {[30, 90, 365, 1460, 0].map((n, i) => (
            <button key={n} aria-pressed={range === n} onClick={() => zoom(n)}>
              {["30 天", "90 天", "一年", "四年", "全部"][i]}
            </button>
          ))}
        </div>
        <div>
          <button aria-pressed={!measure} onClick={() => toggle(false)}>
            平移
          </button>
          <button aria-pressed={measure} onClick={() => toggle(true)}>
            框选涨跌
          </button>
        </div>
      </div>
      <div className="relative" onDoubleClick={() => zoom(0)}>
        <div ref={ref} className="h-80 md:h-96" />
        {measure && (
          <div
            className="absolute inset-0 cursor-crosshair touch-none"
            onPointerDown={(e) => {
              start.current = pick(e.nativeEvent.offsetX);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (start.current == null) return;
              const end = pick(e.nativeEvent.offsetX),
                a = rows[Math.min(start.current, end)],
                b = rows[Math.max(start.current, end)];
              if (a && b)
                show(
                  a[0] +
                    " 至 " +
                    b[0] +
                    "　区间变化 " +
                    (metric
                      ? printValue(
                          b[1] - a[1],
                          metric.unit === "percent" ? "" : metric.unit,
                        ) + (metric.unit === "percent" ? " 个百分点" : "")
                      : ((b[1] / a[1] - 1) * 100).toFixed(2) + "%"),
                );
            }}
            onPointerUp={() => (start.current = null)}
            onPointerCancel={() => (start.current = null)}
          />
        )}
      </div>
      <div className="row">
        <small>
          {metric
            ? rows[0][0] + " 至 " + rows[rows.length - 1][0]
            : "200 日均线　🟢 低于　🟠 等于或高于"}
        </small>
        <small>
          {result ||
            (measure ? "拖动选择区间" : "按住 ⌘ 或 Ctrl 滚轮缩放 · 双击复位")}
        </small>
      </div>
    </div>
  );
}
