import { points, type Point } from "../data";
import { dateAt } from "./cycles";
export async function history(signal: AbortSignal) {
  const read = async (path: string) => {
    const r = await fetch(path, { signal, cache: "no-store" });
    if (!r.ok) throw Error(path);
    return r.json();
  };
  async function archive(): Promise<Point[]> {
    if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
      const local = await read("/data/local/series/bottom_history.json").catch(
        () => null,
      );
      if (
        local?.data?.length &&
        local.start <= "2011-01-01" &&
        dateAt(local.start, local.data.length - 1) >= "2017-12-31"
      )
        return local.data.map((r: number[], i: number) => [
          dateAt(local.start, i),
          r[0],
        ]);
    }
    const query = new URLSearchParams({
      assets: "btc",
      metrics: "PriceUSD",
      frequency: "1d",
      start_time: "2011-01-01",
      end_time: "2017-12-31",
      page_size: "10000",
    });
    const result = await read(
      "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?" +
        query,
    );
    return result.data.map((r: { time: string; PriceUSD: string }) => [
      r.time.slice(0, 10),
      Number(r.PriceUSD),
    ]);
  }
  const [series, manifest, early] = await Promise.all([
    read("/data/series/price.json"),
    read("/data/manifest.json").catch(() => null),
    archive().catch(() => []),
  ]);
  const price = points(series);
  if (!price.length) throw Error("price");
  return {
    price,
    early,
    version: manifest?.generated_at as string | undefined,
  };
}
