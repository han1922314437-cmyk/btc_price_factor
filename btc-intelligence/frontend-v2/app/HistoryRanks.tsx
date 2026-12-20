import { printValue } from "./catalog";
import type { Point } from "./data";
import { observationDay, ranks } from "./ranks";
export default function HistoryRanks({
  id,
  unit,
  rows,
  date,
  value,
}: {
  id: string;
  unit: string;
  rows: Point[];
  date: string;
  value: number;
}) {
  const stats = ranks(id, rows, date, value);
  const all = stats.at(-1);
  const format = (v?: number) => (v == null ? "—" : printValue(v, unit));
  return (
    <details className="history-ranks">
      <summary className="font-semibold">历史分位</summary>
      {!all ? (
        <p>缺少可与当前读数对照的历史数据。</p>
      ) : (
        <>
          <p className="my-3">
            截至 {observationDay(id, date)}，当前值为 {format(value)}。
            {all.pct != null && (
              <>
                全部 {all.n.toLocaleString("en-US")} 条有效记录中，约{" "}
                {all.pct.toFixed(1)}% 的读数低于或等于当前值。
              </>
            )}
          </p>
          <div className="md:hidden">
            {stats.map((r) => (
              <details key={r.years} className="!py-3">
                <summary>
                  {r.years ? "近 " + r.years + " 年" : "全部历史"}
                  <span className="float-right">
                    {r.pct != null && <b>{r.pct.toFixed(1)}%</b>}{" "}
                    <small>{r.status}</small>
                  </span>
                </summary>
                <p>
                  {r.n ? r.first + " 至 " + r.last : "—"} · {r.n} 条
                </p>
                <dl>
                  {["最小值", "中位数", "最大值", "当前值"].map((name, i) => (
                    <div key={name} className="flex justify-between">
                      <dt>{name}</dt>
                      <dd>{format([r.min, r.median, r.max, value][i])}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </div>
          <div
            className="hidden md:block overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="历史分位对照"
          >
            <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
              <thead className="text-gray-500">
                <tr>
                  {[
                    "统计周期",
                    "样本起止日期",
                    "样本数",
                    "最小值",
                    "中位数",
                    "最大值",
                    "当前值",
                    "历史分位",
                  ].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      className="py-3 px-2 font-medium first:text-left"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.map((r) => (
                  <tr key={r.years} className="border-t border-gray-100">
                    <th scope="row" className="py-3 px-2 text-left font-medium">
                      {r.years ? "近 " + r.years + " 年" : "全部历史"}
                    </th>
                    <td className="px-2 text-gray-500">
                      {r.n ? r.first + " 至 " + r.last : "—"}
                    </td>
                    <td className="px-2">{r.n.toLocaleString("en-US")}</td>
                    {[r.min, r.median, r.max, value].map((v, i) => (
                      <td key={i} className="px-2">
                        {format(v)}
                      </td>
                    ))}
                    <td className="px-2">
                      {r.pct != null && <b>{r.pct.toFixed(1)}%</b>}
                      {r.status && <small className="ml-1">{r.status}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="block mt-3">
            {id === "ma_200w"
              ? "历史样本取每周日收盘时的比率，当前值按最新收盘价计算。"
              : id === "long_liquidation_intensity"
                ? "按 UTC 统计日归档，次日零点为统计截止时间。"
                : ""}
            各周期只统计实际观测值。历史不足时仅展示已有样本，不计算该周期分位。
          </small>
        </>
      )}
    </details>
  );
}
