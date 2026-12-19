import test from "node:test";
import assert from "node:assert/strict";
import {parseSentiment} from "../app/parseSentiment.ts";
test("情绪指数保留零分并采用官方分类，异常值不显示", () => {
  const read = value => parseSentiment({data:[{value,timestamp:"1700000000",value_classification:"Extreme Fear"}]});
  assert.equal(read("0").score,0);
  assert.equal(read("12").label,"极度恐慌");
  for (const value of ["", "101", "-1", null]) assert.equal(read(value),null);
  assert.equal(parseSentiment({}),null);
});
