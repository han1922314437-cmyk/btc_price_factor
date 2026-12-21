import { weeklyData } from "../pressure";
import { freeze } from "./snapshot.mjs";
import { evaluate } from "./account.mjs";
self.onmessage = ({ data: { input, capital, weight, years } }) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const weeks = weeklyData(
      [...(input.seed?.points || []), ...(input.home || [])],
      today,
    );
    const rows = freeze(input, today, weeks.ratios);
    const all = evaluate(rows, capital, weight, years, (progress: string) =>
      self.postMessage({ progress }),
    );
    self.postMessage({
      all,
      dates: rows.map((x) => x.d),
      missing: rows.filter((x) => !x.ready).length,
      partial: rows.filter((x) => x.missing).length,
    });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
