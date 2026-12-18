import test from "node:test";
import assert from "node:assert/strict";
import { parseQuote } from "../app/quotes.ts";
test("最新成交价与滚动开盘价分开读取", () => {
  const now = Date.now();
  const row = {
    price: "42000.15",
    time: new Date(now).toISOString(),
    open: "41000",
  };
  assert.equal(parseQuote("ticker", row, now).value, 42000.15);
  assert.equal(parseQuote("stats", row, now).value, 41000);
  for (const price of [null, 0, -1, "", true, "NaN", "Infinity"])
    assert.throws(() => parseQuote("ticker", { ...row, price }, now));
  assert.throws(() => parseQuote("ticker", row, now + 90000));
});
