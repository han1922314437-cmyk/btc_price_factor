export const dimensions = [
  ["风险调整后收益", 30, { sharpe: 1, sortino: 1, calmar: 1 }],
  ["绝对收益", 25, { growth: 1 }],
  ["极端风险控制", 20, { dd: -1, loss: -1 }],
  ["跨起点稳定性", 15, { positive: 1 }],
  ["资金恢复能力", 10, { duration: -1 }],
];
export function median(xs) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return v.length ? (v[v.length >> 1] + v[(v.length - 1) >> 1]) / 2 : null;
}
export function rank(all) {
  const eligible = all.filter((x) =>
    dimensions.every(([, , keys]) =>
      Object.keys(keys).every((k) => Number.isFinite(x[k])),
    ),
  );
  if (eligible.length < 2) {
    for (const x of eligible) {
      x.score = null;
      x.parts = [];
    }
    return [];
  }
  for (const x of eligible) {
    x.parts = dimensions.map(([, , keys]) => {
      const entries = Object.entries(keys);
      return (
        (entries.reduce(
          (sum, [k, dir]) =>
            sum +
            eligible.reduce(
              (s, y) =>
                s +
                (x === y
                  ? 0
                  : x[k] === y[k]
                    ? 0.5
                    : dir * (x[k] - y[k]) > 0
                      ? 1
                      : 0),
              0,
            ),
          0,
        ) *
          100) /
        (eligible.length - 1) /
        entries.length
      );
    });
    x.score = x.parts.reduce((s, v, i) => s + (v * dimensions[i][1]) / 100, 0);
  }
  eligible.sort(
    (a, b) => b.score - a.score || a.dd - b.dd || b.growth - a.growth,
  );
  eligible.forEach((x, i) => (x.place = i + 1));
  return eligible;
}
export function summarize(r, windows) {
  const med = (k) => median(windows.map((w) => w[k]));
  const valid = windows.filter(
    (w) => w.sharpe != null && w.sortino != null && w.calmar != null,
  );
  const out = {
    ...r,
    windows,
    valid: valid.length,
    dd: Math.max(...windows.map((w) => w.dd)),
    loss: Math.max(...windows.map((w) => w.loss)),
    positive: windows.filter((w) => w.end > 1).length / windows.length,
  };
  for (const k of [
    "growth",
    "sharpe",
    "sortino",
    "calmar",
    "duration",
    "stress",
    "stressDD",
    "mild",
    "exposure",
    "fees",
  ])
    out[k] = med(k);
  return out;
}
