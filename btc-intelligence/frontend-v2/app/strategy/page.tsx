"use client";
import { comparison } from "./flagship.mjs";
import { useId, useEffect, useState, useRef } from "react";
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
import { intervalRank } from "./intervalRank.mjs";
import { endDate } from "./dailyWindow.mjs";
import WindowBar from "./WindowBar";
import { selectWindow } from "./windows.mjs";
import Equity from "./Equity";
import Details from "./Details";
import "./ranking.css";
import "./configuration.css";

function Assets({ busy, run, dirty }) {
  const { q } = useLive();
  const [cash, c] = useState(""),
    [btc, b] = useState("0"),
    [price, p] = useState(""),
    [apr, setApr] = useState("3"),
    [years, y] = useState("");
  const [goal, setGoal] = useState("term");
  const [targets, setTargets] = useState({ usd: "", pct: "" });
  const amount = goal === "term" ? "" : targets[goal];
  const [nativeError, setNativeError] = useState("");
  const targeting = goal !== "term";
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
      [5, 7].includes(values.length) &&
      values.every((x) => typeof x === "string")
    ) {
      c(values[0]);
      b(values[1]);
      p(values[2]);
      setApr(values[3]);
      y(values[4]);
      setGoal(values[5] ?? "term");
      const saved = readSetting("goalInputs");
      setTargets({
        usd: values[5] === "usd" ? values[6] : (saved?.usd ?? ""),
        pct: values[5] === "pct" ? values[6] : (saved?.pct ?? ""),
      });
    }
    init(true);
  }, []);
  const target = !targeting ? 0 : +amount / (goal === "usd" ? total : 100);
  const assets = [cash, btc, price, apr, years, goal, amount];
  const params = JSON.stringify(assets);
  useEffect(() => {
    const invalid =
      form.current?.querySelector<HTMLInputElement>("input:invalid");
    setNativeError(invalid?.validationMessage || "");
  }, [params]);
  const valid =
    ready &&
    (!targeting || (Number.isFinite(target) && 1 + target > 1)) &&
    cash !== "" &&
    !!months &&
    !warning &&
    apr !== "" &&
    btc !== "";
  function submit(manual: boolean) {
    if (!valid || !form.current?.checkValidity()) return;
    previous.current = params;
    started.current = true;
    saveSetting("started", true);
    run(
      {
        capital: total,
        weight: w,
        years: +years,
        apr: +apr / 100,
        quote: q,
        target,
      },
      params,
      manual,
    );
  }
  useEffect(() => {
    if (!ready) return;
    saveSetting("assets", assets);
    saveSetting("goalInputs", targets);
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
  function changed() {
    previous.current = "";
    dirty();
  }
  function reset() {
    changed();
    c("");
    b("0");
    p("");
    setApr("3");
    y("");
    setGoal("term");
    setTargets({ usd: "", pct: "" });
  }
  const priced =
    cash !== "" &&
    btc !== "" &&
    +btc >= 0 &&
    +cash >= 0 &&
    Number.isFinite(total);
  const goalName = goal === "usd" ? "目标净盈利" : "目标收益率";
  const message =
    cash === "" || +cash < 0
      ? "请填写非负的可投入现金"
      : btc === "" || +btc < 0
        ? "请填写非负的 BTC 持仓"
        : warning ||
          (+btc > 0 && +price < 0
            ? "持仓均价不能为负数"
            : apr === "" || +apr < 0 || +apr > 5
              ? "现金年化收益率须在 0% 至 5% 之间"
              : targeting && !(+amount > 0)
                ? "请填写大于 0 的" + goalName
                : !months
                  ? "请填写有效期限，换算后至少为 1 个月"
                  : nativeError);
  return (
    <div className="lab">
      <div className="labHeader">
        <h1>策略实验室</h1>
        <button type="button" onClick={reset}>
          ↺ 重置
        </button>
      </div>
      <form
        ref={form}
        aria-label="我的资产"
        onChange={changed}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) submit(true);
        }}
      >
        <div className="block">
          <h2>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <rect x="2" y="5" width="20" height="16" rx="4" />
              <path d="M21 11h-6a2 2 0 0 0 0 4h6M4 5l13-3v3" />
            </svg>
            资产配置
          </h2>
          <div className="fields">
            <Field
              label="可投入现金"
              unit="USD"
              value={cash}
              set={c}
              placeholder="请输入金额"
            />
            <Field
              label="已有持仓"
              unit="BTC"
              step="0.00000001"
              value={btc}
              set={b}
            />
            <Field
              label="持仓均价"
              unit="USD"
              value={price}
              set={p}
              disabled={+btc <= 0}
              required={false}
              placeholder="选填"
              tip="每枚 BTC 的平均买入成本，仅用于计算浮动盈亏"
            />
            <Field
              label="现金年化收益率"
              unit="%"
              value={apr}
              set={setApr}
              max="5"
              step="0.01"
              tip="未投入 BTC 的现金预计每年获得的利息比例"
            />
          </div>
          <div className="overview">
            <div>
              <small>总资产</small>
              <div className="btc-metric">{priced ? usd(total) : "—"}</div>
            </div>
            <div>
              <div className="line">
                <span className="key">BTC {priced ? usd(value) : "—"}</span>
                <span className="key cashKey">
                  现金 {priced ? usd(+cash) : "—"}
                </span>
              </div>
              <div className="track">
                <div
                  className="bar"
                  style={{ width: (priced ? w : 0) * 100 + "%" }}
                />
              </div>
              <div className="line">
                <small>{priced && allocated ? pct(w) : "—"}</small>
                <small>{priced && allocated ? pct(1 - w) : "—"}</small>
              </div>
            </div>
            <div>
              <small>浮动盈亏</small>
              <div
                className="profit"
                style={{
                  color:
                    +btc <= 0 || pnl == null
                      ? "#667183"
                      : pnl >= 0
                        ? "#07815d"
                        : "#c34645",
                }}
              >
                {+btc <= 0
                  ? "暂无持仓"
                  : price === ""
                    ? "未填写成本"
                    : pnl == null
                      ? "—"
                      : (pnl > 0 ? "+" : pnl < 0 ? "−" : "") +
                        usd(Math.abs(pnl))}
              </div>
            </div>
          </div>
        </div>
        <hr />
        <div className="block">
          <div className="line goal">
            <h2>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="5" />
                <path d="M12 12L22 2" />
              </svg>
              投资目标
            </h2>
            <div className="tabs" role="group" aria-label="投资目标">
              {Object.entries({
                term: "持有期限",
                usd: "目标盈利",
                pct: "目标收益率",
              }).map(([id, title]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={goal === id}
                  onClick={() => {
                    if (goal !== id) {
                      changed();
                      setGoal(id);
                    }
                  }}
                >
                  {title}
                </button>
              ))}
            </div>
          </div>
          <div className="targets">
            {targeting && (
              <Field
                label={goalName}
                unit={goal === "usd" ? "USD" : "%"}
                min="0.01"
                step="0.01"
                value={amount}
                set={(v: string) => setTargets({ ...targets, [goal]: v })}
                placeholder={goal === "usd" ? "例如 30000" : "例如 30"}
              />
            )}
            <Period
              years={years}
              setYears={(v: string) => {
                if (v !== years) {
                  changed();
                  y(v);
                }
              }}
              targeting={targeting}
            />
            <button
              type="submit"
              className={busy ? "run busy" : "run"}
              disabled={busy || !valid || !!message}
              aria-describedby="lab-msg"
            >
              {busy ? "正在回测…" : "运行策略回测　→"}
            </button>
          </div>
          <div className="note">
            <span>
              {months
                ? (targeting ? "最长回测 " : "按 ") +
                  months +
                  " 个月" +
                  (targeting ? "，首次达标即结束" : "回测") +
                  (Math.abs(+years * 12 - months) > 1e-9
                    ? "（四舍五入到整月）"
                    : "")
                : "请输入持有期限"}
            </span>
            <span className="message" id="lab-msg" role="status">
              {message}
            </span>
          </div>
          <details>
            <summary>回测规则　·　含现金利息，扣除交易费用和冲击成本</summary>
            <p>
              以起始总资产为本金，已有持仓按运行时市值占比映射。现金按年化{" "}
              {pct(+apr / 100)} 逐日计息。
              {targeting ? (
                <>
                  {allocated && target > 0 && (
                    <>
                      目标净值 {usd(total * (1 + target))}（净赚{" "}
                      {usd(total * target)}，收益率 {pct(target)}）。
                    </>
                  )}
                  每日收盘按扣除卖出费用后的净值判断{goalName}
                  ，首次达标即清仓并结束，否则到期清仓。
                </>
              ) : (
                "按计划持有期限回测，到期清仓，比较各策略表现。"
              )}
              仅用于历史回测。
            </p>
          </details>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  unit,
  set,
  tip = "",
  ...props
}: {
  label: string;
  unit: string;
  set: (v: string) => void;
  tip?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <div className="label">
        <label htmlFor={id}>{label}</label>
        {tip && (
          <button
            type="button"
            className="tip"
            aria-label={label + "说明"}
            aria-describedby={id + "-tip"}
          >
            ⓘ
            <span role="tooltip" id={id + "-tip"}>
              {tip}
            </span>
          </button>
        )}
      </div>
      <div className="field">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          required
          min="0"
          step="any"
          {...props}
          onChange={(e) => set(e.target.value)}
        />
        {unit}
      </div>
    </div>
  );
}

