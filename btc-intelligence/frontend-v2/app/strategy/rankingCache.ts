import { hasDailyData } from "./dailyData.mjs";
export const ttl = 86400000;
const version = process.env.NEXT_PUBLIC_RANKING_VERSION;
const prefix = "btc:strategy:v1:";
export function readSetting(key: string, persistent = false) {
  try {
    return JSON.parse(
      (persistent ? localStorage : sessionStorage).getItem(prefix + key) ||
        "null",
    );
  } catch {
    return null;
  }
}
export function saveSetting(key: string, value: unknown, persistent = false) {
  try {
    (persistent ? localStorage : sessionStorage).setItem(
      prefix + key,
      JSON.stringify(value),
    );
    return true;
  } catch {
    return false;
  }
}
export function current(entry: any, params: string, now = Date.now()) {
  return (
    !!entry &&
    entry.version === version &&
    entry.params === params &&
    entry.saved <= now &&
    now - entry.saved < ttl &&
    !!entry.result?.all?.length &&
    hasDailyData(entry.result)
  );
}
export async function fingerprint(input: any) {
  // Ignore refresh timestamps and progress messages, include historical revisions.
  const {
    prices,
    home,
    seed,
    home_realized_price: rp,
    bottom_history: b,
    recovery: r,
  } = input;
  const data = [
    new Date().toISOString().slice(0, 10),
    prices,
    home,
    seed?.points,
    rp?.points,
    b?.start,
    b?.data,
    b?.events,
    r?.start,
    r?.data,
    r?.events,
    r?.pullback?.events,
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (!crypto.subtle) return null;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  ).join(".");
}

// Store structured clones so Float64Array NAV paths survive a reload.
export async function snapshot(entry?: any): Promise<any> {
  try {
    let id = readSetting("id");
    if (!id) {
      id = crypto.randomUUID();
      if (!saveSetting("id", id)) return null;
    }
    return await new Promise((resolve, reject) => {
      const request = indexedDB.open("btc-strategy-results", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("runs").createIndex("saved", "saved");
      request.onerror = request.onblocked = () => reject();
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("runs", "readwrite");
        const store = tx.objectStore("runs");
        const expired = store
          .index("saved")
          .openKeyCursor(IDBKeyRange.upperBound(Date.now() - ttl));
        expired.onsuccess = () => {
          const cursor = expired.result;
          if (cursor) {
            store.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
        const op = entry ? store.put({ ...entry, version }, id) : store.get(id);
        tx.oncomplete = () => resolve(op.result);
        tx.onabort = () => reject();
        db.close();
      };
    });
  } catch {
    return null;
  }
}
