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
      const [factors, latest, manifest] = await Promise.all([
        loadJson("factors.json"),
        loadJson("latest.json"),
        loadJson("manifest.json"),
      ]);
      return { factors, latest, manifest };
    },
    // 返回 { id, unit, points } 或 null（文件不存在或读取失败）
    loadSeries: async function (id) {
      const s = await loadJson("series/" + id + ".json");
      return s && Array.isArray(s.points) ? s : null;
    },
  };
})();
