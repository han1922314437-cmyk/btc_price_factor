"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const categories = [
  ["bear-cycles", "历史熊市周期对比", ""],
  ["bottom", "底部是否在形成", ""],
  ["recovery", "市场是否在复苏", ""],
  ["onchain", "链上与估值", "BTC 现在贵不贵？"],
  ["cex", "市场结构", "市场杠杆和买卖力量如何？"],
  ["liquidity", "流动性", "市场上的资金充不充裕？"],
  ["technical", "技术面", "当前价格趋势如何？"],
];
const pages = [["strategy", "投资策略"], ["reports", "机构研究"], ["framework", "研究框架"]];

export default function Navigation() {
  const section = usePathname().split("/")[1];
  const market = section === "factor" || section === "mayer" ||
    categories.some(([id]) => id === section);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hovered = useRef(false);

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="site-links">
      <div className="relative" ref={menu}
        onPointerEnter={e => {
          if (e.pointerType === "mouse" && !open) {
            hovered.current = true;
            setOpen(true);
          }
        }}
        onPointerLeave={e => {
          if (e.pointerType === "mouse" && !menu.current?.querySelector("a:focus")) setOpen(false);
        }}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <button ref={trigger} type="button" className="site-link"
          data-active={market} aria-expanded={open} aria-controls="market-links"
          onClick={e => {
            setOpen(!open || (e.detail > 0 && hovered.current));
            hovered.current = false;
          }}>
          市场指标
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div id="market-links" hidden={!open}>
          {categories.map(([id, label, question]) => (
            <a key={id} href={"/v2/" + id + "/"} aria-current={section === id ? "page" : undefined}>
              {label}{question && <small>{question}</small>}
            </a>
          ))}
        </div>
      </div>
      {pages.map(([id, label]) => (
        <a key={id} className="site-link" data-active={section === id}
          aria-current={section === id ? "location" : undefined} href={"/v2/" + id + "/"}>
          {label}
        </a>
      ))}
    </div>
  );
}
