import { useEffect, useRef, useState } from "react";
import * as ec from "echarts/core";
import {
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { LineChart } from "echarts/charts";
import { usd } from "./format";
ec.use([
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  CanvasRenderer,
  LineChart,
]);
export default function Equity({ result, main, index, choose }) {
  const el = useRef<HTMLDivElement>(null);
  const [hidden, toggle] = useState<string[]>([]);
  const [hover, inspect] = useState<number | null>(null);
  const w = main.windows[index];
  const colors = ["#F7931A", "#3268DC", "#8553CA"];
  const curves = [
    main,
    ...["D12", "B1"].map((id) => result.all.find((r) => r.id === id)),
  ]
    .map((r, i) => ({ ...r, color: colors[i] }))
    .filter((r, i) => !i || r.id !== main.id);
  const active = curves.filter((r) => !hidden.includes(r.id));
  const pos = hover ?? w.b - w.a;
  useEffect(() => {
    const c = ec.init(el.current);
    c.setOption({
      animation: false,
      grid: { left: 12, right: 14, top: 14, bottom: 22, containLabel: true },
      tooltip: {
        trigger: "axis",
        showContent: false,
        axisPointer: { type: "line", lineStyle: { type: "dashed" } },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: result.dates.slice(w.a, w.b + 1),
        axisTick: { show: false },
        axisLabel: { hideOverlap: true },
      },
      yAxis: {
        type: "value",
        scale: true,
        position: "right",
        axisLabel: {
          formatter: (x: number) => "$" + x.toLocaleString("en-US"),
        },
        splitLine: { lineStyle: { color: "#ebedf0" } },
      },
      dataZoom: [
        {
          type: "inside",
          filterMode: "none",
          zoomOnMouseWheel: false,
          moveOnMouseWheel: false,
        },
      ],
      series: active.map((r) => ({
        type: "line",
        name: r.name,
        data: Array.from(r.windows[index].path),
        showSymbol: false,
        lineStyle: { width: r.id === main.id ? 2.4 : 1.6 },
        color: r.color,
      })),
    });
    c.on("updateAxisPointer", (e: any) =>
      inspect(e.axesInfo?.[0]?.value ?? null),
    );
    c.getZr().on("globalout", () => inspect(null));
    c.getZr().on("dblclick", () =>
      c.dispatchAction({ type: "dataZoom", start: 0, end: 100 }),
    );
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { start, end } = (c.getOption().dataZoom as any)[0],
        ratio = Math.min(1, Math.max(0, e.offsetX / c.getWidth()));
      const span = Math.min(
          100,
          Math.max(2, (end - start) * (e.deltaY > 0 ? 1.2 : 0.8)),
        ),
        lo = Math.max(
          0,
          Math.min(100 - span, start + ratio * (end - start - span)),
        );
      c.dispatchAction({ type: "dataZoom", start: lo, end: lo + span });
    };
    const node = el.current;
    node.addEventListener("wheel", wheel, { passive: false });
    const obs = new ResizeObserver(() => c.resize());
    obs.observe(node);
    inspect(null);
    return () => {
      node.removeEventListener("wheel", wheel);
      obs.disconnect();
      c.dispose();
    };
  }, [result, main, index, hidden]);
  return (
    <section>
      <div className="row">
        <h2>资产净值对比</h2>
        <select
          aria-label="回测区间"
          value={index}
          onChange={(e) => choose(+e.target.value)}
        >
          {main.windows.map((x, i) => (
            <option key={i} value={i}>
              {x.start} 至 {x.finish}
            </option>
          ))}
        </select>
      </div>
      <div className="legend">
        <b>{result.dates[w.a + pos]}</b>
        {curves.map((r) => (
          <button
            key={r.id}
            style={{ "--c": r.color } as React.CSSProperties}
            aria-pressed={!hidden.includes(r.id)}
            onClick={() =>
              toggle(
                hidden.includes(r.id)
                  ? hidden.filter((id) => id !== r.id)
                  : active.length > 1
                    ? [...hidden, r.id]
                    : hidden,
              )
            }
          >
            {r.name} <b>{usd(r.windows[index].path[pos])}</b>
          </button>
        ))}
      </div>
      <div className="plot" ref={el} />
      <p>
        按住 ⌘ 或
        Ctrl 滚轮缩放 · 双击复位
      </p>
    </section>
  );
}
