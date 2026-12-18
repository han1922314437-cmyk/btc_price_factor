"use client";
import { useEffect } from "react";
export default function Refresh() {
  useEffect(() => {
    if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))
      return;
    let last: string | undefined;
    async function check() {
      if (document.hidden) return;
      try {
        const response = await fetch("/data/manifest.json", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const stamp = (await response.json()).generated_at;
        if (!stamp) return;
        if (last && last !== stamp) location.reload();
        last = stamp;
      } catch {}
    }
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, []);
  return null;
}
