"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { type Factor, printValue, factorLink } from "./catalog";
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
export function Directory({
  factors,
  featured,
}: {
  factors: Factor[];
  featured: string[];
}) {
  const { data, error } = useSource();
  const [filter, set] = useState(
    factors.some((f) => featured.includes(f.id)) ? "重点" : "全部",
  );
  const [q, search] = useState("");
  const items = factors
    .filter(
      (f) =>
        f.name_zh.toLowerCase().includes(q.trim().toLowerCase()) ||
        f.id.includes(q.trim().toLowerCase()),
    )
    .filter(
      (f) =>
        filter === "全部" ||
        (filter === "重点"
          ? featured.includes(f.id)
          : data?.latest?.factors[f.id]?.value != null),
    );
  return (
    <>
      <div className="bar row">
        <div>
          {["重点", "全部", "有读数"]
            .filter(
              (x) =>
                x !== "重点" || factors.some((f) => featured.includes(f.id)),
            )
            .map((x) => (
              <button
                key={x}
                aria-pressed={filter === x}
                onClick={() => set(x)}
              >
                {x}
              </button>
            ))}
        </div>
        <input
          aria-label="搜索指标"
          type="search"
          placeholder="搜索指标"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            set("全部");
          }}
          className="border border-neutral-200 rounded-full px-5 py-2"
        />
      </div>
      {error && retry}
      <div className="grid md:grid-cols-2 gap-4 mb-8">
        {items.map((f) => {
          const r = data?.latest?.factors[f.id];
          return (
            <a className="tile" href={factorLink(f.id)} key={f.id}>
              <div className="row">
                {f.name_zh} <span>↗</span>
              </div>
              {r?.value != null ? (
                <>
                  <b>{printValue(r.value, f.unit)}</b>
                  <small>
                    {r.observation_at?.slice(0, 10)}
                    {r.observation_at && status(r.observation_at)}
                    {r.status === "local" ? " · 本机" : ""}
                  </small>
                </>
              ) : (
                <p>{data ? "暂无有效读数" : error ? "暂不可用" : "读取中…"}</p>
              )}
              <small>{f.definition_zh}</small>
            </a>
          );
        })}
      </div>
      {!items.length && (
        <p>
          当前筛选没有匹配指标。
          <button
            onClick={() => {
              search("");
              set("全部");
            }}
          >
            查看全部
          </button>
        </p>
      )}
    </>
  );
}
type Item = { id: string; name: string; unit: string };
const empty: Point[] = [];
export function Observation({ id, name, unit }: Item) {
  const { data, error } = useSource();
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
  if (error) return retry;
  if (!data || !rows) return <p>正在读取观测数据…</p>;
  const r = id === "price" ? data.latest.btc_price : data.latest.factors[id];
  const last = rows.at(-1);
  const val = r?.value ?? last?.[1],
    day = r?.observation_at?.slice(0, 10) ?? last?.[0];
  if (val == null)
    return (
      <article className="my-6">
        <h3>暂无有效读数</h3>
        <p>{r?.reason || "当前数据源没有提供这一序列。"}</p>
      </article>
    );
  return (
    <section className="my-7">
      <div className="row">
        <div>
          <strong>{printValue(val, unit)}</strong>
          <p>
            {day}
            {day && status(day)}　{r?.source_id}
          </p>
        </div>
        {rows.length > 1 && (
          <div>
            全样本历史分位<h3>{percentile(rows, val)}</h3>
          </div>
        )}
      </div>
      {rows.length > 1 ? (
        <Chart
          rows={rows}
          mayer={empty}
          select={() => {}}
          detail
          metric={{ name, unit }}
        />
      ) : (
        <p>没有足够的历史观测绘图。</p>
      )}
    </section>
  );
}
export function ReportChart({ items }: { items: Item[] }) {
  const [item, set] = useState(items[0]);
  return (
    <>
      <div className="flex flex-wrap gap-2 mt-6">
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
