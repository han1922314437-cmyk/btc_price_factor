// Keep the historical summary and its place intact. Only the selected
// window supplies interval metrics, including the drawdown used by eligible().
export function intervalRank(all, daily, target, sort = 0) {
  const rows = all
    .filter(
      (r) =>
        Number.isFinite(daily[r.id]?.end) && Number.isFinite(daily[r.id]?.dd),
    )
    .map((r) => ({ ...r, interval: daily[r.id], dd: daily[r.id].dd }));
  const sharpe = (w) => (Number.isFinite(w.sharpe) ? w.sharpe : -Infinity);
  return rows
    .sort((left, right) => {
      const a = left.interval,
        b = right.interval;
      if (sort === 2) return a.dd - b.dd || b.end - a.end;
      if (sort === 3) return sharpe(b) - sharpe(a) || b.end - a.end;
      if (target && sort === 0) {
        if (a.hit !== b.hit) return a.hit ? -1 : 1;
        if (a.hit)
          return a.b - a.a - (b.b - b.a) || a.dd - b.dd || b.end - a.end;
      }
      if (!target && sort === 1) return b.growth - a.growth || a.dd - b.dd;
      return b.end - a.end || a.dd - b.dd;
    })
    .map((r, i) => ({ ...r, place: i + 1 }));
}
