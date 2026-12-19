import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { format, points, status, direction, percentile } from "../app/data.ts";
test("原始读数与图表同日一致", () => {
  const read = (name) =>
    JSON.parse(readFileSync("../public/data/" + name + ".json"));
  const latest = read("latest");
  for (const [name, current] of [
    ["price", latest.btc_price],
    ["mayer_multiple", latest.factors.mayer_multiple],
  ]) {
    const raw = read("series/" + name);
    assert.deepEqual(points(raw), raw.points);
    assert.equal(
      new Map(raw.points).get(current.observation_at),
      current.value,
    );
  }
});
test("空值和日期延迟", () => {
  assert.deepEqual(
    points({
      points: [
        ["2026-12-01", null],
        ["2026-12-02", 0],
      ],
    }),
    [],
  );
  assert.match(status("2026-12-01", Date.parse("2026-12-04")), /3 天/);
});
test("均线分界和分位", () => {
  assert.equal(direction(1), "等于");
  assert.equal(direction(0.9), "低于");
  assert.equal(
    percentile(
      [
        ["a", 1],
        ["b", 2],
      ],
      1,
    ),
    "50.0%",
  );
});

test("悬停缺失价格时显示占位符，保留零值及美元格式", () => {
  for (const v of [undefined, null, NaN, Infinity]) {
    assert.equal(format(v, false), "—");
    assert.equal(format(v, true), "—");
  }
  assert.equal(format(0, false), "$0.00");
  assert.equal(format(12345.6, false), "$12,345.60");
});
