import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import * as input from "./input";
import type { SessionUser, UserRole } from "./types";
import { dbExec, dbQuery, marks, transaction } from "./server/db";
import { ownStudentIds, subjectScope, studentClasses, taughtClassIds } from "./server/access";
import {
  clearSessionCookie,
  getSessionUser,
  hashPassword,
  requireRole,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from "./server/auth";
import { announcementScope } from "./server/announcements";

export const getCurrentUserFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    try {
      return await getSessionUser();
    } catch {
      return null;
    }
  },
);

/** Passwords that were printed in the first version of this project: anybody could know them. */
const PUBLISHED_PASSWORDS = ["Academy123!", "Teacher123!", "Student123!", "Parent123!", "ChangeMe123!"];

const FAIL_WINDOW_MS = 15 * 60_000;
const failures = new Map<string, { count: number; since: number }>();

function tooManyFailures(key: string, limit: number): boolean {
  const entry = failures.get(key);
  if (entry && Date.now() - entry.since > FAIL_WINDOW_MS) failures.delete(key);
  return (failures.get(key)?.count ?? 0) >= limit;
}

function countFailure(key: string) {
  if (failures.size > 5000) failures.clear();
  const entry = failures.get(key);
  if (entry) entry.count++;
  else failures.set(key, { count: 1, since: Date.now() });
}

let unknownUserHash = "";

export const loginFn = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; name: string } | { ok: false; error: string }> => {
    const email = String(data.email || "").trim().toLowerCase().slice(0, 160);
    const password = String(data.password || "").slice(0, 200);
    if (!email || !password) return { ok: false, error: "Please enter both email and password." };

    const address = (getRequestHeader("x-forwarded-for") || "").split(",")[0]!.trim();
    const pairKey = `${email}|${address}`;
    if (tooManyFailures(pairKey, 8) || tooManyFailures(email, 40)) {
      return { ok: false, error: "Too many wrong tries. Please wait 15 minutes and try again." };
    }

    try {
      const [user] = await dbQuery<{ id: number; name: string; password_hash: string; is_active: number }>(
        "SELECT id, name, password_hash, is_active FROM users WHERE LOWER(email) = ? LIMIT 1",
        [email],
      );
      // An unknown address takes as long as a wrong password, so addresses cannot be guessed.
      unknownUserHash ||= hashPassword("nobody");
      const correct = verifyPassword(password, user?.password_hash ?? unknownUserHash);
      if (!user || !user.is_active || !correct) {
        countFailure(pairKey);
        countFailure(email);
        return { ok: false, error: "Invalid email or password." };
      }
      if (process.env["NODE_ENV"] === "production" && PUBLISHED_PASSWORDS.includes(password)) {
        return { ok: false, error: "This is an old demo password. Please ask the office for a new one." };
      }
      failures.delete(pairKey);
      failures.delete(email);
      setSessionCookie(user.id, user.password_hash);
      return { ok: true, name: user.name };
    } catch (err) {
      console.error("[lms login]", err);
      return { ok: false, error: "The LMS is not available right now. Please try again in a minute." };
    }
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  clearSessionCookie();
  return { ok: true };
});

export const changeMyPasswordFn = createServerFn({ method: "POST" })
  .validator((data: { current: string; next: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const next = input.password(data.next);
    const [row] = await dbQuery<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [
      user.id,
    ]);
    if (!row || !verifyPassword(String(data.current || ""), row.password_hash)) {
      throw new Error("The current password is not correct.");
    }
    if (PUBLISHED_PASSWORDS.includes(next)) throw new Error("Please choose another password.");
    const hash = hashPassword(next);
    await dbExec("UPDATE users SET password_hash = ? WHERE id = ?", [hash, user.id]);
    setSessionCookie(user.id, hash);
    return { ok: true };
  });

