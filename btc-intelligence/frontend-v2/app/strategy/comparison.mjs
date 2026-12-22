// Reconstruct post-trade holdings from the ledger without rerunning strategy rules.
export function history(result, window, cashOnly = false) {
  const { capital, weight, dates, prices, apr } = result;
  const { a, b, log, path } = window;
  let units = cashOnly ? 0 : (capital * weight) / prices[a],
    basis = cashOnly ? 0 : capital * weight;
  let peak = capital,
    cursor = 0;
  const daily = (1 + apr) ** (1 / 365);
  const series = { nav: [], gain: [], drawdown: [], allocation: [], cost: [] };
  for (let i = a; i <= b; i++) {
    const trade = log[cursor];
    if (!cashOnly && trade?.date === dates[i]) {
      // Buy amounts include fees. Partial sales retire proportional cost.
      if (trade.amount > 0) basis += trade.amount;
      else basis = trade.units ? basis * (trade.units / units) : 0;
      units = trade.units;
      cursor++;
    }
    const nav = cashOnly ? capital * daily ** (i - a) : path[i - a];
    peak = Math.max(peak, nav);
    series.nav.push(nav);
    series.gain.push(nav / capital - 1);
    series.drawdown.push(nav / peak - 1);
    series.allocation.push((units * prices[i]) / nav);
    series.cost.push(units > 0 ? basis / units : null);
  }
  return series;
}

export function weaknesses(strategy, hold, dca) {
  const windows = strategy.windows;
  const worst = windows.reduce((a, b) => (a.dd > b.dd ? a : b));
  const behind = (benchmark) =>
    windows.filter((w, i) => w.end + 1e-10 < benchmark.windows[i].end).length;
  const observations = [
    "最大回撤出现在 " +
      worst.start +
      " 至 " +
      worst.finish +
      " 的窗口，账户从高点下跌了 " +
      (worst.dd * 100).toFixed(2) +
      "%。",
    "共 " +
      windows.length +
      " 个重叠窗口，期末资产低于一次性买入的有 " +
      behind(hold) +
      " 个，低于 12 个月定投的有 " +
      behind(dca) +
      " 个。",
  ];
  if (strategy.idle)
    observations.push(
      "其中 " + strategy.idle + " 个窗口全程只有现金，没有参与 BTC 涨跌。",
    );
  const missed = windows.filter((w) => w.unbought).length;
  if (missed)
    observations.push(missed + " 个窗口退出后到期仍未买回，可能错过反弹。");
  return observations;
}
