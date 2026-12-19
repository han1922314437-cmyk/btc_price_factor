import type { Point } from "./data";

export const BTC = "#F7931A";
export const RP = "#8553CA";
export const DISCOUNT = "#F6ABAB";

type XY = number[];
type Sample = { btc: XY; rp: XY };

// The straight lines intersect in screen coordinates, not in dollar space on a log axis.
export function polygons(samples: (Sample | null)[]) {
  const result: XY[][] = [];
  let lower: XY[] = [], upper: XY[] = [];
  function finish() {
    if (lower.length > 1) result.push(lower.concat(upper.reverse()));
    lower = [];
    upper = [];
  }
  let prev: Sample | null = null;
  for (const point of samples) {
    if (!point) {
      finish();
      prev = null;
      continue;
    }
    const gap = point.btc[1] - point.rp[1];
    if (prev) {
      const before = prev.btc[1] - prev.rp[1];
      if ((before > 0) !== (gap > 0)) {
        const t = before / (before - gap);
        const cross = prev.btc.map((v, i) => v + t * (point.btc[i] - v));
        lower.push(cross);
        if (before > 0) finish();
      }
    }
    if (gap > 0) {
      lower.push(point.btc);
      upper.push(point.rp);
    }
    prev = point;
  }
  finish();
  return result;
}

export function discountSeries(rows: Point[], costs: number[], enabled: boolean) {
  return {
    id: "discount", type: "custom" as const, z: 3, silent: true, clip: true,
    tooltip: { show: false }, emphasis: { disabled: true },
    // One drawing per viewport. The two real price series own both axes.
    encode: { x: -1, y: -1 }, data: enabled ? [0] : [],
    renderItem: (_params: unknown, api: { coord: (v: number[]) => XY }) => {
      const samples: (Sample | null)[] = [];
      rows.forEach(([day, price], i) => {
        if (i && Date.parse(day) - Date.parse(rows[i - 1][0]) !== 86400000)
          samples.push(null);
        const cost = costs[i];
        samples.push(price > 0 && cost > 0 && Number.isFinite(price) && Number.isFinite(cost)
          ? { btc: api.coord([i, price]), rp: api.coord([i, cost]) } : null);
      });
      return {
        type: "group" as const,
        children: polygons(samples).map(points => ({
          type: "polygon" as const, shape: { points }, style: { fill: DISCOUNT, stroke: null },
        })),
      };
    },
  };
}


// Use the full daily series, including dates outside the visible zoom window.
export function discountPeriods(rows: Point[], costs: (number | null)[]) {
  const periods: (string | null)[] = Array(rows.length).fill(null);
  const valid = (i: number) => Number.isFinite(rows[i][1]) && rows[i][1] > 0 &&
    Number.isFinite(costs[i]) && costs[i] > 0;
  let latest = rows.length - 1;
  while (latest >= 0 && !valid(latest)) latest--;
  let first = -1;
  for (let i = 0; i <= latest; i++) {
    const below = valid(i) && rows[i][1] < costs[i];
    const gap = i > 0 && Date.parse(rows[i][0]) - Date.parse(rows[i-1][0]) !== 86400000;
    if (first >= 0 && (!below || gap)) {
      periods.fill(rows[first][0] + " 至 " + rows[i-1][0] + ` · 共 ${i - first} 天`, first, i);
      first = -1;
    }
    if (below && first < 0) first = i;
  }
  if (first >= 0) periods.fill(rows[first][0] + ` 至今 · 已持续 ${latest - first + 1} 天`, first, latest + 1);
  return periods;
}
