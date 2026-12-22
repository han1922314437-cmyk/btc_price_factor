import { useEffect, useMemo, useRef, useState } from "react";
import * as ec from "echarts/core";
import {
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { LineChart } from "echarts/charts";
import { history } from "./comparison.mjs";
import { usd, pct } from "./format";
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
  const views = {
    nav: "资产净值",
    gain: "累计收益",
    drawdown: "历史回撤",
    allocation: "BTC 仓位",
    cost: "平均持仓成本",
  };
  const [view, setView] = useState<keyof typeof views>("nav");
  const dollar = view === "nav" || view === "cost";
  const curves = useMemo(() => {
    const benchmarks = [
      [main.id, main.name, "#F7931A"],
      ["B1", "一次性买入", "#3268DC"],
      ["D12", "12 个月定投", "#8553CA"],
    ];
    return benchmarks
      .filter(([id], i) => !i || id !== main.id)
      .map(([id, name, color]) => {
        const window = result.all.find((r) => r.id === id).windows[index];
        return {
          id,
          name,
          color,
          data: history(result, window),
        };
      });
  }, [result, main, index, w]);
  const active = curves.filter((r) => !hidden.includes(r.id));
  const lastDay = Math.max(...curves.map((c) => c.data.nav.length)) - 1;
  const pos =
    hover != null && hover >= 0 && hover <= lastDay
      ? hover
      : w.b - w.a - Number(view === "allocation" || view === "cost");
  const empty = active.every((r) => r.data[view].every((x) => x == null));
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
        data: result.dates.slice(w.a, w.a + lastDay + 1),
        axisTick: { show: false },
        axisLabel: { hideOverlap: true },
      },
      yAxis: {
        type: "value",
        scale: true,
        min: ({ min }: { min: number }) =>
          Math.max(
            view === "gain" || view === "drawdown" ? -1 : 0,
            min - Math.abs(min) * 0.03,
          ),
        max: view === "allocation" ? 1 : view === "drawdown" ? 0 : undefined,
        position: "right",
        axisLabel: {
          formatter: (x: number) =>
            dollar
              ? "$" + x.toLocaleString("en-US")
              : Number((x * 100).toFixed(2)) + "%",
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
        data: r.data[view],
        connectNulls: false,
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
  }, [result, main, index, hidden, view]);
  return (
    <section>
      {!!result.target && (
        <p>
          {w.hit ? "达标退出" : "到期未达标"} · 持有 {w.b - w.a} 天 · 净盈亏{" "}
          {usd((w.end - 1) * result.capital)}
          。各策略按同一目标独立结束，曲线止于各自退出日。
        </p>
      )}
      <div className="row">
        <div className="categories" role="group" aria-label="回测指标">
          {(Object.keys(views) as (keyof typeof views)[]).map((k) => (
            <button
              key={k}
              aria-pressed={view === k}
              onClick={() => setView(k)}
            >
              {views[k]}
            </button>
          ))}
        </div>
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
            {r.name}{" "}
            <b>
              {r.data[view][pos] == null
                ? "—"
                : dollar
                  ? usd(r.data[view][pos])
                  : pct(r.data[view][pos])}
            </b>
          </button>
        ))}
      </div>
      <div className="plot" ref={el} />
      {empty && <p>所选曲线在该窗口没有 BTC 持仓。</p>}
      <p>
        {
          {
            nav: "按日收盘结算，净值包含现金利息和交易成本。",
            gain: "累计收益为相对起始总资产的涨跌幅，含现金利息与交易成本。",
            drawdown: "从此前最高账户净值跌了多少，回到前高时为 0%。",
            allocation:
              "每日成交后 BTC 市值占账户总资产的比例，默认查看期末清仓前一天。",
            cost: "持仓成本含买入费用，初始持币按起始收盘价计。默认查看清仓前一天。空仓断线，期末清仓后显示 —。",
          }[view]
        }
      </p>
      <p>按住 ⌘ 或 Ctrl 滚轮缩放 · 双击复位</p>
    </section>
  );
}
