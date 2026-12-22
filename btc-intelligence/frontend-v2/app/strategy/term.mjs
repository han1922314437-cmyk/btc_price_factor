// Backtest boundaries are UTC month starts.
export function holdingMonths(years) {
  const months = Math.round(years * 12);
  return Number.isSafeInteger(months) && months > 0 ? months : 0;
}
