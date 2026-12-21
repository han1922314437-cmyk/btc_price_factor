import type { Point } from "./data";

// Each UTC Sunday close becomes available only on that date.
export function weeklyData(history: Point[], today: string) {
  const result = new Map<string, number>();
  const closes: number[] = [];
  let average: number | null = null;
  let sum = 0,
    lastSunday = 0;
  const week = 7 * 86400000;
  for (const [day, price] of history) {
    const time = Date.parse(day);
    if (new Date(time).getUTCDay() === 0) {
      if (time - lastSunday !== week) {
        closes.length = 0;
        sum = 0;
      }
      lastSunday = time;
      const cents = Math.round(price * 100);
      closes.push(cents);
      sum += cents;
      if (closes.length > 200) sum -= closes.shift()!;
      if (day < today) average = closes.length === 200 ? sum / 20000 : null;
    }
    if (closes.length === 200 && time - lastSunday < week)
      result.set(day, (Math.round(price * 100) * 200) / sum);
  }
  return { ratios: result, average };
}

export const PRESSURE_FACTOR = 0.63;
export const PRESSURE = "#DC5264";

export function pressureValue(
  costs: Point[],
  average: number | null,
  spot: number,
  today: string,
) {
  if (!(
    average > 0 &&
    Number.isFinite(average) &&
    spot > 0 &&
    Number.isFinite(spot)
  ))
    return null;
  const rp = latestRealizedPrice(costs, today);
  if (rp == null) return null;
  const price = Math.min(rp * PRESSURE_FACTOR, average);
  return { price, pct: (price / spot - 1) * 100 };
}

export function latestRealizedPrice(costs: Point[], today: string) {
  for (let i = costs.length - 1; i >= 0; i--) {
    const [day, rp] = costs[i];
    if (day <= today && Number.isFinite(rp) && rp > 0) return rp;
  }
  return null;
}

// Pixel geometry only: the reference must never contribute to the axis extent.
export function pressureSeries(
  rows: Point[],
  costs: (number | null)[],
  level: ReturnType<typeof pressureValue>,
  showCost = true,
) {
  return {
    id: "extreme_pressure",
    type: "custom" as const,
    z: 3.5,
    silent: true,
    clip: true,
    tooltip: { show: false },
    emphasis: { disabled: true },
    encode: { x: -1, y: -1 },
    data: level ? [0] : [],
    renderItem: ({ coordSys: box }, api) => {
      const y = api.coord([0, level.price])[1],
        right = box.x + box.width,
        bottom = box.y + box.height;
      if (!Number.isFinite(y) || y < box.y || y > bottom) return;
      const line = {
        type: "line",
        shape: { x1: box.x, y1: y, x2: right, y2: y },
        style: { stroke: PRESSURE, lineWidth: 1.5, lineDash: [6, 5] },
      };
      const price =
        "$" +
        level.price.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      const delta =
        (level.pct < 0 ? "−" : level.pct > 0 ? "+" : "") +
        Math.abs(level.pct).toFixed(2) +
        "%";
      const width = price.length * 8 + delta.length * 7 + 18;
      const segments: number[][] = [];
      for (const cost of showCost ? [false, true] : [false]) {
        let prev = null;
        for (let i = rows.length - 1; i >= 0; i--) {
          const v = cost ? costs[i] : rows[i][1];
          if (v == null) {
            prev = null;
            continue;
          }
          const [x, h] = api.coord([i, v]);
          if (prev)
            segments.push([
              x,
              prev[0],
              Math.min(h, prev[1]),
              Math.max(h, prev[1]),
            ]);
          if (x < box.x) break;
          prev = [x, h];
        }
      }
      // Prefer above/below the right end; move left along the line if a curve crosses.
      for (let end = right - 5; end - width >= box.x; end -= 12) {
        for (const offset of [-15, 15, -30, 30, 45, -45, 60, -60, 75, -75]) {
          const cy = y + offset;
          if (
            cy - 11 < box.y ||
            cy + 11 > bottom ||
            segments.some(
              ([a, b, c, d]) =>
                a <= end + 5 &&
                b >= end - width - 5 &&
                c <= cy + 14 &&
                d >= cy - 14,
            )
          )
            continue;
          return {
            type: "group",
            children: [
              line,
              {
                type: "text",
                style: {
                  x: end,
                  y: cy,
                  align: "right",
                  verticalAlign: "middle",
                  backgroundColor: "rgba(255,255,255,.96)",
                  padding: [3, 5],
                  borderRadius: 3,
                  text: "{p|" + price + "}  {d|" + delta + "}",
                  rich: {
                    p: { font: "bold 12px Arial", fill: PRESSURE },
                    d: { font: "11px Arial", fill: PRESSURE },
                  },
                },
              },
            ],
          };
        }
      }
      return line;
    },
  };
}
