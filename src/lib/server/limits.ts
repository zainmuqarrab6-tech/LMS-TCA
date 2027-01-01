import { dbExec, dbQuery } from "./db";

const WINDOW_MS = 15 * 60_000;
const WINDOW_MINUTES = 15;
const seen = new Map<string, { count: number; since: number }>();

/** Has this happened too often in the last 15 minutes? (in-memory helper) */
export function tooOften(key: string, limit: number): boolean {
  const entry = seen.get(key);
  if (entry && Date.now() - entry.since > WINDOW_MS) seen.delete(key);
  return (seen.get(key)?.count ?? 0) >= limit;
}

export function countOnce(key: string) {
  const now = Date.now();
  if (seen.size > 5000) {
    for (const [k, v] of seen) {
      if (now - v.since > WINDOW_MS) seen.delete(k);
    }
    if (seen.size > 10_000) {
      const overflow = seen.size - 10_000;
      let removed = 0;
      for (const k of seen.keys()) {
        seen.delete(k);
        if (++removed >= overflow) break;
      }
    }
  }
  const entry = seen.get(key);
  if (entry && now - entry.since <= WINDOW_MS) entry.count++;
  else seen.set(key, { count: 1, since: now });
}

export const forget = (key: string) => void seen.delete(key);

/** Persistent MySQL-backed rate limit check (survives restarts and multiple workers). */
export async function tooOftenDb(key: string, limit: number): Promise<boolean> {
  try {
    const [row] = await dbQuery<{ hit_count: number; expired: number }>(
      `SELECT hit_count, (window_start < DATE_SUB(NOW(), INTERVAL ? MINUTE)) AS expired
       FROM rate_limits WHERE rate_key = ? LIMIT 1`,
      [WINDOW_MINUTES, key.slice(0, 220)],
    );
    if (!row || Number(row.expired) === 1) return false;
    return Number(row.hit_count) >= limit;
  } catch {
    return tooOften(key, limit);
  }
}

export async function countOnceDb(key: string): Promise<void> {
  const k = key.slice(0, 220);
  try {
    await dbExec(
      `INSERT INTO rate_limits (rate_key, hit_count, window_start)
       VALUES (?, 1, NOW())
       ON DUPLICATE KEY UPDATE
         hit_count = IF(window_start < DATE_SUB(NOW(), INTERVAL ? MINUTE), 1, hit_count + 1),
         window_start = IF(window_start < DATE_SUB(NOW(), INTERVAL ? MINUTE), NOW(), window_start)`,
      [k, WINDOW_MINUTES, WINDOW_MINUTES],
    );
  } catch {
    countOnce(key);
  }
}

export async function forgetDb(key: string): Promise<void> {
  try {
    await dbExec("DELETE FROM rate_limits WHERE rate_key = ?", [key.slice(0, 220)]);
  } catch {
    forget(key);
  }
}
