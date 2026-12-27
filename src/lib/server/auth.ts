import crypto from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import type { SessionUser, UserRole } from "../types";
import { dbQuery } from "./db";

const SESSION_COOKIE = "tca_lms_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    if (process.env["NODE_ENV"] === "production") {
      throw new Error("JWT_SECRET environment variable is required in production.");
    }
    return "tca-lms-local-dev-only-secret";
  }
  return secret;
}

// Hash password using Node's built-in scrypt (no native compiler needed on Hostinger)
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, savedHash] = parts;
  if (!salt || !savedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(savedHash, "hex");
  const b = Buffer.from(derived, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Create a signed session token (payload.signature) using HMAC-SHA256
function signToken(userId: number, role: UserRole): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, role, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS }),
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: number; role: UserRole } | null {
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
      role?: UserRole;
      exp?: number;
    };
    if (!parsed.uid || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: parsed.uid, role: parsed.role };
  } catch {
    return null;
  }
}

export function setSessionCookie(userId: number, role: UserRole) {
  const token = signToken(userId, role);
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env["NODE_ENV"] === "production",
  });
}

export function clearSessionCookie() {
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;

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
  }>(
    `SELECT u.id, u.name, u.email, u.role, u.phone, u.roll_no, u.class_id,
            c.name AS class_name, c.stream, u.is_active
     FROM users u
     LEFT JOIN classes c ON c.id = u.class_id
     WHERE u.id = ? AND u.is_active = 1
     LIMIT 1`,
    [verified.uid],
  );

  const row = rows[0];
  if (!row) return null;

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
