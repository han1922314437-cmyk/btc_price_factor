import { rules, decide } from "./rules.mjs";
import { rank, summarize } from "./score.mjs";
export function replay(
  rows,
  r,
  a,
  b,
  capital,
  weight,
  multiplier = 1,
  band = 0.01,
) {
  if (!(
    capital > 0 &&
    Number.isFinite(capital) &&
    weight >= 0 &&
    weight <= 1 &&
    a > 0 &&
    b > a
  ))
    throw Error("资产或日期范围无效");
  let cash = 1 - weight,
    units = weight / rows[a].p,
    basis = weight;
  const s = {
    band,
    initial: cash,
    open: rows[a].p,
    high: 0,
    level: 0,
    stage: 0,
    extra: 0,
    sold: 0,
    reserve: 0,
    bottom: false,
    rec: false,
    cheap: false,
    deep: false,
    value: false,
    two: false,
    confirm: false,
    after: false,
  };
  let month = -1,
    peak = 1,
    dd = 0,
    loss = 0,
    run = 0,
    duration = 0,
    fees = 0,
    spent = 0,
    qty = 0,
    low = 0,
    unknown = 0,
    exposure = 0,
    first = -1,
    empty = 0,
    holding = null,
    left = 0,
    unbought = false;
  let profit = 0,
    wins = 0,
    losses = 0,
    negative = 0,
    last = 1,
    mean = 0,
    m2 = 0,
    down = 0,
    cycle = 0,
    closed = 0;
  const log = [],
    days = b - a,
    path =
      multiplier === 1 && band === 0.01 ? new Float64Array(days + 1) : null;
  for (let i = a; i <= b; i++) {
    const x = rows[i],
      y = rows[i - 1],
      ms = x.d.endsWith("-01");
    if (ms) month++;
    if(i>a && r.apr) cash *= (1+r.apr)**(1/365);
    const old = units * (i === a ? x.p : y.p),
      prior = old + cash,
      v = units * x.p;
    if (i === b) {
      holding = units ? basis / units : null;
      left = cash * capital;
      unbought = !!s.sold && !units;
    }
    const raw =
      i === b
        ? -v
        : (r.order || decide)(
            r,
            s,
            x,
            y,
            rows[i - 2],
            i - a,
            month,
            ms,
            prior,
            old,
            cash,
            v,
          );
    const q = Math.min(cash, Math.max(-v, raw));
    const fee =
      Math.abs(q) *
      (0.001 + x.impact * Math.sqrt(Math.abs(q) * capital)) *
      multiplier;
    if (!Number.isFinite(fee) || (q && fee >= Math.abs(q)))
      throw Error("成交冲击超出模型可用范围，请检查资产规模");
    fees += fee;
    if (q > 0) {
      if (first < 0) first = i - a;
      spent += q;
      basis += q;
      qty += (q - fee) / x.p;
      units += (q - fee) / x.p;
      cash -= q;
      if (!i || !y.rp) unknown += q;
      else if (y.p < y.rp) low += q;
      if (r.kind === "exit" && i === a) s.reserve = cash;
    } else if (q < 0) {
      const cost = basis * (-q / v);
      cycle += -q - fee - cost;
      cash += -q - fee;
      if (q === -v) {
        units = basis = 0;
        closed++;
        if (cycle > 0) {
          wins++;
          profit += cycle;
        }
        if (cycle < 0) {
          losses++;
          negative -= cycle;
        }
        cycle = 0;
      } else {
        units = (v + q) / x.p;
        basis -= cost;
      }
      if (r.kind === "exit" && i === a) s.reserve = cash;
    } else if (r.kind === "exit" && i === a) s.reserve = cash;
    const nav = cash + units * x.p;
    if (!(nav > 0 && cash >= 0 && units >= 0)) throw Error("账户结算异常");
    if (path) {
      path[i - a] = nav * capital;
      if (q)
        log.push({
          date: x.d,
          p: x.p,
          amount: q * capital,
          fee: fee * capital,
          units: units * capital,
          cash: cash * capital,
          nav: nav * capital,
          w: (units * x.p) / nav,
          reason:
            i === b
              ? "期末清仓"
              : i === a
                ? "起始配置"
                : q > 0
                  ? "买入"
                  : "卖出",
        });
    }
    if (i < b) {
      exposure += (units * x.p) / nav;
      if (!units) empty++;
    }
    peak = Math.max(peak, nav);
    dd = Math.max(dd, 1 - nav / peak);
    loss = Math.max(loss, 1 - nav);
    run = nav < peak ? run + 1 : 0;
    duration = Math.max(duration, run);
    const ret = nav / last - 1,
      delta = ret - mean;
    mean += delta / (i - a + 1);
    m2 += delta * (ret - mean);
    down += Math.min(0, ret) ** 2;
    last = nav;
  }
  const growth = last ** (365 / days) - 1;
  return {
    start: rows[a].d,
    finish: rows[b].d,
    a,
    b,
    path,
    log,
    dd,
    loss,
    duration,
    end: last,
    growth,
    sharpe: m2 > 0 ? mean * Math.sqrt((365 * days) / m2) : null,
    sortino: down > 0 ? mean * Math.sqrt((365 * (days + 1)) / down) : null,
    calmar: dd ? growth / dd : null,
    exposure: exposure / days,
    fees: fees * capital,
    spent: spent * capital,
    avg: qty ? spent / qty : null,
    holding,
    left,
    low: spent && !unknown ? low / spent : null,
    closed,
    win: closed ? wins / closed : null,
    pf: negative ? profit / negative : null,
    payoff: wins && losses ? profit / wins / (negative / losses) : null,
    expect: closed ? ((profit - negative) * capital) / closed : null,
    first,
    empty,
    unbought,
  };
}
export function evaluate(
  rows,
  capital,
  weight,
  years,
  progress = (_msg) => {},
) {
  const starts = rows.flatMap((x, i) => (i && x.d.endsWith("-01") ? [i] : []));
  const n = starts.length - years * 12;
  if (n <= 0) throw Error("没有完整的历史窗口");
  const all = rules.map((r, j) => {
    progress("正在回测投资策略 " + (j + 1) + " / " + rules.length);
    if (r.kind === "signal" && r.id !== "fixed" && !rows.some((x) => x.ready))
      return { ...r, windows: [] };
    const windows = [];
    for (let k = 0; k < n; k++) {
      const args = [
        rows,
        r,
        starts[k],
        starts[k + years * 12],
        capital,
        weight,
      ];
      const w = replay(...args),
        stress = replay(...args, 2);
      windows.push({
        ...w,
        stress: stress.growth,
        stressDD: stress.dd,
        mild: replay(...args, 1.5).growth,
      });
    }
    const summary = summarize(r, windows);
    const mid = windows[Math.floor(n / 2)];
    // One-at-a-time changes on the middle window. Never feed these into rank().
    const check = (band) =>
      replay(rows, r, mid.a, mid.b, capital, weight, 1, band).growth;
    return {
      ...summary,
      sensitivity:
        r.kind === "signal" || r.kind === "reb" || r.id === "S12-M20"
          ? [mid.start, check(0.005), mid.growth, check(0.02)]
          : null,
    };
  });
  progress("正在生成综合评分");
  rank(all);
  return all.sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity));
}
