import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const include = vm.runInNewContext(readFileSync(new URL("../bitview-adapter.js", import.meta.url), "utf8")+"\nincludeBitview");
test("seller exhaustion fills gaps, retains original start, zero and primary revisions", async () => {
  const id = "seller_exhaustion";
  const raw = [["2024-01-02",0],["2024-01-03",null],["2024-01-04",.031]];
  const store = {
    loadLocalSeries: async k => k === id ? {points:raw} : null,
    loadBitview: async () => ({[id]: Object.fromEntries([1,2,3,4,5].map(i=>["2024-01-0"+i,.02]))}),
  };
  const latest = {factors:{[id]:{value:.031,observation_at:"2024-01-04",status:"local"}}};
  await include(store,latest);
  assert.deepEqual(Array.from((await store.loadLocalSeries(id)).points, p=>p[1]),[0,.02,.031,.02]);
  assert.equal(latest.factors[id].observation_at,"2024-01-05");
  assert.equal(raw[1][1],null);
});
test("150-day cohort readings stay separate from 155-day percentiles", async () => {
  const primary = {points:[["2026-12-23",12]]};
  const store = {
    loadLocalSeries: async id => id==="lth_supply" ? primary : null,
    loadBitview: async () => ({lth_supply:{"2026-12-23":10,"2026-12-24":11}}),
  };
  const latest={factors:{lth_supply:{value:12,status:"local"}}};
  await include(store,latest);
  assert.equal(latest.factors.lth_supply.bitview150.length,1);
  assert.equal(latest.factors.lth_supply.bitview150[0][1],11);
  assert.equal((await store.loadLocalSeries("lth_supply")).points.length,1);
});