function Period({ years, setYears, targeting }) {
  return (
    <div className="duration">
      <label htmlFor="lab-years">
        {targeting ? "最长持有期限" : "计划持有期限"}
      </label>
      <div className="period">
        <div className="quick">
          {[0.5, 1, 2, 3, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={+years === n}
              onClick={() => setYears(String(n))}
            >
              {n === 0.5 ? "6个月" : n + "年"}
            </button>
          ))}
        </div>
        <div className="field">
          <input
            id="lab-years"
            aria-label="自定义期限（年）"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            required
            value={years}
            onChange={(e) => setYears(e.target.value)}
          />
          年
        </div>
      </div>
    </div>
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
  const { all, target } = result;
  const [mode, setMode] = useState("typical");
  const [start, setStart] = useState("");
  const [daily, setDaily] = useState(null);
  const [interval, setIntervalView] = useState(false);
  const [localSort, setLocalSort] = useState(0);
  const scoped = interval && daily;
  const board = scoped ? intervalRank(all, daily, target, localSort) : all;
  function changeScope(active) {
    setIntervalView(active);
    select(null);
    setExpanded(false);
  }
  const pool = board.filter(
    (x) => category === "全部策略" || x.category === category,
  );
  const ranked = pool.filter((x) => x.place);
  const value = limit === "custom" ? custom : limit;
  const valid = value !== "" && +value >= 0 && +value <= 100;
  const cap = valid ? +value / 100 : -1;
  const filtered = eligible(ranked, cap);
  const flagship = board.find((r) => r.id === "F36-C" && r.place);
  const best = filtered[0];
  const main =
    filtered.find((x) => x.id === selected) ||
    (flagship && selected === flagship.id ? flagship : null) ||
    best ||
    (scoped ? board[0] : null);
  const indexFor = (strategy) =>
    selectWindow(strategy?.windows ?? [], !!target, mode, start);
  const index = indexFor(main);
  function choose(strategy, i) {
    setIntervalView(false);
    setDaily(null);
    setStart(strategy.windows[i].start);
    setMode("custom");
  }
  const rows = scoped
    ? filtered
    : filtered
        .slice()
        .sort(
          (a, b) =>
            [
              a.place - b.place,
              target
                ? (a.typical ?? Infinity) - (b.typical ?? Infinity) ||
                  a.place - b.place
                : b.growth - a.growth,
              a.dd - b.dd,
            ][sort],
        );
  const others = rows.filter((r) => r !== flagship);
  const visible = expanded ? others : others.slice(0, 3);
  const flags = flagship ? [
    !pool.includes(flagship) && "当前分类外",
    valid && flagship.dd > cap && "超出回撤限制",
  ].filter(Boolean) : [];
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
        <div className="rank-actions">
          {!scoped && (
            <button className="score-help" onClick={() => open("score")}>
              评分说明
            </button>
          )}
          {daily && (
            <div
              className="window-switch rank-scope"
              role="group"
              aria-label="排名范围"
            >
              <button aria-pressed={!scoped} onClick={() => changeScope(false)}>
                全部历史排名
              </button>
              <button aria-pressed={!!scoped} onClick={() => changeScope(true)}>
                自定义区间排名
              </button>
            </div>
          )}
        </div>
      </div>
      {scoped && (
        <small role="status">
          {start} 至 {endDate(start, holdingMonths(result.years))} ·{" "}
          {target
            ? "各策略达标即退出，未达标持有至期末。"
            : "按单个区间的实际表现比较。"}
        </small>
      )}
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
        {(scoped
          ? target
            ? ["达标优先", "累计收益", "回撤最小", "夏普比率"]
            : ["累计收益", "年化收益", "回撤最小", "夏普比率"]
          : target
            ? ["达成率", "达标最快", "回撤最小"]
            : ["综合评分", "年化收益", "回撤最小"]
        ).map((s, i) => (
          <button
            key={s}
            className={i === (scoped ? localSort : sort) ? "active" : ""}
            onClick={() => {
              if (scoped) {
                setLocalSort(i);
                select(null);
              } else order(i);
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
      {!best && !flagship ? (
        <section>没有符合条件的策略，请放宽最大回撤筛选或检查数据。</section>
      ) : (
        <div className="rank head">
          {(scoped
            ? [
                "区间",
                "策略与执行规则",
                target ? "达标状态" : "累计收益",
                "最大回撤",
                target ? "持有天数" : "年化收益",
                "夏普比率",
                "",
              ]
            : [
                "总榜",
                "策略与执行规则",
                target ? "目标达成率" : "年化收益中位数",
                "最深回撤",
                target ? "达标中位天数" : "夏普中位数",
                target ? "本金亏损比例" : "综合评分 / 100",
                "",
              ]
          ).map((k) => (
            <span key={k}>{k}</span>
          ))}
        </div>
      )}
      <div id="cards">
        {!flagship && <small>旗舰策略 F36-C · 本次结果缺少有效排名，暂无法对照。</small>}
        {(flagship ? [flagship, ...visible] : visible).map((r) => (
          <button
            key={r.id}
            className={"rank " + (r.place === 1 ? "first" : "") + (r === flagship ? " flagship" : "")}
            onClick={() => open(r)}
          >
            <span className="num">{String(r.place).padStart(2, "0")}</span>
            <span className="info">
              {r === flagship && (
                <small className="flag-label">旗舰策略 · 固定对照{flags.map((flag) => " · " + flag)}</small>
              )}
              <span className="idname">
                {r.g13 ? (
                  <>
                    {r.name.replace(r.id + " ", "")}
                    {r.g15 ? " · 历史验证中 " : " "}
                    <span className="strategy-code">{r.id}</span>
                  </>
                ) : (
                  r.name + (r.source === "新增实验" ? " · 实验" : "")
                )}
              </span>
              <small>{r.summary}</small>
              {scoped && (
                <small className="interval-facts">
                  期末 {usd(result.capital * r.interval.end)} · 交易{" "}
                  {r.interval.log.length} 次
                  {target ? " · 收益 " + pct(r.interval.end - 1) : ""}
                </small>
              )}
            </span>
            {scoped ? (
              <>
                <span>
                  <label>{target ? "达标状态" : "累计收益"}</label>
                  <strong className={target ? "" : shade(r.interval.end - 1)}>
                    {target
                      ? r.interval.hit
                        ? "已达标"
                        : "未达标"
                      : pct(r.interval.end - 1)}
                  </strong>
                </span>
                <span>
                  <label>最大回撤</label>
                  <strong className="down">{pct(-r.dd)}</strong>
                </span>
                <span>
                  <label>{target ? "持有天数" : "年化收益"}</label>
                  <strong>
                    {target
                      ? r.interval.b - r.interval.a
                      : pct(r.interval.growth)}
                  </strong>
                </span>
                <span className="points">
                  <label>夏普比率</label>
                  <strong>{num(r.interval.sharpe)}</strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  {target ? (
                    <>
                      <label>达成率</label>
                      <strong>{pct(r.rate)}</strong>
                    </>
                  ) : (
                    <>
                      <label>年化中位数</label>
                      <strong className={shade(r.growth)}>
                        {pct(r.growth)}
                      </strong>
                    </>
                  )}
                </span>
                <span>
                  <label>最深回撤</label>
                  <strong className="down">{pct(-r.dd)}</strong>
                </span>
                <span>
                  {target ? (
                    <>
                      <label>达标中位天数</label>
                      <strong>{r.typical ?? "—"}</strong>
                    </>
                  ) : (
                    <>
                      <label>夏普中位数</label>
                      <strong>{num(r.sharpe)}</strong>
                    </>
                  )}
                </span>
                {target ? (
                  <span>
                    <label>本金亏损比例</label>
                    <strong>{pct(r.lossRate)}</strong>
                  </span>
                ) : (
                  <span className="points">
                    <label>综合评分</label>
                    <b className="mark">{r.score.toFixed(1)}</b>
                    <span className="meter">
                      <u style={{ width: r.score + "%" }} />
                    </span>
                  </span>
                )}
              </>
            )}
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
            {r === flagship && (
              <small className="flag-summary">
                {comparison(r, others[0], scoped, target, scoped ? localSort : sort)}
              </small>
            )}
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
      {flagship && !best && valid && <p>当前筛选无匹配策略，仅展示旗舰策略供对照。</p>}
      {others.length > 3 && (
        <button
          type="button"
          className="block mx-auto mt-4"
          aria-controls="cards"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : `展开剩余 ${others.length - 3} 个策略`}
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
      {main && (
        <>
          <h2 className="comparison-title">
            历史回测 · {main.name}
            {!filtered.includes(main) && "（筛选外）"}
          </h2>
          <WindowBar
            result={result}
            main={main}
            index={index}
            mode={mode}
            daily={daily}
            stale={stale}
            onRun={(date, windows) => {
              setStart(date);
              setDaily(windows);
              setLocalSort(0);
              changeScope(true);
              requestAnimationFrame(() =>
                document
                  .getElementById("list")
                  ?.scrollIntoView({ block: "start" }),
              );
            }}
            choose={(i) => choose(main, i)}
            switchMode={(next) => {
              if (next === mode) return;
              setIntervalView(false);
              setDaily(null);
              if (next === "custom") choose(main, Math.max(0, index));
              else setMode(next);
            }}
          />
          {index >= 0 && (
            <Equity
              daily={daily}
              result={result}
              main={main}
              key={main.id}
              index={index}
            />
          )}
        </>
      )}
      {modal && (
        <Details
          daily={daily}
          r={modal === "score" ? null : modal}
          result={result}
          index={Math.max(0, indexFor(modal))}
          choose={(i) => choose(modal, i)}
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
