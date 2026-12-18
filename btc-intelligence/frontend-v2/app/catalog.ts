export type Dimension = {
  id: string;
  name_zh: string;
  core_zh: string;
  question_zh: string;
  limitation_zh: string;
  order: number;
};
export type Factor = {
  id: string;
  name_zh: string;
  dimension: string;
  unit: string;
  definition_zh: string;
  limitations_zh: string;
  formula: string;
  related_factors: string[];
  reader_guide?: { calculation?: string; use?: string };
  merged_into?: string;
};
export type Report = {
  org: string;
  slug: string;
  date: string;
  question: string;
  purpose: string;
  finding: string;
  note: string;
  ids: string[];
  title: string;
  url: string;
};
export function factorLink(id: string) {
  if (id === "btc") return "/v2/";
  return id === "mayer_multiple" ? "/v2/mayer/" : "/v2/factor/" + id + "/";
}
export function printValue(v: number, unit: string) {
  const suffix: Record<string, string> = {
    percent: "%",
    usd_millions: " 百万美元",
    usd: " 美元",
    days: " 天",
    btc: " 枚",
    eh_s: " EH/s",
    index_points: " 点",
  };
  return (
    v.toLocaleString("zh-CN", {
      maximumFractionDigits: unit === "coefficient" ? 7 : 4,
    }) + (suffix[unit] ?? "")
  );
}
