import test from "node:test";
import assert from "node:assert/strict";
import {
  path,
  trough,
  cycles,
  dateAt,
  days,
} from "../app/bear-cycles/cycles.ts";
import { readFileSync } from "node:fs";
test("以自然日对齐，保留反弹、空缺、前高相等日，突破日不画", () => {
  const start = "2024-02-28";
  const points = [10, 6, null, 9, 4, 10, 11].map((v, i) => [
    dateAt(start, i),
    v,
  ]);
  const s = path(points, start, start);
  assert.deepEqual(
    s.data.map((p) => p?.close),
    [10, 6, undefined, 9, 4, 10],
  );
  assert.equal(s.data[0].pct, 0);
  assert.equal(s.data[1].pct, -40);
  assert.equal(s.data[3].date, "2024-03-02");
  assert.equal(trough(s, 3).i, 1);
  assert.equal(trough(s, 4).i, 4);
  assert.equal(days(trough(s, 4).date, s.recovery), 2);
});
test("更新仅增加实际观测，最新低点和收复日期随新数据变化", () => {
  const rows = [
    ["2025-12-30", 8],
    ["2025-12-31", 10],
    ["2026-01-01", 7],
  ];
  const build = () => cycles(rows, [])[0];
  assert.equal(build().data.length, 2);
  assert.equal(build().recovery, undefined);
  rows.push(["2026-01-02", 5]);
  assert.equal(trough(build(), 500).pct, -50);
  rows.push(["2026-01-03", 11]);
  assert.equal(build().recovery, "2026-01-03");
  assert.equal(build().data.length, 3);
});
test("实际 Coinbase 日线按峰值和首次严格突破截取", () => {
  const rows = JSON.parse(
    readFileSync("../public/data/series/price.json"),
  ).points;
  const ss = cycles(rows, []);
  for (const i of [0, 1, 2, 6, 7]) {
    const s = ss[i];
    assert.equal(s.data[0].pct, 0);
    assert.ok(s.data.every((p) => !p || p.pct <= 0));
    assert.equal(
      s.recovery,
      rows.find(([d, v]) => d > s.peak && v > s.price)?.[0],
    );
  }
  assert.equal(ss[3], null);
});
