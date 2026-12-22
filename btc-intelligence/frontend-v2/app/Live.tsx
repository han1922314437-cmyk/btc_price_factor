"use client";
import { useEffect, useState } from "react";
import { format } from "./data";
import { parseQuote, type Quote } from "./quotes";

function useQuote(kind: "ticker" | "stats", period: number) {
  const [quote, set] = useState<Quote>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const key = "btc-usd-" + kind;
    try {
      const prior = JSON.parse(localStorage.getItem(key) || "null");
      if (
        prior &&
        Number.isFinite(prior.value) &&
        prior.value > 0 &&
        Number.isFinite(prior.time)
      )
        set(prior);
    } catch {}
    let active = true,
      busy = false;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(
      location.hostname,
    );
    const endpoint = local
      ? "/api/coinbase/"
      : "https://api.exchange.coinbase.com/products/BTC-USD/";
    const poll = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const resp = await fetch(endpoint + kind, {
          cache: "no-store",
          signal: AbortSignal.timeout(9000),
        });
        if (!resp.ok) throw Error();
        const next = parseQuote(kind, await resp.json(), Date.now());
        if (!active) return;
        set(next);
        fail(false);
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {}
      } catch {
        if (active) fail(true);
      } finally {
        busy = false;
      }
    };
    poll();
    const id = setInterval(poll, period);
    document.addEventListener("visibilitychange", poll);
    return () => {
      active = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [kind, period]);
  return { quote, failed };
}
export function useLive() {
  const ticker = useQuote("ticker", 10000),
    stats = useQuote("stats", 30000);
  const [now, tick] = useState(0);
  useEffect(() => {
    tick(Date.now());
    const id = setInterval(() => tick(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  const q = ticker.quote,
    base = stats.quote;
  const delayed = ticker.failed || (!!q && now - q.time > 60000);
  const change =
    q && base && !stats.failed && now - base.time < 90000 && !delayed
      ? (q.value / base.value - 1) * 100
      : null;
  return { q, delayed, change };
}
export type Market = ReturnType<typeof useLive>;
export default function Live({ market }: { market: Market }) {
  const { q, delayed, change } = market;
  if (!q && !delayed)
    return (
      <section className="live-price home-loading" aria-label="实时行情" aria-busy="true">
        <h1>BTC/USD · Coinbase</h1>
        <span className="sr-only">正在获取最新成交价</span>
        <div className="loading-quote" aria-hidden="true"><strong /><i /></div>
        <div className="loading-meta" aria-hidden="true"><i /><i /></div>
      </section>
    );
  return (
    <section aria-label="实时行情" className="live-price">
      <div>
        <h1>BTC/USD · Coinbase</h1>
        <div className="flex items-baseline gap-5 flex-wrap">
          {q ? (
            <strong>{format(q.value, false)}</strong>
          ) : (
            <p>暂时无法获取行情，将自动重试。</p>
          )}
          {change != null ? (
            <b className={change >= 0 ? "text-emerald-700" : "text-red-600"}>
              {change >= 0 ? "+" : ""}
              {change.toFixed(2)}%　24 小时
            </b>
          ) : (
            q && !delayed && <small>24 小时涨跌暂不可用</small>
          )}
        </div>
      </div>
      <div>
        <span className={delayed ? "text-amber-700" : "text-emerald-700"}>
          {delayed
            ? "● 更新延迟" + (q ? " · 上次有效报价" : "")
            : q
              ? (
                <>
                  <span aria-hidden="true" className="text-[#f68b18] motion-safe:animate-pulse">●</span>{" "}
                  实时行情
                </>
              )
              : "正在连接"}
        </span>
        {q && (
          <p>
            成交于 {new Date(q.time).toLocaleString("zh-CN", { hour12: false })}
            （本地时间）
          </p>
        )}
      </div>
    </section>
  );
}
