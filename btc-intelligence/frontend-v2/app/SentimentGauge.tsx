"use client";
import { useEffect, useState } from "react";
import { endpoint, parseSentiment } from "./parseSentiment";

const bands = [
  [0, 25, "#ef4444"], [25, 45, "#f97316"], [45, 55, "#eab308"],
  [55, 75, "#84cc16"], [75, 100, "#16a34a"],
] as const;

function position(value: number) {
  const angle = value * Math.PI / 100;
  return [78 - 66 * Math.cos(angle), 76 - 66 * Math.sin(angle)];
}

export default function Sentiment() {
  const [reading, setReading] = useState<ReturnType<typeof parseSentiment>>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    const urls = local ? ["/data/local/sentiment.json", endpoint] : [endpoint];
    let controller: AbortController;
    async function update() {
      let delay = 300000;
      let fresh = false;
      for (const url of urls) {
        if (!active) return;
        controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const response = await fetch(url, { cache: "no-store", signal: controller.signal });
          if (!response.ok) continue;
          const next = parseSentiment(await response.json());
          if (!next || !active) continue;
          setReading(old => old && old.time > next.time ? old : next);
          if (Date.now() - next.time < 86400000) {
            fresh = true;
            delay = Math.min(3600000, next.time + 86460000 - Date.now());
            break;
          }
        } catch {
          // Try the next source without clearing the last good reading.
        } finally {
          clearTimeout(timeout);
        }
        if (!active) return;
      }
      if (active) {
        setFailed(!fresh);
        timer = setTimeout(update, delay);
      }
    }
    update();
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, []);
  const [x, y] = position(reading?.score ?? 0);
  return (
    <div className="text-center sm:mr-8" role="group" aria-label="恐慌与贪婪指数">
      <svg width="156" height="84" viewBox="0 0 156 84" className="mx-auto">
        {bands.map(([from, to, color]) => (
          <path key={from} d={`M${position(from + 0.4)} A66 66 0 0 1 ${position(to - 0.4)}`}
            fill="none" stroke={reading ? color : "#eceef0"} strokeWidth="12" />
        ))}
        {reading && <circle cx={x} cy={y} r="6" stroke="white" strokeWidth="2" fill="#18181b" />}
        <text x="78" y="54" fontSize="26" fontWeight="700" textAnchor="middle">{reading?.score ?? "—"}</text>
        <text x="78" y="75" fontSize="13" textAnchor="middle">{reading?.label ?? (failed ? "暂不可用" : "读取中…")}</text>
      </svg>
      <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer" title={reading ? `Alternative.me · ${failed ? "上次读数 · " : ""}${reading.date}` : "Alternative.me"}>恐慌与贪婪指数</a>
    </div>
  );
}
