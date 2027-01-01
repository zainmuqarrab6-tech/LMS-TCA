import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import * as input from "./input";
import { isInLms } from "./types";
import type { SessionUser, UserRole } from "./types";
import { dbExec, dbQuery, marks, transaction } from "./server/db";
import { JOIN_LINK, liveClassScope, ownStudentIds, subjectScope, studentClasses, taughtClassIds, weekTimes } from "./server/access";
import {
  clearSessionCookie,
  getSessionUser,
  hashPassword,
  requireRole,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from "./server/auth";
import { countOnceDb, forgetDb, tooOftenDb } from "./server/limits";
import { announcementScope } from "./server/announcements";
import { log } from "./server/logger";
import { sendPasswordResetCodeEmail } from "./server/mailer";
import { ensureMonthlyVouchers } from "./server/monthly-fees";
import { LMS_KEEPS_SCHOOL_RECORDS } from "./features";

export const getCurrentUserFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    try {
      return await getSessionUser();
    } catch (err) {
      log("error", "auth.currentUser", err);
      if (err instanceof Error && (err.name === "DbError" || err.message === "DB_NOT_READY")) {
        throw err;
      }
      return null;
    }
  },
);

let unknownUserHash = "";

export const loginFn = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; name: string } | { ok: false; error: string }> => {
    const email = String(data.email || "").trim().toLowerCase().slice(0, 160);
    const password = String(data.password || "").slice(0, 200);
    if (!email || !password) return { ok: false, error: "Please enter both email and password." };

    const forwarded = (getRequestHeader("x-forwarded-for") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const address =
      forwarded[forwarded.length - 1] || (getRequestHeader("x-real-ip") || "").trim() || "unknown";
    const pairKey = `${email}|${address}`;
    if ((await tooOftenDb(pairKey, 8)) || (await tooOftenDb(email, 40))) {
      return { ok: false, error: "Too many wrong tries. Please wait 15 minutes and try again." };
    }

    try {
      const [user] = await dbQuery<{ id: number; name: string; password_hash: string; is_active: number }>(
        "SELECT id, name, password_hash, is_active FROM users WHERE email = ? LIMIT 1",
        [email],
      );
      // An unknown address takes as long as a wrong password, so addresses cannot be guessed.
      unknownUserHash ||= hashPassword("nobody");
      const correct = verifyPassword(password, user?.password_hash ?? unknownUserHash);
      if (!user || !user.is_active || !correct) {
        await countOnceDb(pairKey);
        await countOnceDb(email);
        return { ok: false, error: "Invalid email or password." };
      }
      const isNonProd = process.env["NODE_ENV"] === "development" || process.env["NODE_ENV"] === "test";
      if (!isNonProd && input.PUBLISHED_PASSWORDS.includes(password)) {
        return { ok: false, error: "This is an old demo password. Please ask the office for a new one." };
      }
      await forgetDb(pairKey);
      await forgetDb(email);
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
    const hash = hashPassword(next);
    await dbExec("UPDATE users SET password_hash = ? WHERE id = ?", [hash, user.id]);
    setSessionCookie(user.id, hash);
    return { ok: true };
  });

function hashResetCode(userId: number, code: string): string {
  return crypto.createHash("sha256").update(`${userId}:${code.trim()}`).digest("hex");
}

function requestClientIp(): string {
  const forwarded = (getRequestHeader("x-forwarded-for") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return forwarded[forwarded.length - 1] || (getRequestHeader("x-real-ip") || "").trim() || "unknown";
}

/** Sends a 6-digit password reset code (15 min expiry, rate-limited, neutral response). */
export const requestPasswordResetFn = createServerFn({ method: "POST" })
  .validator((data: { email: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; message: string }> => {
    const email = String(data.email || "").trim().toLowerCase().slice(0, 160);
    const neutral = {
      ok: true as const,
      message: "If an active account matches that email, we have sent a 6-digit reset code. Please check your inbox and spam folder.",
    };
    if (!email || !email.includes("@")) return neutral;

    const ipKey = `pwreset-ip|${requestClientIp()}`;
    const mailKey = `pwreset-email|${email}`;
    if ((await tooOftenDb(ipKey, 10)) || (await tooOftenDb(mailKey, 5))) {
      throw new Error("Too many reset requests. Please wait 15 minutes and try again.");
    }
    await countOnceDb(ipKey);
    await countOnceDb(mailKey);

    const [user] = await dbQuery<{ id: number; name: string; is_active: number }>(
      "SELECT id, name, is_active FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (!user || !user.is_active) return neutral;

    const code = String(crypto.randomInt(100_000, 1_000_000));
    const codeHash = hashResetCode(user.id, code);
    await dbExec("DELETE FROM password_resets WHERE user_id = ?", [user.id]);
    await dbExec(
      "INSERT INTO password_resets (user_id, code_hash, expires_at, tries) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE), 0)",
      [user.id, codeHash],
    );
    // Send asynchronously so response timing does not reveal whether an email exists
    void sendPasswordResetCodeEmail(email, user.name, code);
    return neutral;
  });

/** Verifies the 6-digit reset code, changes the password, signs in, and invalidates older sessions. */
export const confirmPasswordResetFn = createServerFn({ method: "POST" })
  .validator((data: { email: string; code: string; newPassword: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; name: string }> => {
    const email = String(data.email || "").trim().toLowerCase().slice(0, 160);
    const code = String(data.code || "").replace(/\D/g, "").slice(0, 6);
    const next = input.password(data.newPassword);
    if (!email || code.length !== 6) {
      throw new Error("Please enter your email and the 6-digit code.");
    }

    const ipKey = `pwreset-confirm|${requestClientIp()}`;
    if (await tooOftenDb(ipKey, 15)) {
      throw new Error("Too many attempts. Please wait 15 minutes and try again.");
    }
    await countOnceDb(ipKey);

    const [user] = await dbQuery<{ id: number; name: string; is_active: number }>(
      "SELECT id, name, is_active FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (!user || !user.is_active) {
      throw new Error("Invalid or expired reset code.");
    }

    const [reset] = await dbQuery<{ id: number; code_hash: string; tries: number; expired: number }>(
      `SELECT id, code_hash, tries, (expires_at < NOW()) AS expired
       FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
      [user.id],
    );
    if (!reset || Number(reset.expired) === 1 || Number(reset.tries) >= 5) {
      throw new Error("Invalid or expired reset code.");
    }

    const expected = Buffer.from(reset.code_hash, "hex");
    const actual = Buffer.from(hashResetCode(user.id, code), "hex");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      await dbExec("UPDATE password_resets SET tries = tries + 1 WHERE id = ?", [reset.id]);
      throw new Error("Invalid or expired reset code.");
    }

    const hash = hashPassword(next);
    await transaction(async (tx) => {
      await dbExec("UPDATE users SET password_hash = ? WHERE id = ?", [hash, user.id], tx);
      await dbExec("DELETE FROM password_resets WHERE user_id = ?", [user.id], tx);
    });
    await forgetDb(ipKey);
    await forgetDb(`pwreset-email|${email}`);
    setSessionCookie(user.id, hash);
    return { ok: true, name: user.name };
  });

export const getDashboardSummaryFn = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser();
  const ownIds = await ownStudentIds(user);
  const studentIds = ownIds ?? [];
  // A new month's voucher must exist before access is worked out, or a late fee would not lock
  if (ownIds && ownIds.length > 0) await ensureMonthlyVouchers(ownIds).catch(() => 0);
  const access = ownIds ? await studentClasses(studentIds) : null;
  const ctx = { studentIds: ownIds, access };
  const count = async (sql: string, params: number[] = []) =>
    Number((await dbQuery<{ cnt: number }>(sql, params))[0]?.cnt ?? 0);

  const [byAssignment, byLive, news] = await Promise.all([
    subjectScope(user, "a.teacher_id", ctx),
    liveClassScope(user, ctx),
    announcementScope(user, ctx),
  ]);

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
             WHERE be.status = 'approved' AND be.payment_confirmed = 1 AND b.class_id IN (${marks(classes)})))`,
        [...classes, ...classes],
      );
    }
  } else {
    const open = access?.open ?? [];
    subjectCount =
      open.length > 0
        ? count(`SELECT COUNT(*) AS cnt FROM subjects WHERE class_id IN (${marks(open)})`, open)
        : Promise.resolve(0);
  }

  // Work that can still be handed in: until its date, or until its week of the batch ends
  const openAssignments = dbQuery<{ class_id: number; week_no: number | null; in_time: number | null }>(
    `SELECT s.class_id, w.week_no, a.due_date >= NOW() AS in_time
     FROM assignments a JOIN subjects s ON s.id = a.subject_id LEFT JOIN course_weeks w ON w.id = a.week_id
     WHERE ${byAssignment.where}`,
    byAssignment.params,
  ).then(
    (rows) =>
      rows.filter((a) => {
        if (!a.week_no) return Number(a.in_time) === 1;
        if (!access) return true;
        const week = weekTimes(access, a.class_id, a.week_no);
        return week.open && !week.over;
      }).length,
  );

  const [subjects, totalStudents, pendingAssignments, openDoubts, announcements, liveClasses] =
    await Promise.all([
      subjectCount,
      studentCount,
      openAssignments,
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
        meeting_url: string | null;
        scheduled_at: string;
        duration_minutes: number;
        teacher_name: string;
      }>(
        `SELECT lc.id, lc.title, s.name AS subject_name, lc.platform,
                ${byLive.staff ? "lc.meeting_url" : JOIN_LINK} AS meeting_url,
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
  /** The next monthly fee to pay, shown on the dashboard from a week before it is due. */
  let feeNotice: { voucherMonth: string; amountLeft: number; dueDate: string; proofStatus: string; locked: boolean } | null = null;
  let enrollments: {
    id: number;
    applicationNo: string | null;
    batchId: number;
    batchTitle: string;
    className: string;
    feeAmount: number;
    status: "pending" | "approved" | "rejected";
    paymentConfirmed: boolean;
    paymentMethod: string;
    transactionId: string | null;
    startsAt: string;
    hasStarted: boolean;
    adminNote: string | null;
    receiptNo: string | null;
    certificateNo: string | null;
  }[] = [];
  if (studentIds.length > 0) {
    const enrRows = await dbQuery<{
      id: number;
      application_no: string | null;
      batch_id: number;
      batch_title: string;
      class_name: string;
      fee_amount: string;
      status: "pending" | "approved" | "rejected";
      payment_confirmed: number;
      payment_method: string;
      transaction_id: string | null;
      starts_at: string;
      has_started: number;
      admin_note: string | null;
      receipt_no: string | null;
      certificate_no: string | null;
    }>(
      `SELECT be.id, be.application_no, be.batch_id, b.title AS batch_title, c.name AS class_name,
              b.fee_amount, be.status, be.payment_confirmed, be.payment_method, be.transaction_id,
              TIMESTAMP(b.start_date, b.start_time) AS starts_at,
              TIMESTAMP(b.start_date, b.start_time) <= NOW() AS has_started,
              be.admin_note, be.receipt_no,
              cert.certificate_no
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       LEFT JOIN certificates cert ON cert.batch_id = be.batch_id AND cert.student_id = be.student_id AND cert.status = 'issued'
       WHERE be.student_id IN (${marks(studentIds)})
       ORDER BY FIELD(be.status, 'pending', 'approved', 'rejected'), be.created_at DESC, be.id DESC`,
      studentIds,
    );
    enrollments = enrRows.map((r) => ({
      id: r.id,
      applicationNo: r.application_no,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      className: r.class_name,
      feeAmount: Number(r.fee_amount),
      status: r.status,
      paymentConfirmed: Boolean(Number(r.payment_confirmed)),
      paymentMethod: r.payment_method,
      transactionId: r.transaction_id,
      startsAt: r.starts_at,
      hasStarted: Boolean(Number(r.has_started)),
      adminNote: r.admin_note,
      receiptNo: r.receipt_no,
      certificateNo: r.certificate_no,
    }));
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
    if (LMS_KEEPS_SCHOOL_RECORDS) {
      const [next] = await dbQuery<{
        voucher_month: string;
        amount_left: string;
        due_date: string;
        proof_status: string;
      }>(
        `SELECT voucher_month, amount - paid_amount AS amount_left, due_date, proof_status
         FROM fee_vouchers
         WHERE status != 'paid' AND enrollment_id IS NOT NULL AND student_id IN (${marks(studentIds)})
         ORDER BY due_date ASC, id ASC LIMIT 1`,
        studentIds,
      );
      if (next) {
        feeNotice = {
          voucherMonth: next.voucher_month,
          amountLeft: Number(next.amount_left),
          dueDate: next.due_date,
          proofStatus: next.proof_status,
          locked: (access?.feeLockFrom.size ?? 0) > 0,
        };
      }
    }
  }

  let adminStats: {
    pendingEnrollments: number;
    openBatches: number;
    comingSoonBatches: number;
    totalCourses: number;
    totalTeachers: number;
    issuedCertificates: number;
  } | null = null;
  if (user.role === "admin") {
    const [pendingEnrollments, openBatches, comingSoonBatches, totalCourses, totalTeachers, issuedCertificates] =
      await Promise.all([
        count("SELECT COUNT(*) AS cnt FROM batch_enrollments WHERE status = 'pending'"),
        count("SELECT COUNT(*) AS cnt FROM batches WHERE is_active = 1 AND (end_date IS NULL OR end_date >= CURDATE())"),
        count("SELECT COUNT(*) AS cnt FROM batches WHERE is_active = 0"),
        count("SELECT COUNT(*) AS cnt FROM classes"),
        count("SELECT COUNT(*) AS cnt FROM users WHERE role = 'teacher' AND is_active = 1"),
        count("SELECT COUNT(*) AS cnt FROM certificates WHERE status = 'issued'"),
      ]);
    adminStats = {
      pendingEnrollments,
      openBatches,
      comingSoonBatches,
      totalCourses,
      totalTeachers,
      issuedCertificates,
    };
  }

  let continueLearning: {
    subjectId: number;
    courseName: string;
    weekLabel: string;
    lessonId: number;
    lessonTitle: string;
    positionSeconds: number;
    watchPercent: number;
    completedCount: number;
    totalOpenCount: number;
  } | null = null;

  if (user.role === "student" && access && access.open.length > 0) {
    const openClasses = access.open;
    const lessonRows = await dbQuery<{
      id: number;
      subject_id: number;
      class_id: number;
      course_name: string;
      week_no: number | null;
      chapter_title: string;
      title: string;
      position_seconds: number;
      watch_percent: number;
      completed_at: string | null;
      updated_at: string | null;
    }>(
      `SELECT l.id, l.subject_id, s.class_id, s.name AS course_name, w.week_no,
              l.chapter_title, l.title,
              COALESCE(lp.position_seconds, 0) AS position_seconds,
              COALESCE(lp.watch_percent, 0) AS watch_percent,
              lp.completed_at,
              lp.updated_at
       FROM lessons l
       JOIN subjects s ON s.id = l.subject_id
       LEFT JOIN course_weeks w ON w.id = l.week_id
       LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = ?
       WHERE s.class_id IN (${marks(openClasses)})
       ORDER BY l.sort_order ASC, l.id ASC`,
      [user.id, ...openClasses],
    );
    const openLessons = lessonRows.filter((r) => weekTimes(access, r.class_id, r.week_no).open);
    if (openLessons.length > 0) {
      const done = (r: (typeof openLessons)[number]) => Boolean(r.completed_at) || Number(r.watch_percent) >= 80;
      const completedCount = openLessons.filter(done).length;
      const inProgress = openLessons
        .filter((r) => !done(r) && (Number(r.position_seconds) > 0 || Number(r.watch_percent) > 0))
        .sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")))[0];
      const next = inProgress ?? openLessons.find((r) => !done(r)) ?? openLessons[openLessons.length - 1]!;
      continueLearning = {
        subjectId: next.subject_id,
        courseName: next.course_name,
        weekLabel: next.week_no ? `Week ${next.week_no}` : next.chapter_title,
        lessonId: next.id,
        lessonTitle: next.title,
        positionSeconds: Number(next.position_seconds),
        watchPercent: Number(next.watch_percent),
        completedCount,
        totalOpenCount: openLessons.length,
      };
    }
  }

  return {
    stats: { subjects, totalStudents, pendingAssignments, openDoubts, attendancePercent, unpaidFeeTotal },
    feeNotice,
    adminStats,
    continueLearning,
    enrollments,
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
      meetingUrl: lc.meeting_url && isInLms(lc.platform) ? "lms" : lc.meeting_url,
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
