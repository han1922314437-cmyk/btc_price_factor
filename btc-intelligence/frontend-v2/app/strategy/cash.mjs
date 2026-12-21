export const defaults = {
  goalUSD: false,
  riskUSD: false,
  final: 200000,
  budget: 10000,
  term: 5,
  target: 20,
  limit: 30,
  preference: 0,
  capital: 100000,
  apr: 3,
  bottom: 2.5,
  recovery: 2.5,
  cap: 50,
  pct: 90,
  years: 4,
  ma: 200,
  lag: 0,
};
export const labels = [
  "底仓＋趋势仓",
  "底部＋复苏加仓",
  "高估后立即退出",
  "高估后趋势退出 · D",
];
const day = 86400000;
export function prepare([prices, b, r], config) {
  const offset = (d, start) => (Date.parse(d) - Date.parse(start)) / day;
  const events = new Set(b.events);
  const len = Math.round(config.years * 365.25);
  const history = r.data.map((x) => x[1]);
  const rows = prices.map(([d, p, impact, , vol, trend], i) => {
    if (
      !(p > 0 && vol > 0 && impact >= 0) ||
      (i && offset(d, prices[i - 1][0]) !== 1)
    )
      throw Error("价格或风险数据不连续");
    const j = offset(d, r.start),
      k = offset(d, b.start),
      v = r.data[j];
    const m = history[j];
    let n = 0,
      below = 0;
    if (m > 0)
      for (let a = Math.max(0, j - len); a < j; a++)
        if (history[a] > 0) {
          n++;
          if (history[a] <= m) below++;
        }
    const rank = n >= 365 ? (100 * below) / n : null;
    // MA200 uses the dashboard price ratio. Other lengths use the same price series.
    let ratio = v?.[2] ?? null;
    if (config.ma !== 200) {
      const w = r.data.slice(Math.max(0, j - config.ma + 1), j + 1);
      ratio =
        w.length === config.ma && w.every((x) => x[0] > 0)
          ? (v[0] * w.length) / w.reduce((s, x) => s + x[0], 0)
          : null;
    }
    return {
      d,
      p,
      impact,
      vol,
      trend,
      rank,
      ratio,
      bot: events.has(k),
      count: v?.[12]?.filter(Boolean).length ?? 0,
      weekday: new Date(d).getUTCDay(),
      missing:
        !v ||
        !b.data[k] ||
        v[12].includes(null) ||
        rank === null ||
        ratio === null,
    };
  });
  if (rows.length < 3 || !rows.some((x) => x.rank !== null))
    throw Error("可用历史不足");
  return rows;
}
export function simulate(rows, c, plan, summary = false) {
  const a = rows.findIndex((x, i) => i > 0 && x.d.endsWith("-01")),
    end = rows.length - 1;
  if (a < 1 || end <= a) throw Error("缺少完整的起始月");
  const rate = Math.expm1(Math.log1p(c.apr / 100) / 365);
  let cash = 1,
    units = 0,
    peak = 1,
    loss = 0,
    dd = 0,
    interest = 0,
    fees = 0,
    stage = 0,
    pending = null;
  const points = [],
    logs = [];
  for (let i = a; i <= end; i++) {
    const x = rows[i],
      sig = rows[i - 1],
      prev = units * sig.p,
      prior = cash + prev,
      value = units * x.p;
    if (i > a) {
      const pay = Math.max(0, cash) * rate;
      cash += pay;
      interest += pay;
    }
    const before = value / (value + cash);
    const extra = () =>
      stage === 0 ? 0 : stage === 1 ? c.bottom : c.bottom + c.recovery;
    const last = extra();
    let event = "",
      reason = "",
      q = 0,
      order = null;
    if (i === end) {
      q = -value;
      reason = "回测结束";
    } else {
      if (plan && stage === 0 && sig.bot) {
        stage = 1;
        event = "底部信号";
        reason = "底部三项同时达标";
      } else if (stage === 1 && sig.count >= 5) {
        stage = 2;
        event = "复苏信号";
        reason = "复苏指标达标 " + sig.count + "/8";
      } else if (
        plan >= 2 &&
        stage === 2 &&
        sig.rank !== null &&
        sig.rank >= c.pct
      ) {
        stage = plan === 2 ? 0 : 3;
        event = stage ? "高估预警" : "高估退出";
        reason = "MVRV 分位 " + sig.rank.toFixed(2) + "%";
      } else if (
        stage === 3 &&
        sig.ratio > 0 &&
        sig.ratio < 1 &&
        rows[i - 2].ratio >= 1
      ) {
        stage = 0;
        event = "趋势退出";
        reason = "高估后跌破 MA" + c.ma;
      }
      if (x.d.endsWith("-01") || last !== extra()) {
        const target = Math.min(
          c.cap / 100,
          Math.min(0.5, 0.2 / x.vol) * (x.trend ? 1 : 0.5) + extra() / 100,
        );
        pending = null;
        if (i === a || Math.abs(prev / prior - target) >= 0.01) {
          let due = i,
            left = target > prev / prior ? c.lag : 0;
          while (left && due < end) {
            const w = rows[++due].weekday;
            if (w !== 6 && w !== 0) left--;
          }
          pending = {
            due,
            target,
            why: last !== extra() ? event : i === a ? "首次建仓" : "月度调仓",
            d: x.d,
          };
        }
      }
      if (pending?.due === i) {
        order = pending;
        q = (cash + value) * order.target - value;
        pending = null;
      }
    }
    const fee =
      Math.abs(q) * (0.001 + x.impact * Math.sqrt(Math.abs(q) * c.capital));
    fees += fee;
    units = q === -value ? 0 : units + (q - (q > 0 ? fee : 0)) / x.p;
    cash -= q + (q < 0 ? fee : 0);
    const nav = cash + units * x.p;
    peak = Math.max(nav, peak);
    dd = Math.max(dd, 1 - nav / peak);
    loss = Math.max(loss, 1 - nav);
    if (summary) continue;
    const point = {
      date: x.d,
      nav: nav * c.capital,
      weight: (units * x.p) / nav,
    };
    points.push(point);
    if (event || q) {
      const entry = {
        ...point,
        i: i - a,
        event,
        reason,
        signal: event ? sig.d : "",
        before,
        trade: q * c.capital,
        fee: fee * c.capital,
        action:
          i === end
            ? "期末清仓"
            : order
              ? (order.d === x.d ? "" : order.d + " 指令 · ") +
                "目标 " +
                (order.target * 100).toFixed(2) +
                "%"
              : pending
                ? "等待到账"
                : "未交易",
      };
      logs.push(entry);
    }
  }
  return {
    points,
    logs,
    loss,
    annual: cash ** (365 / (end - a)) - 1,
    dd,
    interest: interest * c.capital,
    fees: fees * c.capital,
    total: cash * c.capital,
  };
}
export function periods(rows, term) {
  const months = rows.flatMap((x, i) => (i && x.d.endsWith("-01") ? [i] : []));
  const span = term * 12;
  return months.slice(span).map((end, i) => rows.slice(months[i] - 1, end + 1));
}
export function splitPeriods(rows, term) {
  const all = periods(rows, term);
  const count = all.length - term * 12;
  if (count < 2) return null;
  const n = Math.ceil(count / 2);
  return { train: all.slice(0, n), test: all.slice(n + term * 12) };
}
export function targets(c) {
  return {
    goal: c.goalUSD ? c.final / c.capital : (1 + c.target / 100) ** c.term,
    limit: c.riskUSD ? c.budget / c.capital : c.limit / 100,
  };
}
function measure(windows, c, plan) {
  const { goal, limit } = targets(c);
  const risk = c.riskUSD ? "loss" : "dd";
  const results = windows.map((w) => simulate(w, c, plan, true));
  const ends = results.map((w) => w.total / c.capital).sort((a, b) => a - b);
  const n = ends.length,
    median = (ends[(n - 1) >> 1] + ends[n >> 1]) / 2;
  const worst = (k) => Math.max(...results.map((x) => x[k]));
  const hits = results.filter(
    (w) => w.total / c.capital >= goal - 1e-10 && w[risk] <= limit + 1e-10,
  ).length;
  return {
    label: labels[plan],
    plan,
    n,
    median,
    annual: median ** (1 / c.term) - 1,
    dd: worst("dd"),
    loss: worst("loss"),
    hits,
    fit: worst(risk) <= limit + 1e-10 && median >= goal - 1e-10,
  };
}
function rank(c) {
  return (a, b) =>
    Number(b.fit) - Number(a.fit) ||
    (c.preference === 1
      ? a.loss - b.loss
      : c.preference === 2
        ? b.annual - a.annual
        : b.hits - a.hits) ||
    a.dd - b.dd ||
    b.annual - a.annual;
}
export function screen(rows, c) {
  const w = periods(rows, c.term);
  return w.length ? labels.map((_, i) => measure(w, c, i)).sort(rank(c)) : [];
}
function* grid(c, plan) {
  for (const cap of [10, 20, 30, 40, 50, 60, 70, 80]) {
    const boosts = plan ? [0, 2.5, 5, 7.5, 10] : [0];
    for (const bottom of boosts)
      for (const recovery of boosts) {
        if (plan && !bottom && !recovery) continue;
        for (const pct of plan >= 2 ? [80, 85, 90, 95] : [c.pct])
          yield { ...c, cap, bottom, recovery, pct };
      }
  }
}
// Validation data never enters ranking. Purge all windows straddling the split.
export async function search(rows, c, pause = async () => {}) {
  const split = splitPeriods(rows, c.term);
  if (!split) return null;
  const { train, test } = split;
  const picks = [];
  let count = 0,
    matched = 0;
  for (let plan = 0; plan < labels.length; plan++) {
    let best;
    for (const config of grid(c, plan)) {
      const stats = measure(train, config, plan);
      if (stats.fit) matched++;
      if (!best || rank(c)(stats, best) < 0) best = { ...stats, config };
      if (++count % 32 === 0) await pause(count);
    }
    picks.push(best);
  }
  picks.sort(rank(c));
  const range = (w) => w[0][1].d + " 至 " + w.at(-1).at(-1).d;
  return {
    count,
    matched,
    early: range(train),
    late: range(test),
    picks: picks.map((p) => ({
      ...p,
      validation: measure(test, p.config, p.plan),
    })),
  };
}
export async function compare(data, c, auto = true, pause = async () => {}) {
  const rows = prepare(data, c);
  const study = auto ? await search(rows, c, pause) : null;
  const configs = labels.map(
    (_, i) => study?.picks.find((p) => p.plan === i).config ?? c,
  );
  return {
    config: c,
    configs,
    auto,
    study,
    screen: auto ? [] : screen(rows, c),
    missing: rows.filter((x) => x.missing).length,
    runs: configs.map((cfg, i) => simulate(rows, cfg, i)),
  };
}
