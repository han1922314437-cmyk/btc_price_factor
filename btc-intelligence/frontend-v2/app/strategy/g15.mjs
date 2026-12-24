import { g13Factor, g13Guide, g13SignalGuide } from "./g13.mjs";

export function f36Params(modules, y, recovering) {
  const low = y.rank != null && y.rank < 20;
  const high = y.rank >= 80;
  const p = { vol: 0.15, cap: 0.5, up: 0.8, down: 0.4, base: 0.7 };
  if (modules.includes("A")) p.vol += low ? 0.05 : high ? -0.05 : 0;
  if (modules.includes("B")) p.cap += low || y.hits >= 2 ? 0.1 : high ? -0.1 : 0;
  if (modules.includes("C") && y.slope != null) {
    const change = y.slope > 0 && y.p > 1.05 * y.ma ? 0.1
      : y.slope < 0 && y.p < 0.95 * y.ma ? -0.1 : 0;
    p.up += change;
    p.down += change;
  }
  if (modules.includes("D")) p.base += recovering || y.confirm ? 0.1 : low ? -0.1 : 0;
  return p;
}

export function g15Order(r, s, x, y, day, ms, prior, old, cash, v) {
  // The empty module string selects the fixed F36 baseline.
  if (r.modules != null && (!day || ms))
    s.params = f36Params(r.modules, y, !!day && day < s.until);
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
  const p = s.params;
  const core = (p?.base ?? 0.8) * factor * remaining;
  const extra = (!p || p.base === 0.8 ? 0.2 : 1 - p.base) * s.extra * remaining;
  if (!ms && s.core === core && s.opportunity === extra) return 0;
  s.core = core;
  s.opportunity = extra;
  const budget = Math.min(p?.cap ?? 0.5, (p?.vol ?? 0.2) / x.vol);
  const target = Math.min(r.capped ? budget : 1, core * budget + extra);
  return !day || Math.abs(old / prior - target) >= s.band
    ? target * (cash + v) - v
    : 0;
}

export function g15Guide(r, line) {
  if (r.modules != null) {
    const m = r.modules;
    line("资金分配", "默认核心 70%，机会 30%。参数按前日数据设定，月内保持。", "首日及每月 1 日");
    if (m.includes("D"))
      line("核心比例", "复苏确认或仍在 90 天增强期时为 80%，否则 MVRV 分位低于 20 时为 60%。其余资金留作机会仓。", "复苏优先");
    line("风险预算 B", "取预算上限与目标波动率 ÷ 前日 30 天年化波动率的较小值。默认上限 50%，目标 15%。", "调仓时");
    if (m.includes("A"))
      line("目标波动率", "MVRV 分位低于 20 时为 20%，达到 80 时为 10%。", "其余 15%");
    if (m.includes("B"))
      line("预算上限", "MVRV 分位低于 20 或底部至少两项达标时为 60%，否则分位达到 80 时为 40%。", "其余 50%");
    line("前日收盘高于 200 日均线用强势档，否则用弱势档", "默认强势档使用 B 的 80%，弱势档使用 40%。", "每日判断");
    if (m.includes("C"))
      line("强弱两档调整", "200 日均线高于 30 天前且币价高出均线超过 5% 时，两档改为 90% 和 50%。均线下降且币价低于均线超过 5% 时，改为 70% 和 30%。", "首日及每月 1 日");
    g13SignalGuide(r.days, line);
    line("核心仓", "核心比例 × B ×（趋势档位＋底部增强＋复苏增强），括号内最高 100%。", "调仓时");
    line("机会仓", "底部两项达标释放机会资金的一半，三项达标或已释放后复苏确认则全部释放。", "高估预警启动时清零后重新判断");
  } else {
    line("资金分配", "80% 按 G13-B 管理，20% 留给底部机会。以下风险预算和增强比例用于核心部分。", "每个窗口重新开始");
    g13Guide(r.days, line, true);
    line("底部至少 2 项达标", "先释放总资产的 10%。三项全达标，或已经释放后出现复苏确认，增至 20%。", "新一轮高估预警清零后重新判断");
  }
  line("MVRV 达到历史第 80 百分位", "启动预警。收盘依次低于 50、100、200 日均线时，每档扣减原合计目标的 25%。", "每天最多一档，同时最多三档。分位回到 50 或以下时结束预警");
  line("分档回补", "每档从减仓次日起，分位首次回到 50 或以下恢复一半，满 90 天恢复另一半。", "两项独立，每档单独计时");
  line("月初或配置比例变化", "两部分目标相加后按剩余比例调仓。" + (r.capped ? "合计目标不超过风险预算 B。" : "机会资金可使合计目标超过风险预算 B。"), "首次后偏差不足 1 个百分点跳过");
}
