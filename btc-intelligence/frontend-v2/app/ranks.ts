import type { Point } from "./data";

// Only compare levels with meaningful historical ranks. Cumulative series need a separate transformation.
export const ranked = new Set([
  "mvrv",
  "sth_mvrv",
  "supply_in_loss",
  "seller_exhaustion",
  "sopr",
  "lth_supply",
  "puell",
  "long_liquidation_intensity",
  "oi_market_cap_ratio",
  "open_interest",
  "coinbase_premium",
  "exchange_netflow",
  "liquidations",
  "us_m2_yoy",
  "stablecoin_growth",
  "etf_flow_20d",
  "real_yield_10y",
  "usd_broad",
  "mayer_multiple",
  "ath_drawdown",
  "ma_200w",
  "rsi_14",
  "rv_30d",
]);
const dayMs = 86400000;
function valid(day: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().startsWith(day)
  );
}
export function observationDay(id: string, date: string) {
  const day = date.slice(0, 10);
  // The OKX daily total is timestamped at midnight immediately after the measured day.
  return id === "long_liquidation_intensity" && valid(day)
    ? new Date(Date.parse(day) - dayMs).toISOString().slice(0, 10)
    : day;
}
function cutoff(day: string, years: number) {
  const [y, m, d] = day.split("-").map(Number);
  const endOfMonth = new Date(Date.UTC(y - years, m, 0)).getUTCDate();
  return new Date(Date.UTC(y - years, m - 1, Math.min(d, endOfMonth)))
    .toISOString()
    .slice(0, 10);
}
export function ranks(id: string, rows: Point[], date: string, value: number) {
  const day = observationDay(id, date);
  if (!valid(day) || !Number.isFinite(value)) return [];
  const weekly = id === "ma_200w",
    monthly = id === "us_m2_yoy",
    trading = ["etf_flow_20d", "usd_broad", "real_yield_10y"].includes(id);
  const series = new Map<string, number>();
  for (const [stamp, x] of rows) {
    const d = observationDay(id, stamp);
    if (valid(d) && d <= day && Number.isFinite(x)) series.set(d, x);
  }
  // Preserve the latest reading's precision when exports round the same observation.
  if (series.has(day)) series.set(day, value);
  const dates = [...series.keys()].sort();
  if (!dates.length || (!weekly && !series.has(day))) return [];
  return [1, 3, 4, 0].map((years) => {
    const start = years ? cutoff(day, years) : "";
    const days = dates.filter((d) => d > start);
    const xs = days.map((d) => series.get(d)!).sort((a, b) => a - b);
    const n = xs.length,
      mid = Math.floor(n / 2);
    const span =
      (Date.parse(day) - Date.parse(start || dates[0])) / dayMs +
      (years ? 0 : 1);
    const tolerance = monthly ? 31 : weekly || trading ? 7 : 1;
    const short =
      years > 0 && Date.parse(dates[0]) > Date.parse(start) + tolerance * dayMs;
    const expected = weekly
      ? Math.floor((span + 6 - new Date(day).getUTCDay()) / 7)
      : monthly
        ? years * 12
        : span;
    const missing = !trading && !short && n < expected;
    return {
      years,
      first: days[0],
      last: days.at(-1),
      n,
      min: xs[0],
      max: xs.at(-1),
      median: n ? (xs[mid] + xs[Math.floor((n - 1) / 2)]) / 2 : undefined,
      status: short ? "历史不足" : n < 2 ? "样本不足" : missing ? "有缺测" : "",
      pct:
        short || n < 2 ? null : (100 * xs.filter((x) => x <= value).length) / n,
    };
  });
}
