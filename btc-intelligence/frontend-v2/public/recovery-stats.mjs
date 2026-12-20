export function studyStats(rows, events, [short, long]) {
  const records = events.map(({ t, sign, partial }, j) => {
    const price = rows[t][0];
    const ret = (h) =>
      price > 0 && rows[t + h]?.[0] > 0 ? rows[t + h][0] / price - 1 : null;
    const prices = rows.slice(t, t + short + 1).map((r) => r[0]);
    const drop =
      prices.length === short + 1 && prices.every((p) => p > 0)
        ? Math.min(...prices) / price - 1
        : null;
    return {
      j,
      t,
      sign,
      partial,
      price,
      month: ret(30),
      early: ret(short),
      late: ret(long),
      drop,
    };
  });
  const complete = records.filter((r) => !r.partial);
  const values = (k) => complete.map((r) => r[k]).filter(Number.isFinite);
  const a = values("early"),
    drops = values("drop");
  return {
    records,
    complete: complete.length,
    early: a.length ? a.filter((v) => v > 0).length / a.length : null,
    avg: drops.length ? drops.reduce((s, v) => s + v, 0) / drops.length : null,
    worst: drops.length ? Math.min(...drops) : null,
    samples: [a.length, drops.length],
  };
}
