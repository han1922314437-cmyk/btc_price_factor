"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { type Factor, printValue, factorLink } from "./catalog";
import HistoryRanks from "./HistoryRanks";
import { ranked, observationDay } from "./ranks";
import { status, percentile, type Point } from "./data";
const Chart = dynamic(() => import("./Chart"), { ssr: false });
import { source, type Source } from "./adapter";
function useSource() {
  const [data, setData] = useState<Source>(),
    [error, fail] = useState(false);
  useEffect(() => {
    source().then(setData, () => fail(true));
  }, []);
  return { data, error };
}
const retry = (
  <p>
    暂时无法读取数据。
    <button onClick={() => location.reload()}>重新加载</button>
  </p>
);
function useHistory(data: Source | undefined, id: string) {
  const [rows, set] = useState<Point[]>();
  useEffect(() => {
    let active = true;
    data?.seriesFor(id).then(
      (s) => {
        if (active) set((s?.points ?? []).filter((p) => Number.isFinite(p[1])));
      },
      () => {
        if (active) set([]);
      },
    );
    return () => {
      active = false;
    };
  }, [data, id]);
  return rows;
}

function TechnicalTrend({ data, id }: { data: Source; id: string }) {
  const history = useHistory(data, id);
  const points = history?.slice(-30);
  if (!points || points.length < 2)
    return <small>{points ? "暂无走势" : "读取中…"}</small>;
  const values = points.map(([, v]) => v);
  const low = Math.min(...values), high = Math.max(...values);
  const path = values.map((v, i) => {
    const x = 120 * i / (values.length - 1);
    const y = high === low ? 26 : 46 - 42 * (v - low) / (high - low);
    return (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
  }).join("");
  const label = points[0][0] + " 至 " + points[points.length - 1][0] + " 的历史走势";
  return (
    <svg role="img" aria-label={label} viewBox="0 0 120 54" width="100%" height="54">
      <title>{label}</title>
      <path d={path + "L120 54H0Z"} fill="#fff8f0" />
      <path d={path} fill="none" stroke="#f7931a" strokeWidth="1.65"
        vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function TechnicalCard({ data, factor, value }: {
  data: Source; factor: Factor; value: number;
}) {
  const { id, name_zh, unit } = factor;
  const period = id === "mayer_multiple" ? "200 日" : id === "ma_200w" ? "200 周" : "";
  const title = id === "ma_200w" ? "200 周均线比率" :
    id === "rv_30d" ? "30 日已实现波动率" : name_zh;
  let state = "", description = factor.definition_zh, tone = "";
  if (period) {
    state = (value < 1 ? "低于 " : value > 1 ? "高于 " : "等于 ") + period + "均线";
    description = "收盘价 / " + period + "均线";
    tone = value < 1 ? "text-red-600" : value > 1 ? "text-emerald-700" : "";
  } else if (id === "ath_drawdown") {
    state = value < 0 ? "较历史峰值回落" : "处于历史峰值";
    description = "收盘价相对历史最高价的回撤幅度";
    tone = value < 0 ? "text-red-600" : "";
  } else if (id === "rsi_14") {
    state = value < 50 ? "下跌力度更强" : value > 50 ? "上涨力度更强" : "涨跌力度相当";
    description = "比较近期币价上涨和下跌的力度";
    tone = value < 50 ? "text-red-600" : value > 50 ? "text-emerald-700" : "";
  } else if (id === "rv_30d") {
    state = "年化波动率";
    description = "衡量最近 30 天币价的波动程度";
  }
  const reading = data.latest.factors[id];
  return (
    <a className="tile technical-card" href={factorLink(id)}
      title={reading.observation_at?.slice(0, 10)}>
      <div className="technical-title">{title}</div>
      <div className="technical-body">
        <div>
          <b>{unit === "percent" ? value.toFixed(2) + "%" : value.toFixed(id === "rsi_14" ? 2 : 4)}</b>
          <small className={tone}>{state}{reading.status === "stale" && " · 延迟"}</small>
        </div>
        <TechnicalTrend data={data} id={id} />
      </div>
      <small className="technical-caption">{description}</small>
    </a>
  );
}

export function Directory({ factors }: { factors: Factor[] }) {
  const { data, error } = useSource();
  const technical = factors[0]?.dimension === "technical";
  const available = factors.filter((f) =>
    f.id !== "hashrate" && Number.isFinite(data?.latest?.factors[f.id]?.value),
  );
  return (
    <>
      {error && retry}
      {!data && !error && <p>读取中…</p>}
      <div className={technical ? "technical-grid" : "grid md:grid-cols-2 gap-[var(--gap)] mb-[var(--section)]"}>
        {available.map((f) => {
          const r = data?.latest.factors[f.id];
          if (!data || r?.value == null) return null;
          if (technical)
            return <TechnicalCard key={f.id} data={data} factor={f} value={r.value} />;
          return (
            <a className="tile" href={factorLink(f.id)} key={f.id}>
              <div>{f.name_zh}</div>
              <b>{printValue(r.value, f.unit)}</b>
              <small>
                {r.observation_at?.slice(0, 10)}
                {r.observation_at && status(r.observation_at)}
                {r.status === "local" ? " · 本机" : ""}
              </small>
              <small>{f.definition_zh}</small>
            </a>
          );
        })}
      </div>
      {data && !available.length && <p>该分类暂时没有可用数据。</p>}
    </>
  );
}
type Item = { id: string; name: string; unit: string };
const empty: Point[] = [];
export function Observation({ id, name, unit, detail }: Item & {detail?: boolean}) {
  const { data, error } = useSource();
  const rows = useHistory(data, id);
  if (error) return retry;
  if (!data || !rows) return <p>正在读取观测数据…</p>;
  const r = id === "price" ? data.latest.btc_price : data.latest.factors[id];
  const showRanks = detail && ranked.has(id);
  const last = rows.at(-1);
  const val = r?.value ?? last?.[1],
    day = r?.observation_at?.slice(0, 10) ?? last?.[0];
  if (val == null)
    return (
      <article className="my-[var(--section)]">
        <h3>暂无有效读数</h3>
        <p>{r?.reason || "当前数据源没有提供这一序列。"}</p>
      </article>
    );
  return (
    <section className="my-[var(--section)]">
      <div className="row">
        <div>
          <strong>{printValue(val, unit)}</strong>
          <p>
            {day && showRanks ? observationDay(id,day) : day}
            {day && status(showRanks ? observationDay(id,day) : day)}　{r?.source_id}
          </p>
        </div>
        {!showRanks && rows.length > 1 && (
          <div>
            全样本历史分位<h3>{percentile(rows, val)}</h3>
          </div>
        )}
      </div>
      {detail && r?.bitview150?.length ? (
        <details>
          <summary>
            Bitview 补充参考 · {r.bitview150[0][0]}　{printValue(r.bitview150[0][1], unit)}
          </summary>
          <p>以下日期缺少原始读数。Bitview 按 150 天划分长短期持有者，主图按 155 天划分。补充数据单独展示，不参与历史分位计算。</p>
          {r.bitview150.map(([date, value]) => (
            <div key={date}>{date}　{printValue(value, unit)}</div>
          ))}
        </details>
      ) : null}
      {rows.length > 1 ? (
        <Chart
          rows={rows}
          mayer={empty}
          detail
          metric={{ name, unit }}
        />
      ) : (
        <p>没有足够的历史观测绘图。</p>
      )}
      {showRanks && day && <HistoryRanks id={id} rows={rows} unit={unit} date={day} value={val} />}
    </section>
  );
}
export function ReportChart({ items }: { items: Item[] }) {
  const [item, set] = useState(items[0]);
  return (
    <>
      <div className="flex flex-wrap gap-2 mt-[var(--section)]">
        {items.map((x) => (
          <button
            className="chip"
            aria-pressed={x.id === item.id}
            key={x.id}
            onClick={() => set(x)}
          >
            {x.name}
          </button>
        ))}
      </div>
      <Observation key={item.id} {...item} />
      <a href={factorLink(item.id === "price" ? "btc" : item.id)}>
        {item.name}详情 →
      </a>
      　
    </>
  );
}
