import test from "node:test";
import assert from "node:assert/strict";
import { bounds, endDate, dailyWindow } from "../app/strategy/dailyWindow.mjs";

test("calendar months preserve days and clamp to month end in UTC", () => {
  assert.equal(endDate("2021-11-10", 36), "2024-11-10");
  assert.equal(endDate("2023-08-31", 6), "2024-02-29");
  assert.equal(endDate("2024-02-29", 12), "2025-02-28");
});

test("custom range reserves prior close and complete maximum term", () => {
  const dates = Array.from({length: 60}, (_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10));
  assert.deepEqual(bounds(dates,1),{min:"2024-01-02",max:"2024-01-31"});
  const result = {dates,years:1/12};
  for(const date of ["2024-01-01","2024-02-01","2024-02-30"])
    assert.throws(()=>dailyWindow(result,date),/完整回测期限/);
});

test("legacy cache does not crash on 2022-12-23 (index 2489)", () => {
  const dates = Array.from({ length: 3000 }, (_, i) =>
    new Date(Date.UTC(2016, 1, 29 + i)).toISOString().slice(0, 10),
  );
  assert.equal(dates[2489], "2022-12-23");
  assert.throws(() => dailyWindow({ dates, years: 1 }, "2022-12-23"), /逐日数据未加载/);
});
