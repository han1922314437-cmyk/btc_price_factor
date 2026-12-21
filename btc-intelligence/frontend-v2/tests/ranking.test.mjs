import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import legacy from "../../public/js/replay.js";
import { freeze } from "../app/strategy/snapshot.mjs";
import { rules, explain } from "../app/strategy/rules.mjs";
import { replay, evaluate } from "../app/strategy/account.mjs";
import { rank } from "../app/strategy/score.mjs";
import { simulate, defaults } from "../app/strategy/cash.mjs";
const read = (f) => JSON.parse(fs.readFileSync("../public/" + f + ".json"));
const prices = read("research/replay");
const data = { prices };
for (const key of ["bottom_history", "recovery", "home_realized_price"]) {
  if (fs.existsSync("../public/data/local/series/" + key + ".json"))
    data[key] = read("data/local/series/" + key);
}
const rows = freeze(data, "9999-01-01");
const eq = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " != " + b);
const by = (id) => rules.find((x) => x.id === id);
test("legacy 37 rules, every complete 3y window", () => {
  const codes = rules.filter((x) => x.source === "资产配置").map((x) => x.id);
  assert.equal(codes.length, 37);
  const old = legacy(prices, 100000, 3, 2, codes);
  for (const x of old) {
    const a = rows.findIndex((row) => row.d === x.case),
      b = rows.findIndex(
        (row) => row.d === +x.case.slice(0, 4) + 3 + x.case.slice(4),
      );
    if (b < 0) continue;
    const w = replay(rows, by(x.rule), a, b, 100000, 0);
    eq(w.end, x.end);
    eq(w.fees, x.fees);
    eq(w.dd, x.mdd);
  }
});
test("cash, holdings and mixed, five terms, repeatability", () => {
  assert.equal(new Set(rules.map((x) => x.id)).size, 50);
  for (const r of rules) assert.ok(explain(r).length);
  for (const [years, weight] of [
    [1, 0],
    [2, 0.4],
    [3, 1],
    [5, 0.25],
    [8, 0],
  ]) {
    const all = evaluate(rows, 100000, weight, years);
    for (const r of all) {
      for (const w of r.windows) {
        assert.ok(w.path.every((x) => x > 0));
        assert.ok(w.log.every((t) => t.cash >= 0 && t.units >= 0));
      }
      if (r.windows.length) {
        const w = r.windows[0];
        assert.deepEqual(w, replayWithStress(r, w, weight));
      }
    }
  }
});
function replayWithStress(r, w, weight) {
  const args = [rows, r, w.a, w.b, 100000, weight];
  const test = replay(...args),
    stress = replay(...args, 2);
  return {
    ...test,
    stress: stress.growth,
    stressDD: stress.dd,
    mild: replay(...args, 1.5).growth,
  };
}
test("independent daily settlement and orders", () => {
  for (const id of ["B1", "W30", "Swing", "D12"]) {
    let cash = 100000,
      btc = 0,
      fees = 0;
    const w = replay(rows, by(id), 1, 1097, 100000, 0);
    for (let i = 1; i <= 1097; i++) {
      const [day, p, impact, dd, vol, trend] = prices[i];
      let q = 0;
      const prev = btc * prices[i - 1][1],
        t = Math.min(0.5, 0.2 / vol) * (trend ? 1 : 0.5);
      if (i === 1097) q = -btc * p;
      else if (id === "B1" || (id === "W30" && dd >= 0.3)) q = cash;
      else if (day.endsWith("-01")) {
        if (id === "D12" && day < "2017-03-01") q = Math.min(cash, 100000 / 12);
        if (
          id === "Swing" &&
          (i === 1 || Math.abs(prev / (prev + cash) - t) >= 0.01)
        )
          q = (cash + btc * p) * t - btc * p;
      }
      const f = Math.abs(q) * (0.001 + impact * Math.sqrt(Math.abs(q)));
      btc += (q - (q > 0 ? f : 0)) / p;
      cash -= q + (q < 0 ? f : 0);
      fees += f;
      if (q) {
        const t = w.log.find((t) => t.date === day);
        eq(t.fee, f);
        eq(t.units, btc);
        eq(t.cash, cash);
      }
      eq(w.path[i - 1], cash + btc * p);
    }
    eq(w.fees, fees);
  }
});
test(
  "lab events, fees, dates and daily NAV",
  { skip: !rows.some((x) => x.ready) },
  () => {
    const a = rows.findIndex((x) => x.d === "2018-01-01"),
      b = rows.findIndex((x) => x.d === "2023-01-01");
    for (let plan = 1; plan <= 3; plan++) {
      const w = replay(rows, by("Cash" + plan), a, b, 100000, 0);
      const old = simulate(
        rows.slice(a - 1, b + 1),
        { ...defaults, apr: 0 },
        plan,
      );
      old.points.forEach((p, i) => eq(w.path[i], p.nav));
      for (const t of old.logs.filter((x) => x.trade)) {
        const u = w.log.find((v) => v.date === t.date);
        eq(u.fee, t.fee);
        eq(u.w, t.weight);
      }
    }
  },
);
test("untriggered, zero assets, gaps, ties, no lookahead", () => {
  const w = replay(rows, by("W70"), 1, 30, 100000, 0);
  assert.equal(w.first, -1);
  assert.equal(w.sharpe, null);
  assert.equal(w.win, null);
  assert.throws(() => replay(rows, by("B1"), 1, 30, 0, 0));
  assert.throws(() => freeze({ prices: [prices[0], prices[2]] }, "9999-01-01"));
  const x = { ...replay(rows, by("B1"), 1, 180, 100000, 0), positive: 1 };
  assert.equal(rank([x]).length, 0);
  assert.equal(rank([x, { ...x }])[0].score, 50);
  const r = by("Cash1");
  assert.deepEqual(
    replay(rows, r, 1, 1097, 100000, 0.25),
    replay(rows.slice(0, 1098), r, 1, 1097, 100000, 0.25),
  );
});
test(
  "old joint presets keep their original 3-point sizing",
  { skip: !rows.some((x) => x.ready) },
  async () => {
    const { compare } = await import("../app/strategy/joint.mjs");
    const input = {
      data: prices.slice(0, rows.length),
      s: rows.map((x) => [x.m, x.hits === 3 ? 7 : 0, x.state]),
    };
    const { runs } = compare(input, {
      capital: 100000,
      years: 5,
      cost: 1,
      boost: 3,
      limit: 30,
    });
    for (const ref of runs) {
      const a = rows.findIndex((x) => x.d === ref.case);
      const b = rows.findIndex(
        (x) => x.d === Number(ref.case.slice(0, 4)) + 5 + ref.case.slice(4),
      );
      const w = replay(rows, by(ref.rule), a, b, 100000, 0);
      eq(ref.end, w.end);
      eq(ref.fees, w.fees);
      eq(ref.mdd, w.dd);
    }
  },
);
