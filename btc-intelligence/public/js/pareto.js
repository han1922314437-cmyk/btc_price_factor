// 收益—风险候选集与 Pareto 非支配计算（纯函数，无 DOM 依赖，便于测试）
// 坐标：x = 账户最大回撤幅度 |MDD|（越小越好），y = 年化收益率 CAGR（越大越好）。
// 所有点都来自 data 中的真实回测结果；本文件不拟合、不插值、不生成任何点。
(function (root) {
  "use strict";

  function num(v) { return typeof v === "number" && isFinite(v); }

  // 若 a 支配 b：a 的回撤不大于 b，收益不小于 b，且至少有一项严格更优。
  // 相同坐标两者互不支配（两点都保留）。
  function dominates(a, b) {
    if (a.x > b.x || a.y < b.y) return false;
    return a.x < b.x || a.y > b.y;
  }

  // 返回当前集合中的非支配点（有效前沿的离散点），按 x 升序、y 降序排列。
  // 不接受 null / NaN / Infinity 坐标。
  function frontier(points) {
    const valid = (points || []).filter(function (p) {
      return p && num(p.x) && num(p.y);
    });
    const nd = valid.filter(function (p) {
      return !valid.some(function (q) { return q !== p && dominates(q, p); });
    });
    return nd.slice().sort(function (a, b) { return a.x - b.x || b.y - a.y; });
  }

  // 风险限制边界：|MDD| ≤ D_a（含等号）。D_a 为小数（0.5 = 50%）。
  function withinRisk(mddAbs, Da) {
    return num(mddAbs) && mddAbs <= Da + 1e-9;
  }

  // 从真实回测结果构造候选集：所有研究策略 × 网格中的每个 D_s，外加基准策略。
  // ds: "dev" | "val"；Da：账户最大回撤容忍度（小数）。
  // 新增策略只要出现在 data.strategies 与 data.grid 中即自动接入。
  function buildCandidates(data, ds, Da) {
    const sample = ds === "val" ? "验证集" : "开发集";
    const out = [];
    const dispatchKey = function (id, k) { return id + "@" + k; };
    const mk = function (id, label, m, extra) {
      if (!m || !num(m.cagr) || !num(m.max_drawdown)) return null;
      const mddAbs = Math.abs(m.max_drawdown);
      return Object.assign({
        id: id,
        label: label,
        dataset: ds,
        cagr: m.cagr,
        mdd: m.max_drawdown,
        mddAbs: mddAbs,
        calmar: m.calmar,
        x: mddAbs,
        y: m.cagr,
        inRisk: withinRisk(mddAbs, Da),
      }, extra || {});
    };
    (data.strategies || []).forEach(function (s) {
      (data.grid_keys || []).forEach(function (k) {
        const g = data.grid[k] && data.grid[k][s.id];
        if (!g) return;
        const dev = g["开发集"], val = g["验证集"];
        const c = mk(s.id, s.id, g[sample], {
          key: dispatchKey(s.id, k),
          thresholdDs: parseFloat(k),
          isBench: false,
          riskDev: !!(dev && withinRisk(Math.abs(dev.max_drawdown), Da)),
          riskVal: !!(val && withinRisk(Math.abs(val.max_drawdown), Da)),
          devCagr: dev ? dev.cagr : null, devMdd: dev ? dev.max_drawdown : null,
          valCagr: val ? val.cagr : null, valMdd: val ? val.max_drawdown : null,
        });
        if (c) out.push(c);
      });
    });
    Object.keys(data.benchmarks || {}).forEach(function (bk) {
      const id = bk.split("_")[0];
      const b = data.benchmarks[bk];
      const dev = b["开发集"], val = b["验证集"];
      const c = mk(id, id, b[sample], {
        key: dispatchKey(id, "bench"),
        thresholdDs: null,
        isBench: true,
        riskDev: !!(dev && withinRisk(Math.abs(dev.max_drawdown), Da)),
        riskVal: !!(val && withinRisk(Math.abs(val.max_drawdown), Da)),
        devCagr: dev ? dev.cagr : null, devMdd: dev ? dev.max_drawdown : null,
        valCagr: val ? val.cagr : null, valMdd: val ? val.max_drawdown : null,
      });
      if (c) out.push(c);
    });
    return out;
  }

  const api = { dominates: dominates, frontier: frontier, withinRisk: withinRisk, buildCandidates: buildCandidates };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Pareto = api;
})(typeof window !== "undefined" ? window : globalThis);
