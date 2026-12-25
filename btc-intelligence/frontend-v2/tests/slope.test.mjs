import test from "node:test";
import assert from "node:assert/strict";
import { freeze } from "../app/strategy/snapshot.mjs";

test("MA200 change uses the prior 30 calendar days even before the first trade", () => {
  const start = "2019-01-01";
  const dates = ["2020-01-31", "2020-02-01", "2020-02-02"];
  const data = Array.from({ length: 398 }, (_, i) => {
    const row = [100, 1, 1];
    row[11] = 100 + (i % 365);
    row[12] = Array(8).fill(false);
    row[13] = false;
    return row;
  });
  const input = {
    prices: dates.map(d => [d, 100, 0, 0, 0.3, true, false]),
    bottom_history: { start: dates[0], events: [], data: dates.map(() => [100, 40, 1, 1, 0]) },
    recovery: { start, data },
    home_realized_price: { points: dates.map(d => [d, 100]) },
  };
  const rows = freeze(input, "2020-02-03");
  assert.deepEqual(rows.map(r => r.d), dates);
  assert.deepEqual(rows.map(r => r.slope), [130/100-1, 131/101-1, 132/102-1]);
  data[365][11] = null;
  data[367][11] = 0;
  assert.deepEqual(freeze(input, "2020-02-03").map(r => r.slope), [null, 131/101-1, null]);
});
