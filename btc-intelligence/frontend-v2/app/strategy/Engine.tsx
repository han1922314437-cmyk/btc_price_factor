"use client";
import { useEffect, useState } from "react";
export default function Engine() {
  const [error, fail] = useState(false);
  useEffect(() => {
    // The existing strategy scripts resolve JSON and archive links against the site root.
    const base = document.createElement("base");
    base.href = "/";
    document.head.prepend(base);
    let active = true;
    async function start() {
      for (const name of [
        "axes",
        "pareto",
        "drawdown",
        "replay",
        "strategy",
        "lab",
      ]) {
        if (!active) return;
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = name === "strategy" ? "/js/strategy.js?v=guide2" : "/js/" + name + ".js";
          s.onload = () => resolve();
          s.onerror = reject;
          document.body.append(s);
        });
      }
      if (active)
        document.querySelector<HTMLButtonElement>("[data-lab=goals]")?.click();
    }
    start().catch(() => fail(true));
    return () => {
      active = false;
      base.remove();
    };
  }, []);
  return error ? (
    <p>
      研究模块加载失败。<a href="/#drawdown">打开原版策略研究 ↗</a>
    </p>
  ) : null;
}
