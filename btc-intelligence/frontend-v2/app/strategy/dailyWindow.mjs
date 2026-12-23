import { hasDailyData } from "./dailyData.mjs";
import { holdingMonths } from "./term.mjs";
import { rules } from "./rules.mjs";
import { replay } from "./account.mjs";

export function endDate(start, months) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !months) return "";
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, 1));
  if (!Number.isFinite(end.getTime())) return "";
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  end.setUTCDate(Math.min(d, last));
  return end.toISOString().slice(0, 10);
}

export function bounds(dates, months) {
  // The first usable entry must have a prior close.
  let left = 1,
    right = dates.length - 1;
  while (left < right) {
    const mid = Math.ceil((left + right) / 2);
    if (endDate(dates[mid], months) <= dates.at(-1)) left = mid;
    else right = mid - 1;
  }
  return { min: dates[1], max: dates[left] };
}

export function dailyWindow(result, start) {
  const { dailyRows, dates, capital, weight, apr, target, years } = result;
  const a = dates.indexOf(start),
    b = dates.indexOf(endDate(start, holdingMonths(years)));
  if (a < 1 || b <= a) throw Error("请选择有完整回测期限的开始日期");
  if (!hasDailyData(result))
    throw Error("逐日数据未加载，请在页面顶部重新运行策略回测。");
  // Same account ledger, one start only. Do not append to ranked windows.
  const active = new Set(
    result.all.filter((r) => r.windows.length).map((r) => r.id),
  );
  return Object.fromEntries(
    rules
      .filter((r) => active.has(r.id))
      .map((rule) => [
        rule.id,
        replay(dailyRows, { ...rule, apr, target }, a, b, capital, weight),
      ]),
  );
}
