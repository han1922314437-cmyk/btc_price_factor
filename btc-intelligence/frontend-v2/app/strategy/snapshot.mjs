import { prepare, defaults } from "./cash.mjs";
export function freeze(input, today, weekly = new Map()) {
  const {
    prices,
    bottom_history: b,
    recovery: r,
    home_realized_price: rp,
  } = input;
  const full = !!(b?.data?.length && r?.data?.length && rp?.points?.length);
  const costs = new Map(rp?.points || []);
  const offset = (d, s) => (Date.parse(d) - Date.parse(s)) / 86400000;
  const events = new Set(
    [...(r?.events || []), ...(r?.pullback?.events || [])].map((x) => x.t),
  );
  const source = prices.filter((x) => x[0] < today);
  const prepared = full ? prepare([source, b, r], defaults) : [];
  function average(j, days) {
    if (j < days - 1) return null;
    let sum = 0;
    for (let i = j - days + 1; i <= j; i++) {
      const close = r.data[i]?.[0];
      if (!(close > 0)) return null;
      sum += close;
    }
    return sum / days;
  }
  const rows = source.map(([d, p, impact, dd, vol, trend, cross], i) => {
    if (
      !(
        p > 0 &&
        Number.isFinite(impact) &&
        impact >= 0 &&
        vol > 0 &&
        Number.isFinite(dd) &&
        typeof trend === "boolean" &&
        typeof cross === "boolean"
      ) ||
      (i && offset(d, source[i - 1][0]) !== 1)
    )
      throw Error("日线或成本不完整 " + d);
    const j = full ? offset(d, r.start) : -1;
    const bottom = full ? b.data[offset(d, b.start)] : null,
      v = r?.data?.[j],
      mask = bottom?.[4];
    const hits =
      mask >= 0 ? [1, 2, 4].filter((bit) => mask & bit).length : null;
    return {
      ...prepared[i],
      d,
      p,
      impact,
      dd,
      vol,
      trend,
      cross,
      hits,
      m: bottom?.[3],
      state: v?.[13],
      confirm: events.has(j),
      rp: costs.get(d),
      ma: v?.[11],
      // The UTC recovery history starts before the tradable replay rows.
      slope: j >= 30 && v?.[11] > 0 && r.data[j - 30]?.[11] > 0
        ? v[11] / r.data[j - 30][11] - 1
        : null,
      ma50: v ? average(j, 50) : null,
      ma100: v ? average(j, 100) : null,
      weekly: weekly.get(d),
      ready: hits != null && v?.[13] != null && costs.get(d) > 0 && v?.[2] > 0,
    };
  });
  if (full) {
    const end = rows.findLastIndex((x) => x.ready);
    if (end < 0) throw Error("信号没有可用的共同日期");
    rows.length = end + 1;
  }
  return rows;
}
