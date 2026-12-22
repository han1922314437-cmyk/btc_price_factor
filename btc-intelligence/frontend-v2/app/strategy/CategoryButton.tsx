import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

// Keys are the original category IDs used by the backtest.
const labels: Record<string, [string, string]> = {
  日常投资: [
    "常规投资",
    "不需要等待市场出现特殊信号，按照既定规则进行投资，例如定期定额买入、固定仓位配置或定期调整仓位。",
  ],
  市场机会增强: [
    "信号加仓",
    "平时保持一定的 BTC 仓位，当市场出现底部形成或复苏信号时，额外增加买入金额或提高持仓比例。",
  ],
  极端市场周期: [
    "等待信号买入",
    "平时保留现金，等待市场出现符合策略要求的信号后再买入 BTC。如果信号一直没有出现，则继续等待。",
  ],
};

export default function CategoryButton({
  name,
  selected,
  onSelect,
}: {
  name: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const [label, description] = labels[name] ?? [name, ""];
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const touch = useRef(false);
  const [mode, setMode] = useState<"hover" | "focus" | "touch" | null>(null);

  useEffect(() => {
    if (!mode) return;
    const outside = (event: PointerEvent) => {
      if (!button.current?.contains(event.target as Node)) setMode(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [mode]);

  useLayoutEffect(() => {
    if (!mode) return;
    const place = () => {
      const anchor = button.current!.getBoundingClientRect();
      const box = tip.current!;
      const center = anchor.left + anchor.width / 2;
      const edge = box.offsetWidth / 2 + 12;
      box.style.left =
        Math.max(edge, Math.min(document.documentElement.clientWidth - edge, center)) -
        anchor.left +
        "px";
      const navBottom =
        document.querySelector("nav")?.getBoundingClientRect().bottom ?? 0;
      box.dataset.below = String(
        anchor.top - box.offsetHeight - 8 < navBottom &&
          anchor.bottom + box.offsetHeight + 8 < innerHeight,
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [mode]);

  if (!description)
    return (
      <button type="button" aria-pressed={selected} onClick={onSelect}>
        {label}
      </button>
    );
  return (
    <button
      type="button"
      className="strategy-category"
      ref={button}
      aria-label={label}
      aria-pressed={selected}
      aria-describedby={id}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setMode("hover");
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setMode(null);
      }}
      onPointerDown={(e) => {
        touch.current = e.pointerType === "touch";
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) setMode("focus");
      }}
      onBlur={() => setMode(null)}
      onClick={(e) => {
        if (touch.current && e.detail > 0)
          setMode((m) => (m === "touch" ? null : "touch"));
        onSelect();
      }}
    >
      {label}
      <span id={id} ref={tip} role="tooltip" data-mode={mode}>
        {description}
      </span>
    </button>
  );
}
