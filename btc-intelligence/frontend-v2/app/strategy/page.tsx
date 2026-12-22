"use client";
import { useEffect, useState, useRef } from "react";
import {
  current,
  fingerprint,
  readSetting,
  saveSetting,
  snapshot,
  ttl,
} from "./rankingCache";
import { holdingMonths } from "./term.mjs";
import { useLive } from "../Live";
import { loadRanking } from "./loadRanking";
import { usd, pct, num, shade } from "./format";
import { categories, eligible } from "./selection.mjs";
import DrawdownFilter from "./DrawdownFilter";
import CategoryButton from "./CategoryButton";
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
  const form = useRef<HTMLFormElement>(null);
  const [ready, init] = useState(false);
  const started = useRef(false);
  const previous = useRef("");
  useEffect(() => {
    const values = readSetting("assets");
    if (
      Array.isArray(values) &&
      values.length === 5 &&
      values.every((x) => typeof x === "string")
    ) {
      c(values[0]);
      b(values[1]);
      p(values[2]);
      setApr(values[3]);
      y(values[4]);
    }
    init(true);
  }, []);
  const params = JSON.stringify([cash, btc, price, apr, years]);
  const valid =
    ready && cash !== "" && !!months && !warning && apr !== "" && btc !== "";
  function submit(manual: boolean) {
    if (!valid || !form.current?.checkValidity()) return;
    previous.current = params;
    started.current = true;
    saveSetting("started", true);
    run(
      { capital: total, weight: w, years: +years, apr: +apr / 100, quote: q },
      params,
      manual,
    );
  }
  useEffect(() => {
    if (!ready) return;
    saveSetting("assets", [cash, btc, price, apr, years]);
    if (
      !valid ||
      (!started.current && !readSetting("started")) ||
      previous.current === params
    )
      return;
    const timer = setTimeout(
      () => {
        if (previous.current !== params) submit(false);
      },
      started.current ? 700 : 0,
    );
    return () => clearTimeout(timer);
  }, [params, ready, valid]);
  return (
    <section aria-label="我的资产">
      <form
        ref={form}
        className="flex"
        onChange={() => {
          previous.current = "";
          dirty();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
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
  const [prefs] = useState(() => readSetting("prefs", true));
  const [category, setCategory] = useState(
    categories.includes(prefs?.category) ? prefs.category : "全部策略",
  );
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(
      ["10", "20", "30", "40", "50", "100", "custom"].includes(prefs?.limit)
        ? prefs.limit
        : "30",
    ),
    [custom, setCustom] = useState(
      typeof prefs?.custom === "string" ? prefs.custom : "25",
    ),
    [sort, order] = useState([0, 1, 2].includes(prefs?.sort) ? prefs.sort : 0),
    [modal, open] = useState<any>(),
    [selected, select] = useState(null);
  useEffect(() => {
    saveSetting("prefs", { category, limit, custom, sort }, true);
  }, [category, limit, custom, sort]);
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
      (a, b) => [a.place - b.place, b.growth - a.growth, a.dd - b.dd][sort],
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
          <button onClick={() => open("score")}>评分说明</button>
        </div>
      </div>
      <div className="categories" role="group" aria-label="策略分类">
        {["全部策略", ...categories].map((name) => (
          <CategoryButton
            key={name}
            name={name}
            selected={name === category}
            onSelect={() => {
              setCategory(name);
              select(null);
              setExpanded(false);
            }}
          />
        ))}
      </div>
      <div id="sortbar">
        {["综合评分", "年化收益", "回撤最小"].map((s, i) => (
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
        <div className="flex risk-filter">
          <DrawdownFilter
            value={limit}
            onChange={(next) => {
              setLimit(next);
              setExpanded(false);
              select(null);
            }}
          />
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
        </div>
      </div>
      {!valid && <p>请输入 0 至 100 之间的百分比。</p>}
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
            className={"rank " + (r.place === 1 ? "first" : "")}
            onClick={() => open(r)}
          >
            <span className="num">{String(r.place).padStart(2, "0")}</span>
            <span className="info">
              <span className="idname">
                {r.g13 ? (
                  <>
                    {r.name.replace(r.id + " ", "")}{r.g15 ? " · 历史验证中 " : " "}
                    <span className="strategy-code">{r.id}</span>
                  </>
                ) : (
                  r.name + (r.source === "新增实验" ? " · 实验" : "")
                )}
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
            <span className="more">
              <span className="sr-only">查看详情</span>
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
              >
                <path
                  d="M6.75 3.75 12 9l-5.25 5.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            {r.place === 1 && (
              <svg className="leader-light" aria-hidden="true" fill="none">
                <rect
                  pathLength="100"
                  rx="12"
                  stroke="#F9CA78"
                  strokeDasharray="15 85"
                />
                <rect
                  pathLength="100"
                  rx="12"
                  stroke="#F5A329"
                  strokeDasharray="8 92"
                />
                <rect
                  pathLength="100"
                  rx="12"
                  stroke="#FFEAC2"
                  strokeDasharray="3 97"
                />
              </svg>
            )}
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
  const expiry = useRef<ReturnType<typeof setTimeout> | null>(null);
  function stop() {
    abort.current?.abort();
    task.current?.terminate();
    if (expiry.current) clearTimeout(expiry.current);
  }
  useEffect(() => stop, []);
  async function run(config, params, manual) {
    stop();
    work(true);
    mark(false);
    say("正在检查 BTC 价格");
    const controller = (abort.current = new AbortController());
    const signal = controller.signal;
    const schedule = (saved: number) => {
      expiry.current = setTimeout(
        () => run(config, params, false),
        Math.max(0, saved + ttl - Date.now()),
      );
    };
    let restored = false;
    try {
      const cached = manual ? null : await snapshot();
      signal.throwIfAborted();
      if (current(cached, params)) {
        restored = true;
        set(cached.result);
        work(false);
        say("已恢复上次回测，正在核对数据…");
      }
      const input = await loadRanking((message) => {
        if (!signal.aborted && !restored) say(message);
      }, signal);
      signal.throwIfAborted();
      const digest = await fingerprint(input).catch(() => null);
      signal.throwIfAborted();
      if (
        restored &&
        digest &&
        digest === cached.digest &&
        current(cached, params)
      ) {
        schedule(cached.saved);
        say(
          "已恢复上次回测 · 数据截至 " +
            cached.result.dates.at(-1) +
            (config.weight ? " · 保留上次 BTC 估值，重新运行可更新" : ""),
        );
        return;
      }
      if (restored && cached.result.dates.at(-1) > input.prices.at(-1)?.[0]) {
        schedule(cached.saved);
        say(
          "新读取的日线较旧，保留上次回测 · 数据截至 " +
            cached.result.dates.at(-1),
        );
        return;
      }
      work(true);
      say("正在对齐日线和市场信号");
      const data: any = await new Promise((resolve, reject) => {
        const worker = (task.current = new Worker(
          new URL("./ranking.worker.ts", import.meta.url),
        ));
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
        worker.onmessage = ({ data }) =>
          data.progress
            ? say(data.progress)
            : data.error
              ? reject(Error(data.error))
              : resolve(data);
        worker.onerror = (e) => reject(Error(e.message || "回测线程启动失败"));
        worker.postMessage({ input, ...config });
      });
      signal.throwIfAborted();
      const warnings = [...input.warnings];
      if (data.missing) warnings.push(data.missing + " 天联合信号不完整");
      if (input.prices.at(-1)[0] > data.dates.at(-1))
        warnings.push("日线至 " + input.prices.at(-1)[0] + "，末段信号未齐");
      if (input.recovery?.updated)
        warnings.push(
          "复苏更新 " + new Date(input.recovery.updated).toLocaleString(),
        );
      if (data.partial) warnings.push(data.partial + " 天部分读数缺失");
      const next = {
        ...data,
        ...config,
        mode: input.mode,
        checked: input.checked,
        warnings,
        key: Date.now(),
      };
      set(next);
      schedule(next.key);
      say("");
      if (digest)
        void snapshot({ params, digest, saved: next.key, result: next });
    } catch (e) {
      if (signal.aborted) return;
      say(
        restored
          ? "无法核对最新数据，当前显示上次回测"
          : "本次未完成 · " + String(e),
      );
      mark(true);
    } finally {
      if (!signal.aborted) {
        task.current?.terminate();
        work(false);
      }
    }
  }
  return (
    <main className="ranking">
      <Assets
        busy={busy}
        run={run}
        dirty={() => {
          stop();
          work(false);
          say("");
          mark(true);
        }}
      />
      <p role="status">{msg}</p>
      {result && (
        <Results key={result.key} result={result} stale={stale || busy} />
      )}
    </main>
  );
}
