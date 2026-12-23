export const defaults = {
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
export function compare(data, c) {
  const rows = prepare(data, c);
  return {
    config: c,
    screen: screen(rows, c),
    missing: rows.filter((x) => x.missing).length,
    runs: labels.map((_, i) => simulate(rows, c, i)),
  };
}
export function screen(rows, c) {
  const months = rows.flatMap((x, i) => (i && x.d.endsWith("-01") ? [i] : []));
  const span = c.term * 12,
    n = months.length - span;
  if (n <= 0) return [];
  const result = labels.map((label, plan) => {
    const windows = [];
    for (let j = 0; j < n; j++) {
      const input = rows.slice(months[j] - 1, months[j + span] + 1);
      windows.push(simulate(input, c, plan, true));
    }
    const ends = windows.map((w) => w.total / c.capital).sort((a, b) => a - b);
    const annual =
      ((ends[(n - 1) >> 1] + ends[n >> 1]) / 2) ** (1 / c.term) - 1;
    const dd = Math.max(...windows.map((x) => x.dd)),
      loss = Math.max(...windows.map((x) => x.loss));
    const hits = windows.filter(
      (w) =>
        w.total / c.capital >= (1 + c.target / 100) ** c.term - 1e-10 &&
        w.dd <= c.limit / 100,
    ).length;
    return {
      label,
      plan,
      n,
      annual,
      dd,
      loss,
      hits,
      fit: dd <= c.limit / 100 && annual + 1e-10 >= c.target / 100,
    };
  });
  return result.sort(
    (a, b) =>
      Number(b.fit) - Number(a.fit) ||
      (c.preference === 1
        ? a.loss - b.loss
        : c.preference === 2
          ? b.annual - a.annual
          : b.hits - a.hits) ||
      a.dd - b.dd ||
      b.annual - a.annual,
  );
}
