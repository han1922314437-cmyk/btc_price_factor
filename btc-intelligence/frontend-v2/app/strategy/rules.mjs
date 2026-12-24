import { g15Order, g15Guide } from "./g15.mjs";
import { variants, g13Order, g13Guide } from "./g13.mjs";
import { defaults, labels } from "./cash.mjs";
export const rules = [];
function add(id, name, summary, kind, params = {}, source = "资产配置") {
  rules.push({ id, name, summary, kind, source, ...params });
}
add("B1", "立即满仓", "起始日投入全部可用现金，持有至期末。", "wait", {
  depth: 0,
});
for (const n of [10, 20, 30, 40, 50, 60, 70, 75, 80, 85, 90, 95])
  add(
    "W" + n,
    "回撤 " + n + "% 满仓",
    "前收盘较历史最高收盘回撤 ≥ " + n + "%，首次投入全部剩余现金。",
    "wait",
    { depth: n / 100 },
  );
for (const n of [3, 6, 12, 24, 36])
  add(
    "D" + n,
    n + " 个月等额定投",
    "从起始月起，每月 1 日投入初始现金的 1/" + n + "，共 " + n + " 期。",
    "dca",
    { n },
  );
const names = {
  Equal: "等额加仓",
  Grow: "递增加仓",
  Base: "深跌阶梯",
  Market: "市场回撤加仓",
  Market5: "市场回撤密集加仓",
  Loss: "本金亏损加仓",
  Loss10: "本金亏损阶梯",
  Mix: "底仓＋定投＋回撤",
  "S12-M20": "亏损加仓 → 20% 月调",
};
for (const [id, name] of Object.entries(names)) {
  const principal = ["Loss", "Loss10", "S12-M20"].includes(id),
    step = ["Loss", "Market5", "S12-M20"].includes(id) ? 5 : 10,
    start = ["Base", "Mix"].includes(id) ? 20 : step;
  const sizes =
    id === "Equal"
      ? Array(9).fill(10)
      : id === "Grow"
        ? [5, 5, 10, 10, 15, 15, 20, 20]
        : id === "Mix"
          ? Array(6).fill(5)
          : id === "Base"
            ? [10, 10, 10, 10, 15, 15]
            : [10, 10, 15, 15, 20];
  const initial = ["Equal", "Grow"].includes(id) ? 0 : 30;
  add(
    id,
    name,
    (initial ? "首日投入初始现金 30%，" : "") +
      (principal ? "本金亏损" : "市场回撤") +
      "从 " +
      start +
      "% 起每 " +
      step +
      " 个百分点加一档。",
    "ladder",
    { sizes, step, start, principal, initial },
  );
}
for (let n = 10; n <= 90; n += 10)
  add(
    "M" + n,
    "固定 " + n + "% 月调",
    "每月 1 日恢复 BTC 仓位至 " + n + "%，偏离不足 1 个百分点跳过。",
    "reb",
    { weight: n / 100 },
  );
add(
  "Q1-50",
  "固定 50% 季调",
  "起始日和 1、4、7、10 月初检查 50% 仓位。",
  "reb",
  { weight: 0.5 },
);
export const base = "波动预算 = min(50%, 20% ÷ 前日30天年化波动率)。";
export const swing = base + "前收盘 ≤ 200 日均线时预算减半，得到基础仓位 B。";
add("Vol", "动态波动率", "每月按 20% ÷ 年化波动率配置，最高 50%。", "reb");
add(
  "Swing",
  labels[0],
  "月初按波动预算配置，前收盘 ≤ 200 日均线时减半。",
  "reb",
);
for (const [id, name] of Object.entries({
  Exit: "止盈后退出",
  Dip: "卖价再跌 20% 买回",
  Cross: "上穿 50 日线买回",
}))
  add(
    id,
    name,
    "首日配置 50%，起点后涨幅曾 ≥ 50% 且从高位回落 ≥ 20% 清仓。",
    "exit",
  );
const boosts = [defaults.bottom, defaults.recovery];
for (let plan = 1; plan <= 3; plan++)
  add(
    "Cash" + plan,
    labels[plan],
    "底部事件、随后单日 ≥ 5/8 各加 " +
      boosts[0] +
      " 个百分点。" +
      ["", "保留至期末。", "高估撤回增量。", "高估后跌破 MA200 撤回增量。"][
        plan
      ],
    "signal",
    { plan },
    "联合策略实验室",
  );
const stages = [
  "MVRV < 1",
  "同日底部 3/3",
  "MVRV < 0.7",
  "底部 3/3 之后单日 ≥ 5/8",
];
for (const [id, name, summary] of [
  ["fixed", "固定增强", "从起始日增加 3 个百分点。"],
  ["dual", "双信号增强", "同日底部 3/3、随后单日 ≥ 5/8 各加 1.5 个百分点。"],
  [
    "steps",
    "估值＋底部＋复苏",
    "按四阶段释放 3 个百分点的 20%、30%、20%、30%。",
  ],
  ["gate", "信号控制建仓", "按四阶段启用基础仓位的 20%、30%、20%、30%。"],
  ["recovery", "复苏后加仓", "底部 3/3 后首次单日 ≥ 5/8，加 3 个百分点。"],
])
  add(id, name, summary, "signal", {}, "联合回测");
