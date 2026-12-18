// 数据读取层。所有数据来自发布目录下的静态 JSON。
// 读取失败时返回 null，由界面显示空状态，不使用任何模拟数值。
(function () {
  const BASE = "data/";

  async function loadJson(name) {
    try {
      const res = await fetch(BASE + name, { cache: "no-cache" });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      return null;
    }
  }

  window.DataStore = {
    loadAll: async function () {
      const [factors, latest, manifest, local, leverage, daily, oiRatioHistory] = await Promise.all([
        loadJson("factors.json"),
        loadJson("latest.json"),
        loadJson("manifest.json"),
        loadJson("local/bgeometrics.json"),
        loadJson("local/leverage.json"),
        loadJson("local/leverage-daily.json"),
        loadJson("local/oi-market-cap-history.json"),
      ]);
      if (factors?.dashboard_factor_ids) {
        const visible = new Set(factors.dashboard_factor_ids);
        factors.factors = factors.factors.filter(f => visible.has(f.id));
        for (const f of factors.factors) {
          f.related_factors = (f.related_factors || []).filter(id => visible.has(id));
        }
        const dimensions = new Set(factors.factors.map(f => f.dimension));
        factors.dimensions = factors.dimensions.filter(d => dimensions.has(d.id));
      }
      return { factors, latest, manifest, local, leverage, daily, oiRatioHistory };
    },
    // 返回 { id, unit, points } 或 null（文件不存在或读取失败）
    loadSeries: async function (id) {
      const s = await loadJson("series/" + id + ".json");
      return s && Array.isArray(s.points) ? s : null;
    },
    // 仅本机私有序列（public/data/local，已被 .gitignore 排除，不随仓库发布）
    loadLocalSeries: async function (id) {
      const s = await loadJson("local/series/" + id + ".json");
      return s && Array.isArray(s.points) ? s : null;
    },
  };
})();
