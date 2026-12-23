import { regimeAt } from "./regimes.mjs";
import { opening } from "./selection.mjs";
import { weeklyData, PRESSURE_FACTOR } from "../pressure";
import { freeze } from "./snapshot.mjs";
import { evaluate } from "./account.mjs";
self.onmessage = ({ data: { input, capital, weight, years, apr, target } }) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const weeks = weeklyData(
      [...(input.seed?.points || []), ...(input.home || [])],
      today,
    );
    const rows = freeze(input, today, weeks.ratios);
    const prepared = rows.map((x) => ({
      ...x,
      pressure:
        x.rp > 0 &&
        x.weekly > 0 &&
        x.p <= Math.min(PRESSURE_FACTOR * x.rp, x.p / x.weekly),
    }));
    const all = evaluate(
      prepared,
      capital,
      weight,
      years,
      (progress: string) => self.postMessage({ progress }),
      apr,
      target,
    );
    const x = prepared.at(-1);
    self.postMessage({
      dailyRows: prepared,
      phases: prepared.map((_, i) => regimeAt(prepared, i)),
      market: {
        date: x.d,
        price: x.p,
        ma: x.ma,
        rp: x.rp,
        hits: x.hits,
        count: x.count,
        confirm: x.confirm,
        partial: x.missing,
        pressure:
          x.weekly > 0 && x.rp > 0
            ? Math.min(x.rp * PRESSURE_FACTOR, x.p / x.weekly) / x.p - 1
            : null,
      },
      actions: Object.fromEntries(
        all.map((r) => [r.id, opening(r, prepared, weight)]),
      ),
      all,
      prices: rows.map((x) => x.p),
      dates: rows.map((x) => x.d),
      missing: rows.filter((x) => !x.ready).length,
      partial: rows.filter((x) => x.missing).length,
    });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
