import test from "node:test";
import assert from "node:assert/strict";
import { intervalRank } from "../app/strategy/intervalRank.mjs";
import { eligible } from "../app/strategy/selection.mjs";
const all = ["a", "b", "c", "d", "empty"].map((id, i) =>
  Object.freeze({ id, dd: 0.8, place: i + 1 }),
);
const daily = {
  a: {
    a: 2,
    b: 10,
    hit: false,
    end: 1.08,
    growth: 0.3,
    dd: 0.06,
    sharpe: null,
  },
  b: { a: 2, b: 9, hit: true, end: 1.2, growth: 0.8, dd: 0.4, sharpe: 1 },
  c: { a: 2, b: 7, hit: true, end: 1.12, growth: 0.9, dd: 0.3, sharpe: 2 },
  d: { a: 2, b: 7, hit: true, end: 1.11, growth: 0.85, dd: 0.1, sharpe: -1 },
};
const ids = (rows) => rows.map((r) => r.id).join("");
test("interval return, growth, drawdown and Sharpe do not mutate historical ranks", () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((sort) => ids(intervalRank(all, daily, 0, sort))),
    ["bcda", "cdba", "adcb", "cbda"],
  );
  assert.equal(all[0].dd, 0.8);
  assert.equal(all[0].place, 1);
});
test("goals prioritize hits then time and risk, misses compare returns", () => {
  assert.equal(ids(intervalRank(all, daily, 0.1)), "dcba");
  assert.equal(
    ids(intervalRank(all, { ...daily, b: { ...daily.b, hit: false } }, 0.3)),
    "dcba",
  );
});
test("filter interval drawdown without changing full board positions", () => {
  const rows = eligible(intervalRank(all, daily, 0), 0.3);
  assert.equal(ids(rows), "cda");
  assert.deepEqual(
    rows.map((x) => x.place),
    [2, 3, 4],
  );
});
