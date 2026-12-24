import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import legacy from "../../public/js/replay.js";
import { freeze } from "../app/strategy/snapshot.mjs";
import { rules, explain, decide } from "../app/strategy/rules.mjs";
import { replay, evaluate } from "../app/strategy/account.mjs";
import { rank, summarize, dimensions } from "../app/strategy/score.mjs";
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
  const codes = rules
    .filter((x) => x.source === "资产配置" && !(x.kind === "wait" && x.depth > 0.7))
    .map((x) => x.id);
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
  assert.equal(new Set(rules.map((x) => x.id)).size, 64);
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
  const x = summarize(by("B1"), [replay(rows, by("B1"), 1, 180, 100000, 0)]);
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
import { g13Order } from "../app/strategy/g13.mjs";
test("G13 risk budget, renewal, expiry, reset and pressure", () => {
  for (const [id, days] of [
    ["G13-A", 0],
    ["G13-B", 90],
    ["G13-C", 30],
  ]) {
    const state = { band: 0.01 };
    const step = (day, y = {}) =>
      g13Order(
        by(id),
        state,
        { vol: 0.5 },
        { p: 100, ma: 110, ...y },
        day,
        true,
        1,
        0,
        1,
        0,
      );
    eq(step(0, { hits: 2 }), 0.26);
    eq(step(1, { hits: 3, confirm: true }), days ? 0.4 : 0.32);
    eq(step(2, { confirm: true }), days ? 0.4 : 0.32);
    if (days) {
      eq(step(1 + days), 0.4);
      eq(step(2 + days), 0.32);
    }
    eq(step(100, { rank: 91 }), 0.2);
    eq(step(101, { pressure: true }), 0.4);
  }
});
test("cash interest, APR bounds and category membership", () => {
  const x = replay(rows, { ...by("W70"), apr: 0.03 }, 1, 30, 100000, 0);
  eq(x.end, 1.03 ** (29 / 365));
  eq(x.interest, 100000 * (x.end - 1));
  for (const invalid of [-0.01, 0.051, NaN])
    assert.throws(() => evaluate(rows, 100000, 0, 3, undefined, invalid));
  assert.equal(new Set(rules.map((r) => r.category)).size, 3);
  assert.equal(by("G13-B").category, "市场机会增强");
  assert.equal(by("Swing").category, "日常投资");
  assert.equal(by("W70").category, "极端市场周期");
});

test("cash-only windows do not improve risk ratios or beat cash", () => {
  const rule = { ...by("W70"), apr: 0.03 };
  const idle = replay(rows, rule, 1, 30, 100000, 0);
  assert.equal(idle.exposure, 0);
  assert.ok(Math.abs(idle.growth - rule.apr) < 1e-10);
  for (const k of ["sharpe", "sortino", "calmar", "entryDiscount", "win"])
    assert.equal(idle[k], null);
  const held = replay(rows, rule, 1, 30, 100000, 0.5);
  assert.equal(held.first, -1);
  assert.ok(held.exposure > 0 && Number.isFinite(held.sharpe));
  const mix = summarize(rule, [idle, held]);
  assert.equal(mix.idle, 1);
  assert.equal(mix.sharpe, held.sharpe);
  assert.equal(mix.duration, held.duration);
  assert.equal(mix.utilization, held.exposure / 2);
  assert.equal(mix.beatCash, held.growth > rule.apr ? 0.5 : 0);
  const cash = summarize(rule, [idle]);
  assert.equal(cash.beatCash, 0);
  assert.equal(rank([cash, mix, { ...mix }]).length, 2);
  assert.equal(cash.place, null);
});

test("eight dimensions sum to 100 and stability compares against cash", () => {
  assert.deepEqual(
    dimensions.map((d) => d[1]),
    [20, 20, 20, 10, 10, 8, 7, 5],
  );
  const w = replay(rows, by("B1"), 1, 180, 100000, 0);
  const x = summarize({ apr: 0.03 }, [w]);
  const [higher, lower] = rank([
    { ...x, beatCash: 0 },
    { ...x, beatCash: 1 },
  ]);
  assert.equal(higher.parts.length, 8);
  assert.equal(higher.score - lower.score, 10);
  assert.equal(higher.score, 55);
});

import { picks, opening } from "../app/strategy/selection.mjs";
test("category picks respect inclusive risk caps, exclusions and empty groups", () => {
  const a = { ...by("W70"), place: 1, dd: 0.76 },
    b = { ...by("G13-B"), place: 2, dd: 0.3 },
    c = { ...by("Swing"), place: 3, dd: 0.18 };
  assert.deepEqual(picks([b, c, a, { ...a, place: null, dd: 0 }], 0.3), [
    c,
    b,
    undefined,
  ]);
  assert.deepEqual(picks([a, b, c], 0), [undefined, undefined, undefined]);
  assert.equal(picks([c, b, a], 1)[2], a);
  assert.equal(opening(by("W70"), rows.slice(0, 2), 0), "等待回撤条件");
  assert.equal(opening(by("B1"), rows.slice(0, 2), 0), "模拟首日加仓");
});

