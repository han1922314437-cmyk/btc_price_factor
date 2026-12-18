"use client";
import { useLive } from "./Live";
import Dashboard from "./Dashboard";
export default function Page() {
  const live = useLive();
  return <Dashboard detail={false} live={live} />;
}
