import { useState } from "react";
import { bounds, endDate, dailyWindow } from "./dailyWindow.mjs";
import { holdingMonths } from "./term.mjs";

export default function DailyStart({ result, windowData, onRun, stale }) {
  const [date, setDate] = useState(windowData.start);
  const [error, setError] = useState("");
  const months = holdingMonths(result.years);
  const { min, max } = bounds(result.dates, months);
  const valid = date >= min && date <= max;
  const finish = valid ? endDate(date, months) : "";
  return (
    <form
      className="daily-start"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || stale) return;
        try {
          onRun(date, dailyWindow(result, date));
          setError("");
        } catch (e) {
          setError(e instanceof Error ? e.message : "回测失败");
        }
      }}
    >
      <label>
        开始日期
        <input
          type="date"
          required
          min={min}
          max={max}
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setError("");
          }}
        />
      </label>
      <span>
        {result.target ? "最晚结束" : "结束日期"}　{finish || "—"}
      </span>
      <button type="submit" disabled={!valid || stale}>
        运行回测
      </button>
      {(!valid || error || stale) && (
        <small role="status">
          {error ||
            (stale ? "请先更新顶部回测配置" : "可选日期 " + min + " 至 " + max)}
        </small>
      )}
    </form>
  );
}
