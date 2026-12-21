"use client";
import { JointGuide } from "./Guide";
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import * as ec from "echarts/core";
import { LineChart, ScatterChart } from "echarts/charts";
import {
  DataZoomComponent,
  TooltipComponent,
  GridComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { compare, defaults, labels, targets } from "./cash.mjs";
import s from "./comparison.module.css";
ec.use([
  LineChart,
  ScatterChart,
  DataZoomComponent,
  TooltipComponent,
  GridComponent,
  CanvasRenderer,
]);
const colors = ["#838995", "#3975D5", "#8958C5", "#F7931A"];
const markers = {
  底部信号: "#059669",
  复苏信号: "#3268dc",
  高估预警: "#ed9115",
  趋势退出: "#dc5264",
  高估退出: "#dc5264",
};
const money = (v) =>
  "$" +
  v.toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
const pct = (v) => (100 * v).toFixed(2) + "%";
type Report = Awaited<ReturnType<typeof compare>>;
const params: [keyof typeof defaults, string, number, number, number][] = [
  ["capital", "本金（美元）", 100, 1e8, 1],
  ["target", "目标年化收益率 %", 0, 1000, 0.01],
  ["limit", "最大回撤上限 %", 0, 100, 0.1],
  ["apr", "闲置资金年化 %", 0, 20, 0.01],
  ["bottom", "底部加仓百分点", 0, 50, 0.1],
  ["recovery", "复苏加仓百分点", 0, 50, 0.1],
  ["cap", "仓位上限 %", 1, 100, 0.1],
  ["pct", "MVRV 分位 %", 1, 100, 0.1],
  ["years", "回看年数", 1, 10, 1],
  ["ma", "退出均线（日）", 2, 730, 1],
  ["lag", "赎回工作日", 0, 10, 1],
];
function Graph({ runs, selected }: { runs: Report["runs"]; selected: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const plot = ec.init(el);
    const run = runs[selected];
    const notes = new Map(run.logs.map((v) => [v.i, v]));
    plot.setOption({
      animation: false,
      grid: { left: 8, top: 22, right: 12, bottom: 46, containLabel: true },
      tooltip: {
        trigger: "axis",
        confine: true,
        axisPointer: { type: "line" },
        textStyle: { fontSize: 12 },
        formatter(items) {
          const i = items.find((item) => item.seriesType === "line")?.dataIndex;
          if (i == null) return "";
          const v = notes.get(i);
          return [
            run.points[i].date,
            ...runs.map((r, j) => labels[j] + "　" + money(r.points[i].nav)),
            ...(v
              ? [
                  v.event ? v.event + " · " + v.reason : v.action,
                  "实际仓位 " + pct(v.before) + " → " + pct(v.weight),
                  v.trade
                    ? (v.trade > 0 ? "买入 " : "卖出 ") +
                      money(Math.abs(v.trade))
                    : v.action,
                ]
              : []),
          ].join("<br>");
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: run.points.map((x) => x.date),
        axisLabel: { hideOverlap: true },
      },
      yAxis: {
        type: "value",
        axisLabel: {
          formatter: (v) =>
            "$" + Intl.NumberFormat("en", { notation: "compact" }).format(v),
        },
        splitLine: { lineStyle: { color: "#eee" } },
      },
      dataZoom: [
        { type: "inside", zoomOnMouseWheel: "ctrl" },
        { type: "slider", bottom: 2, height: 19 },
      ],
      series: [
        ...runs.map((r, j) => ({
          name: labels[j],
          type: "line",
          data: r.points.map((x) => x.nav),
          showSymbol: false,
          z: j === selected ? 5 : 2,
          lineStyle: {
            color: colors[j],
            width: j === selected ? 2.3 : 1.3,
            opacity: j === selected ? 1 : 0.55,
          },
        })),
        {
          type: "scatter",
          z: 8,
          symbolSize: 12,
          data: run.logs
            .filter((x) => x.event)
            .map((x) => ({
              value: [x.i, x.nav],
              itemStyle: {
                color: markers[x.event],
                borderWidth: 2,
                borderColor: "white",
              },
            })),
        },
      ],
    });
    const resize = new ResizeObserver(() => {
      if (el.clientWidth) plot.resize();
    });
    resize.observe(el);
    return () => {
      resize.disconnect();
      plot.dispose();
    };
  }, [runs, selected]);
  return (
    <div
      ref={ref}
      style={{ height: 340, width: "100%" }}
      aria-label="四种策略资产变化与信号"
    />
  );
}
const preferences = ["收益风险平衡", "本金安全优先", "收益最大化"];
function Results({ report }: { report: Report }) {
  const { runs, study, auto, config: base } = report;
  const order = study?.picks ?? report.screen;
  const best = order[0];
  const [selected, select] = useState(best?.plan ?? 0);
  const [all, toggle] = useState(false);
  const run = runs[selected],
    c = report.configs[selected];
  const { goal, limit } = targets(c);
  const status = (v) =>
    v.fit
      ? "符合"
      : [
          v.median + 1e-10 < goal ? "收益不足" : "",
          (c.riskUSD ? v.loss : v.dd) > limit + 1e-10
            ? c.riskUSD
              ? "本金亏损超限"
              : "回撤超限"
            : "",
        ]
          .filter(Boolean)
          .join("、");
  return (
    <>
      <h3>
        {c.term} 年持有期 · {preferences[c.preference]}
      </h3>
      <p>
        每个窗口独立投入 {money(c.capital)}，期末至少 {money(goal * c.capital)}
        （年化 {pct(goal ** (1 / c.term) - 1)}），且
        {c.riskUSD
          ? "相对本金最多亏损 " + money(c.budget)
          : "从账户高点回撤不超过 " + pct(limit)}
        。
      </p>
      {study && (
        <p>
          筛选期 {study.early}　·　验证期 {study.late}。搜索 {study.count}{" "}
          组参数，{study.matched}{" "}
          组符合筛选条件。每类只保留筛选期排名第一的参数，验证期不参与排名。
        </p>
      )}
      {best ? (
        <>
          <aside>
            {!best.fit ? (
              "没有参数同时符合期末资产中位数目标和风险上限。以下仅供对照。"
            ) : study && !study.picks.some((v) => v.fit && v.validation.fit) ? (
              "四类候选中，没有一组同时通过早期筛选与后期验证。"
            ) : (
              <>
                <b>
                  {study ? "筛选期首位" : "历史匹配首位"}　{best.label}
                </b>
                　{best.hits}/{best.n} 个窗口达标
                {study && "，后期验证 " + status(study.picks[0].validation)}
              </>
            )}
          </aside>
          <div className={s.scroller}>
            <table>
              <thead>
                <tr>
                  {[
                    "策略",
                    ...(study ? ["早期达标", "后期达标"] : ["联合达标"]),
                    "年化中位数",
                    "期末资产中位数",
                    "最差回撤",
                    "最大本金亏损",
                    study ? "后期验证" : "目标匹配",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {order.map((item) => {
                  const v =
                    study?.picks.find((x) => x.plan === item.plan)
                      ?.validation ?? item;
                  return (
                    <tr
                      key={item.plan}
                      data-selected={selected === item.plan}
                      onClick={() => select(item.plan)}
                    >
                      <td>
                        <button aria-pressed={selected === item.plan}>
                          {item.label}
                        </button>
                      </td>
                      {study && (
                        <td>
                          {item.hits} / {item.n}
                        </td>
                      )}
                      <td>
                        {v.hits} / {v.n}
                      </td>
                      <td>{pct(v.annual)}</td>
                      <td>{money(v.median * c.capital)}</td>
                      <td>{pct(-v.dd)}</td>
                      <td>{money(v.loss * c.capital)}</td>
                      <td>{status(v)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>
            {study ? "收益和风险列均为后期验证结果。" : ""}
            期末资产中位数达标且所有窗口均未超出风险上限才算符合。优先展示符合条件的配置，再按
            {
              [
                "达标次数从多到少",
                "最大本金亏损从小到大",
                "年化中位数从高到低",
              ][c.preference]
            }
            排序。窗口之间存在重叠，达标次数不代表未来概率。
          </p>
          <h3 style={{ marginTop: 18 }}>
            {labels[selected]} · {study ? "筛选参数" : "自定义参数"}
          </h3>
          <p>
            仓位上限 {c.cap}%
            {selected > 0 &&
              "　底部增加 " +
                c.bottom +
                " 个百分点　复苏增加 " +
                c.recovery +
                " 个百分点"}
            {selected >= 2 &&
              "　MVRV 近 " + c.years + " 年第 " + c.pct + " 分位"}
            {selected === 3 && "　退出均线 MA" + c.ma}
          </p>
        </>
      ) : (
        <p>
          {auto
            ? "历史不足以分开筛选与验证，仅显示输入参数的连续回测。"
            : "历史不足以覆盖所选期限。"}
        </p>
      )}
      <JointGuide plan={selected} config={c} title={labels[selected]} />
      <h3 style={{ marginTop: 24 }}>全历史连续回测</h3>
      <p>以下按各策略参数从起点持有至期末，包含筛选期，不属于独立验证。</p>
      <p>
        {run.points[0].date} 至 {run.points.at(-1).date}　本金{" "}
        {money(c.capital)}　现金年化假设 {c.apr}%　{report.missing} 天有指标缺项
      </p>
      <div className={s.scroller}>
        <table>
          <thead>
            <tr>
              {[
                "策略 · 点击查看",
                "年化收益",
                "最大回撤",
                "期末资产",
                "累计现金利息",
                "交易成本",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.map((r, j) => (
              <tr
                key={j}
                data-selected={selected === j}
                onClick={() => select(j)}
              >
                <td>
                  <button aria-pressed={selected === j}>
                    <span style={{ color: colors[j] }}>━ </span>
                    {labels[j]}
                  </button>
                </td>
                <td>{pct(r.annual)}</td>
                <td>{pct(-r.dd)}</td>
                <td>{money(r.total)}</td>
                <td>{money(r.interest)}</td>
                <td>{money(r.fees)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ marginTop: 24 }}>账户资产 · {labels[selected]}</h3>
      <div
        style={{
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          fontSize: 13,
          color: "#656873",
        }}
      >
        {Object.entries(markers)
          .filter(([key]) => run.logs.some((v) => v.event === key))
          .map(([key, color]) => (
            <span key={key}>
              <span style={{ color }}>● </span>
              {key}
            </span>
          ))}
      </div>
      <Graph runs={runs} selected={selected} />
      {selected > 0 && (
        <p>
          底部和复苏信号会在当日基础仓位上增加目标比例。若调整后的目标仍低于实际持仓，策略会卖出
          BTC。
        </p>
      )}
      <div className={s.controls}>
        <h3>操作记录</h3>
        <div>
          {["信号", "全部交易与信号"].map((t, i) => (
            <button
              key={t}
              aria-pressed={all === !!i}
              onClick={() => toggle(!!i)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className={s.scroller}>
        <table>
          <thead>
            <tr>
              {[
                "处理日",
                "信号日",
                "原因",
                "执行情况",
                "实际仓位",
                "成交金额",
                "账户资产",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {run.logs
              .filter((x) => all || x.event)
              .map((x) => (
                <tr key={x.i}>
                  <td>{x.date}</td>
                  <td>{x.signal || "—"}</td>
                  <td>
                    {x.event ||
                      (x.trade && x.signal === "" && !x.reason
                        ? "仓位调整"
                        : "")}{" "}
                    {x.reason}
                  </td>
                  <td>{x.action}</td>
                  <td>
                    {pct(x.before)} → {pct(x.weight)}
                  </td>
                  <td>
                    {x.trade
                      ? (x.trade > 0 ? "买入 " : "卖出 ") +
                        money(Math.abs(x.trade))
                      : "—"}
                  </td>
                  <td>{money(x.nav)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!all && !run.logs.some((x) => x.event) && (
        <p>该方案暂无联合信号，切换到全部交易可查看调仓。</p>
      )}
      <details>
        <summary>回测口径与数据限制</summary>
        <p>
          每月按 20% 除以前日 30 天年化波动率确定基础仓位，最高 50%，未站上 200
          日均线时减半。加仓后目标上限为 {c.cap}
          %。首次建仓后，目标变化或月初检查偏差，不足 1
          个百分点跳过。按前日信号次日收盘处理，单边成本 0.1%
          加市场冲击，期末清仓。
        </p>
        <p>
          底部三项同时满足后增加 {c.bottom} 个百分点，其后复苏首次达到 5/8 再加{" "}
          {c.recovery} 个百分点，不等待七天确认。持有方案只加一次。MVRV
          对比此前约 {c.years} 年的有效数据，至少 365 条。达到第 {c.pct}{" "}
          百分位时，立即退出方案撤掉增量，D 先预警，随后向下穿过 MA{c.ma}{" "}
          才撤掉增量。退出后等下一轮底部。
        </p>
        <p>
          现金按有效年化逐日复利，365 天计，未计税。买入含首次建仓延迟 {c.lag}{" "}
          个工作日，仅跳过周末，等待期计息，新调仓决定替换待执行订单。图中标记为信号处理日，成交以记录为准。
        </p>
        <p>
          使用项目回放价格和本地底部、复苏序列，允许历史补录，缺项不计达标。历史独立周期有限，结果不代表未来收益。
        </p>
      </details>
    </>
  );
}
function Panel() {
  const [report, set] = useState<Report>(null),
    [status, msg] = useState("正在读取回测数据…");
  const field = ([k, title, min, max, step]: (typeof params)[number]) => (
    <label key={k}>
      {title}
      <input
        name={k}
        type="number"
        required
        min={min}
        max={max}
        step={step}
        defaultValue={Number(defaults[k])}
      />
    </label>
  );
  const data = useRef(null);
  const [auto, mode] = useState(true),
    [usd, inDollars] = useState(false),
    [loss, byLoss] = useState(false),
    [busy, work] = useState(false);
  const serial = useRef(0);
  async function execute(c, automatic) {
    const id = ++serial.current;
    work(true);
    msg("正在回测…");
    try {
      const next = await compare(
        data.current,
        c,
        automatic,
        async (count = 0) => {
          if (id !== serial.current) throw Error("取消");
          if (count % 128 === 0) {
            msg("已检查 " + count + " 组参数…");
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
        },
      );
      if (id === serial.current) {
        set(next);
        bump((v) => v + 1);
        msg("");
      }
    } catch (e) {
      if (id === serial.current) msg("回测失败，请检查数据。" + e.message);
    } finally {
      if (id === serial.current) work(false);
    }
  }
  const [version, bump] = useState(0);
  const [retry, again] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(
      [
        "/research/replay.json",
        "/data/local/series/bottom_history.json",
        "/data/local/series/recovery.json",
      ].map(async (url) => {
        const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
        if (!r.ok) throw Error(url);
        return r.json();
      }),
    )
      .then((input) => {
        if (!ctl.signal.aborted) {
          data.current = input;
          execute(defaults, true);
        }
      })
      .catch((e) => {
        if (!ctl.signal.aborted)
          msg("读取失败，请检查本地价格与信号文件。" + e.message);
      });
    return () => {
      ctl.abort();
      serial.current++;
    };
  }, [retry]);
  return (
    <section className={s.study}>
      <h2 style={{ fontSize: 22, fontWeight: 650 }}>联合策略实验室</h2>
      <p>
        比较同一笔资金的四种配置。Cash Plus 采用假设年化，未使用产品历史净值。
      </p>
      <form
        className={s.goalForm}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const c = { ...defaults };
          for (const [k] of params)
            if (f.has(k)) Object.assign(c, { [k]: Number(f.get(k)) });
          c.goalUSD = usd;
          c.riskUSD = loss;
          if (usd) c.final = Number(f.get("final"));
          if (loss) c.budget = Number(f.get("budget"));
          c.term = Number(f.get("term"));
          c.preference = Number(f.get("preference"));
          execute(c, auto);
        }}
        onChange={() => msg("参数已修改，运行后更新下方结果。")}
      >
        <fieldset disabled={busy}>
          <div className={s.goals}>
            <label>
              策略参数
              <select
                value={auto ? "auto" : "manual"}
                onChange={(e) => mode(e.target.value === "auto")}
              >
                <option value="auto">自动搜索</option>
                <option value="manual">手动设置</option>
              </select>
            </label>
            {field(params[0])}
            <label>
              投资期限
              <select name="term" defaultValue={defaults.term}>
                {[1, 3, 5].map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>
            </label>
            <label>
              收益目标
              <select
                aria-label="收益目标"
                value={+usd}
                onChange={(e) => inDollars(e.target.value === "1")}
              >
                <option value="0">年化收益率</option>
                <option value="1">期末资产</option>
              </select>
            </label>
            {usd
              ? field(["final", "期末目标（美元）", 1, 1e15, 0.01])
              : field(params[1])}
            <label>
              风险口径
              <select
                aria-label="风险口径"
                value={+loss}
                onChange={(e) => byLoss(e.target.value === "1")}
              >
                <option value="0">峰值回撤</option>
                <option value="1">本金亏损</option>
              </select>
            </label>
            {loss
              ? field(["budget", "最多亏损（美元）", 0, 1e8, 0.01])
              : field(params[2])}
            {field(params[3])}
            <label>
              投资偏好
              <select name="preference" defaultValue={defaults.preference}>
                {preferences.map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <details>
            <summary>查看策略规则与高级设置</summary>
            <p>
              {auto
                ? "仓位上限从 10% 到 80%，每档 10 个百分点。底部和复苏分别增加 0 到 10 个百分点，步长 2.5。退出分位从 80 到 95，步长 5。基础仓最高 50%，两次加仓合计最多 20 个百分点，部分上限对应相同结果。较早窗口用于筛选，跨越分界的窗口不计入，后期仅作历史验证。"
                : "使用下方参数比较所有完整持有窗口，不单独留出验证期。"}
            </p>
            <div className={s.goals}>
              {params.slice(auto ? 8 : 4).map(field)}
            </div>
          </details>
        </fieldset>
        <button disabled={busy || !data.current}>运行回测</button>
        <button
          type="reset"
          onClick={() => {
            mode(true);
            inDollars(false);
            byLoss(false);
            if (data.current) execute(defaults, true);
          }}
        >
          恢复默认
        </button>
      </form>
      <p role="status">{status}</p>
      {!report && status.includes("失败") && (
        <button onClick={() => again(retry + 1)}>重试</button>
      )}
      {report && <Results key={version} report={report} />}
    </section>
  );
}
export default function CashLab() {
  const [node, mount] = useState<HTMLElement>(null);
  useEffect(() => {
    const el = document.getElementById("lab-cash");
    if (!el) return;
    const observer = new MutationObserver(() => {
      if (!el.hidden) mount(el);
    });
    observer.observe(el, { attributes: true, attributeFilter: ["hidden"] });
    if (!el.hidden) mount(el);
    return () => observer.disconnect();
  }, []);
  return node ? createPortal(<Panel />, node) : null;
}
