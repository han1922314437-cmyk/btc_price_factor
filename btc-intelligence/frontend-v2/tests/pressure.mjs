import { test } from "node:test";
import assert from "node:assert/strict";
import { weeklyData, pressureValue, pressureSeries } from "../app/pressure.ts";
import * as ec from "echarts";

test("仅计最近200个已完成的连续UTC周日", () => {
  const series = Array.from({ length: 202 }, (_, i) => [
    new Date(Date.UTC(2020, 0, 5 + i * 7)).toISOString().slice(0, 10),
    i + 1,
  ]);
  const today = series.at(-1)[0];
  assert.equal(weeklyData(series, today).average, 101.5);
  assert.equal(weeklyData(series.slice(3), today).average, null);
  assert.equal(
    weeklyData(
      series.filter((_, i) => i !== 90),
      today,
    ).average,
    null,
  );
});
test("取最新有效实现价的63%与周均线较低值，缺失不画，跌破后为正", () => {
  const costs = [
    ["2025-01-01", 100],
    ["2025-01-02", NaN],
    ["2025-01-03", 500],
  ];
  const read = (avg, price) => pressureValue(costs, avg, price, "2025-01-02");
  assert.equal(read(80, 100).price, 63);
  assert.equal(read(50, 25).pct, 100);
  assert.equal(read(50, 100).pct, -50);
  assert.equal(read(null, 100), null);
  assert.equal(pressureValue([], 50, 100, "2025-01-02"), null);
});
for (const type of ["value", "log"])
  test(type + " 压力线跟随缩放与报价更新且不扩展坐标轴", () => {
    const c = ec.init(null, null, {
      renderer: "svg",
      ssr: true,
      width: 720,
      height: 360,
    });
    const rows = Array.from({ length: 25 }, (_, i) => [String(i), 10 + i]);
    const layer = (v) => pressureSeries(rows, [], v);
    try {
      c.setOption({
        animation: false,
        xAxis: { type: "category", data: rows.map((r) => r[0]) },
        yAxis: { type, scale: true },
        dataZoom: [{ type: "inside" }],
        series: [
          { type: "line", data: rows.map((r) => r[1]) },
          layer({ price: 20, pct: -25 }),
        ],
      });
      assert.match(c.renderToSVGString(), /25.00%/);
      c.dispatchAction({ type: "dataZoom", start: 20, end: 85 });
      c.setOption({ series: [layer({ price: 20, pct: 12 })] });
      assert.equal(c.getOption().dataZoom[0].start, 20);
      assert.match(c.renderToSVGString(), /12.00%/);
      c.setOption({ series: [layer({ price: 999999, pct: 90 })] });
      assert.doesNotMatch(c.renderToSVGString(), /90.00%/);
      c.setOption({ series: [layer(null)] });
      assert.doesNotMatch(c.renderToSVGString(), /DC5264/i);
    } finally {
      c.dispose();
    }
  });
