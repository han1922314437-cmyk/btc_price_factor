export type Point = [string, number];
export type Reading = {
  value: number | null;
  observation_at?: string;
  status?: string;
  source_id?: string;
};
export type Latest = { btc_price: Reading; factors: Record<string, Reading> };
export type Snapshot = {
  version?: string;
  latest: Latest;
  price: Point[];
  mayer: Point[];
};
export function points(raw?: { points?: Point[] }): Point[] {
  return (raw?.points ?? []).filter(
    ([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(v) && v > 0,
  );
}
export function status(d: string, now = Date.now()) {
  const days = Math.floor((now - Date.parse(d)) / 86400000);
  return days > 1 ? " · 距今 " + days + " 天" : "";
}
export function percentile(rows: Point[], v: number) {
  return rows.length
    ? ((100 * rows.filter((x) => x[1] <= v).length) / rows.length).toFixed(1) +
        "%"
    : "—";
}
export const format = (v: number | null | undefined, ratio: boolean) =>
  !Number.isFinite(v) ? "—" : ratio
    ? v.toFixed(3)
    : "$" +
      v.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
export const direction = (v: number) =>
  v === 1 ? "等于" : v > 1 ? "高于" : "低于";
export async function load(signal: AbortSignal): Promise<Snapshot> {
  async function read(path: string) {
    const r = await fetch("/data/" + path + ".json", {
      signal,
      cache: "no-store",
    });
    if (!r.ok) throw Error(path);
    return r.json();
  }
  const manifest = await read("manifest").catch(() => null);
  const [latest, price, mayer] = await Promise.all([
    read("latest"),
    read("series/price").catch(() => null),
    read("series/mayer_multiple").catch(() => null),
  ]);
  if (!latest?.factors) throw Error("latest");
  return {
    version: manifest?.generated_at,
    latest,
    price: points(price),
    mayer: points(mayer),
  };
}
