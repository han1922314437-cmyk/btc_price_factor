import test from "node:test";
import assert from "node:assert/strict";
import { current, fingerprint, ttl } from "../app/strategy/rankingCache.ts";

test("same session result requires matching rules and inputs and expires after 24h", () => {
  const entry = {
    version: process.env.NEXT_PUBLIC_RANKING_VERSION,
    params: "a",
    saved: 100,
    result: { all: [{}], dates: ["a","b"], dailyRows: [{d:"a"},{d:"b"}] },
  };
  assert.ok(current(entry, "a", 100 + ttl - 1));
  assert.ok(!current(entry, "a", 100 + ttl));
  assert.ok(!current(entry, "a", 99));
  assert.ok(!current(entry, "b", 100));
  assert.ok(!current({ ...entry, version: "old-rules" }, "a", 100));
  for (const dailyRows of [undefined, [], [{d:"a"}], [{d:"b"},{d:"a"}]]) {
    assert.equal(current({...entry, result:{...entry.result,dailyRows}}, "a", 100), false);
  }
  assert.ok(!current(null, "a", 100));
});

test("data revision invalidates results even if date range stays the same", async () => {
  const input = {
    prices: [["2024-01-01", 1]],
    recovery: { data: [[1]], updated: "old" },
  };
  const digest = await fingerprint(input);
  assert.ok(digest);
  input.recovery.updated = "new";
  assert.equal(await fingerprint(input), digest);
  input.recovery.data[0][0] = 2;
  assert.notEqual(await fingerprint(input), digest);
  input.recovery.data[0][0] = 1;
  input.prices[0][1] = 2;
  assert.notEqual(await fingerprint(input), digest);
});
