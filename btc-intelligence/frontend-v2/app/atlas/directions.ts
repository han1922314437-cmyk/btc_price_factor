import { original } from "../source";
import type { Factor, Dimension } from "../catalog";
import type { Entry, Graph, Link } from "./graph";
// Reference positions and short labels, keyed by ID independently of catalog order.
const slots: Record<
  string,
  [string, number, number, number, number, number, string]
> = {
  mvrv: ["MVRV", 1, 95, 125, 50, 65, "t"],
  realized_price: ["实现价格", 1, 246, 68, 176, 46, "t"],
  duration_below_rp: ["低于实现价格天数", 0, 428, 68, 340, 46, "t"],
  mayer_multiple: ["梅耶倍数", 0, 560, 154, 450, 92, "t"],
  sth_mvrv: ["短期持有者MVRV", 0, 528, 257, 402, 170, "b"],
  supply_in_loss: ["亏损供应占比", 1, 395, 341, 436, 253, "b"],
  seller_exhaustion: ["卖方衰竭", 0, 245, 330, 296, 292, "b"],
  sopr: ["SOPR", 1, 108, 301, 130, 280, "b"],
  lth_supply: ["长期持有者供应", 0, 104, 202, 96, 211, "b"],
  hash_ribbons: ["算力带", 0, 187, 154, 71, 136, "t"],
  hashrate: ["全网算力", 0, 347, 110, 256, 86, "t"],
  puell: ["矿工收入相对水平", 0, 494, 314, 198, 236, "b"],
  funding_7d: ["资金费率（7日）", 1, 739, 116, 80, 392, "t"],
  long_liquidation_intensity: ["多头爆仓强度", 1, 909, 59, 227, 368, "t"],
  oi_market_cap_ratio: ["合约持仓占市值比", 0, 1080, 90, 413, 366, "t"],
  open_interest: ["未平仓合约量", 1, 1188, 194, 440, 438, "t"],
  coinbase_premium: ["Coinbase溢价率", 0, 1148, 305, 429, 519, "b"],
  spot_cvd: ["现货累计成交量差", 1, 946, 341, 292, 565, "b"],
  exchange_netflow: ["交易所BTC净流量", 0, 769, 303, 115, 553, "b"],
  liquidations: ["多空强平量", 0, 809, 200, 76, 467, "b"],
  us_m2_yoy: ["美国M2同比", 0, 110, 454, 83, 670, "t"],
  fed_net_liquidity: ["美联储净流动性", 1, 328, 435, 244, 650, "t"],
  real_yield_10y: ["美国10年期实际利率", 0, 535, 482, 411, 664, "t"],
  usd_broad: ["美元指数", 0, 106, 612, 60, 752, "b"],
  stablecoin_growth: ["稳定币供应及增速", 1, 291, 676, 180, 815, "b"],
  etf_flow_20d: ["现货 BTC ETF 净流量", 1, 526, 638, 401, 780, "b"],
  ath_drawdown: ["历史最高价回撤", 1, 771, 460, 102, 904, "t"],
  ma_200w: ["现价／200周均线", 1, 1126, 450, 411, 902, "t"],
  rsi_14: ["14日RSI", 0, 796, 654, 107, 980, "b"],
  rv_30d: ["30日已实现波动率", 0, 1125, 637, 392, 978, "b"],
};
const roots: Entry[] = [
  ["链上与估值", 0, 2, 323, 213, 255, 160, "b", "BTC 现在贵不贵？"],
  ["市场结构", 1, 2, 956, 211, 255, 440, "b", "市场杠杆和买卖力量如何？"],
  ["流动性", 2, 2, 327, 540, 255, 715, "b", "市场上的资金充不充裕？"],
  ["技术面", 3, 2, 945, 535, 255, 925, "b", "当前价格趋势如何？"],
];
export function directions(): Graph {
  const {
    dimensions,
    factors,
  }: { dimensions: Dimension[]; factors: Factor[] } = JSON.parse(
    original("data/factors.json"),
  );
  const categories = ["onchain", "cex", "liquidity", "technical"];
  const records: Entry[] = roots.map(
    (r, i) =>
      [
        dimensions.find((d) => d.id === categories[i])?.name_zh ?? r[0],
        ...r.slice(1),
      ] as Entry,
  );
  const pairs: Link[] = [];
  categories.forEach((key, g) => {
    const [, , , x, y, u, v, , question] = records[g];
    let extra = 0;
    for (const f of factors.filter(
      (f) => !f.merged_into && f.dimension === key,
    )) {
      const angle = (extra + 1) * 2.4;
      const [name, level, a, b, c, d, dir] = slots[f.id] ?? [
        f.name_zh,
        0,
        x + 230 * Math.cos(angle),
        y + 132 * Math.sin(angle),
        u + 180 * Math.cos(angle),
        v + 94 * Math.sin(angle),
        "b",
      ];
      if (!slots[f.id]) extra++;
      pairs.push([g, records.length]);
      records.push([
        name,
        g,
        level,
        a,
        b,
        c,
        d,
        dir,
        records[g][0] + " · " + question,
      ]);
    }
  });
  return {
    records,
    pairs,
    four: true,
    topics: records.slice(0, roots.length).map((r) => r[0]),
  };
}
