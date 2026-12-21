"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./guide.module.css";
type Info = {
  example?: {
    trend: boolean;
    cap: number;
    plan: number;
    bottom: number;
    recovery: number;
  };
  title: string;
  capital: number;
  summary: string;
  steps: string[];
  risk: string;
  note: string;
};
const usd = (v: number) =>
  "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 });
function guide(
  k: string,
  title: string,
  capital: number,
  term: number,
  goal: number,
  plan = 0,
  c = null,
): Info {
  const amount = (percent: number) => usd((capital * percent) / 100);
  const note = c
    ? `现金按假设年化 ${c.apr}% 计息，买入延迟 ${c.lag} 个工作日。图表按全历史连续持有展示。`
    : `本次模拟${goal ? "最长" : ""}持有 ${term} 年，现金不计息。${goal ? "每天检查扣费后能否达到 " + usd(capital * goal) + "，首次达标时记录风险，未达标看期末。" : "期末卖出全部 BTC。"}`;
  const make = (summary: string, steps: string[], risk: string) => ({
    example:
      k === "Swing" || k === "Vol"
        ? {
            trend: k === "Swing",
            cap: c?.cap ?? 50,
            plan,
            bottom: c?.bottom ?? 0,
            recovery: c?.recovery ?? 0,
          }
        : undefined,
    title,
    capital,
    summary,
    steps,
    risk,
    note,
  });
  if (k === "Swing" || k === "Vol") {
    const trend = k === "Swing",
      cap = c?.cap ?? 50;
    const steps = [
      "每月 1 日用前一天的数据计算。基础仓位取 20% ÷ 近 30 天年化波动率和 50% 中较小的一个。这里的 20% 是计算仓位的参数，不是预期收益或止损线。",
      ...(trend
        ? [
            "把基础仓位平分成底仓和趋势仓。前一天收盘价高于最近 200 个日收盘价的平均值时，两份都持有。低于或恰好等于均线时，只保留底仓。",
          ]
        : []),
      ...(c
        ? [
            `先计算基础仓位并判断趋势，再加上已触发的额外比例，最后把目标限制在账户总值的 ${cap}% 以内。若已到上限，波动率变化可能不会改变最终目标。`,
          ]
        : []),
    ];
    if (plan) {
      const first = Math.min(cap, 20 + c.bottom),
        both = Math.min(cap, 20 + c.bottom + c.recovery);
      steps.push(
        `亏损供应至少 50%、7 日平均 SOPR 低于 0.98、MVRV 低于 0.8 同时出现时，在基础目标上加 ${c.bottom} 个百分点。假设基础目标为 20%，调整后为 ${amount(first)}。`,
        `此后首次有至少 5 项复苏指标达标，再加 ${c.recovery} 个百分点。如果基础目标仍是 20%，调整后为 ${amount(both)}。基础目标下降时，即使有加仓信号也可能需要卖出。`,
      );
      steps.push(
        plan === 1
          ? "两次增加的比例一直保留，不重复叠加。"
          : `第二次信号之后，若此前约 ${c.years} 年内至少 ${c.pct}% 的有效 MVRV 读数小于或等于当天的读数（至少需要 365 条，不含当天），${plan === 2 ? "撤回额外比例。" : "先预警，随后收盘价从均线上方或线上跌到 " + c.ma + " 日均线下方才撤回额外比例。"}基础策略继续运行，下一次底部信号可以重新开始。`,
      );
    }
    steps.push(
      "首次按目标建仓。之后每月 1 日" +
        (plan ? "或额外比例变化时" : "") +
        "检查前一天收盘时的 BTC 占比。与目标相差至少 1 个百分点才调仓。例如目标 20%，持有 19.5% 不动，19% 买入，21% 卖出。按执行日收盘时的账户总值计算交易金额。",
    );
    return make(
      "这套策略的分界点是年化波动率 40%。低于或等于 40%，基础仓位都是 50%。超过 40%，波动率越高，基础仓位越低。越过分界点不会立即下单。",
      steps,
      "币价突然大跌时可能来不及调整。现金较多时，也可能错过一部分上涨。",
    );
  }
  if (k === "B1" || k.startsWith("W")) {
    const wait = k !== "B1";
    return make(
      wait
        ? "先留现金，当 BTC 收盘价从历史最高收盘价下跌至少 " +
            k.slice(1) +
            "% 时一次买入。"
        : "第一天就用全部本金买入 BTC，之后一直持有。",
      [
        wait
          ? `每天检查前一天的收盘价。比历史最高收盘价低至少 ${k.slice(1)}% 时，下一天收盘用 ${usd(capital)} 一次买入。若开始时已经满足，第一天就买。`
          : "第一天按收盘价用 " + usd(capital) + " 买入，不留现金。",
        "买入后不再追加，也不因中途涨跌卖出。",
      ],
      wait
        ? "如果一直没跌到门槛，资金会全程闲置。买入后仍可能继续下跌。"
        : "所有资金都会受币价涨跌影响，下跌时没有预留资金补仓。",
    );
  }
  if (/^D\d/.test(k)) {
    const n = +k.slice(1);
    return make(
      "把本金等分，每个月买一份。",
      [
        `分成 ${n} 份，每份约 ${amount(100 / n)}。第一天收盘买第一份，以后每月 1 日收盘再买一份，不看价格涨跌。`,
        "买完后持有。若持有期较短，没来得及投入的部分保留为现金。",
      ],
      "持续上涨时，后买的部分成本更高。分批买入也可能亏损。",
    );
  }
  if (/^M\d/.test(k) || k === "Q1-50") {
    const w = k.startsWith("Q") ? 50 : +k.slice(1);
    return make(
      "定期把 BTC 和现金调回固定比例。",
      [
        `先买 ${amount(w)} 的 BTC，留 ${amount(100 - w)} 现金。`,
        `此后${k.startsWith("Q") ? "每年 1、4、7、10 月的 1 日" : "每月 1 日"}检查前一天收盘时的 BTC 占比。低至 ${w - 1}% 或更低就买，高至 ${w + 1}% 或更高就卖，按当天收盘价调回 ${w}%。两者之间不交易。`,
      ],
      "连续下跌时会不断补买，上涨时也会提前卖掉一部分。",
    );
  }
  if (["Exit", "Dip", "Cross"].includes(k))
    return make(
      "先用一半资金买入。收盘价至少涨过 50% 后，再从持有期最高收盘价回落至少 20% 才卖出。",
      [
        "先买 " + amount(50) + " 的 BTC，另一半留作现金。",
        "当买入后最高收盘价比起点至少高 50%，且前一天收盘价从高点回落至少 20%，下一天收盘卖出全部 BTC。",
        k === "Exit"
          ? "卖出后一直持有现金。"
          : (k === "Dip"
              ? "卖出后，等收盘价比卖价再低至少 20%。"
              : "卖出后，等收盘价从低于或等于 50 日均线变为高于均线。均线取当天及此前 49 天的收盘价平均值。") +
            "下一天用卖出所得净额买回一次，原本的现金不动。",
      ],
      "如果一开始就下跌，不会触发这条卖出规则。退出后可能错过反弹。",
    );
  const mix = k === "Mix",
    base = k === "Base",
    switching = k === "S12-M20",
    loss = k.startsWith("Loss") || switching;
  const sizes =
    k === "Equal"
      ? Array(9).fill(10)
      : k === "Grow"
        ? [5, 5, 10, 10, 15, 15, 20, 20]
        : mix
          ? Array(6).fill(5)
          : base
            ? [10, 10, 10, 10, 15, 15]
            : [10, 10, 15, 15, 20];
  const step = ["Loss", "Market5", "S12-M20"].includes(k) ? 5 : 10;
  return make(
    loss
      ? "看整个账户比本金亏了多少，亏损达到一档就追加一笔。"
      : "看 BTC 从历史最高收盘价跌了多少。每跌到一个新档位就追加一笔。",
    [
      ["Equal", "Grow"].includes(k)
        ? "起初全部留作现金，达到第一档再买。"
        : "先买 " +
          amount(30) +
          " 的 BTC。" +
          (mix
            ? "从第一天起连续 12 个月，每月初另买 " + amount(2.5) + "。"
            : ""),
      loss
        ? "亏损比例 = 1 − 前一天账户总值 ÷ 初始本金。现金和 BTC 都计入账户总值，赚过的钱回吐但仍高于本金时不触发。"
        : "跌幅 = 1 − 前一天收盘价 ÷ 截至前一天的历史最高收盘价。历史高点可以早于你开始投资的日期。",
      "达到或超过以下比例时，按初始本金分档买入，" +
        sizes
          .map(
            (v, i) => (i + (mix || base ? 2 : 1)) * step + "% → " + amount(v),
          )
          .join("、") +
        "。",
      "按前一天的数据判断，下一天收盘买入。每档只买一次，若同时跨过几档就一起买。开始时已经跌到的档位也会执行。",
      ...(switching
        ? [
            "从第 13 个月开始停止分档加仓，先调到 20% BTC，以后每月初偏离至少 1 个百分点再调回。",
          ]
        : ["买完后继续持有，没用到的资金保留为现金。"]),
    ],
    "如果价格一直下跌，预留资金可能很早就用完，后面的跌幅仍要承担。",
  );
}
function Sheet({ info, close }: { info: Info; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={styles.sheet}
      ref={ref}
      aria-label={info.title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{info.title}</h2>
          <button type="button" onClick={close} aria-label="关闭策略说明">
            关闭
          </button>
        </header>
        <p>{info.summary}</p>
        {info.example && <Example {...info.example} capital={info.capital} />}
        <h3>如果本金是 {usd(info.capital)}，具体怎么做？</h3>
        <ol>
          {info.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {!!info.example?.plan && (
          <details>
            <summary>复苏的 8 项条件是什么？</summary>
            <p>
              同一天至少满足 5 项即可，不要求连续 7
              天。缺失项不计入，等于下列门槛也不计入。
            </p>
            <ol>
              {[
                "BTC 价格高于实现价格。",
                "BTC 价格高于 200 日均线。",
                "活跃地址 30 日均值高于 365 日均值。",
                "当日 BTC 交易手续费高于 730 日平均值，且标准差大于零。",
                "调整后链上转账盈亏倍数（aSOPR）大于 1。",
                "已实现利润除以已实现亏损的绝对值大于 1。",
                "RHODL 比率除以其 365 日均值后，高于 90 天前按同样方法算出的值。",
                "处于盈利状态的 BTC 枚数多于 30 天前。",
              ].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </details>
        )}
        <h3>有什么风险？</h3>
        <p>{info.risk}</p>
        <footer>
          日线使用 UTC 时间，以收盘价判断。{info.note}{" "}
          示例假设账户总值等于本金，金额未扣交易成本。风险上限用于统计，不会自动止损。
        </footer>
      </section>
    </dialog>
  );
}
export function AllocationGuide() {
  const [info, set] = useState<Info | null>(null);
  useEffect(() => {
    function open(e: MouseEvent) {
      const target = e.target;
      if (
        !(target instanceof Element) ||
        target.closest("details, a, input, select, button:not([data-guide])")
      )
        return;
      const btn = target
        .closest("#strategy article.pick")
        ?.querySelector<HTMLElement>("button[data-guide]");
      if (!btn) return;
      const d = btn.dataset;
      set(guide(d.guide, d.title, +d.cap, +d.term, +d.goal));
    }
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);
  return info ? <Sheet info={info} close={() => set(null)} /> : null;
}
export function JointGuide({ plan, config, title }) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.link}
        aria-haspopup="dialog"
        onClick={() => set(true)}
      >
        查看「{title}」的做法
      </button>
      {open && (
        <Sheet
          info={guide(
            "Swing",
            title,
            config.capital,
            config.term,
            0,
            plan,
            config,
          )}
          close={() => set(false)}
        />
      )}
    </>
  );
}
function Example({
  trend,
  cap,
  plan,
  bottom,
  recovery,
  capital,
}: Info["example"] & { capital: number }) {
  const [input, setInput] = useState("50");
  const [stage, setStage] = useState(0);
  const boost = stage === 0 ? 0 : bottom + (stage === 2 ? recovery : 0);
  const value = Number(input);
  const valid = input !== "" && Number.isFinite(value) && value >= 0;
  const weight = (vol: number, half = false) =>
    Math.min(cap, Math.min(50, 2000 / vol) / (half ? 2 : 1) + boost);
  const show = (v: number) =>
    v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
  const cell = (v: number) => (
    <td>
      {show(v)}
      <br />
      <small>{usd((capital * v) / 100)}</small>
    </td>
  );
  return (
    <div className={styles.example}>
      <h3>年化波动率多少，持有多少 BTC？</h3>
      <p>
        假设账户总值为 {usd(capital)}。表中金额是计划持有的 BTC
        总价值，不是每次额外买入的钱。
      </p>
      {!!plan && (
        <label>
          信号阶段
          <select
            value={stage}
            onChange={(e) => setStage(Number(e.target.value))}
          >
            <option value={0}>未加仓</option>
            <option value={1}>底部信号后 (+{bottom} 个百分点)</option>
            <option value={2}>
              复苏信号后 (+{bottom + recovery} 个百分点)
            </option>
          </select>
        </label>
      )}
      <table>
        <thead>
          <tr>
            <th>年化波动率</th>
            <th>{trend ? "高于 200 日均线" : "目标仓位"}</th>
            {trend && <th>低于或等于均线</th>}
          </tr>
        </thead>
        <tbody>
          {[30, 40, 50, 80, 100].map((v) => (
            <tr key={v}>
              <td>{v}%</td>
              {cell(weight(v))}
              {trend && cell(weight(v, true))}
            </tr>
          ))}
        </tbody>
      </table>
      <label>
        试算年化波动率（%）
        <input
          aria-label="试算年化波动率"
          type="number"
          min="0"
          step="any"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      <p aria-live="polite">
        {!valid
          ? "请输入非负数。"
          : [false, ...(trend ? [true] : [])].map((half) => {
              const w = weight(value, half);
              return (
                <span key={String(half)}>
                  {trend ? (half ? "均线或以下" : "均线上方") : "目标"}　BTC{" "}
                  {show(w)}（{usd((capital * w) / 100)}），现金{" "}
                  {usd((capital * (100 - w)) / 100)}。
                </span>
              );
            })}
      </p>
      <details>
        <summary>30 天年化波动率怎么算？</summary>
        <p>
          取截至前一天的 31 个日收盘价，逐日计算 ln（当天收盘价 ÷
          前一天收盘价）。对这 30 个日对数收益率求样本标准差，再乘以
          √365，换成百分数。它衡量每天涨跌幅的波动程度。年化 40% 不代表过去 30
          天跌了 40%。
        </p>
      </details>
    </div>
  );
}
