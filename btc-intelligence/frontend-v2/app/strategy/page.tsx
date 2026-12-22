"use client";
import { useEffect, useState, useRef } from "react";
import { holdingMonths } from "./term.mjs";
import { useLive } from "../Live";
import { loadRanking } from "./loadRanking";
import { usd, pct, num, shade } from "./format";
import { categories, eligible } from "./selection.mjs";
import Equity from "./Equity";
import Details from "./Details";
import "./ranking.css";

function Assets({ busy, run, dirty }) {
  const { q } = useLive();
  const [cash, c] = useState(""),
    [btc, b] = useState("0"),
    [price, p] = useState(""),
    [apr, setApr] = useState("3"),
    [years, y] = useState("");
  const months = holdingMonths(+years);
  const value = +btc ? (q ? +btc * q.value : NaN) : 0,
    total = +cash + value,
    allocated = cash !== "" && total > 0,
    w = allocated ? value / total : 0;
  const warning =
    cash !== "" && !+btc && !+cash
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
          if (cash !== "" && months && !warning)
            run({
              capital: total,
              weight: w,
              years: +years,
              apr: +apr / 100,
              quote: q,
            });
        }}
      >
        <label>
          可投入现金 · USD
          <input
            type="number"
            value={cash}
            placeholder="请输入金额"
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
          计划持有期限（年）
          <input
            className="holding-years"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            required
            placeholder="例如 0.5"
            value={years}
            onChange={(e) => y(e.target.value)}
          />
        </label>
        <label>
          现金年化（%）
          <input
            type="number"
            min="0"
            max="5"
            step="0.01"
            required
            value={apr}
            onChange={(e) => setApr(e.target.value)}
          />
        </label>
        <button
          className="primary"
          disabled={busy || cash === "" || !months || !!warning}
        >
          {busy ? "回测中…" : "运行策略回测"}
        </button>
      </form>
      <p id="assets">
        {years !== "" && (
          <small aria-live="polite">
            {months
              ? "按 " +
                months +
                " 个月回测" +
                (Math.abs(+years * 12 - months) > 1e-9
                  ? "（四舍五入到整月）"
                  : "")
              : "换算后须至少为 1 个月"}
            　
          </small>
        )}
        总资产 <b>{cash === "" ? "—" : usd(total)}</b>
        <span>
          <em style={{ width: w * 100 + "%" }} />
        </span>
        BTC {usd(value)}（{allocated ? pct(w) : "—"}）　现金{" "}
        {cash === "" ? "—" : usd(+cash)}（{allocated ? pct(1 - w) : "—"}
        ）　浮动盈亏{" "}
        <b className={shade(pnl)}>{price === "" ? "暂无成本数据" : usd(pnl)}</b>
      </p>
      <b className="down">{warning}</b>
    </section>
  );
}
function Results({ result, stale }) {
  const [category, setCategory] = useState("全部策略");
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState("30"),
    [custom, setCustom] = useState("25"),
    [sort, order] = useState(0),
    [modal, open] = useState<any>(),
    [selected, select] = useState(null);
  const { all } = result;
  const pool = all.filter(
    (x) => category === "全部策略" || x.category === category,
  );
  const ranked = pool.filter((x) => x.place);
  const [index, choose] = useState((ranked[0]?.windows.length || 1) - 1);
  const value = limit === "custom" ? custom : limit;
  const valid = value !== "" && +value >= 0 && +value <= 100;
  const cap = valid ? +value / 100 : -1;
  const filtered = eligible(ranked, cap);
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
  const unranked = pool.filter((x) => !x.place);
  return (
    <>
      {stale && (
        <p role="status" className="down">
          配置已修改 · 结果待更新
        </p>
      )}
      <div className="row" id="list">
        <h2 id="count">
          策略排名 · {rows.length} / {all.length}
        </h2>
        <div className="flex">
          可接受最大回撤{" "}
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
      {!valid && <p>请输入 0 至 100 之间的百分比。</p>}
      <div className="categories" role="group" aria-label="策略分类">
        {["全部策略", ...categories].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === category}
            onClick={() => {
              setCategory(name);
              select(null);
              setExpanded(false);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div id="sortbar">
        {["综合评分", "年化收益", "回撤最小", "夏普比率"].map((s, i) => (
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
                {r.g13
                  ? " · 历史验证中"
                  : r.source === "新增实验"
                    ? " · 实验"
                    : ""}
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
      {best && (
        <>
          <h2 className="comparison-title">历史回测 · {main.name}</h2>
          <Equity
            result={result}
            main={main}
            key={main.id}
            index={index}
            choose={choose}
          />
        </>
      )}
      {modal && (
        <Details
          r={modal === "score" ? null : modal}
          result={result}
          index={index}
          choose={choose}
          close={() => open(null)}
          compare={() => {
            setCategory("全部策略");
            select(modal.id);
            open(null);
            requestAnimationFrame(() =>
              document
                .querySelector(".comparison-title")
                ?.scrollIntoView({ block: "start" }),
            );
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
