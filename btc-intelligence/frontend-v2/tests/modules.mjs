import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { factorLink, printValue } from "../app/catalog.ts";
import "../prepare.mjs";
test("保留回撤负值、零值与特殊路由", () => {
  assert.equal(printValue(-6.25, "percent"), "-6.25%");
  assert.equal(printValue(0, "days"), "0 天");
  assert.equal(factorLink("mayer_multiple"), "/v2/mayer/");
  assert.equal(factorLink("btc"), "/v2/");
});
test("公开环境不请求本机数据，缺少实现价格不推断成本", async () => {
  const context = { location: { hostname: "example.org" }, requests: [] };
  context.window = context;
  context.fetch = async (path) => {
    context.requests.push(path);
    return {
      ok: true,
      json: async () =>
        path.endsWith("latest.json") ? { factors: {} } : { points: [] },
    };
  };
  runInNewContext(readFileSync("public/adapter.js", "utf8"), context);
  const { latest } = await context.researchData;
  assert.equal(latest.factors.mvrv.value, null);
  assert.ok(context.requests.includes("/data/latest.json"));
  assert.ok(
    context.requests.every(
      (s) => s.startsWith("/data/") && !s.includes("/local/"),
    ),
  );
});
