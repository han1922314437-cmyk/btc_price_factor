// Amounts below are fractions of the shared risk budget, not account weights.
export const variants = [
  ["G13-A", "日常＋底部增强", 0],
  ["G13-B", "底部＋90 天复苏增强", 90],
  ["G13-C", "底部＋30 天复苏增强", 30],
];
export function g13Factor(r, s, y, day) {
  if (!day) {
    s.cycle = 0;
    s.until = 0;
    s.hot = false;
  }
  const up = y.ma > 0 && y.p > y.ma;
  if (y.rank >= 90) s.hot = true;
  if (s.hot && !up) {
    s.hot = false;
    s.cycle = 0;
    s.until = 0;
  }
  if (y.hits >= 2) s.cycle = Math.max(s.cycle, y.hits === 3 ? 0.3 : 0.15);
  if (y.pressure) s.cycle = 0.5;
  if (r.days && y.confirm) s.until = day + r.days;
  return Math.min(
    1,
    (up ? (s.params?.up ?? 0.8) : (s.params?.down ?? 0.5)) + s.cycle + (day < s.until ? 0.2 : 0),
  );
}

export function g13Order(r, s, x, y, day, ms, prior, old, cash, v) {
  const factor = g13Factor(r, s, y, day);
  const changed = s.factor !== factor;
  s.factor = factor;
  if (!ms && !changed) return 0;
  const target = Math.min(0.5, 0.2 / x.vol) * factor;
  return !day || Math.abs(old / prior - target) >= s.band
    ? target * (cash + v) - v
    : 0;
}
export function g13Guide(days, line, coreOnly = false) {
  g13BudgetGuide(line);
  g13SignalGuide(days, line, coreOnly);
}
function g13BudgetGuide(line) {
  line("风险预算 B", "取 50% 与 20% ÷ 前日 30 天年化波动率的较小值", "调仓时");
  line(
    "前日收盘高于 200 日均线",
    "使用 B 的 80%，其余情况使用 50%",
    "每日判断",
  );
}
export function g13SignalGuide(days, line, coreOnly = true) {
  line(
    "底部同日满足 2 项或 3 项",
    "额外使用 B 的 15% 或 30%，只保留较高档",
    "不叠加",
  );
  line(
    "收盘 ≤ 实现价格 × 63% 且 ≤ 200 周均线",
    "将底部增强提高至 B 的 50%",
    "不叠加",
  );
  if (days)
    line(
      "深熊或回调模型正式确认，独立于底部条件",
      "从执行日开始额外使用 B 的 20%，持续 " + days + " 个自然日",
      "再确认重新计时",
    );
  line(
    "MVRV 相对过去 1461 日分位 ≥ 90% 后，收盘 ≤ 200 日均线",
    "清除增强和预警，再处理当日新信号。分位不含当日，至少 365 个有效样本",
    "可重启",
  );
  if (coreOnly) return;
  line(
    "月初或合计使用比例变化",
    "BTC 目标 = B × 使用比例之和（最高 100%），其余为现金。例：B 为 40%，使用 80% 时目标为 32%",
    "首次后偏差不足 1 个百分点跳过",
  );
}
