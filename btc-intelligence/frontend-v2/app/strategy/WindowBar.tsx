import DailyStart from "./DailyStart";
import { usd, pct } from "./format";
const options = [
  ["typical", "典型表现", "这套策略通常情况下的表现"],
  ["latest", "最近表现", "这套策略最近的表现"],
  ["best", "最佳表现", "历史上收益最好的投资周期"],
  ["worst", "最差表现", "历史上收益最差的投资周期"],
  ["drawdown", "最大回撤", "历史上投资过程最艰难的时期"],
  ["custom", "自定义区间", "选择任意有效历史日期开始回测"],
];
export default function WindowBar({
  result,
  main,
  index,
  choose,
  mode,
  switchMode,
  daily,
  stale,
  onRun,
}) {
  const { capital, target } = result;
  const w = daily?.[main.id] ?? main.windows[index],
    n = main.windows.length;
  const hits = main.windows.filter((x) => x.hit).length;
  const tips = {
    typical: target
      ? hits
        ? "达标用时最接近中位数，仅统计达标窗口"
        : "期末收益率最接近全部窗口中位数"
      : "年化收益率最接近历史中位数的真实回测窗口",
    latest: "具备完整回测期限的最近起点",
    best: target
      ? hits
        ? "达标用时最短"
        : "期末收益率最高"
      : "年化收益率最高",
    worst: target
      ? hits === n
        ? "全部达标，用时最长"
        : "未达标窗口中期末收益率最低"
      : "年化收益率最低",
    drawdown: "历史上资产回撤幅度最大的回测窗口",
    custom: "选择任意有效历史日期开始回测",
  };
  const signed = (v, fmt) => (v > 0 ? "+" : "") + fmt(v);
  const metrics = w
    ? [
        ["初始资产", usd(capital)],
        ["期末资产", usd(w.end * capital)],
        ...(target
          ? [
              ["净盈利", signed((w.end - 1) * capital, usd)],
              ["持有天数", w.b - w.a + " 天"],
              ["达标状态", w.hit ? "已达标" : "未达标"],
            ]
          : [
              ["累计收益率", signed(w.end - 1, pct)],
              ["年化收益率", signed(w.growth, pct)],
              ["最大回撤", pct(-w.dd)],
            ]),
      ]
    : [];
  return (
    <div className="window-bar">
      <div className="window-switch" role="group" aria-label="历史窗口选择">
        {options.map(([id, label, tip]) => (
          <button
            type="button"
            key={id}
            title={target ? tips[id] : tip}
            aria-pressed={mode === id}
            onClick={() => switchMode(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="window-dates">
        {mode === "custom" ? (
          <DailyStart
            result={result}
            windowData={w}
            onRun={onRun}
            stale={stale}
          />
        ) : (
          <>
            <select
              aria-label="回测区间"
              value={index}
              onChange={(e) => choose(+e.target.value)}
            >
              {main.windows.map((x, i) => (
                <option key={x.start} value={i}>
                  {x.start} 至 {x.finish}
                </option>
              ))}
            </select>
            <small>共 {n} 个回测窗口</small>
          </>
        )}
        {!daily && !!target && (
          <small>
            整体目标达成率 {pct(hits / n)}（{hits}/{n}）
          </small>
        )}
      </div>
      {(mode !== "custom" || !w) && (
        <small aria-live="polite">
          {mode !== "custom" && !!target && !hits && "历史窗口均未达标 · "}
          {w ? tips[mode] : "暂无有效窗口"}
          {target ? "。各策略从同一天开始，独立达标退出。" : "。"}
        </small>
      )}
      <dl>
        {metrics.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
