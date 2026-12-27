const WINDOW_MS = 15 * 60_000;
const seen = new Map<string, { count: number; since: number }>();

/** Has this happened too often in the last 15 minutes? */
export function tooOften(key: string, limit: number): boolean {
  const entry = seen.get(key);
  if (entry && Date.now() - entry.since > WINDOW_MS) seen.delete(key);
  return (seen.get(key)?.count ?? 0) >= limit;
}

export function countOnce(key: string) {
  if (seen.size > 5000) seen.clear();
  const entry = seen.get(key);
  if (entry) entry.count++;
  else seen.set(key, { count: 1, since: Date.now() });
}

export const forget = (key: string) => void seen.delete(key);
