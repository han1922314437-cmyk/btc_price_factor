import { useEffect, useId, useRef, useState } from "react";

const options = ["100", "10", "20", "30", "40", "50", "custom"];
const label = (value: string) =>
  value === "100" ? "不限" : value === "custom" ? "自定义" : "≤ " + value + "%";

export default function DrawdownFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function focus(index: number) {
    const n = options.length;
    items.current[(index + n) % n]?.focus({ preventScroll: true });
  }
  function show() {
    setOpen(true);
    requestAnimationFrame(() => {
      if (trigger.current?.getAttribute("aria-expanded") === "true")
        focus(options.indexOf(value));
    });
  }
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div
      ref={root}
      className="drawdown-filter"
      data-open={open}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        type="button"
        className="dd-trigger"
        ref={trigger}
        data-active={value !== "100"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close() : show())}
        onMouseDown={(e) => {
          if (open) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
          }
        }}
      >
        最大回撤
        <span aria-hidden="true" className="dd-line" />
        <b>{label(value)}</b>
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="M3.5 5.75 8 10.25l4.5-4.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div
        role="listbox"
        id={id}
        aria-label="最大回撤"
        className="dd-menu"
        aria-hidden={!open}
      >
        {options.map((option, index) => (
          <button
            type="button"
            key={option}
            role="option"
            tabIndex={-1}
            ref={(node) => {
              items.current[index] = node;
            }}
            aria-selected={option === value}
            onClick={() => {
              onChange(option);
              close();
            }}
            onKeyDown={(e) => {
              const next = {
                ArrowDown: index + 1,
                ArrowUp: index - 1,
                Home: 0,
                End: options.length - 1,
              }[e.key];
              if (next != null) {
                e.preventDefault();
                focus(next);
              }
            }}
          >
            {label(option)}
            {option === value && (
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
              >
                <path
                  d="m2 8 4 4 8-8"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
