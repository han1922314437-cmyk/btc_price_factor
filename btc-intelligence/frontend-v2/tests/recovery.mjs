import { test } from "node:test";
import assert from "node:assert/strict";
import { studyStats } from "../public/recovery-stats.mjs";
test("缺项推算及未到期记录不参与统计", () => {
  const rows = Array.from({ length: 181 }, () => [100]);
  rows[5][0] = 150;
  rows[25][0] = 75;
  rows[90][0] = 110;
  rows[180][0] = 130;
  const s = studyStats(
    rows,
    [0, 60, 90, 150].map((t) => ({ t, partial: t === 90 })),
    [90, 180],
  );
  assert.deepEqual(s.samples, [2, 2]);
  assert.equal(s.worst, -0.25);
  assert.equal(s.avg, -0.125);
  assert.equal(s.early, 0.5);
  assert.equal(s.records[3].early, null);
  assert.equal(s.records[0].month, 0);
  assert.equal(s.records[0].late, 1.3 - 1);
});
test("窗口内缺价只排除跌幅", () => {
  const rows = Array.from({ length: 91 }, () => [100]);
  rows[1][0] = null;
  const s = studyStats(rows, [{ t: 0 }], [90, 180]);
  assert.deepEqual(s.samples, [1, 0]);
  assert.equal(s.avg, null);
});
