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
    function observeStudy() {
      observer.disconnect();
      const main = frame?.contentDocument?.querySelector("main");
      if (main) observer.observe(main, { box: "border-box" });
    }
    frame.addEventListener("load", observeStudy);
    // A cached iframe can finish loading before React hydration.
    observeStudy();
    return () => {
      observer.disconnect();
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