for (const [id, name, cond] of [
  ["value", "首页估值建仓", "BTC < 首页实现价格"],
  ["two", "底部两项建仓", "底部同日 ≥ 2/3"],
  ["three", "底部三项建仓", "底部同日 3/3"],
  ["confirm", "正式复苏加仓", "深熊或回调复苏确认"],
  ["both", "底部＋正式复苏", "底部 3/3 及其后正式复苏确认"],
]) {
  add(
    id,
    name,
    cond +
      (id === "both"
        ? "，各加 2.5 个百分点。"
        : id === "confirm"
          ? "，基础仓位加 2.5 个百分点。"
          : "，首次启用基础仓位。"),
    "signal",
    {},
    "新增实验",
  );
}
for (const [id, title, days] of variants) {
  add(
    id,
    id + " " + title,
    "按趋势使用 50% 或 80% 风险预算，底部增强 15%～50%。" +
      (days ? "复苏确认后增加 20% 预算，持续 " + days + " 天。" : ""),
    "signal",
    { g13: true, days },
    "历史验证中",
  );
}
for (const capped of [false, true]) {
  const id = capped ? "G15-G" : "G15-F";
  add(
    id,
    capped ? id + " 统一风险预算" : "WK·全周期动态配置策略",
    "80% 核心资金，20% 等待底部信号。高估后分档减仓，按估值和时间回补。" +
      (capped ? "合计目标仓位受风险预算限制。" : ""),
    "signal",
    { g13: true, g15: true, days: 90, capped },
    "历史验证中",
  );
}
for (const [id, title, modules, summary] of [
  ["F36", "稳健版", "", "70% 核心资金，30% 等待底部。按趋势使用 80% 或 40% 的风险预算。"],
  ["F36-C", "趋势增强版", "C", "根据 200 日均线方向和价格偏离程度调整趋势仓位。"],
  ["F36-ABC", "风险控制版", "ABC", "根据估值、底部信号和价格趋势调整目标波动率、预算上限及趋势仓位。"],
  ["F36-E", "自适应版", "ABCD", "在风险控制版基础上，根据估值和复苏信号调整核心资金与机会资金比例。"],
]) {
  add(id, "WK·全周期配置（" + title + "）", summary, "signal",
    { g13: true, g15: true, days: 90, modules }, "历史验证中");
}
for (const r of rules) {
  r.category =
    (r.kind === "signal" && r.id !== "fixed" && !r.g13) ||
    (r.kind === "wait" && r.depth >= 0.5)
      ? "极端市场周期"
      : r.g13 ||
          r.kind === "ladder" ||
          r.kind === "exit" ||
          (r.kind === "wait" && r.depth > 0)
        ? "市场机会增强"
        : "日常投资";
}
export function explain(r) {
  const { id, kind } = r,
    rows = [];
  const line = (when, action, repeat = "一次") =>
    rows.push([when, action, repeat]);
  if (kind === "wait")
    line(r.summary, "买入剩余现金 100%，目标 BTC 100% / 现金 0%");
  if (kind === "dca")
    line("起始月起每月 1 日", "买入初始现金 ÷ " + r.n, "最多 " + r.n + " 次");
  if (kind === "ladder") {
    if (r.initial) line("起始日", "买入初始现金 30%");
    if (id === "Mix") line("前 12 个月每月 1 日", "买入初始现金 2.5%", "12 次");
    r.sizes.forEach((n, i) =>
      line(
        (r.principal ? "前日本金亏损" : "前日市场回撤") +
          " ≥ " +
          (r.start + i * r.step) +
          "%",
        "买入初始现金 " + n + "%",
        "每档一次，同日累加",
      ),
    );
    if (id === "S12-M20")
      line(
        "第 13 个月起停止阶梯",
        "首次强制转为 BTC 20% / 现金 80%",
        "此后月调",
      );
  }
  if (kind === "exit") {
    line("起始日", "调至 BTC 50% / 现金 50%");
    line(
      "窗口内最高收盘 ≥ 起始价 × 1.5，前收盘 ≤ 该最高价 × 0.8",
      "卖出全部，转为现金",
    );
    if (id !== "Exit")
      line(
        id === "Dip"
          ? "退出后收盘 ≤ 卖价 × 0.8"
          : "退出后收盘从 ≤ MA50 转为 > MA50",
        "用上次净卖款全部买回",
      );
  }
  if (kind === "reb")
    line(
      r.summary,
      r.weight
        ? "BTC " +
            r.weight * 100 +
            "% / 现金 " +
            Math.round(100 - r.weight * 100) +
            "%"
        : id === "Vol"
          ? base
          : swing,
      id === "Q1-50" ? "季调" : "月调",
    );
  if (r.g15) g15Guide(r, line);
  else if (r.g13) g13Guide(r.days, line);
  else if (kind === "signal") {
    line("基础规则", swing, "月初或增量变化");
    line("执行条件", r.summary, r.plan > 1 ? "退出后可重启" : "每阶段一次");
    if (r.plan) {
      line(
        "底部页去重事件 → 后续首次单日达标",
        "依次增加 " + boosts.join("、") + " 个百分点",
      );
      if (r.plan > 1)
        line(
          "第二次增强之后，MVRV 过去 1461 日分位 ≥ 90%（不含当日，至少 365 个样本）",
          r.plan === 2
            ? "撤销两笔增量"
            : "预警，随后 BTC / MA200 从 ≥ 1 变为 < 1 时撤销两笔增量",
        );
    }
    if (["steps", "gate"].includes(id))
      stages.forEach((s, i) =>
        line(
          s,
          "累计释放" +
            (id === "gate" ? " B " : " 3 个百分点 ") +
            "的 " +
            [20, 30, 20, 30][i] +
            "%",
          "各一次，可同日",
        ),
      );
    line(
      "目标 BTC 仓位 W，现金 1 − W",
      ["two", "three", "value"].includes(id)
        ? "触发前为 0，之后为 B"
        : id === "gate"
          ? "B × 已释放比例"
          : "min(50%, B + 累计增量)",
      "每月及阶段调整",
    );
  }
  return rows;
}
// Order amounts are fractions of initial capital. State is private to one window.
export function decide(r, s, x, y, z, day, month, ms, prior, old, cash, v) {
  const { id, kind } = r;
  if (r.g15) return g15Order(r, s, x, y, day, ms, prior, old, cash, v);
  if (r.g13) return g13Order(r, s, x, y, day, ms, prior, old, cash, v);
  if (kind === "wait") return x.dd + 1e-12 >= r.depth ? cash : 0;
  if (kind === "dca") return ms && month < r.n ? s.initial / r.n : 0;
  const target = (w) => w * (cash + v) - v;
  if (kind === "exit") {
    if (!day) return target(0.5);
    s.high = Math.max(s.high, y.p);
    if (!s.sold && s.high >= s.open * 1.5 && y.p <= 0.8 * s.high) {
      s.sold = x.p;
      return -v;
    }
    if (
      s.sold &&
      !v &&
      ((id === "Dip" && y.p <= s.sold * 0.8) || (id === "Cross" && x.cross))
    )
      return Math.max(0, cash - s.reserve);
    return 0;
  }
  const switching = id === "S12-M20";
  if (kind === "ladder" && !(switching && month >= 12)) {
    let n = day ? 0 : r.initial;
    if (id === "Mix" && ms && month < 12) n += 2.5;
    const depth = r.principal ? 1 - prior : x.dd;
    while (
      s.level < r.sizes.length &&
      depth + 1e-12 >= (r.start + s.level * r.step) / 100
    )
      n += r.sizes[s.level++];
    return (s.initial * n) / 100;
  }
  if (!ms && kind !== "signal") return 0;
  if (id === "Q1-50" && day && Number(x.d.slice(5, 7)) % 3 !== 1) return 0;
  let w = switching
    ? 0.2
    : (r.weight ??
      Math.min(0.5, 0.2 / x.vol) * (id === "Vol" || x.trend ? 1 : 0.5));
  if (kind === "signal") {
    const before = s.extra;
    if (r.plan) {
      if (!s.stage && y.bot) s.stage = 1;
      else if (s.stage === 1 && y.count >= 5) s.stage = 2;
      else if (r.plan >= 2 && s.stage === 2 && y.rank >= defaults.pct)
        s.stage = r.plan === 2 ? 0 : 3;
      else if (s.stage === 3 && y.ratio > 0 && y.ratio < 1 && z?.ratio >= 1)
        s.stage = 0;
      s.extra = s.stage
        ? (boosts[0] + (s.stage >= 2 ? boosts[1] : 0)) / 100
        : 0;
    } else {
      if (s.bottom && y.state === true) s.rec = true;
      if (s.bottom && y.confirm) s.after = true;
      if (y.hits === 3) s.bottom = true;
      if (y.hits >= 2) s.two = true;
      if (y.m > 0 && y.m < 1) s.cheap = true;
      if (y.m > 0 && y.m < 0.7) s.deep = true;
      if (y.p < y.rp) s.value = true;
      if (y.confirm) s.confirm = true;
      const share =
        (2 * +s.cheap + 3 * +s.bottom + 2 * +s.deep + 3 * +s.rec) / 10;
      s.extra = {
        fixed: 0.03,
        steps: 0.03 * share,
        dual: 0.015 * (+s.bottom + +s.rec),
        gate: share,
        recovery: 0.03 * +s.rec,
        value: +s.value,
        two: +s.two,
        three: +s.bottom,
        confirm: 0.025 * +s.confirm,
        both: 0.025 * (+s.bottom + +s.after),
      }[id];
    }
    if (!ms && before === s.extra) return 0;
    w = ["value", "two", "three", "gate"].includes(id)
      ? w * s.extra
      : Math.min(0.5, w + s.extra);
  }
  return !day ||
    (switching && month === 12) ||
    Math.abs(old / prior - w) >= s.band
    ? target(w)
    : 0;
}
