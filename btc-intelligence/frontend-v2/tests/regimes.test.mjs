import test from "node:test";
import assert from "node:assert/strict";
import { regimeAt, byRegime } from "../app/strategy/regimes.mjs";

test("six regimes, flat boundaries and 30-day high", () => {
  const rows = Array.from({ length: 32 }, () => ({ p: 100, ma: 100 }));
  const classify = (ma, p) => {
    rows[30] = { ma, p };
    return regimeAt(rows, 30);
  };
  assert.equal(regimeAt(rows, 29), null);
  assert.equal(classify(102, 110), "震荡");
  assert.equal(classify(105, 105), "上涨");
  rows[1].p = 130;
  assert.equal(classify(105, 117), "上涨中回调");
  assert.equal(classify(105, 99), "转弱");
  assert.equal(classify(95, 92), "下跌");
  assert.equal(classify(95, 100), "反弹");
  assert.equal(classify(null, 100), null);
});
test("use only pre-entry classification and actual exit return", () => {
  const stats = byRegime(
    [
      { a: 1, end: 1.4, dd: 0.1, hit: true },
      { a: 3, end: 0.8, dd: 0.3 },
      { a: 4, end: 2, dd: 0 },
    ],
    ["下跌", "上涨", "下跌", null],
  );
  const x = stats.find((s) => s.name === "下跌");
  assert.equal(x.n, 2);
  assert.ok(Math.abs(x.gain - 0.1) < 1e-10);
  assert.equal(x.drawdown, -0.3);
  assert.equal(x.positive, 0.5);
  assert.equal(x.hitRate, 0.5);
  assert.equal(stats[0].gain, null);
  assert.equal(stats[0].drawdown, null);
});
