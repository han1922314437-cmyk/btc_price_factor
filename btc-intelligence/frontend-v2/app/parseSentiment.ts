export const endpoint = "https://api.alternative.me/fng/?limit=1";
const labels = new Map([
  ["Extreme Fear", "极度恐慌"], ["Fear", "恐慌"], ["Neutral", "中性"],
  ["Greed", "贪婪"], ["Extreme Greed", "极度贪婪"],
]);

export function parseSentiment(payload: {
  metadata?: { error?: string };
  data?: {value: string; timestamp: string; value_classification: string}[];
}, now = Date.now()) {
  const row = payload?.data?.[0];
  if (!row || payload.metadata?.error || !/^\d{1,3}$/.test(row.value)) return null;
  const score = Number(row.value), time = Number(row.timestamp) * 1000;
  const label = labels.get(row.value_classification);
  if (!label || score > 100 || !Number.isFinite(time) || time <= 0 || time > now) return null;
  return {score, label, date: new Date(time).toISOString().slice(0, 10), time};
}
