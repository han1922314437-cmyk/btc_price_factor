import { decide } from "./rules.mjs";
import { initialState } from "./account.mjs";

export const categories = ["日常投资", "市场机会增强", "极端市场周期"];
export function eligible(all, limit) {
  return all
    .filter((r) => r.place && Number.isFinite(r.dd) && r.dd <= limit)
    .sort((a, b) => a.place - b.place);
}
export function picks(all, limit) {
  const pool = eligible(all, limit);
  return categories.map((name) => pool.find((r) => r.category === name));
}

// Initial order at the last available close. No inherited strategy state.
export function opening(rule, rows, weight) {
  const x = rows.at(-1),
    y = rows.at(-2);
  if (!y || (rule.kind === "signal" && rule.id !== "fixed" && !y.ready))
    return null;
  if (rule.g13 && (!(y.ma > 0) || !(y.weekly > 0))) return null;
  const cash = 1 - weight,
    ms = x.d.endsWith("-01");
  const state = initialState(cash, x.p, 0.01);
  const raw = decide(
    rule,
    state,
    x,
    y,
    rows.at(-3),
    0,
    ms ? 0 : -1,
    ms,
    1,
    weight,
    cash,
    weight,
  );
  if (!Number.isFinite(raw)) return null;
  const delta = Math.min(cash, Math.max(-weight, raw));
  if (Math.abs(delta) > 1e-10)
    return delta > 0 ? "模拟首日加仓" : "模拟首日减仓";
  if (rule.kind === "wait" && x.dd + 1e-12 < rule.depth) return "等待回撤条件";
  if (!ms && (rule.kind === "dca" || rule.kind === "reb")) return "等待月初";
  return "模拟首日不交易";
}
