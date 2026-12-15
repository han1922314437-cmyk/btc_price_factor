// 运行：node btc-intelligence/tests/js/pareto.test.js
// 覆盖：Pareto 支配关系、相同坐标、空数据、负收益、零回撤、风险限制边界、数据集切换（使用真实结果文件）。
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const P = require("../../public/js/pareto.js");

let passed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log("ok  " + name); }
  catch (e) { console.log("FAIL " + name + "\n  " + e.message); process.exitCode = 1; }
}
const pt = (id, x, y) => ({ id, x, y });

t("dominates: 回撤更小且收益更高才支配", () => {
  assert.ok(P.dominates(pt("a", 0.3, 0.5), pt("b", 0.4, 0.4)));
  assert.ok(!P.dominates(pt("b", 0.4, 0.4), pt("a", 0.3, 0.5)));
});

t("dominates: 只在一个维度更好仍不支配", () => {
  // a 回撤更小但收益更低 → 互不支配
  assert.ok(!P.dominates(pt("a", 0.2, 0.1), pt("b", 0.4, 0.4)));
  assert.ok(!P.dominates(pt("b", 0.4, 0.4), pt("a", 0.2, 0.1)));
});

t("dominates: 相同坐标互不支配", () => {
  assert.ok(!P.dominates(pt("a", 0.3, 0.2), pt("b", 0.3, 0.2)));
});

t("frontier: 只保留非支配点并排序", () => {
  const pts = [pt("a", 0.2, 0.10), pt("b", 0.3, 0.30), pt("c", 0.4, 0.25), pt("d", 0.5, 0.60), pt("e", 0.6, 0.55)];
  const f = P.frontier(pts).map((p) => p.id);
  // c 被 b 支配（回撤 0.4 > 0.3 且收益 0.25 < 0.30）；e 被 d 支配
  assert.deepStrictEqual(f, ["a", "b", "d"]);
});

t("frontier: 相同坐标的两个点都保留", () => {
  const f = P.frontier([pt("a", 0.3, 0.2), pt("b", 0.3, 0.2), pt("c", 0.5, 0.1)]).map((p) => p.id);
  assert.deepStrictEqual(f.sort(), ["a", "b"]);
});

t("frontier: 空数据返回空数组", () => {
  assert.deepStrictEqual(P.frontier([]), []);
  assert.deepStrictEqual(P.frontier(null), []);
});

t("frontier: 忽略 null / NaN 坐标", () => {
  const f = P.frontier([pt("a", NaN, 0.5), pt("b", 0.2, null), pt("c", 0.3, 0.1)]).map((p) => p.id);
  assert.deepStrictEqual(f, ["c"]);
});

t("frontier: 负收益可以是非支配点", () => {
  const f = P.frontier([pt("a", 0.2, -0.05), pt("b", 0.6, -0.30)]).map((p) => p.id);
  // a 收益更高、回撤更小 → 支配 b
  assert.deepStrictEqual(f, ["a"]);
  const g = P.frontier([pt("a", 0.1, -0.20), pt("b", 0.5, 0.10)]).map((p) => p.id);
  assert.deepStrictEqual(g, ["a", "b"]);
});

t("frontier: 零回撤点（MDD=0）", () => {
  const f = P.frontier([pt("z", 0, 0.02), pt("a", 0.3, 0.5)]).map((p) => p.id);
  assert.deepStrictEqual(f, ["z", "a"]);
});

t("withinRisk: 边界含等号，超出不通过", () => {
  assert.ok(P.withinRisk(0.5, 0.5));
  assert.ok(P.withinRisk(0.5 + 1e-12, 0.5));
  assert.ok(!P.withinRisk(0.5001, 0.5));
  assert.ok(!P.withinRisk(NaN, 0.5));
});

// 真实结果文件：候选构造与数据集切换
const dataPath = path.join(__dirname, "../../public/data/drawdown_strategies.json");
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));

t("buildCandidates: 真实数据 → 56 个研究点 + 2 个基准", () => {
  const c = P.buildCandidates(data, "dev", 0.5);
  assert.strictEqual(c.filter((p) => !p.isBench).length, data.strategies.length * data.grid_keys.length);
  assert.strictEqual(c.filter((p) => p.isBench).length, Object.keys(data.benchmarks).length);
});

t("buildCandidates: 数据集切换改变坐标（开发集 ≠ 验证集）", () => {
  const dev = P.buildCandidates(data, "dev", 0.5).find((p) => p.id === "B1");
  const val = P.buildCandidates(data, "val", 0.5).find((p) => p.id === "B1");
  assert.notStrictEqual(dev.y, val.y);
  assert.strictEqual(dev.dataset, "dev");
  assert.strictEqual(val.dataset, "val");
});

t("buildCandidates: 风险限制由 D_a 决定，与 D_s（策略阈值）无关", () => {
  const c = P.buildCandidates(data, "dev", 0.3);
  c.forEach((p) => assert.strictEqual(p.inRisk, p.mddAbs <= 0.3 + 1e-9));
});

t("frontier on real data: 每个前沿点都不被任何候选支配", () => {
  const c = P.buildCandidates(data, "dev", 0.5);
  const f = P.frontier(c);
  assert.ok(f.length > 0);
  f.forEach((p) => assert.ok(!c.some((q) => P.dominates(q, p)), "前沿点被支配: " + p.id));
});

t("frontier on real data: 数据集切换后前沿可以不同（各自计算）", () => {
  const fd = P.frontier(P.buildCandidates(data, "dev", 0.5)).map((p) => p.key).join("|");
  const fv = P.frontier(P.buildCandidates(data, "val", 0.5)).map((p) => p.key).join("|");
  assert.ok(fd.length > 0 && fv.length > 0);
});

console.log("\n" + passed + " 项通过" + (process.exitCode ? "，存在失败" : ""));
