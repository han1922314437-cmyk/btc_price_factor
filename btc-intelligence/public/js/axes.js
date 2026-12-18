// Chart labels use UTC calendar days and the same display units across renderers.
window.ChartAxes = (() => {
  const day = 86400000;
  const ink = "#71717a", grid = "#e4e4e7";
  const date = timestamp => new Date(timestamp).toISOString().slice(0, 10);
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 12 });
  const money = v => number.format(v);
  const percent = v => number.format(v) + "%";
  const units = { usd: "美元", usd_millions: "亿美元", btc: "BTC", ratio: "倍", percent: "%",
    index: "点", index_points: "点", eh_s: "EH/s", count: "个", days: "天" };
  function calendar(first, last) {
    const days = [];
    for (let t = Date.parse(first); t <= Date.parse(last); t += day) days.push(date(t));
    return days;
  }
  function dateTicks(days, count) {
    if (!days.length) return [];
    const first = days[0], last = days.at(-1);
    if (days.length <= 100) {
      const step = Math.max(1, Math.ceil((days.length - 1) / (count - 1)));
      return days.filter((_, i) => i % step === 0);
    }
    const month = new Date(first + "T00:00:00Z");
    month.setUTCDate(1);
    if (date(month) < first) month.setUTCMonth(month.getUTCMonth() + 1);
    const step = Math.max(1, Math.ceil(days.length / (30.44 * count)));
    const ticks = [];
    while (date(month) <= last) {
      ticks.push(date(month));
      month.setUTCMonth(month.getUTCMonth() + step);
    }
    return ticks;
  }
  function dateLabel(value, days) {
    return days > 100 ? value.slice(0, 7) : value.slice(5, 10);
  }
  function scale(values, unit, baseline, signed) {
    const finite = values.filter(Number.isFinite);
    if (Number.isFinite(baseline)) finite.push(baseline);
    let lo = finite.length ? Math.min(...finite) : 0;
    let hi = finite.length ? Math.max(...finite) : 1;
    if (lo === hi) {
      const pad = Math.abs(lo) * .02 || .01;
      lo -= pad;
      hi += pad;
      if (baseline === 0 && values.every(v => v == null || v >= 0)) lo = 0;
    }
    if (unit === "days") { lo = Math.max(0, Math.floor(lo)); hi = Math.max(lo + 1, Math.ceil(hi)); }
    const rough = Math.max(unit === "days" ? 1 : 0, (hi - lo) / 4);
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const rawStep = magnitude * ([1, 2, 2.5, 5, 10].find(v => v >= rough / magnitude) || 10);
    const step = unit === "days" ? Math.ceil(rawStep) : rawStep;
    const start = Math.floor(lo / step), end = Math.ceil(hi / step);
    const ticks = Array.from({length: end - start + 1}, (_, i) => Number(((start + i) * step).toPrecision(14)));
    const divisor = unit === "usd_millions" ? 100 : 1;
    const digits = Math.min(15, Math.max(0, 1 - Math.floor(Math.log10(step / divisor))));
    const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: digits, signDisplay: signed ? "exceptZero" : "auto" });
    return {ticks, domain: [ticks[0],ticks.at(-1)], label: v => formatter.format(v === 0 ? 0 : v / divisor) + (unit === "percent" ? "%" : "")};
  }
  const timeLabels = { year: "{yyyy}", month: "{yyyy}-{MM}", day: "{MM}-{dd}", week: "{MM}-{dd}" };
  return { timeLabels, day, calendar, dateTicks, dateLabel, scale, units, money, percent, ink, grid };
})();
