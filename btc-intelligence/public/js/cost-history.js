// Shared daily cost observations for cards, detail charts and study pages.
(() => {
  const dayMs = 86400000;
  function build(prices, costs) {
    const closeByDate = new Map(prices);
    let lastDate, above = 0, count = 0, known = false;
    return [...new Map(costs)].sort(([a], [b]) => a.localeCompare(b)).map(([date, cost]) => {
      const timestamp = Date.parse(date);
      const price = closeByDate.get(date);
      const ratio = Number.isFinite(price) && price > 0 && Number.isFinite(cost) && cost > 0 ? price / cost : null;
      if (timestamp - lastDate !== dayMs || ratio === null) {
        above = count = 0;
        known = false;
      }
      lastDate = timestamp;
      above = ratio > 1 ? above + 1 : 0;
      if (ratio !== null && ratio < 1) count++;
      const endedDays = above === 30 && count ? count : null;
      if (above >= 30) {
        known = true;
        count = 0;
      }
      return { date, ratio, days: known ? count : null, visibleDays: ratio !== null && count ? count : null, endedDays };
    });
  }
  window.CostHistory = { build };
})();
