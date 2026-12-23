import { byRegime } from "./regimes.mjs";
import { weaknesses } from "./comparison.mjs";
import { useEffect, useRef } from "react";
import { dimensions, median } from "./score.mjs";
import { explain } from "./rules.mjs";
import { usd, pct, num, csv } from "./format";
function Table({ head, rows }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function RegimePerformance({ result, strategy }) {
  const phases = result.phases ?? [];
  const current = phases.at(-1);
  const stats = byRegime(strategy.windows, phases);
  const match = stats.find((s) => s.name === current);
  const skipped =
    strategy.windows.length - stats.reduce((sum, s) => sum + s.n, 0);
  const goal = !!result.target;
  return (
    <div className="regime-analysis">
      <h3>不同市场环境下的表现</h3>
      <p>
        {result.market.date} ·{" "}
        {match ? (
          <>
            <b>当前行情 · {current}</b>
            {match.n ? (
              <>
                　同类入场共 {match.n} 个窗口，
                {goal ? "目标达成率" : "累计收益中位数"}为{" "}
                {pct(goal ? match.hitRate : match.gain)}，最深回撤为{" "}
                {pct(match.drawdown)}。
              </>
            ) : (
              "　没有同类入场窗口。"
            )}
            {match.n > 0 && match.n < 12 && "同类样本较少，结果仅供参考。"}
          </>
        ) : (
          "历史数据不足，无法判断当前行情。"
        )}
      </p>
      <div className="scroll">
        <table aria-label="按入场行情对比历史窗口">
          <thead>
            <tr>
              {[
                "入场行情",
                "窗口数",
                "收益中位数",
                "最深回撤",
                "正收益率",
                ...(goal ? ["达成率"] : []),
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.name} data-current={current === s.name}>
                <th scope="row">
                  {s.name}
                  {current === s.name && " · 当前"}
                </th>
                <td>{s.n}</td>
                <td data-metric="收益中位数">{pct(s.gain)}</td>
                <td data-metric="最深回撤">{pct(s.drawdown)}</td>
                <td data-metric="正收益率">{pct(s.positive)}</td>
                {goal && <td data-metric="达成率">{pct(s.hitRate)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        按入场前一天的行情分组。收益为实际退出时的累计收益，正收益率为最终赚钱的窗口占比。窗口可能重叠，分组不影响总榜或买卖规则。
        {skipped > 0 && <>另有 {skipped} 个窗口因数据不足未分组。</>}
      </p>
      <details>
        <summary>六种行情如何划分？</summary>
        <p>
          先看震荡。200 日均线较 30 天前变化不超过 ±2%，且价格偏离均线不超过
          ±10%，归为震荡。
        </p>
        <p>
          其余日期，价格在均线或以上且均线上升，归为上涨。若较最近 30
          天最高收盘价回落至少
          10%，单列为上涨中回调。价格在均线或以上但均线未升，归为反弹。
        </p>
        <p>
          价格低于均线时，均线仍在上升归为转弱，否则归为下跌。均线方向均与 30
          天前比较，转弱和反弹不代表趋势已反转。
        </p>
      </details>
    </div>
  );
}
function Method({ result }) {
  return (
    <>
      <p>
        本站 v2 · 截至 {result.dates.at(-1)}。每个指标与其他参评策略逐一比较，胜
        1 分，平 0.5 分，负 0 分，除以对手数再乘
        100。同维度等权，综合分为以下八项加权和。同分依次优先较浅回撤、较高年化。
      </p>
      <Table
        head={["维度", "权重", "计算依据"]}
        rows={dimensions.map(([s, w], i) => [
          s,
          w + "%",
          [
            "夏普、索提诺、卡玛的窗口中位数，越高越好",
            "年化中位数，越高越好",
            "最深回撤、最大本金亏损，越小越好",
            "期末严格跑赢同期纯现金的窗口比例，越高越好",
            "最长连续低于历史净值高点的天数中位数，越短越好",
            "相对同期每日等额买入的成本折价中位数，越高越好",
            "各窗口日均 BTC 仓位的平均值，空仓计零，越高越好",
            "平仓胜率与盈利金额占全部盈亏绝对金额的比例，各取窗口中位数",
          ][i],
        ])}
      />
      <p>
        持有年数乘以 12 后四舍五入到整月，从每月 1 日持有到对应月份的 1
        日，窗口重叠。年化为期末净值与本金之比的 365 / 持有天数次方减
        1。每日净值含首日交易费用和末日清仓成本。最大回撤从此前净值高点计算，本金亏损从初始资产计算，未修复天数计至期末。
      </p>
      <p>
        闲置现金假设年化 {pct(result.apr)}，按 365
        天每日复利，无赎回延迟。夏普和索提诺均用每日收益减去同期现金日收益，首日只计交易成本。
        夏普用超额日收益均值除以样本标准差，索提诺除以负超额收益平方在全部日期上的均值开方，均乘
        √365。卡玛为年化除以回撤绝对值。
      </p>
      <p>
        纯现金窗口保留在收益、风险、资金使用和跑赢现金比例中，不计风险比率和恢复天数。
        建仓成本含买入费用，期初持币按起始收盘价计入。基准从首日至清仓前一天每日等额买入，不计费。
        折价为 1
        减去建仓成本与基准成本之比。交易按完全平仓统计，含期末清仓，扣费后计算盈亏，不含现金利息。
        无有效读数显示
        —，各指标只汇总有效窗口。任一评分指标没有有效样本或参评不足两种时不排名。
      </p>
      <p>
        BTC 现货。单边费率为 0.10% 加前日波动与成交量确定的冲击系数 ×
        √订单美元金额。扣费后买币，卖出净款回到现金。回撤筛选不执行止损。相对评分随候选集合变化，不代表未来收益或盈利概率。历史修订与链上发布时间差异可能影响结果。
      </p>
    </>
  );
}
export default function Details({
  daily,
  result,
  r,
  index,
  choose,
  close,
  compare,
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  const hold = result.all.find((x) => x.id === "B1");
  const dca = result.all.find((x) => x.id === "D12");
  const baseHold = (x) => hold.windows.find((h) => h.a === x.a).end - 1;
  const custom = daily?.[r?.id];
  const w = custom ?? r?.windows[index],
    base = daily?.D12 ?? result.all.find((x) => x.id === "D12").windows[index];
  const history = r?.windows.map((x) => [
    x.start,
    x.finish,
    ...(result.target
      ? [
          x.hit ? "达标" : "到期未达标",
          x.b - x.a,
          usd((x.end - 1) * result.capital),
        ]
      : []),
    usd(x.end * result.capital),
    pct(x.growth),
    pct(-x.dd),
    num(x.sharpe),
    x.first < 0 ? "未买入" : x.first + " 天",
    x.empty + " 天",
    pct(baseHold(x)),
  ]);
  const heads = [
    "起点",
    "期末",
    ...(result.target ? ["退出原因", "持有天数", "净盈亏"] : []),
    "净值",
    "年化",
    "回撤",
    "夏普",
    "首买等待",
    "空仓",
    "同期满仓",
  ];
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <div className="row stickyTitle">
          <h2>{r?.name || "评分说明"}</h2>
          <button onClick={close}>关闭</button>
        </div>
        {!!result.target && !r && (
          <p>
            目标模式按达成率降序排列，同率依次比较达标中位天数、最深回撤、综合分。各策略独立退出，八维评分仅供参考。短期年化可能显著放大收益。
          </p>
        )}
        {!r ? (
          <Method result={result} />
        ) : r.interval ? (
          <>
            <div className="row">
              <small>
                区间排名 #{r.place} · {w.start} 至 {w.finish} · {w.b - w.a} 天
                {result.target ? (w.hit ? " · 已达标" : " · 未达标") : ""}
              </small>
              <button className="primary" onClick={compare}>
                在主图对比
              </button>
            </div>
            <p>
              期末资产 {usd(w.end * result.capital)} · 累计收益 {pct(w.end - 1)}{" "}
              · 年化收益 {pct(w.growth)} · 最大回撤 {pct(-w.dd)} · 夏普比率{" "}
              {num(w.sharpe)}
            </p>
            <p>
              交易 {w.log.length} 次 · 费用 {usd(w.fees)} · 现金利息{" "}
              {usd(w.interest)}
            </p>
            <Ledger w={w} />
            <h3>交易规则</h3>
            <Table
              head={["触发条件", "资金分配与执行", "重复规则"]}
              rows={explain(r)}
            />
          </>
        ) : (
          <>
            <div className="row">
              <small>
                {r.source} ·{" "}
                {r.place
                  ? "总榜 #" +
                    r.place +
                    " · " +
                    (result.target
                      ? "目标达成率 " + pct(r.rate)
                      : r.score.toFixed(1) + " 分")
                  : "数据不足，暂不参与排名"}
              </small>
              {w && (
                <button className="primary" onClick={compare}>
                  在主图对比
                </button>
              )}
            </div>
            <p>{r.summary}</p>
            {w && !!result.target && (
              <>
                <h3>目标净值 {usd(result.capital * (1 + result.target))}</h3>
                <p>
                  {r.hits} / {r.windows.length} 个窗口达标 · 用时中位数{" "}
                  {r.typical ?? "—"} 天 · 最快 {r.fastest ?? "—"} 天
                </p>
                <p>
                  达标前最深回撤 {r.hitDD == null ? "—" : pct(-r.hitDD)} ·
                  未达标平均收益 {pct(r.missReturn)} · 本金亏损窗口占比{" "}
                  {pct(r.lossRate)}
                </p>
                <p>
                  所选窗口 {w.start} 至 {w.finish} · {w.b - w.a} 天 ·{" "}
                  {w.hit ? "达标退出" : "到期未达标"} · 净盈亏{" "}
                  {usd((w.end - 1) * result.capital)}
                </p>
              </>
            )}
            {w && (
              <>
                <h3>执行条件与历史弱点</h3>
                <p>
                  {result.market.date} ·{" "}
                  {result.actions[r.id] ?? "执行数据不足"}
                  。按起始资产比例模拟新启动，未继承过去的交易状态。
                </p>
                {weaknesses(r, hold, dca).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </>
            )}
            {w && <RegimePerformance result={result} strategy={r} />}
            <h3>交易规则</h3>
            <Table
              head={["触发条件", "资金分配与执行", "重复规则"]}
              rows={explain(r)}
            />
            <p>
              已有仓位按运行时市值占比映射，历史成本按起点收盘价。初始现金指映射后的剩余本金。市场回撤以历史最高日收盘为基准，本金亏损以账户净值相对起始总资产计算。已有币在等待与分批策略中继续持有。
            </p>
            <p>
              信号取前日收盘，下一日收盘执行。期末清仓优先。目标调仓金额 =
              成交前总资产 × 目标仓位 − BTC
              市值，负数卖出。除首次配置和切换外，前日仓位偏差不足 1
              个百分点跳过。买入含费用，卖出扣费用，闲置现金按年化{" "}
              {pct(result.apr)} 每日复利，不追加本金。
            </p>
            {r.kind === "signal" && (
              <p>
                底部三项为亏损供应 ≥ 50%、SOPR 七日均值 &lt; 0.98、MVRV &lt;
                0.8。
                {r.g13
                  ? "底部按当天命中数判断。"
                  : "底部事件复用底部页去重记录。"}
                单日达标使用复苏八项中至少五项，正式确认直接使用复苏页事件。近
                180 日曾 MVRV &lt; 1 或近 90 日曾相对 90 日高点回撤 ≥
                20%，对应模型连续 7 日达标，在第 7 日确认。同一模型间隔超过 30
                天且需重新满足前提。缺项不推定触发。每个窗口独立开始。
                {!r.g15 &&
                  "实验室按底部、复苏、高估、跌破顺序每日最多推进一步。"}
              </p>
            )}
            <p>
              主要风险 ·{" "}
              {
                {
                  exit: "止盈前可能深跌，退出后可能持续踏空。",
                  wait:
                    r.id === "B1"
                      ? "一次投入全部现金，买入后没有现金缓冲。"
                      : "可能长期等不到买点，满仓后承担全部跌幅。",
                  signal: "链上读数可能延迟或修订，确认后仍可能下跌。",
                  reb: "月内急跌时无法及时降低仓位。",
                  ladder: "连续下跌可能提前耗尽现金。",
                  dca: "分期期间可能错过快速上涨。",
                }[r.kind]
              }
            </p>
            {w && (
              <>
                <h3>八维得分 · 全部窗口</h3>
                <p>
                  分数表示与其他参评策略相比的表现。越接近 100，该项排名越靠前。
                </p>
                <Table
                  head={["评价维度", "分数", "历史汇总"]}
                  rows={dimensions.map(([name, weight], i) => [
                    <details>
                      <summary>
                        {String(name)} {Number(weight)}%
                      </summary>
                      <p style={{ whiteSpace: "normal", maxWidth: 260 }}>
                        {
                          [
                            "承担同样的波动或回撤，收益越高越好。夏普、索提诺、卡玛等权。",
                            "将每个窗口的年化收益排序，取中间水平。",
                            "看历史最深回撤和相对本金的最大亏损，两项越小越好。",
                            "期末超过同期纯现金的窗口越多越好。持平不算跑赢。",
                            "看账户最长多久没回到前高，取持仓窗口的中位数，越短越好。",
                            "与同期每日等额买入相比，折价为正说明平均买得更便宜。",
                            "看资金平均有多少投入 BTC。仓位高得分高，也会承担更多币价波动。",
                            "比较完整平仓的胜率和盈利金额占盈亏总额的比重。只有一次期末清仓时，胜率的参考价值有限。",
                          ][i]
                        }
                      </p>
                    </details>,
                    <div className="dimension-score">
                      <span>{num(r.parts?.[i])}</span>
                      {r.parts?.[i] != null && (
                        <meter
                          aria-label={String(name)}
                          min={0}
                          max={100}
                          value={r.parts[i]}
                        />
                      )}
                    </div>,
                    [
                      "夏普 " +
                        num(r.sharpe) +
                        " · 索提诺 " +
                        num(r.sortino) +
                        " · 卡玛 " +
                        num(r.calmar),
                      "年化 " + pct(r.growth),
                      "回撤 " + pct(-r.dd) + " · 本金亏损 " + pct(r.loss),
                      "跑赢现金 " + pct(r.beatCash),
                      "最长水下期中位数 " + (r.duration ?? "—") + " 天",
                      "建仓折价 " + pct(r.entryDiscount),
                      "平均仓位 " + pct(r.utilization),
                      "胜率 " +
                        pct(r.win) +
                        " · 盈利金额占比 " +
                        pct(r.profitShare),
                    ][i],
                  ])}
                />
                <p>
                  共 {r.windows.length} 个窗口，三项比率均可计算 {r.valid}{" "}
                  个。纯现金 {r.idle} 个，未买入{" "}
                  {r.windows.filter((x) => x.first < 0).length} 个，退出后未买回{" "}
                  {r.windows.filter((x) => x.unbought).length} 个。
                </p>
                <h3>稳定性与压力测试</h3>
                <p>
                  时间留出检查 · 按起点顺序保留最后 20% 窗口，其年化中位数为{" "}
                  {pct(
                    median(
                      r.windows
                        .slice(Math.floor(r.windows.length * 0.8))
                        .map((x) => x.growth),
                    ),
                  )}
                  。这部分仍计入全榜，历史窗口有重叠。
                </p>
                {r.sensitivity && (
                  <p>
                    调仓敏感性 · 在中间起点 {r.sensitivity[0]}，偏离门槛依次设为
                    0.5、1、2 个百分点，年化分别为{" "}
                    {r.sensitivity.slice(1).map(pct).join("、")}。不影响排名。
                  </p>
                )}
                <p>按起始年份分组的年化中位数</p>
                <p>
                  {Array.from(
                    new Set<string>(r.windows.map((x) => x.start.slice(0, 4))),
                  )
                    .map(
                      (y) =>
                        y +
                        " " +
                        pct(
                          median(
                            r.windows
                              .filter((x) => x.start.startsWith(y))
                              .map((x) => x.growth),
                          ),
                        ),
                    )
                    .join("　")}
                </p>
                <p>
                  交易费用与冲击同时提高到 1.5 倍、2 倍的年化中位数分别为{" "}
                  {pct(r.mild)}、{pct(r.stress)}。双倍成本最深回撤{" "}
                  {pct(-Math.max(...r.windows.map((x) => x.stressDD)))}
                  。尚无冻结规则后的独立样本外结果。
                </p>
                <div className="row">
                  <h3>辅助分析 · 不计分</h3>
                  <select
                    value={custom ? "daily" : index}
                    onChange={(e) => choose(+e.target.value)}
                  >
                    {custom && (
                      <option value="daily">
                        {w.start} 至 {w.finish} · 自定义
                      </option>
                    )}
                    {r.windows.map((x, i) => (
                      <option key={i} value={i}>
                        {x.start} 至 {x.finish}
                      </option>
                    ))}
                  </select>
                </div>
                <Table
                  head={["维度", "所选窗口"]}
                  rows={[
                    [
                      "交易质量",
                      "成交 " +
                        w.log.length +
                        " 次 · 完整周期 " +
                        w.closed +
                        " · 胜率 " +
                        pct(w.win) +
                        " · 平均盈亏比 " +
                        num(w.payoff) +
                        " · Profit Factor " +
                        num(w.pf) +
                        " · 周期期望 " +
                        usd(w.expect),
                    ],
                    [
                      "建仓质量",
                      "平均买价 " +
                        usd(w.avg) +
                        " · 清仓前持仓成本 " +
                        usd(w.holding) +
                        " · 相对12月定投 " +
                        pct(w.avg && base.avg ? w.avg / base.avg - 1 : null) +
                        " · 低估买入占比 " +
                        pct(w.low),
                    ],
                    [
                      "资金效率",
                      "日均 BTC " +
                        pct(w.exposure) +
                        " · 现金 " +
                        pct(1 - w.exposure) +
                        " · 累计买入 " +
                        usd(w.spent) +
                        " · 总费用 " +
                        usd(w.fees) +
                        " · 现金收益 " +
                        usd(w.interest) +
                        " · 清仓前现金 " +
                        usd(w.left),
                    ],
                  ]}
                />
                <p>
                  从建仓至完全清仓为一周期，部分卖出按移动加权成本结转。平均盈亏比比较盈利与亏损周期均额，Profit
                  Factor
                  比较总额，期望为净盈亏除以周期数。平均买价含费且不计转入持仓，低估买入按前收盘低于实现价格的买入金额占比计算。
                </p>
                <Ledger w={w} />
                <div className="row">
                  <h3>历史回测表现</h3>
                  <button
                    onClick={() =>
                      csv([
                        heads,
                        ...history.map((row) =>
                          row.map((v) => String(v).replaceAll(",", "")),
                        ),
                      ])
                    }
                  >
                    导出 CSV
                  </button>
                </div>
                <Table head={heads} rows={history} />
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}

function Ledger({ w }) {
  return (
    <>
      <h3>历史交易记录</h3>
      <Table
        head={[
          "日期",
          "动作",
          "成交价",
          "订单 USD",
          "费用",
          "BTC 仓位",
          "现金",
          "净值",
        ]}
        rows={w.log.map((t) => [
          t.date,
          t.reason,
          usd(t.p),
          usd(t.amount),
          usd(t.fee),
          pct(t.w),
          usd(t.cash),
          usd(t.nav),
        ])}
      />
      {!w.log.length && <p>窗口内没有交易。</p>}
    </>
  );
}
