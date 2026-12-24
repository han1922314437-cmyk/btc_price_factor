"use client";
import HistoryRanks from "./HistoryRanks";
import Live, { type Market } from "./Live";
import Refresh from "./Refresh";
import { useEffect, useState } from "react";
import { source } from "./adapter";
import dynamic from "next/dynamic";
import {
  type Snapshot,
  type Point,
  load,
  status,
  format,
  direction,
} from "./data";
function ChartSkeleton() {
  return (
    <div role="status" className="home-loading">
      <span className="sr-only">正在加载 BTC 历史价格图表</span>
      <div className="btc-toolbar" aria-hidden="true">
        <div className="btc-readout">
          <i /><i /><i /><i />
        </div>
        <div className="btc-scale"><i /><i /></div>
      </div>
      <div aria-hidden="true" className="btc-plot h-80 md:h-96 loading-plot" />
      <div aria-hidden="true" className="loading-keys"><i /><i /><i /></div>
    </div>
  );
}
const HomeChart = dynamic(() => import("./Chart"), {
  ssr: false,
  loading: ChartSkeleton,
});
const DetailChart = dynamic(() => import("./Chart"), {
  ssr: false,
  loading: () => <div className="h-96">正在加载图表…</div>,
});
export default function Dashboard({
  detail,
  live,
}: {
  detail: boolean;
  live?: Market;
}) {
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal)
      .then((snapshot) => {
        set(snapshot);
        if (
          !detail &&
          ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
        ) {
          source()
            .then(({ latest }) => {
              if (!ac.signal.aborted) set({ ...snapshot, latest });
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, []);
  const Chart = detail ? DetailChart : HomeChart;
  if (error)
    return (
      <main className="dashboard-content">
        {live && <Live market={live} />} 暂时无法读取日线。
        <button onClick={() => location.reload()}>重新加载</button>
      </main>
    );
  if (!data)
    return (
      <main className="dashboard-content">
        {live && <Live market={live} />}
        {detail ? "正在读取日线数据…" : <ChartSkeleton />}
      </main>
    );
  const { latest, price, mayer } = data,
    rows = detail ? mayer : price;

  const current = detail ? latest.factors.mayer_multiple : latest.btc_price;
  const last = rows.at(-1);
  const latestPoint: Point | undefined =
    current?.observation_at &&
    current.value != null &&
    (!last || current.observation_at >= last[0])
      ? [current.observation_at, current.value]
      : last;
  const point = latestPoint;
  const spot = live?.q && !live.delayed ? live.q : undefined;
  const liveDay = spot
    ? new Date(spot.time).toISOString().slice(0, 10)
    : undefined;
  const append = liveDay && last && liveDay > last[0] ? liveDay : undefined;
  const showLive = live && (live.q || !live.delayed || !point);

  const ratio = detail
    ? point?.[1]
    : mayer.find((p) => p[0] === point?.[0])?.[1];
  const prev = point && rows[rows.findIndex((x) => x[0] === point[0]) - 1];
  const change = prev && point ? (point[1] / prev[1] - 1) * 100 : null;
  const sorted = [...mayer].sort((a, b) => a[1] - b[1]);
  return (
    <main className="dashboard-content">
      <Refresh version={data.version} />
      <div className="row">
        <div>
          {showLive ? (
            <Live market={live} />
          ) : (
            <>
              <h1>
                {detail ? "梅耶倍数" : "比特币"}　
                <small>
                  {detail ? "价格 ÷ 200 日均价" : "美元 · 日线收盘价"}
                </small>
              </h1>
              {point ? (
                <>
                  <strong>{format(point[1], detail)}</strong>　
                  {change != null && (
                    <b
                      className={
                        change >= 0 ? "text-emerald-700" : "text-red-600"
                      }
                    >
                      {change > 0 ? "+" : ""}
                      {change.toFixed(2)}% 较上一期
                    </b>
                  )}
                  <div>
                    <small>
                      {point[0]}
                      {status(point[0])}
                      {current?.status === "stale" ? " · 数据延迟" : ""}
                    </small>
                  </div>
                </>
              ) : (
                <p>暂无有效读数</p>
              )}
              {!detail && (
                <small>实时行情暂不可用，显示最近收盘价</small>
              )}
            </>
          )}
          {ratio == null ? (
            <p>缺少同日梅耶倍数，暂不解读。</p>
          ) : detail && (
            <p>
              当日收盘价{direction(ratio)} 200 日均价
              {ratio === 1
                ? ""
                : " " + Math.abs((ratio - 1) * 100).toFixed(2) + "%"}
              。
            </p>
          )}
        </div>
      </div>
      {rows.length > 1 ? (
        <Chart
          currentPrice={detail ? undefined : spot?.value ?? point?.[1]}
          liveDay={append}
          livePrice={append ? spot?.value : undefined}
          rows={rows}
          mayer={mayer}
          detail={detail}
        />
      ) : (
        <article>历史序列暂不可用，请稍后重试。</article>
      )}
      {detail ? (
        <>
          {point && <HistoryRanks id="mayer_multiple" unit="ratio" rows={mayer} date={point[0]} value={point[1]} />}
          <h2>历史区间</h2>
          <div className="grid sm:grid-cols-3 gap-[var(--gap)]">
            {sorted.length > 0 &&
              [sorted[0], sorted[sorted.length - 1], last!].map(([d, v], i) => (
                <article key={i}>
                  {["历史最低", "历史最高", "最近观测"][i]}
                  <b>{v.toFixed(3)}</b>
                  {d}
                </article>
              ))}
          </div>
          <h2>研究解读</h2>
          <p>
            梅耶倍数衡量价格相对 200 日均线的位置。1
            是两者相等的分界线，不能单凭这一数值判断高估、低估或趋势反转。
          </p>
          <details open>
            <summary>计算方法与来源</summary>
            <p>
              日收盘价除以 200
              日移动平均价。页面直接读取原项目输出的倍数。
            </p>
            <small>
              来源标识　{current?.source_id ?? "未提供"}　·　{mayer.length}{" "}
              条有效观测
            </small>
          </details>
        </>
      ) : null}
    </main>
  );
}
