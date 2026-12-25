import type { Point, Reading } from "./data";
type RecordValue = Reading & { reason?: string; bitview150?: Point[] };
export type Source = {
  latest: { factors: Record<string, RecordValue>; btc_price: RecordValue };
  seriesFor: (id: string) => Promise<{ points: Point[] } | null>;
};
declare global {
  interface Window {
    researchData?: Promise<Source>;
  }
}
let pending: Promise<Source> | undefined;
export function source() {
  return (pending ??= new Promise<Source>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/v2/adapter.js";
    s.onload = () =>
      window.researchData
        ? window.researchData.then(resolve, reject)
        : reject();
    s.onerror = reject;
    document.head.append(s);
  }));
}
