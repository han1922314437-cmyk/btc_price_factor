import type { Point } from "../data";
export const dayMs = 86400000;
export const dateAt = (start: string, n: number) =>
  new Date(Date.parse(start) + n * dayMs).toISOString().slice(0, 10);
export const days = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / dayMs;
// Only the peak search intervals are fixed. Prices, troughs and recoveries come from daily closes.
export const periods = [
  ["本轮熊市（2025–2026）", "#F7931A", "2025-01-01", "2025-12-31"],
  ["2022 年熊市", "#3268DC", "2021-09-01", "2021-12-31"],
  ["2018 年熊市", "#008B82", "2017-10-01", "2017-12-31"],
  ["2015 年熊市", "#9257C7", "2013-10-01", "2014-01-31"],
  ["2011 年熊市", "#627185", "2011-01-01", "2011-08-31"],
  ["2013 年春季急跌", "#ce5474", "2013-03-01", "2013-04-30"],
  ["2020 年疫情冲击", "#b59b24", "2020-01-01", "2020-02-29"],
  ["2021 年中期调整", "#5099be", "2021-01-01", "2021-05-31"],
] as const;
export function path(points: Point[], start: string, end: string) {
  const closes = new Map(
    points.filter(([date, v]) => date >= start && Number.isFinite(v) && v > 0),
  );
  const dates = [...closes.keys()].sort();
  const candidates = dates.filter((d) => d <= end);
  if (!candidates.length) return null;
  const peak = candidates.reduce((a, b) =>
    closes.get(b)! > closes.get(a)! ? b : a,
  );
  const price = closes.get(peak)!;
  const recovery = dates.find((d) => d > peak && closes.get(d)! > price);
  const length = days(peak, recovery ?? dates.at(-1)!) + (recovery ? 0 : 1);
  const data = Array.from({ length }, (_, i) => {
    const date = dateAt(peak, i),
      close = closes.get(date);
    return close == null
      ? null
      : { date, close, i, pct: (close / price - 1) * 100 };
  });
  return {
    peak,
    price,
    recovery,
    data,
    gaps: data.includes(null) || candidates.length !== days(start, end) + 1,
  };
}
export type Cycle = NonNullable<ReturnType<typeof path>>;
export function trough(series: Cycle, limit: number) {
  return series.data
    .slice(0, limit + 1)
    .reduce((a, b) => (b && b.close < a.close ? b : a), series.data[0]!);
}
export function cycles(price: Point[], early: Point[]) {
  return periods.map(([, , start, end]) =>
    path(start < "2015-07-20" ? early : price, start, end),
  );
}
