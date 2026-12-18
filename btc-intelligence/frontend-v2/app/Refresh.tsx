"use client";
import { useEffect } from "react";
export default function Refresh({ version }: { version?: string }) {
  useEffect(() => {
    if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))
      return;
    let last = version;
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
    const id = setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [version]);
  return null;
}
