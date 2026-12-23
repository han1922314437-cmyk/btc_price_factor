import test from "node:test";
import assert from "node:assert/strict";
import { selectWindow } from "../app/strategy/windows.mjs";
const w = (a, growth, dd = 0, days = 365, hit = false) => ({
  a,
  b: a + days,
  start: String(a),
  growth,
  end: 1 + (growth ?? 0),
  hit,
  dd,
});
const modes = ["typical", "latest", "best", "worst", "drawdown", "custom"];
const picks = (list, goal = false) =>
  modes.map((mode) => selectWindow(list, goal, mode, "1"));
test("even median and repeated values use latest start regardless of order", () => {
  assert.deepEqual(
    picks([w(3, 0.1), w(1, 0.2), w(2, 0.2), w(4, 0.1)]),
    [3, 3, 2, 3, 3, 1],
  );
});
test("cash is valid, missing rates excluded, incomplete intervals ignored", () => {
  assert.deepEqual(
    picks([w(1, 0), w(2, NaN), w(3, null), w(4, 0.5, 0, 0)]),
    [0, 0, 0, 0, 0, 0],
  );
  assert.equal(selectWindow([], false, "typical"), -1);
});
test("goals use only hits for timing and include failures for risk", () => {
  assert.deepEqual(
    picks(
      [
        w(1, -0.2, 0.6),
        w(2, 0.2, 0.1, 40, true),
        w(3, 0.2, 0.2, 7, true),
        w(4, -0.1, 0.2),
        w(5, 0.2, 0, 20, true),
      ],
      true,
    ),
    [4, 4, 2, 0, 0, 0],
  );
});
test("all hit uses slowest exit, timing ties use newest start", () => {
  assert.deepEqual(
    picks(
      [
        w(1, 0.2, 0.2, 20, true),
        w(3, 0.2, 0.2, 20, true),
        w(2, 0.2, 0.1, 3, true),
      ],
      true,
    ),
    [1, 1, 2, 1, 1, 0],
  );
});
test("no hits use terminal returns even when annualized figures differ", () => {
  const list = [w(1, -0.1), w(2, 0.05), w(3, -0.3)];
  list[0].growth = 5;
  assert.deepEqual(picks(list, true), [0, 2, 1, 2, 2, 0]);
});
test("one window and manual selection by start", () => {
  for (const goal of [true, false])
    assert.deepEqual(picks([w(1, 0)], goal), [0, 0, 0, 0, 0, 0]);
  assert.equal(selectWindow([w(2, 0.1), w(1, 0.3)], false, "custom", "1"), 1);
});
