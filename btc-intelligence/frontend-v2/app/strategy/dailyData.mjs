// Older ranking snapshots have a date axis but no replay inputs.
export function hasDailyData(result) {
  const { dates, dailyRows } = result ?? {};
  return (
    Array.isArray(dates) &&
    dates.length > 1 &&
    Array.isArray(dailyRows) &&
    dailyRows.length === dates.length &&
    dates.every((date, i) => dailyRows[i]?.d === date)
  );
}
