import test from "node:test";
import assert from "node:assert/strict";
import { simulate, defaults } from "../app/strategy/cash.mjs";
function sample() {
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.UTC(2024, 1, 29 + i));
    return {
      d: d.toISOString().slice(0, 10),
      weekday: d.getUTCDay(),
      p: 100,
      vol: 1,
      trend: true,
      impact: 0,
      rank: i === 3 ? 90 : null,
      ratio: i === 5 ? 0.98 : 1.01,
      bot: i === 1 || i === 7,
      count: i === 2 ? 5 : 0,
    };
  });
}
test("warning waits for a subsequent downward cross then permits re-entry", () => {
  const rows = sample(),
    events = (n) =>
      simulate(rows, defaults, n)
        .logs.filter((x) => x.event)
        .map((x) => [x.i, x.event]);
  assert.deepEqual(events(3), [
    [1, "底部信号"],
    [2, "复苏信号"],
    [3, "高估预警"],
    [5, "趋势退出"],
    [7, "底部信号"],
  ]);
  assert.equal(events(2)[2][1], "高估退出");
  assert.equal(events(1).length, 2);
  rows[3].rank = null;
  assert.equal(events(3).length, 2);
});
test("cash compounds and Friday buy delayed one business day trades Monday", () => {
  const rows = sample();
  const z = simulate(rows, { ...defaults, lag: 1, apr: 0 }, 0);
  assert.equal(z.logs[0].date, "2024-03-04");
  assert.equal(z.interest, 0);
  assert.ok(simulate(rows, defaults, 0).interest > 0);
});
import { screen } from "../app/strategy/cash.mjs";
test("rolling goal uses complete windows and rejects unattainable returns", () => {
  const rows = Array.from({ length: 400 }, (_, i) => ({
    ...sample()[0],
    d: new Date(Date.UTC(2020, 0, 31 + i)).toISOString().slice(0, 10),
  }));
  const results = screen(rows, { ...defaults, term: 1, target: 100 });
  assert.equal(results[0].n, 2);
  assert.ok(results.every((x) => !x.fit && x.hits === 0));
  assert.deepEqual(screen(rows, defaults), []);
});
import { targets, splitPeriods, search } from "../app/strategy/cash.mjs";
test("absolute goals scale independently of percentage targets", () => {
  const c = {
    ...defaults,
    capital: 1000000,
    goalUSD: true,
    riskUSD: true,
    final: 2000000,
    budget: 100000,
  };
  assert.deepEqual(targets(c), { goal: 2, limit: 0.1 });
  assert.equal(targets({ ...c, capital: 500000 }).goal, 4);
  assert.equal(targets({ ...c, riskUSD: false }).limit, 0.3);
});
test("future price changes cannot alter search selection", async () => {
  const c = { ...defaults, term: 1 };
  const seed = sample()[0];
  const rows = Array.from({ length: 820 }, (_, i) => ({
    ...seed,
    d: new Date(Date.UTC(2020, 0, 31 + i)).toISOString().slice(0, 10),
    bot: i === 10,
    count: 6,
  }));
  const { train, test } = splitPeriods(rows, 1);
  assert.ok(train.at(-1).at(-1).d < test[0][0].d);
  const run = async () => (await search(rows, c)).picks.map((p) => p.config);
  const before = await run();
  rows.at(-30).p *= 3;
  assert.deepEqual(await run(), before);
});
