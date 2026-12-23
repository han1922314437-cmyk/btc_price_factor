import { median } from "./score.mjs";

export function selectWindow(windows, goal, mode, start) {
  const complete = windows
    .map((w, i) => ({ ...w, i }))
    .filter((w) => Number.isFinite(w.end) && Number.isFinite(w.a) && w.b > w.a);
  const valid = goal
    ? complete
    : complete.filter((w) => Number.isFinite(w.growth));
  const hits = valid.filter((w) => w.hit),
    misses = valid.filter((w) => !w.hit);
  const days = (w) => w.b - w.a;
  const value = goal ? (w) => w.end : (w) => w.growth;
  // Minimize each criterion, resolving ties by entry date, never exit date.
  function pick(list, key) {
    let best = null,
      score = Infinity;
    for (const w of list) {
      const v = key(w);
      if (Number.isFinite(v) && (v < score || (v === score && w.a > best.a))) {
        best = w;
        score = v;
      }
    }
    return best?.i ?? -1;
  }
  if (mode === "custom")
    return (
      complete.find((w) => w.start === start)?.i ?? pick(valid, (w) => -w.a)
    );
  if (mode === "latest") return pick(valid, (w) => -w.a);
  if (mode === "drawdown")
    return pick(valid, (w) => (Number.isFinite(w.dd) ? -Math.abs(w.dd) : NaN));
  if (mode === "best")
    return goal && hits.length
      ? pick(hits, days)
      : pick(valid, (w) => -value(w));
  if (mode === "worst")
    return goal && !misses.length
      ? pick(hits, (w) => -days(w))
      : pick(goal ? misses : valid, value);
  const successful = goal && hits.length;
  const sample = successful ? hits : valid,
    metric = successful ? days : value;
  const mid = median(sample.map(metric));
  // For even samples the two central observations are mathematically tied.
  // Treat both as equal even if floating point subtraction differs by one ULP.
  const lo = Math.max(...sample.map(metric).filter((v) => v <= mid));
  const hi = Math.min(...sample.map(metric).filter((v) => v >= mid));
  return pick(sample, (w) =>
    metric(w) === lo || metric(w) === hi ? 0 : Math.abs(metric(w) - mid),
  );
}
