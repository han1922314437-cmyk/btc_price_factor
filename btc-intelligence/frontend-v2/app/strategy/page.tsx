"use client";
import { useEffect, useState, useRef } from "react";
import { useLive } from "../Live";
import { loadRanking } from "./loadRanking";
import { usd, pct, num, shade } from "./format";
import { dimensions } from "./score.mjs";
import Equity from "./Equity";
import Details from "./Details";
import "./ranking.css";

function Assets({ busy, run, dirty }) {
  const { q } = useLive();
  const [cash, c] = useState("100000"),
    [btc, b] = useState("0"),
    [price, p] = useState(""),
    [years, y] = useState("3");
  const value = +btc ? (q ? +btc * q.value : NaN) : 0,
    total = +cash + value,
    w = total ? value / total : 0;
  const warning =
    !+btc && !+cash
      ? "现金和 BTC 不能同时为零"
      : !Number.isFinite(total)
        ? "等待 BTC 估值价格"
        : "";
  const pnl = price !== "" && q ? +btc * (q.value - Number(price)) : null;
  return (
    <section aria-label="我的资产">
      <form
        className="flex"
        onChange={dirty}
        onSubmit={(e) => {
          e.preventDefault();
          if (!warning)
            run({ capital: total, weight: w, years: +years, quote: q });
        }}
      >
        <label>
          可投入现金 · USD
          <input
            type="number"
            value={cash}
            min="0"
            step="any"
            required
            onChange={(e) => c(e.target.value)}
          />
        </label>
        <label>
          已有持仓 · BTC
          <input
            type="number"
            value={btc}
            min="0"
            step="0.00000001"
            required
            onChange={(e) => b(e.target.value)}
          />
        </label>
        <label>
          持仓均价 · USD（选填）
          <input
            type="number"
            value={price}
            min="0"
            step="any"
            placeholder="填写后计算浮盈亏"
            onChange={(e) => p(e.target.value)}
          />
        </label>
        <label>
          计划持有期限
          <select value={years} onChange={(e) => y(e.target.value)}>
            {[1, 2, 3, 5, 8].map((n) => (
              <option key={n} value={n}>
                {n} 年
              </option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={busy || !!warning}>
          {busy ? "回测中…" : "运行策略回测"}
        </button>
      </form>
      <p id="assets">
        总资产 <b>{usd(total)}</b>
        <span>
          <em style={{ width: w * 100 + "%" }} />
        </span>
        BTC {usd(value)}（{pct(w)}）　现金 {usd(+cash)}（{pct(1 - w)}
        ）　浮动盈亏{" "}
        <b className={shade(pnl)}>{price === "" ? "暂无成本数据" : usd(pnl)}</b>
      </p>
      <b className="down">{warning}</b>
    </section>
  );
}
function Results({ result, stale }) {
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState("100"),
    [custom, setCustom] = useState("25"),
    [sort, order] = useState(0),
    [modal, open] = useState<any>(),
    [selected, select] = useState(null);
  const { all } = result;
  const ranked = all.filter((x) => x.place);
  const [index, choose] = useState((ranked[0]?.windows.length || 1) - 1);
  const filtered = ranked.filter(
    (r) => r.dd * 100 <= Number(limit === "custom" ? custom : limit),
  );
  const best = filtered[0];
  const main = filtered.find((x) => x.id === selected) || best;
  const rows = filtered
    .slice()
    .sort(
      (a, b) =>
        [
          a.place - b.place,
          b.growth - a.growth,
          a.dd - b.dd,
          b.sharpe - a.sharpe,
        ][sort],
    );
  const unranked = all.filter((x) => !x.place);
  return (
    <>
      {stale && <p role="status" className="down">配置已修改 · 结果待更新</p>}
      {best && (
        <>
          <button className="hero row" onClick={() => open(best)}>
            <div>
              <b>
                {limit === "100" ? "综合评分最高" : "筛选后最高分"} · 总榜 #
                {best.place}
              </b>
              <h2>{best.name}</h2>
              <small>
                {best.windows.length} 个历史窗口 · 优势维度{" "}
                {dimensions[best.parts.indexOf(Math.max(...best.parts))][0]}
              </small>
            </div>
            <div className="stats">
              <div>
                <small>年化收益率中位数</small>
                <strong className={shade(best.growth)}>
                  {pct(best.growth)}
                </strong>
              </div>
              <div>
                <small>历史最深回撤</small>
                <strong className="down">{pct(-best.dd)}</strong>
              </div>
              <div>
                <small>夏普比率中位数</small>
                <strong>{num(best.sharpe)}</strong>
              </div>
            </div>
            <div>
              <small>综合评分</small>
              <div className="score">
                {best.score.toFixed(1)} <small>/ 100</small>
              </div>
            </div>
          </button>
          <Equity
            result={result}
            main={main}
            key={main.id}
            index={index}
            choose={choose}
          />
        </>
      )}
      <div className="row" id="list">
        <h2 id="count">
          策略排名 · {rows.length} / {all.length}
        </h2>
        <div className="flex">
          最大回撤{" "}
          <select
            aria-label="最大回撤"
            value={limit}
            onChange={(e) => {
              setLimit(e.target.value);
              setExpanded(false);
              select(null);
            }}
          >
            <option value="100">不限</option>
            {[10, 20, 30, 40, 50].map((n) => (
              <option key={n} value={n}>
                ≤ {n}%
              </option>
            ))}
            <option value="custom">自定义</option>
          </select>
          {limit === "custom" && (
            <div>
              <input
                aria-label="自定义百分比"
                type="number"
                min="0"
                max="100"
                step="any"
                style={{ width: 85, display: "inline" }}
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  setExpanded(false);
                  select(null);
                }}
              />
              %
            </div>
          )}
          <button onClick={() => open("score")}>评分说明</button>
        </div>
      </div>
      <div id="sortbar">
        {["综合评分 ↓", "年化收益 ↓", "回撤最小", "夏普比率 ↓"].map((s, i) => (
          <button
            key={s}
            className={i === sort ? "active" : ""}
            onClick={() => {
              order(i);
              setExpanded(false);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {!best ? (
        <section>没有符合条件的策略，请放宽最大回撤筛选或检查数据。</section>
      ) : (
        <div className="rank head">
          {[
            "总榜",
            "策略与执行规则",
            "年化收益中位数",
            "最深回撤",
            "夏普中位数",
            "综合评分 / 100",
            "",
          ].map((k) => (
            <span key={k}>{k}</span>
          ))}
        </div>
      )}
      <div id="cards">
        {(expanded ? rows : rows.slice(0, 3)).map((r) => (
          <button
            key={r.id}
            className={"rank " + (r === best ? "first" : "")}
            onClick={() => open(r)}
          >
            <span className="num">{String(r.place).padStart(2, "0")}</span>
            <span className="info">
              <span className="idname">
                {r.name}
                {r.source === "新增实验" ? " · 实验" : ""}
              </span>
              <small>{r.summary}</small>
            </span>
            <span>
              <label>年化中位数</label>
              <strong className={shade(r.growth)}>{pct(r.growth)}</strong>
            </span>
            <span>
              <label>最深回撤</label>
              <strong className="down">{pct(-r.dd)}</strong>
            </span>
            <span>
              <label>夏普中位数</label>
              <strong>{num(r.sharpe)}</strong>
            </span>
            <span className="points">
              <label>综合评分</label>
              <b className="mark">{r.score.toFixed(1)}</b>
              <span className="meter">
                <u style={{ width: r.score + "%" }} />
              </span>
            </span>
            <span className="more">详情</span>
          </button>
        ))}
      </div>
      {rows.length > 3 && (
        <button
          type="button"
          className="block mx-auto mt-4"
          aria-controls="cards"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : `展开剩余 ${rows.length - 3} 个策略`}
        </button>
      )}
      {unranked.length > 0 && (
        <details>
          <summary>数据不足，暂不参与排名 · {unranked.length}</summary>
          {unranked.map((r) => (
            <button key={r.id} onClick={() => open(r)}>
              {r.name}
            </button>
          ))}
        </details>
      )}
      {modal && (
        <Details
          r={modal === "score" ? null : modal}
          result={result}
          index={index}
          choose={choose}
          close={() => open(null)}
          compare={() => {
            select(modal.id);
            open(null);
            document.querySelector(".hero")?.scrollIntoView({ block: "start" });
          }}
        />
      )}
    </>
  );
}
export default function Strategy() {
  const [result, set] = useState<any>(),
    [busy, work] = useState(false),
    [msg, say] = useState(""),
    [stale, mark] = useState(false);
  const task = useRef<Worker | null>(null),
    abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      task.current?.terminate();
      abort.current?.abort();
    },
    [],
  );
  async function run(config) {
    work(true);
    mark(false);
    say("正在检查 BTC 价格");
    const controller = (abort.current = new AbortController());
    try {
      const input = await loadRanking(say, controller.signal);
      controller.signal.throwIfAborted();
      say("正在对齐日线和市场信号");
      const data: any = await new Promise((resolve, reject) => {
        const worker = (task.current = new Worker(
          new URL("./ranking.worker.ts", import.meta.url),
        ));
        worker.onmessage = ({ data }) =>
          data.progress
            ? say(data.progress)
            : data.error
              ? reject(Error(data.error))
              : resolve(data);
        worker.onerror = (e) => reject(Error(e.message || "回测线程启动失败"));
        worker.postMessage({ input, ...config });
      });
      const warnings = [...input.warnings];
      if (data.missing) warnings.push(data.missing + " 天联合信号不完整");
      if (input.prices.at(-1)[0] > data.dates.at(-1))
        warnings.push("日线至 " + input.prices.at(-1)[0] + "，末段信号未齐");
      if (input.recovery?.updated)
        warnings.push(
          "复苏更新 " + new Date(input.recovery.updated).toLocaleString(),
        );
      if (data.partial) warnings.push(data.partial + " 天部分读数缺失");
      set({
        ...data,
        ...config,
        mode: input.mode,
        checked: input.checked,
        warnings,
        key: Date.now(),
      });
      say("");
    } catch (e) {
      say("本次未完成 · " + String(e));
      mark(true);
    } finally {
      task.current?.terminate();
      work(false);
    }
  }
  return (
    <main className="ranking">
      <Assets busy={busy} run={run} dirty={() => mark(true)} />
      <p role="status">{msg}</p>
      {result && (
        <Results key={result.key} result={result} stale={stale || busy} />
      )}
    </main>
  );
}
