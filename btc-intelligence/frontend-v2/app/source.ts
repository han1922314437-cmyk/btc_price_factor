// Build-time metadata only. Observation values stay in the original data directory.
import { readFileSync } from "node:fs";
import type { Factor, Dimension, Report } from "./catalog";
export const original = (path: string) =>
  readFileSync("../public/" + path, "utf8");
const cfg = JSON.parse(original("data/factors.json"));
export const dimensions: Dimension[] = cfg.dimensions.sort(
  (a: Dimension, b: Dimension) => a.order - b.order,
);
export const factors: Factor[] = cfg.factors.filter(
  (f: Factor) => !f.merged_into,
);
export const featured: string[] = cfg.dashboard_factor_ids;
const raw = original("js/studies.js").match(
  /const reports\s*=\s*(\[[\s\S]*?\n\]);/,
);
if (!raw) throw Error("无法读取原站机构报告目录");
export const reports: Report[] = JSON.parse(raw[1]).map((r: Report) => ({
  ...r,
  slug: r.org.toLowerCase().split(" ")[0],
}));
