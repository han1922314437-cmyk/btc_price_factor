// Reuse the site's data transforms verbatim. Fail the build if upstream boundaries change.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const js = (file) => readFileSync("../public/js/" + file + ".js", "utf8");
const app = js("app");
function block(first, last) {
  const start = app.indexOf(first),
    end = app.indexOf(last, start + first.length);
  if (start < 0 || end < 0) throw Error("检查数据适配边界 " + first);
  return app.slice(start, end);
}
const adapter = [
  js("data")
    .replace("window.DataStore = {", 'window.DataStore = { loadBitview: () => loadJson("local/series/bitview.json"),')
    .replace('const BASE = "data/";', 'const BASE = "/data/";')
    .replace(
      "async function loadJson(name) {",
      'async function loadJson(name) { if(name.startsWith("local/")&&!["localhost","127.0.0.1","[::1]"].includes(location.hostname))return null;',
    ),
  js("cost-history"),
  readFileSync("bitview-adapter.js", "utf8"),
  "(function(){let state;",
  block("function seriesFor(id)", "function loadSparks("),
  block("async function loadCostSeries()", "window.DataStore.loadAll().then"),
  "window.researchData = window.DataStore.loadAll().then(async function(data){",
  block("state = data;", "await loadCostSeries();"),
  "await includeBitview(window.DataStore, state.latest);",
  "await loadCostSeries(); return {latest:state.latest,seriesFor}; });})();",
].join("\n");
mkdirSync("public", { recursive: true });
writeFileSync("public/adapter.js", adapter);
