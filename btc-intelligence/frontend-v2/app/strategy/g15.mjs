import { g13Factor, g13Guide } from "./g13.mjs";

export function g15Order(r, s, x, y, day, ms, prior, old, cash, v) {
  const factor = g13Factor(r, s, y, day);
  if (!day) Object.assign(s, { cuts: [], armed: true, extra: 0 });
  s.cuts = s.cuts.filter(t => !t.recovered || day - t.day < 90);

  if (y.rank >= 80 && s.armed) {
    s.warning = true;
    s.armed = false;
    s.step = 0;
    s.extra = 0;
  }
  if (y.rank < 80 && !s.warning) s.armed = true;
  // Advance at most one moving-average threshold per observation.
  if (s.warning && y.p < [y.ma50, y.ma100, y.ma][s.step]) {
    if (s.cuts.length < 3) s.cuts.push({ day, recovered: false });
    if (++s.step === 3) s.warning = false;
  }
  if (y.rank != null && y.rank <= 50) {
    s.warning = false;
    s.armed = true;
  }
  if (y.hits >= 2) s.extra = Math.max(s.extra, y.hits === 3 ? 1 : 0.5);
  if (y.confirm && s.extra) s.extra = 1;

  let remaining = 1;
  for (const t of s.cuts) {
    if (day > t.day && y.rank != null && y.rank <= 50) t.recovered = true;
    if (!t.recovered) remaining -= 0.125;
    if (day - t.day < 90) remaining -= 0.125;
  }
  const core = 0.8 * factor * remaining;
  const extra = 0.2 * s.extra * remaining;
  if (!ms && s.core === core && s.opportunity === extra) return 0;
  s.core = core;
  s.opportunity = extra;
  const budget = Math.min(0.5, 0.2 / x.vol);
  const target = Math.min(r.capped ? budget : 1, core * budget + extra);
  return !day || Math.abs(old / prior - target) >= s.band
    ? target * (cash + v) - v
    : 0;
}

export function g15Guide(r, line) {
  line("资金分配", "80% 按 G13-B 管理，20% 留给底部机会。以下风险预算和增强比例用于核心部分。", "每个窗口重新开始");
  g13Guide(r.days, line, true);
  line("底部至少 2 项达标", "先释放总资产的 10%。三项全达标，或已经释放后出现复苏确认，增至 20%。", "新一轮高估预警清零后重新判断");
  line("MVRV 达到历史第 80 百分位", "启动预警。收盘依次低于 50、100、200 日均线时，每档扣减原合计目标的 25%。", "每天最多一档，同时最多三档。分位回到 50 或以下时结束预警");
  line("分档回补", "每档从减仓次日起，分位首次回到 50 或以下恢复一半，满 90 天恢复另一半。", "两项独立，每档单独计时");
  line("月初或配置比例变化", "两部分目标相加后按剩余比例调仓。" + (r.capped ? "合计目标不超过风险预算 B。" : "机会资金可使合计目标超过风险预算 B。"), "首次后偏差不足 1 个百分点跳过");
}