import { history, weaknesses } from "../app/strategy/comparison.mjs";
test("comparison matches ledger, drawdown, exposure, cost and cash baseline", () => {
  const result = {
    capital: 100000,
    weight: 0.25,
    apr: 0.03,
    prices: rows.map((x) => x.p),
    dates: rows.map((x) => x.d),
  };
  for (const rule of rules) {
    if (rule.kind === "signal" && !rows.some((x) => x.ready)) continue;
    const w = replay(
      rows,
      { ...rule, apr: result.apr },
      1,
      1097,
      result.capital,
      result.weight,
    );
    const h = history(result, w);
    eq(h.gain.at(-1), w.end - 1);
    eq(Math.min(...h.drawdown), -w.dd);
    eq(h.allocation.reduce((a, b) => a + b, 0) / (w.b - w.a), w.exposure);
    assert.equal(h.cost.at(-1), null);
    if (w.holding) eq(h.cost.at(-2), w.holding);
    for (const entry of w.log)
      eq(h.allocation[result.dates.indexOf(entry.date) - w.a], entry.w);
    const cash = history(result, w, true);
    eq(cash.gain.at(-1), 1.03 ** ((w.b - w.a) / 365) - 1);
    assert.ok(cash.cost.every((v) => v === null));
    assert.ok(cash.allocation.every((v) => v === 0));
    const r = { windows: [w] };
    assert.match(weaknesses(r, r, r)[1], /有 0 个/);
  }
});

import { holdingMonths } from "../app/strategy/term.mjs";
test("fractional years resolve to complete calendar months", () => {
  assert.deepEqual([0.01,0.1,0.25,0.5,0.8,1.5,3].map(holdingMonths), [0,1,3,6,10,18,36]);
  assert.throws(() => evaluate(rows,100000,0,0.01), /至少/);
  const all = evaluate(rows,100000,0,0.5,undefined,0.03);
  const month = d => Number(d.slice(0,4))*12 + Number(d.slice(5,7));
  assert.ok(all[0].windows.length);
  for(const r of all) for(const w of r.windows){
    assert.equal(month(w.finish)-month(w.start),6);
    assert.ok(w.start.endsWith("-01") && w.finish.endsWith("-01"));
  }
});

test("G15 candidate allocation, budget cap, cuts and independent recovery", () => {
  for (const id of ["G15-F", "G15-G"]) {
    const rule = by(id);
    assert.equal(rule.category, "市场机会增强");
    assert.equal(rule.source, "历史验证中");
    assert.ok(explain(rule).length >= 8);
    const state = { band: 0.01 };
    const step = (day, rank, hits = 0, confirm = false) =>
      g15Order(rule, state, { vol: 0.5 },
        { p: 70, ma50: 100, ma100: 90, ma: 80, rank, hits, confirm },
        day, true, 1, 0, 1, 0);
    eq(step(0, 30, 2), 0.308);
    eq(step(1, 30, 2, true), rule.capped ? 0.4 : 0.472);
    eq(step(2, 81), 0.204);
    eq(step(3, 81), 0.136);
    eq(step(4, 81), 0.068);
    eq(step(5, 50), 0.17);
    eq(step(92, 55), 0.156);
    eq(step(94, 55), 0.208);
  }
});
import { g15Order } from "../app/strategy/g15.mjs";

test("deep drawdowns wait until the threshold then invest all remaining cash", () => {
  for (const n of [75, 80, 85, 90, 95]) {
    const r = by("W" + n);
    assert.equal(r.category, "极端市场周期");
    const order = (dd) => decide(r, {}, { dd }, {}, {}, 1, 0, false, 1, 0, 0.8, 1);
    assert.equal(order(n / 100 - 0.0001), 0);
    assert.equal(order(n / 100), 0.8);
    assert.equal(order(n / 100 + 0.01), 0.8);
  }
});

import { f36Params } from "../app/strategy/g15.mjs";

test("F36 candidates keep their signal category and exit independently at a goal", () => {
  for (const [id, modules] of [["F36", ""], ["F36-C", "C"], ["F36-ABC", "ABC"], ["F36-E", "ABCD"]]) {
    const r = by(id);
    assert.equal(r.modules, modules);
    assert.equal(r.category, "市场机会增强");
    assert.equal(r.source, "历史验证中");
    assert.ok(explain(r).flat().some(x => x.includes("核心比例")));
    const term = replay(rows, r, 13, 743, 100000, 0);
    const goal = replay(rows, { ...r, target: 0.05 }, 13, 743, 100000, 0);
    assert.ok(goal.hit && goal.b < term.b && goal.end >= 1.05);
  }
});

test("F36 percentile boundaries, recovery priority and trend thresholds", () => {
  const params = y => f36Params("ABCD", { ma: 100, ...y }, false);
  eq(params({rank: 20}).vol, 0.15);
  eq(params({rank: 80}).vol, 0.10);
  eq(params({rank: 80, hits: 2}).cap, 0.60);
  eq(params({rank: 19}).base, 0.60);
  eq(params({rank: 19, confirm: true}).base, 0.80);
  eq(params({p: 105, slope: 0.1}).up, 0.8);
  eq(params({p: 106, slope: 0.1}).up, 0.9);
  eq(params({p: 94, slope: -0.1}).down, 0.3);
  eq(params({p: 94, slope: null}).down, 0.4);
});

test("F36-E holds parameters until month start while monitoring daily signals", () => {
  const s = { band: 0.01 };
  const step = (day, ms, rank) => g15Order(by("F36-E"), s, {vol: 0.5},
    { rank, ma: 100, p: 110, slope: 0.1 }, day, ms, 1, 0, 1, 0);
  eq(step(0, false, 10), 0.6 * 0.9 * 0.4);
  eq(step(1, false, 40), 0);
  eq(step(2, true, 40), 0.7 * 0.9 * 0.3);
});
