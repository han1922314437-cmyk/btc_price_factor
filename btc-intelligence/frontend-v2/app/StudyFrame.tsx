"use client";
import { useEffect, useRef } from "react";

export default function StudyFrame({
  title,
  src,
}: {
  title: string;
  src: string;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      frame.style.height =
        Math.ceil(entry.target.getBoundingClientRect().height) + 2 + "px";
    });
    // Same-origin study documents do not inherit the Dashboard CSS variables.
    function syncSpacing() {
      const root = frame?.contentDocument?.documentElement;
      if (!root) return;
      const theme = getComputedStyle(document.body);
      for (const key of ["--gap", "--pad", "--section", "--margin"]) {
        root.style.setProperty(key, theme.getPropertyValue(key));
      }
    }
    window.addEventListener("resize", syncSpacing);
    function observeStudy() {
      syncSpacing();
      observer.disconnect();
      const main = frame?.contentDocument?.querySelector("main");
      if (main) observer.observe(main, { box: "border-box" });
    }
    frame.addEventListener("load", observeStudy);
    // A cached iframe can finish loading before React hydration.
    observeStudy();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncSpacing);
      frame.removeEventListener("load", observeStudy);
    };
  }, []);
  return (
    <iframe
      ref={frameRef}
      title={title}
      src={src}
      className="block w-full border-0"
      style={{ minHeight: "70vh" }}
    />
  );
}
