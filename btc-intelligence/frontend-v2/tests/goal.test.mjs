import test from "node:test";
import assert from "node:assert/strict";
import { replay, goalStats } from "../app/strategy/account.mjs";
import { rules } from "../app/strategy/rules.mjs";

const hold = rules.find((r) => r.id === "B1");
function run(prices, target, cost = 1) {
  const rows = [100, ...prices].map((p, i) => ({
    d: "2024-01-0" + (i + 1),
    p,
    impact: 0,
    dd: 0,
  }));
  return replay(rows, { ...hold, target }, 1, prices.length, 100000, 0, cost);
}

test("净盈利扣除双边成本，首次达标后停止", () => {
  const w = run([100, 130, 130.4, 80], 0.3);
  assert.equal(w.b, 3);
  assert.equal(w.log.at(-1).reason, "目标达成清仓");
  assert.equal(w.path.length, 3);
  assert.ok(Math.abs(w.end - 1.304 * 0.999 ** 2) < 1e-12);
  assert.equal(run([100, 130, 130.4, 80], 0.3, 2).hit, false);
});
test("期限模式不提前退出，到期当天也可以达标", () => {
  assert.equal(run([100, 140, 80], 0).b, 3);
  assert.equal(run([100, 90, 140], 0.3).hit, true);
});
test("未达标窗口纳入达成率和亏损统计，不计入达标时间", () => {
  const miss = run([100, 90, 80], 0.3);
  const s = goalStats([miss, run([100, 140, 80], 0.3)]);
  assert.equal(s.rate, 0.5);
  assert.equal(s.lossRate, 0.5);
  assert.equal(s.typical, 1);
  assert.equal(s.missReturn, miss.end - 1);
  assert.equal(goalStats([miss]).fastest, null);
});
