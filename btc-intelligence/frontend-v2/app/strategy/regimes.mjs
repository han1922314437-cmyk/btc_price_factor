import { median } from "./score.mjs";

export const regimes = ["上涨", "上涨中回调", "转弱", "下跌", "反弹", "震荡"];

// freeze() guarantees continuous UTC days. Do not use the entry day's close.
export function regimeAt(rows, i) {
  const now = rows[i],
    prior = rows[i - 30];
  if (!(now?.p > 0 && now.ma > 0 && prior?.ma > 0)) return null;
  const rising = now.ma > prior.ma;
  if (
    Math.abs(now.ma - prior.ma) <= prior.ma * 0.02 &&
    Math.abs(now.p - now.ma) <= now.ma * 0.1
  )
    return "震荡";
  if (now.p < now.ma) return rising ? "转弱" : "下跌";
  if (!rising) return "反弹";
  const high = Math.max(...rows.slice(i - 29, i + 1).map((row) => row.p));
  return now.p <= high * 0.9 ? "上涨中回调" : "上涨";
}

export function byRegime(windows, phases) {
  return regimes.map((name) => {
    const list = windows.filter((w) => phases[w.a - 1] === name);
    const n = list.length;
    return {
      name,
      n,
      gain: median(list.map((w) => w.end - 1)),
      drawdown: n ? -Math.max(...list.map((w) => w.dd)) : null,
      positive: n ? list.filter((w) => w.end > 1).length / n : null,
      hitRate: n ? list.filter((w) => w.hit).length / n : null,
    };
  });
}
