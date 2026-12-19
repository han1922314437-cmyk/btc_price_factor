export function studyStats(rows, events, [short, long]) {
  const records = events.map((t, j) => {
    const price = rows[t][0],
      ret = (h) =>
        price > 0 && rows[t + h]?.[0] > 0 ? rows[t + h][0] / price - 1 : null;
    const prices = rows.slice(t, t + short + 1).map((r) => r[0]);
    const drop =
      prices.length === short + 1 && prices.every((p) => p > 0)
        ? Math.min(...prices) / price - 1
        : null;
    let length = 0,
      end = t;
    for (; end < rows.length && rows[end][13] !== false; end++)
      if (rows[end][13] === true) length++;
    return {
      j,
      t,
      price,
      length,
      ongoing: end === rows.length,
      drop,
      early: ret(short),
      late: ret(long),
      count: rows[t][12].filter(Boolean).length,
    };
  });
  const values = (k) => records.map((r) => r[k]).filter(Number.isFinite);
  const rate = (a) =>
    a.length ? a.filter((v) => v > 0).length / a.length : null;
  const drops = values("drop"),
    a = values("early"),
    b = values("late");
  return {
    records,
    early: rate(a),
    late: rate(b),
    avg: drops.length ? -drops.reduce((s, v) => s + v, 0) / drops.length : null,
    worst: drops.length ? -Math.min(...drops) : null,
    samples: [a.length, b.length, drops.length],
  };
}
