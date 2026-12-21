async function get(path: string, post = false) {
  const response = await fetch(path, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(post ? { method: "POST", headers: { "X-Joint-Refresh": "1" } } : {}),
  });
  if (!response.ok) throw Error(path);
  return response.json();
}
export async function loadRanking(
  progress: (s: string) => void,
  signal: AbortSignal,
) {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  let reason = "静态存档模式";
  if (local) {
    try {
      for (let i = 0; i < 390; i++) {
        signal.throwIfAborted();
        const state = await get("/api/joint/ranking/", i === 0);
        if (state.error || (!state.done && !state.running)) throw Error();
        if (state.done)
          return {
            ...state,
            mode: state.warnings.length
              ? "本地同步 · 部分沿用缓存"
              : "本地同步",
          };
        progress(state.progress || "正在检查 BTC 日线");
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch {
      signal.throwIfAborted();
    }
    reason = "自动更新不可用 · 使用存档";
  }
  progress("正在读取存档");
  const read = (name: string) =>
    local
      ? get("/data/local/series/" + name + ".json").catch(() => null)
      : null;
  const [prices, bottom_history, recovery, home_realized_price, seed, home] =
    await Promise.all([
      get("/research/replay.json"),
      read("bottom_history"),
      read("recovery"),
      read("home_realized_price"),
      read("home_weekly_seed"),
      get("/data/series/price.json").catch(() => null),
    ]);
  return {
    prices,
    bottom_history,
    recovery,
    home_realized_price,
    seed,
    home: home?.points,
    mode: reason,
    warnings: [],
    checked: null,
  };
}
