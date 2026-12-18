"use client";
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
  percentile,
} from "./data";
const Chart = dynamic(() => import("./Chart"), {
  ssr: false,
  loading: () => <div className="h-96">正在加载图表…</div>,
});
const labels = {
  mayer_multiple: "梅耶倍数",
  mvrv: "成本倍数",
  long_liquidation_intensity: "多头爆仓强度",
};
export default function Dashboard({
  detail,
  live,
}: {
  detail: boolean;
  live?: Market;
}) {
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(false),
    [hover, select] = useState<Point>();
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
  if (error)
    return (
      <main>
        {live && <Live market={live} />} 暂时无法读取日线。
        <button onClick={() => location.reload()}>重新加载</button>
      </main>
    );
  if (!data)
    return <main>{live && <Live market={live} />}正在读取日线数据…</main>;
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
  const point = hover ?? latestPoint;
  const spot = live?.q && !live.delayed ? live.q : undefined;
  const liveDay = spot
    ? new Date(spot.time).toISOString().slice(0, 10)
    : undefined;
  const append = liveDay && last && liveDay > last[0] ? liveDay : undefined;
  const showLive = live && !hover && (live.q || !live.delayed || !point);

  const ratio = detail
    ? point?.[1]
    : mayer.find((p) => p[0] === point?.[0])?.[1];
  const prev = point && rows[rows.findIndex((x) => x[0] === point[0]) - 1];
  const change = prev && point ? (point[1] / prev[1] - 1) * 100 : null;
  const sorted = [...mayer].sort((a, b) => a[1] - b[1]);
  return (
    <main>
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
                      {!hover && status(point[0])}
                      {current?.status === "stale" ? " · 数据延迟" : ""}
                    </small>
                  </div>
                </>
              ) : (
                <p>暂无有效读数</p>
              )}
              {!detail && !hover && (
                <small>实时行情暂不可用，显示最近收盘价</small>
              )}
            </>
          )}
          {!detail && point && (
            <div className="mt-3">
              <small>
                日线研究 · {point[0]}（UTC）
                {!hover && status(point[0]) ? " · 日线滞后，等待更新" : ""}
                {ratio != null ? "　梅耶倍数 " + ratio.toFixed(3) : ""}
              </small>
            </div>
          )}
          <p>
            {ratio != null ? (
              <>
                <span className="bg-orange-50 text-orange-800 px-3 py-1 rounded-full">
                  历史分位 {percentile(mayer, ratio)}
                </span>
                　当日收盘价{direction(ratio)} 200 日均价
                {ratio === 1
                  ? ""
                  : " " + Math.abs((ratio - 1) * 100).toFixed(2) + "%"}
                。
              </>
            ) : (
              "缺少同日梅耶倍数，暂不解读。"
            )}
          </p>
        </div>
        <aside className="text-center mr-8">
          {detail ? (
            <a href="/v2/">← 返回总览</a>
          ) : (
            <>
              <svg width="156" height="84">
                <path
                  d="M12 76A66 66 0 0 1 144 76"
                  stroke="#eceef0"
                  strokeWidth="12"
                  fill="none"
                  strokeDasharray="3 2"
                />
                <text x="78" y="67" textAnchor="middle" fontSize="20">
                  待启用
                </text>
              </svg>
              综合指数
              <br />
              <small>模型待验证 · 暂不评分</small>
            </>
          )}
        </aside>
      </div>
      {rows.length > 1 ? (
        <Chart
          liveDay={append}
          livePrice={append ? spot?.value : undefined}
          rows={rows}
          mayer={mayer}
          detail={detail}
          select={select}
        />
      ) : (
        <article>历史序列暂不可用，请稍后重试。</article>
      )}
      {detail ? (
        <>
          <h2>历史区间</h2>
          <div className="grid sm:grid-cols-3 gap-4">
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
              日移动平均价。页面直接读取原项目输出的倍数。历史分位表示全部有效样本中不高于选中读数的比例，包含所选日期之后的数据，不用于回测。
            </p>
            <small>
              来源标识　{current?.source_id ?? "未提供"}　·　{mayer.length}{" "}
              条有效观测
            </small>
          </details>
        </>
      ) : (
        <>
          <h2>核心指标</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.entries(labels).map(([k, label]) => {
              const r = latest.factors[k];
              if (!r?.observation_at || r.value == null) return null;
              return (
                <a
                  key={k}
                  className="tile"
                  href={
                    k === "mayer_multiple"
                      ? "/v2/mayer/"
                      : "/v2/factor/" + k + "/"
                  }
                >
                  {label} ↗
                  <b>
                    {format(r.value, true)}
                    {k === "long_liquidation_intensity" ? "%" : ""}
                  </b>
                  <small>
                    {r.observation_at}
                    {status(r.observation_at)}
                    {r.status === "stale" ? " · 延迟" : ""}
                  </small>
                </a>
              );
            })}
          </div>
          <details className="mt-8">
            <summary>数据覆盖与口径</summary>
            <p>
              无有效读数的指标不展示。价格与倍数按日期对齐，分位使用全部可用倍数样本。
            </p>
            <a href="/v2/onchain/">链上与估值 ↗</a>　
            <a href="/v2/cex/">市场结构 ↗</a>
          </details>
        </>
      )}
    </main>
  );
}