export const getDashboardSummaryFn = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser();
  const studentIds = (await ownStudentIds(user)) ?? [];
  const count = async (sql: string, params: number[] = []) =>
    Number((await dbQuery<{ cnt: number }>(sql, params))[0]?.cnt ?? 0);

  const byAssignment = await subjectScope(user, "a.teacher_id");
  const byLive = await subjectScope(user, "lc.teacher_id");
  const news = await announcementScope(user);

  let subjectCount: Promise<number>;
  let studentCount = Promise.resolve(0);
  if (user.role === "admin") {
    subjectCount = count("SELECT COUNT(*) AS cnt FROM subjects");
    studentCount = count("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' AND is_active = 1");
  } else if (user.role === "teacher") {
    subjectCount = count("SELECT COUNT(*) AS cnt FROM subjects WHERE teacher_id = ?", [user.id]);
    const classes = (await taughtClassIds(user)) ?? [];
    if (classes.length > 0) {
      studentCount = count(
        `SELECT COUNT(*) AS cnt FROM users u WHERE u.role = 'student' AND u.is_active = 1
           AND (u.class_id IN (${marks(classes)}) OR u.id IN (
             SELECT be.student_id FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
             WHERE be.status = 'approved' AND b.class_id IN (${marks(classes)})))`,
        [...classes, ...classes],
      );
    }
  } else {
    const { mine } = await studentClasses(studentIds);
    subjectCount =
      mine.length > 0
        ? count(`SELECT COUNT(*) AS cnt FROM subjects WHERE class_id IN (${marks(mine)})`, mine)
        : Promise.resolve(0);
  }

  const [subjects, totalStudents, pendingAssignments, openDoubts, announcements, liveClasses] =
    await Promise.all([
      subjectCount,
      studentCount,
      count(
        `SELECT COUNT(*) AS cnt FROM assignments a JOIN subjects s ON s.id = a.subject_id
         WHERE a.due_date >= NOW() AND ${byAssignment.where}`,
        byAssignment.params,
      ),
      user.role === "admin" || user.role === "teacher"
        ? count(
            `SELECT COUNT(*) AS cnt FROM doubt_threads dt JOIN subjects s ON s.id = dt.subject_id
             WHERE dt.status = 'open' ${user.role === "teacher" ? "AND s.teacher_id = ?" : ""}`,
            user.role === "teacher" ? [user.id] : [],
          )
        : 0,
      dbQuery<{
        id: number;
        title: string;
        body: string;
        is_pinned: number;
        author_name: string;
        created_at: string;
      }>(
        `SELECT a.id, a.title, a.body, a.is_pinned, u.name AS author_name, a.created_at
         FROM announcements a JOIN users u ON u.id = a.author_id
         WHERE ${news.where}
         ORDER BY a.is_pinned DESC, a.created_at DESC, a.id DESC LIMIT 4`,
        news.params,
      ),
      dbQuery<{
        id: number;
        title: string;
        subject_name: string;
        platform: string;
        meeting_url: string;
        scheduled_at: string;
        duration_minutes: number;
        teacher_name: string;
      }>(
        `SELECT lc.id, lc.title, s.name AS subject_name, lc.platform, lc.meeting_url,
                lc.scheduled_at, lc.duration_minutes, u.name AS teacher_name
         FROM live_classes lc
         JOIN subjects s ON s.id = lc.subject_id
         JOIN users u ON u.id = lc.teacher_id
         WHERE DATE_ADD(lc.scheduled_at, INTERVAL lc.duration_minutes MINUTE) >= NOW()
           AND ${byLive.where}
         ORDER BY lc.scheduled_at ASC LIMIT 3`,
        byLive.params,
      ),
    ]);

  let attendancePercent: number | null = null;
  let unpaidFeeTotal = 0;
  if (studentIds.length > 0) {
    const [att] = await dbQuery<{ total: number; present_like: number }>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(status IN ('present', 'late')), 0) AS present_like
       FROM attendance_records WHERE student_id IN (${marks(studentIds)})`,
      studentIds,
    );
    if (Number(att?.total) > 0) {
      attendancePercent = Math.round((Number(att!.present_like) / Number(att!.total)) * 100);
    }
    const [fee] = await dbQuery<{ due: string }>(
      `SELECT COALESCE(SUM(amount - paid_amount), 0) AS due FROM fee_vouchers
       WHERE status != 'paid' AND student_id IN (${marks(studentIds)})`,
      studentIds,
    );
    unpaidFeeTotal = Number(fee?.due ?? 0);
  }

  return {
    stats: { subjects, totalStudents, pendingAssignments, openDoubts, attendancePercent, unpaidFeeTotal },
    announcements: announcements.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      isPinned: Boolean(a.is_pinned),
      authorName: a.author_name,
      createdAt: a.created_at,
    })),
    liveClasses: liveClasses.map((lc) => ({
      id: lc.id,
      title: lc.title,
      subjectName: lc.subject_name,
      platform: lc.platform,
      meetingUrl: lc.meeting_url,
      scheduledAt: lc.scheduled_at,
      durationMinutes: Number(lc.duration_minutes),
      teacherName: lc.teacher_name,
    })),
  };
});

export interface UserForm {
  /** Left out for a new account. */
  id?: number | null;
  name: string;
  email: string;
  /** For an existing account: empty keeps the old password. */
  password?: string;
  role: UserRole;
  phone?: string;
  rollNo?: string;
  classId?: number | null;
  isActive?: boolean;
  /** For parents: all children of this account. */
  childIds?: number[];
}

export const saveUserFn = createServerFn({ method: "POST" })
  .validator((data: UserForm) => data)
  .handler(async ({ data }) => {
    const admin = await requireRole(["admin"]);
    const userId = data.id ? input.id(data.id, "the account") : null;
    const name = input.text(data.name, "the name", 120);
    const email = input.email(data.email);
    const phone = input.optionalText(data.phone, "The phone number", 40);
    const role = input.oneOf(data.role, "the role", ["admin", "teacher", "student", "parent"] as const);
    const rollNo = role === "student" ? input.optionalText(data.rollNo, "The roll number", 40) : null;
    const classId = role === "student" && data.classId ? input.id(data.classId, "the class") : null;
    const isActive = data.isActive === false ? 0 : 1;
    const childIds =
      role === "parent" ? [...new Set((data.childIds ?? []).map((c) => input.id(c, "the student")))] : [];
    const hash = userId && !data.password ? null : hashPassword(input.password(data.password));

    if (userId === admin.id && (role !== "admin" || !isActive)) {
      throw new Error("You cannot close your own admin account.");
    }

    try {
      return await transaction(async (tx) => {
        let savedId = userId;
        if (savedId) {
          const [before] = await dbQuery<{ role: UserRole }>("SELECT role FROM users WHERE id = ?", [savedId], tx);
          if (!before) throw new Error("This account was not found.");
          // Marks, fees and attendance hang on a student account; another role would hide them.
          if (before.role !== role) throw new Error("The role of an account cannot be changed.");
          await dbExec(
            `UPDATE users SET name = ?, email = ?, phone = ?, roll_no = ?, class_id = ?, is_active = ?,
                    password_hash = COALESCE(?, password_hash) WHERE id = ?`,
            [name, email, phone, rollNo, classId, isActive, hash, savedId],
            tx,
          );
        } else {
          const res = await dbExec(
            "INSERT INTO users (name, email, password_hash, role, phone, roll_no, class_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [name, email, hash, role, phone, rollNo, classId],
            tx,
          );
          savedId = res.insertId;
        }
        if (role === "parent") {
          await dbExec("DELETE FROM parent_students WHERE parent_id = ?", [savedId], tx);
          for (const child of childIds) {
            const [student] = await dbQuery("SELECT id FROM users WHERE id = ? AND role = 'student'", [child], tx);
            if (!student) throw new Error("One of the chosen students was not found.");
            await dbExec("INSERT INTO parent_students (parent_id, student_id) VALUES (?, ?)", [savedId, child], tx);
          }
        }
        if (userId === admin.id && hash) setSessionCookie(admin.id, hash);
        return { ok: true, id: savedId };
      });
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error("Another account already uses this e-mail address.");
      }
      throw err;
    }
  });
