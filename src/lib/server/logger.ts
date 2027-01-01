export type LogLevel = "info" | "warn" | "error";

export function log(
  level: LogLevel,
  scope: string,
  errOrMsg: unknown,
  ctx?: Record<string, unknown>,
): void {
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    scope,
  };
  if (errOrMsg instanceof Error) {
    entry["message"] = errOrMsg.message;
    const code = (errOrMsg as { code?: unknown }).code;
    if (typeof code === "string" || typeof code === "number") entry["code"] = code;
    if (level === "error" && errOrMsg.stack) {
      entry["stack"] = errOrMsg.stack.split("\n").slice(0, 6).join(" | ");
    }
  } else {
    entry["message"] = String(errOrMsg ?? "");
  }
  if (ctx) {
    for (const [k, v] of Object.entries(ctx)) {
      if (v !== undefined) entry[k] = v;
    }
  }
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
