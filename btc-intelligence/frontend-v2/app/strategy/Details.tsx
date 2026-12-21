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
function Method({ result }) {
  return (
    <>
      <p>
        本站 v1 · 截至 {result.dates.at(-1)}。每个指标与其他参评策略逐一比较，胜
        1 分，平 0.5 分，负 0 分，除以对手数再乘
        100。同维度等权，综合分为以下五项加权和。同分依次优先较浅回撤、较高年化。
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
            "期末盈利窗口比例，越高越好",
            "最长连续低于历史净值高点的天数中位数，越短越好",
          ][i],
        ])}
      />
      <p>
        从每月 1 日持有到约定年数后的同月 1
        日，窗口重叠。年化为期末净值与本金之比的 365 / 持有天数次方减
        1。每日净值含首日交易费用和末日清仓成本。最大回撤从此前净值高点计算，本金亏损从初始资产计算，未修复天数计至期末。
      </p>
      <p>
        现金、无风险利率和最低目标年化均为
        0%。夏普用日收益均值除以样本标准差，索提诺除以负收益平方在全部日期上的均值开方，均乘
        √365。卡玛为年化除以回撤绝对值。
      </p>
      <p>
        分母为零、无交易或数据不适用时显示
        —。无交易窗口仍计入收益、亏损、恢复和盈利比例。比率仅汇总有定义的窗口，五维任一指标无有效样本或不足两种策略时不评分。仅部分窗口建仓的策略可能因现金闲置而回撤较小。
      </p>
      <p>
        BTC 现货。单边费率为 0.10% 加前日波动与成交量确定的冲击系数 ×
        √订单美元金额。扣费后买币，卖出净款回到现金。回撤筛选不执行止损。相对评分随候选集合变化，不代表未来收益或盈利概率。历史修订与链上发布时间差异可能影响结果。
      </p>
    </>
  );
}
export default function Details({ result, r, index, choose, close, compare }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  const hold = result.all.find((x) => x.id === "B1");
  const baseHold = (x) => hold.windows.find((h) => h.a === x.a).end - 1;
  const w = r?.windows[index],
    base = result.all.find((x) => x.id === "D12").windows[index];
  const history = r?.windows.map((x) => [
    x.start,
    x.finish,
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
        {!r ? (
          <Method result={result} />
        ) : (
          <>
            <div className="row">
              <small>
                {r.source} ·{" "}
                {r.place
                  ? "总榜 #" + r.place + " · " + r.score.toFixed(1) + " 分"
                  : "数据不足，暂不参与排名"}
              </small>
              {w && (
                <button className="primary" onClick={compare}>
                  在主图对比
                </button>
              )}
            </div>
            <p>{r.summary}</p>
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
              个百分点跳过。买入含费用，卖出扣费用，现金零息，不追加本金。
            </p>
            {r.kind === "signal" && (
              <p>
                底部三项为亏损供应 ≥ 50%、SOPR 七日均值 &lt; 0.98、MVRV &lt;
                0.8。底部事件复用底部页去重记录。单日达标使用复苏八项中至少五项，正式确认直接使用复苏页事件。近
                180 日曾 MVRV &lt; 1 或近 90 日曾相对 90 日高点回撤 ≥
                20%，对应模型连续 7 日达标，在第 7 日确认。同一模型间隔超过 30
                天且需重新满足前提。缺项不推定触发。每个窗口独立开始，实验室按底部、复苏、高估、跌破顺序每日最多推进一步。
              </p>
            )}
            <p>
              主要风险 ·{" "}
              {
                {
                  exit: "止盈前可能深跌，退出后可能持续踏空。",
                  wait: "可能长期等不到买点，满仓后承担全部跌幅。",
                  signal: "链上读数可能延迟或修订，确认后仍可能下跌。",
                  reb: "月内急跌时无法及时降低仓位。",
                  ladder: "连续下跌可能提前耗尽现金。",
                  dca: "分期期间可能错过快速上涨。",
                }[r.kind]
              }
            </p>
            {w && (
              <>
                <h3>五维得分 · 全部窗口</h3>
                <Table
                  head={["评价维度", "分数", "历史汇总"]}
                  rows={dimensions.map(([name, weight], i) => [
                    name + " " + weight + "%",
                    num(r.parts?.[i]),
                    [
                      "夏普 " +
                        num(r.sharpe) +
                        " · 索提诺 " +
                        num(r.sortino) +
                        " · 卡玛 " +
                        num(r.calmar),
                      "年化 " + pct(r.growth),
                      "回撤 " + pct(-r.dd) + " · 本金亏损 " + pct(r.loss),
                      "盈利 " + pct(r.positive),
                      "最长水下期中位数 " + r.duration + " 天",
                    ][i],
                  ])}
                />
                <p>
                  共 {r.windows.length} 个窗口，三项比率均可计算 {r.valid}{" "}
                  个。未买入 {r.windows.filter((x) => x.first < 0).length}{" "}
                  个，退出后未买回 {r.windows.filter((x) => x.unbought).length}{" "}
                  个。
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
                    value={index}
                    onChange={(e) => choose(+e.target.value)}
                  >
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
