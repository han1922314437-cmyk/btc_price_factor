import { test } from "node:test";
import assert from "node:assert/strict";
import { ranks, observationDay } from "../app/ranks.ts";
test("分位按自然年截取，闰日、并列、零值、负值与未来数据", () => {
  const rows = [
    ["2023-02-28", -9],
    ["2023-03-01", -3],
    ["2024-02-27", 0],
    ["2024-02-28", 3],
    ["2024-02-29", 0],
    ["2024-03-01", 99],
  ];
  const [year, three, , all] = ranks("ath_drawdown", rows, "2024-02-29", 0);
  assert.equal(year.n, 4);
  assert.equal(year.pct, 75);
  assert.equal(year.median, 0);
  assert.equal(year.status, "有缺测");
  assert.equal(three.pct, null);
  assert.equal(all.max, 3);
});
test("重复日期去重，缺值不补齐，缺少当期不能排名", () => {
  const rows = [
    ["2025-01-01", 2],
    ["2025-01-01", 4],
    ["2025-01-02", NaN],
    ["2025-01-03", 1],
  ];
  assert.equal(ranks("sopr", rows, "2025-01-03", 1).at(-1).median, 2.5);
  assert.deepEqual(ranks("sopr", rows, "2025-01-02", 1), []);
});
test("周线用最新价格比率对照历史周日，不追加虚构周样本", () => {
  const r = ranks(
    "ma_200w",
    [
      ["2025-01-05", 1],
      ["2025-01-12", 2],
    ],
    "2025-01-14",
    1.5,
  ).at(-1);
  assert.equal(r.n, 2);
  assert.equal(r.pct, 50);
  assert.equal(r.status, "");
});
test("强平日线以 UTC 截止日前一天为统计日", () => {
  assert.equal(
    observationDay("long_liquidation_intensity", "2024-03-01T00:00:00Z"),
    "2024-02-29",
  );
});
