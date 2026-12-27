import crypto from "node:crypto";

// Node's own scrypt: nothing to compile on Hostinger
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt:${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [kind, salt, savedHash] = stored.split(":");
  if (kind !== "scrypt" || !salt || !savedHash) return false;
  const saved = Buffer.from(savedHash, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  return saved.length === derived.length && crypto.timingSafeEqual(saved, derived);
}
