// Keep primary history intact, including its original start date.
async function includeBitview(store, latest) {
  const cache = await store.loadBitview();
  if (!cache) return;
  // These cohorts use 150 days. Keep them out of the 155-day chart and percentiles.
  for (const id of ["sth_mvrv", "lth_supply"]) {
    const current = latest.factors[id];
    if (!current || !cache[id]) continue;
    const primary = await store.loadLocalSeries(id);
    const points = new Map(primary?.points || []);
    const start = primary?.points?.[0]?.[0] || "";
    current.bitview150 = Object.entries(cache[id])
      .filter(([day, value]) => day >= start && Number.isFinite(value) && !Number.isFinite(points.get(day)))
      .sort(([a], [b]) => b.localeCompare(a));
  }
  const original = store.loadLocalSeries;
  const merged = new Map();
  for (const [id, key] of [
    ["sopr", "sopr_24h"],
    ["supply_in_loss", "supply_in_loss_share"],
    ["seller_exhaustion", "seller_exhaustion"],
  ]) {
    const current = latest.factors[id];
    if (current?.value != null && current.status !== "local") continue;
    const doc = await original(id);
    const points = new Map(doc?.points || []);
    const start = doc?.points?.[0]?.[0] || "";
    for (const [day, v] of Object.entries(cache[key] || {})) {
      if (day >= start && Number.isFinite(v) && !Number.isFinite(points.get(day))) {
        points.set(day, v);
        if (!latest.factors[id]?.observation_at || day > latest.factors[id].observation_at)
          latest.factors[id] = {value:v, observation_at:day, source_id:id === "seller_exhaustion" ? "Bitview + Coinbase" : "Bitview", status:"local"};
      }
    }
    if (points.size) merged.set(id, {...doc, points:[...points].sort(([a],[b])=>a.localeCompare(b))});
  }
  store.loadLocalSeries = async id => merged.get(id) || original(id);
}
