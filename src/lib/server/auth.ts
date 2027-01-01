import crypto from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import type { SessionUser, UserRole } from "../types";
import { dbQuery } from "./db";

export { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "tca_lms_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function isNonProd(): boolean {
  const env = process.env["NODE_ENV"];
  return env === "development" || env === "test";
}

function getSecret(): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    if (!isNonProd()) {
      throw new Error("JWT_SECRET environment variable is required in production.");
    }
    return "tca-lms-local-dev-only-secret";
  }
  return secret;
}

/** Changes with the password, so a new password ends every older sign-in. */
function passwordMark(passwordHash: string): string {
  return crypto.createHmac("sha256", getSecret()).update(passwordHash).digest("base64url").slice(0, 16);
}

// Create a signed session token (payload.signature) using HMAC-SHA256
function signToken(userId: number, passwordHash: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, pw: passwordMark(passwordHash), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS }),
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: number; pw: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: number;
      pw?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.pw || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: parsed.uid, pw: parsed.pw };
  } catch {
    return null;
  }
}

export function setSessionCookie(userId: number, passwordHash: string) {
  const token = signToken(userId, passwordHash);
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: !isNonProd(),
  });
}

export function clearSessionCookie() {
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;
  return getSessionUserFromToken(token);
}

export async function getSessionUserFromToken(token: string): Promise<SessionUser | null> {
  const verified = verifyToken(token);
  if (!verified) return null;

  const rows = await dbQuery<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    phone: string | null;
    roll_no: string | null;
    class_id: number | null;
    class_name: string | null;
    stream: SessionUser["stream"];
    is_active: number;
    password_hash: string;
  }>(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.phone, u.roll_no, u.class_id,
            c.name AS class_name, c.stream, u.is_active
     FROM users u
     LEFT JOIN classes c ON c.id = u.class_id
     WHERE u.id = ? AND u.is_active = 1
     LIMIT 1`,
    [verified.uid],
  );

  const row = rows[0];
  if (!row || passwordMark(row.password_hash) !== verified.pw) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    phone: row.phone,
    rollNo: row.roll_no,
    classId: row.class_id,
    className: row.class_name,
    stream: row.stream,
    isActive: Boolean(row.is_active),
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireRole(allowed: UserRole[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  return user;
}

// Helper for parent accounts to get their linked student IDs
export async function getLinkedStudentIds(parentId: number): Promise<number[]> {
  const rows = await dbQuery<{ student_id: number }>(
    "SELECT student_id FROM parent_students WHERE parent_id = ?",
    [parentId],
  );
  return rows.map((r) => r.student_id);
}
