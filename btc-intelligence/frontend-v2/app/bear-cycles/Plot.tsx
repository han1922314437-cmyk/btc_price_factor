import { observePlot } from "../resizePlot";
import { useLayoutEffect, useRef, useState } from "react";
import * as ec from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, MarkPointComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { periods, trough, type Cycle } from "./cycles";
ec.use([LineChart, GridComponent, MarkPointComponent, CanvasRenderer]);
type Props = {
  series: Cycle[];
  selected: number[];
  limit: number;
  initial: number;
};
const left = 47,
  right = 14;
export default function Plot({ series, selected, limit, initial }: Props) {
  const root = useRef<HTMLDivElement>(null),
    chart = useRef<ec.ECharts>(null);
  const [day, setDay] = useState(initial),
    [locked, lock] = useState(false);
  const [[min, max], range] = useState([0, limit]);
  const focus = Math.min(max, Math.max(min, day));
  useLayoutEffect(() => {
    const instance = ec.init(root.current!);
    chart.current = instance;
    const ro = observePlot(root.current!, instance);
    return () => {
      ro.disconnect();
      instance.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    chart.current!.setOption(
      {
        animation: false,
        grid: { left, right, top: 35, bottom: 52 },
        xAxis: {
          type: "value",
          min,
          max,
          minInterval: 1,
          name: "距离高点的天数",
          nameLocation: "middle",
          nameGap: 32,
          splitNumber: root.current!.clientWidth < 600 ? 4 : 10,
          axisLabel: {
            hideOverlap: true,
            showMaxLabel: true,
            showMinLabel: true,
            formatter: (v: number) => String(v),
          },
          splitLine: { show: false },
          axisTick: { show: false },
          axisLine: { onZero: false, show: false },
        },
        yAxis: {
          type: "value",
          min: -100,
          max: 0,
          interval: 10,
          axisLabel: { formatter: "{value}%" },
          splitLine: { lineStyle: { color: "#e8edf3" } },
        },
        series: selected.map((i) => {
          const c = series[i],
            color = periods[i][1],
            low = trough(c, limit);
          return {
            type: "line",
            name: periods[i][0],
            silent: true,
            z: i === 0 ? 5 : 3,
            showSymbol: false,
            connectNulls: false,
            smooth: false,
            data: c.data.slice(0, limit + 1).map((p, j) => [j, p?.pct ?? null]),
            lineStyle: { color, width: i === 0 ? 3 : 1.8 },
            markPoint: {
              silent: true,
              symbol: "circle",
              symbolSize: 10,
              label: { show: false },
              itemStyle: { color: "white", borderColor: color, borderWidth: 2 },
              data:
                low.i >= min && low.i <= max
                  ? [{ coord: [low.i, low.pct] }]
                  : [],
            },
          };
        }),
      },
      true,
    );
  }, [series, selected, min, max, limit]);
  function fraction(x: number) {
    const r = root.current!.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(1, (x - r.left - left) / (r.width - left - right)),
    );
  }
  function pick(x: number) {
    return Math.round(min + (max - min) * fraction(x));
  }
  useLayoutEffect(() => {
    const el = root.current!;
    function zoom(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const f = fraction(e.clientX);
      range(([a, b]) => {
        const width = Math.min(
          limit,
          Math.max(7, Math.round((b - a) * Math.exp(e.deltaY * 0.002))),
        );
        const target = Math.round(a + f * (b - a - width));
        const start = Math.max(
          0,
          Math.min(
            limit - width,
            locked ? Math.max(day - width, Math.min(day, target)) : target,
          ),
        );
        return [start, start + width];
      });
    }
    el.addEventListener("wheel", zoom, { passive: false });
    return () => el.removeEventListener("wheel", zoom);
  }, [limit, locked, day]);
  const x = (focus - min) / (max - min);
  return (
    <>
      <div
        className="bear-plot"
        onPointerMove={(e) => {
          if (!locked && e.pointerType !== "touch") setDay(pick(e.clientX));
        }}
        onPointerLeave={() => {
          if (!locked) setDay(Math.min(max, Math.max(min, initial)));
        }}
        onClick={(e) => {
          setDay(pick(e.clientX));
          lock(!locked);
        }}
        onDoubleClick={() => {
          range([0, limit]);
          lock(false);
          setDay(initial);
        }}
        tabIndex={0}
        role="group"
        aria-label="各轮 BTC 跌幅，左右方向键逐日查看，回车锁定"
        onKeyDown={(e) => {
          if (e.key === "Enter") lock(!locked);
          if (e.key === "Escape") {
            lock(false);
            setDay(initial);
          }
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            setDay(
              Math.max(
                min,
                Math.min(max, focus + (e.key === "ArrowRight" ? 1 : -1)),
              ),
            );
          }
        }}
      >
        <div className="absolute inset-0" ref={root} />
        <div
          className="absolute pointer-events-none"
          style={{ left, right, top: 35, bottom: 52 }}
        >
          <div
            className="absolute h-full border-l border-dashed border-gray-400"
            style={{ left: x * 100 + "%" }}
          />
          <span
            style={{ left: "clamp(42px," + x * 100 + "%,100% - 42px)" }}
            className="absolute -top-8 -translate-x-1/2 bg-gray-800 text-white text-xs px-2 py-1 rounded-md whitespace-nowrap"
          >
            第 {focus} 天
          </span>
          {selected.map((i) => {
            const p = series[i].data[focus];
            return (
              p && (
                <i
                  key={i}
                  className="absolute size-2.5 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2"
                  style={{
                    top: -p.pct + "%",
                    left: x * 100 + "%",
                    background: periods[i][1],
                  }}
                />
              )
            );
          })}
        </div>
      </div>
      <div className="bear-readout">
        <b>
          第 {focus} 天{locked ? " · 已锁定" : ""}
        </b>
        {selected.map((i) => {
          const p = series[i].data[focus];
          return (
            <span key={i}>
              {i ? periods[i][0] : "本轮熊市"}　
              <b style={{ color: periods[i][1] }}>
                {p ? p.pct.toFixed(2) + "%" : "—"}
              </b>
              <small>{p?.date ?? "无对应数据"}</small>
            </span>
          );
        })}
      </div>
      <small>
        移动查看同日跌幅 · 单击锁定或解锁 · 按住 ⌘ 或 Ctrl 滚轮缩放 · 双击复位
      </small>
    </>
  );
}
