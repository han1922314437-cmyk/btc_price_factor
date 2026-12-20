"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import Refresh from "../Refresh";
import { format } from "../data";
import { cycles, days, periods, trough } from "./cycles";
import { history } from "./history";
import "./bear.css";
const Plot = dynamic(() => import("./Plot"), {
  ssr: false,
  loading: () => <div className="bear-plot" />,
});
const usd = (n: number) => format(n, false);
export default function Page() {
  const [snapshot, set] = useState<Awaited<ReturnType<typeof history>>>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    history(controller.signal).then(set, () => {
      if (!controller.signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, []);
  const series = useMemo(
    () => (snapshot ? cycles(snapshot.price, snapshot.early) : []),
    [snapshot],
  );
  const defaults = series.flatMap((s, i) => (s && i < 4 ? [i] : []));
  if (!defaults.length && series.some(Boolean))
    defaults.push(series.findIndex(Boolean));
  const [choice, choose] = useState<number[] | null>(null),
    [windowDays, change] = useState(500),
    [reset, refresh] = useState(0);
  const selected = choice ?? defaults;
  const limit =
    windowDays ||
    Math.max(1, ...series.map((c) => (c ? c.data.length - 1 : 0)));
  const initial = Math.min(limit, (series[0]?.data.length ?? 1) - 1);
  const latest = snapshot?.price.at(-1)?.[0];
  const current = series[0];
  return (
    <main className="bears">
      <header className="row">
        <div>
          <h1>历史熊市周期对比</h1>
          <p>将每轮高点对齐为第 0 天，比较此后 BTC 的下跌和反弹路径。</p>
        </div>
        {latest && <small>日线快照　{latest}</small>}
      </header>
      {!snapshot || !selected.length ? (
        <p>
          {failed || snapshot ? (
            <>
              暂时无法读取周期数据。
              <button onClick={() => location.reload()}>重新加载</button>
            </>
          ) : (
            "正在读取历史日线…"
          )}
        </p>
      ) : (
        <>
          <Refresh version={snapshot.version} />
          <section>
            <div className="row">
              <h2>距高点的价格跌幅</h2>
              <div className="bar">
                {[90, 180, 365, 500, 0].map((n) => (
                  <button
                    key={n}
                    aria-pressed={n === windowDays}
                    onClick={() => change(n)}
                  >
                    {n ? n + " 天" : "全部"}
                  </button>
                ))}
              </div>
            </div>
            <div className="bear-keys">
              {periods.map(([name, color], i) => {
                const s = series[i],
                  on = selected.includes(i),
                  last = on && selected.length === 1;
                return (
                  <button
                    key={name}
                    style={{ "--c": color } as CSSProperties}
                    aria-pressed={on}
                    disabled={!s || last}
                    title={last ? "请至少保留一条曲线" : name}
                    onClick={() =>
                      choose(
                        on
                          ? selected.filter((j) => j !== i)
                          : [...selected, i].sort((a, b) => a - b),
                      )
                    }
                  >
                    <span aria-hidden="true">✓</span>
                    <i />
                    {i ? (
                      name
                    ) : (
                      <>
                        本轮熊市
                        <em className="not-italic max-[620px]:hidden">
                          {name.slice(4)}
                        </em>
                      </>
                    )}
                    <small>
                      {s ? (
                        <>
                          {s.peak} →{" "}
                          <time>
                            {!i && s && !s.recovery ? "阶段低点 " : ""}
                            {trough(s, Infinity).date}
                          </time>
                        </>
                      ) : (
                        "暂无历史数据"
                      )}
                    </small>
                  </button>
                );
              })}
            </div>
            <div className="row mb-3">
              <small>
                图例为整轮高点 → 低点 · 空心点标记窗口内低点 · 至少保留一条曲线
              </small>
              <button
                onClick={() => {
                  choose(null);
                  change(500);
                  refresh((n) => n + 1);
                }}
              >
                恢复默认
              </button>
            </div>
            <Plot
              key={windowDays + "-" + reset}
              series={series}
              selected={selected}
              limit={limit}
              initial={initial}
            />
          </section>
          <section>
            <div className="row">
              <h2>各轮低点对照</h2>
              <small>
                {windowDays ? "高点后 " + limit + " 天内" : "全部时间"}
              </small>
            </div>
            <div
              className="overflow-x-auto"
              role="region"
              aria-label="低点对照表"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    {[
                      "周期",
                      "起始高点日期",
                      "高点价格",
                      "窗口内低点日期",
                      "距高点天数",
                      "最低价格",
                      "最大跌幅",
                      "收复前高日期",
                      "低点至收复天数",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selected.map((i) => {
                    const s = series[i],
                      low = trough(s, limit);
                    return (
                      <tr key={i}>
                        <th scope="row" style={{ color: periods[i][1] }}>
                          {periods[i][0]}
                        </th>
                        <td>{s.peak}</td>
                        <td>{usd(s.price)}</td>
                        <td>
                          {low.date}
                          {!i && s && !s.recovery && <small>阶段低点</small>}
                        </td>
                        <td>{low.i} 天</td>
                        <td>{usd(low.close)}</td>
                        <td>
                          <b>{low.pct.toFixed(2)}%</b>
                        </td>
                        <td>{s.recovery ?? "尚未收复"}</td>
                        <td>
                          {s.recovery
                            ? days(low.date, s.recovery) + " 天"
                            : "尚未确认"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {current && selected.includes(0) && (
              <p>
                本轮
                {current.recovery
                  ? "已收复前高"
                  : "最新观测为第 " + (current.data.length - 1) + " 天"}
                ，所选窗口内最深跌幅为 {trough(current, limit).pct.toFixed(2)}
                %，出现在第 {trough(current, limit).i} 天。
                {!current.recovery && "阶段低点会随日线更新，尚未确认见底。"}
              </p>
            )}
            {series.some((s) => !s || s.gaps) && (
              <small>
                数据不完整的周期：
                {periods
                  .filter((_, i) => !series[i] || series[i].gaps)
                  .map((p) => p[0])
                  .join("、")}
                。仅统计可用观测，缺失日不补值。
              </small>
            )}
          </section>
          <details>
            <summary>统计口径与数据来源</summary>
            <p>
              按 UTC 日线收盘价计算。跌幅 =（当日收盘价 ÷ 起始高点收盘价 − 1）×
              100%。每轮从第 0
              天起按自然日排列，反弹时跌幅收窄。相同高点或低点取首次出现日期。
            </p>
            <p>
              本轮、2022 年、2018 年、2020 年疫情和 2021 年中使用首页 Coinbase
              BTC/USD 日线。2011 年、2013 年春和 2015 年使用 Coin Metrics 的
              PriceUSD 美元日参考价作为 UTC 收盘价。不同来源价格可能略有差异。
            </p>
            <p>
              图例显示全周期日期。曲线止于首次收盘价严格超过前高的前一天、窗口末日或数据截止日，以最早者为准。表中收复日期取完整历史，天数从窗口内低点算起。缩放仅改变视野，不改变统计窗口。
            </p>
            <p>
              各轮起始高点取以下区间内的最高收盘价，其中春季急跌、疫情冲击和年中调整使用阶段高点。
            </p>
            {periods.map(([name, , start, end]) => (
              <small key={name}>
                {name}　{start} 至 {end}
              </small>
            ))}
          </details>
        </>
      )}
    </main>
  );
}
