"use client";
import { useRef } from "react";

export default function BottomPage() {
  const observer = useRef<ResizeObserver | null>(null);
  return (
    <iframe
      title="底部是否在形成"
      src="/v2/bottom-study.html"
      className="block w-full border-0"
      style={{ height: 920 }}
      ref={(node) => {
        if (!node) observer.current?.disconnect();
      }}
      onLoad={(event) => {
        const frame = event.currentTarget;
        const main = frame.contentDocument?.querySelector("main");
        if (!main) return;
        observer.current?.disconnect();
        observer.current = new ResizeObserver(() => {
          frame.style.height =
            Math.ceil(main.getBoundingClientRect().height) + 2 + "px";
        });
        observer.current.observe(main);
      }}
    />
  );
}
