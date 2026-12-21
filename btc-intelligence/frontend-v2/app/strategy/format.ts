import { format } from "../data";
export const usd = (x: number) => format(x, false);
export const pct = (x: number) =>
  Number.isFinite(x) ? (x * 100).toFixed(2) + "%" : "—";
export const num = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "—");
export const shade = (x: number) => (x > 0 ? "up" : x < 0 ? "down" : "");
export function csv(data: unknown[][]) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + data.map((row) => row.join(",")).join("\n")], {
      type: "text/csv",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "BTC-ranking.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
