"use client";
import { useRef } from "react";
import { factorLink } from "./catalog";
const groups = [
  [
    "投资者是否投降？",
    ["supply_in_loss", "sopr", "seller_exhaustion"],
    "Galaxy · CryptoQuant · ARK",
  ],
  ["矿工是否恢复？", ["hash_ribbons"], "Galaxy"],
  [
    "杠杆是否出清？",
    ["oi_market_cap_ratio", "long_liquidation_intensity", "funding_7d"],
    "项目扩展",
  ],
  ["买方是否承接？", ["spot_cvd"], "项目扩展"],
  [
    "相对于成本有多低？",
    ["mvrv", "realized_price", "duration_below_rp"],
    "Glassnode · CryptoQuant · Galaxy · ARK",
  ],
  ["相对于趋势有多低？", ["mayer_multiple"], "Galaxy"],
] as const;
export default function Bottom({ names }: { names: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  function expand(open: boolean) {
    ref.current?.querySelectorAll("details").forEach((d) => (d.open = open));
  }
  return (
    <section ref={ref}>
      <h1 className="headline">比特币底部研究</h1>
      <div className="row mb-5">
        <span>第七版　·　六个维度，十二项核心指标</span>
        <div className="flex gap-4">
          <button onClick={() => expand(true)}>展开全部</button>
          <button onClick={() => expand(false)}>收起</button>
          <a href="/research/btc_price_factor_1924.html">原图与打印 ↗</a>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        {["是否处于底部？", "底部有多低？"].map((title, i) => (
          <article key={title}>
            <h3>{title}</h3>
            {groups.slice(i ? 4 : 0, i ? 6 : 4).map(([q, ids, org]) => (
              <details key={q}>
                <summary>
                  {q}　<small>{ids.length} 项</small>
                </summary>
                <div className="flex flex-wrap gap-2 my-3">
                  {ids.map((id) => (
                    <a key={id} href={factorLink(id)} className="chip">
                      {names[id]} ↗
                    </a>
                  ))}
                </div>
                <small>{org}</small>
              </details>
            ))}
          </article>
        ))}
      </div>
      <p>统计验证包括历史回测、因子相关性、样本外验证和因子消融。</p>
    </section>
  );
}
