export type Quote = { value: number; time: number };
export function parseQuote(
  kind: "ticker" | "stats",
  raw: Record<string, unknown>,
  now: number,
): Quote {
  const field = kind === "ticker" ? raw.price : raw.open;
  const value =
    typeof field === "string" || typeof field === "number"
      ? Number(field)
      : NaN;
  const time = kind === "ticker" ? Date.parse(String(raw.time)) : now;
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    !Number.isFinite(time) ||
    time > now + 60000 ||
    now - time > 60000
  )
    throw Error("无效或过期行情");
  return { value, time };
}
