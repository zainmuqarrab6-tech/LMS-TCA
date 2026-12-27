import { createServerFn } from "@tanstack/react-start";
import type { SessionUser, UserRole } from "./types";
import { dbExec, dbQuery } from "./server/db";
import {
  clearSessionCookie,
  getLinkedStudentIds,
  getSessionUser,
  hashPassword,
  requireRole,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from "./server/auth";

export const getCurrentUserFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    try {
      return await getSessionUser();
    } catch {
      return null;
    }
  },
);

export const loginFn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> => {
    const email = (data.email || "").trim().toLowerCase();
    const password = data.password || "";
    if (!email || !password) {
      return { ok: false, error: "Please enter both email and password." };
    }

    try {
      const rows = await dbQuery<{
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        phone: string | null;
        roll_no: string | null;
        class_id: number | null;
        class_name: string | null;
        stream: SessionUser["stream"];
        is_active: number;
      }>(
        `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.phone, u.roll_no, u.class_id,
                c.name AS class_name, c.stream, u.is_active
         FROM users u
         LEFT JOIN classes c ON c.id = u.class_id
         WHERE LOWER(u.email) = ?
         LIMIT 1`,
        [email],
      );

      const user = rows[0];
      if (!user || !user.is_active) {
        return { ok: false, error: "Invalid email or password." };
      }

      if (!verifyPassword(password, user.password_hash)) {
        return { ok: false, error: "Invalid email or password." };
      }

      setSessionCookie(user.id, user.role);

      return {
        ok: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          rollNo: user.roll_no,
          classId: user.class_id,
          className: user.class_name,
          stream: user.stream,
          isActive: Boolean(user.is_active),
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Database connection error";
      return {
        ok: false,
        error: `Could not connect to database. Please configure .env and run db:init. (${message})`,
      };
    }
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  clearSessionCookie();
  return { ok: true };
});

export const getDashboardSummaryFn = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser();

  let studentIds: number[] = [];
  if (user.role === "student") {
    studentIds = [user.id];
  } else if (user.role === "parent") {
    studentIds = await getLinkedStudentIds(user.id);
  }

  const [subjectRows] = await Promise.all([
    user.role === "admin"
      ? dbQuery<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM subjects")
      : user.role === "teacher"
        ? dbQuery<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM subjects WHERE teacher_id = ?", [user.id])
        : user.role === "student" && user.classId
          ? dbQuery<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM subjects WHERE class_id = ?", [user.classId])
          : studentIds.length > 0
            ? dbQuery<{ cnt: number }>(
                `SELECT COUNT(DISTINCT s.id) AS cnt FROM subjects s
                 JOIN users u ON u.class_id = s.class_id
                 WHERE u.id IN (${studentIds.map(() => "?").join(",")})`,
                studentIds,
              )
            : Promise.resolve([{ cnt: 0 }]),
  ]);

  const [{ cnt: totalStudents } = { cnt: 0 }] =
    user.role === "admin" || user.role === "teacher"
      ? await dbQuery<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' AND is_active = 1")
      : [{ cnt: 0 }];

  const [{ cnt: totalTeachers } = { cnt: 0 }] =
    user.role === "admin"
      ? await dbQuery<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'teacher' AND is_active = 1")
      : [{ cnt: 0 }];

  const [{ cnt: pendingAssignments } = { cnt: 0 }] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM assignments WHERE due_date >= NOW()",
  );

  const [{ cnt: upcomingLiveClasses } = { cnt: 0 }] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM live_classes WHERE scheduled_at >= DATE_SUB(NOW(), INTERVAL 2 HOUR)",
  );

  const [{ cnt: openDoubts } = { cnt: 0 }] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM doubt_threads WHERE status = 'open'",
  );

  let attendancePercent: number | null = null;
  let unpaidFeeTotal = 0;

  if (studentIds.length > 0) {
    const placeholders = studentIds.map(() => "?").join(",");
    const attRows = await dbQuery<{ total: number; present_like: number }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS present_like
       FROM attendance_records
       WHERE student_id IN (${placeholders})`,
      studentIds,
    );
    const total = Number(attRows[0]?.total ?? 0);
    const presentLike = Number(attRows[0]?.present_like ?? 0);
    if (total > 0) {
      attendancePercent = Math.round((presentLike / total) * 100);
    }

    const feeRows = await dbQuery<{ due: number }>(
      `SELECT COALESCE(SUM(amount - paid_amount), 0) AS due
       FROM fee_vouchers
       WHERE student_id IN (${placeholders}) AND status != 'paid'`,
      studentIds,
    );
    unpaidFeeTotal = Number(feeRows[0]?.due ?? 0);
  }

  const announcements = await dbQuery<{
    id: number;
    title: string;
    body: string;
    audience: string;
    is_pinned: number;
    author_name: string;
    created_at: string;
  }>(
    `SELECT a.id, a.title, a.body, a.audience, a.is_pinned, u.name AS author_name, a.created_at
     FROM announcements a
     JOIN users u ON u.id = a.author_id
     ORDER BY a.is_pinned DESC, a.created_at DESC
     LIMIT 4`,
  );

  const liveClasses = await dbQuery<{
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
     WHERE lc.scheduled_at >= DATE_SUB(NOW(), INTERVAL 2 HOUR)
     ORDER BY lc.scheduled_at ASC
     LIMIT 3`,
  );

  return {
    role: user.role,
    stats: {
      subjects: Number(subjectRows[0]?.cnt ?? 0),
      totalStudents: Number(totalStudents),
      totalTeachers: Number(totalTeachers),
      pendingAssignments: Number(pendingAssignments),
      upcomingLiveClasses: Number(upcomingLiveClasses),
      openDoubts: Number(openDoubts),
      attendancePercent,
      unpaidFeeTotal,
    },
    announcements: announcements.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      audience: a.audience,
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
      durationMinutes: lc.duration_minutes,
      teacherName: lc.teacher_name,
    })),
  };
});

export const adminCreateUserFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      phone?: string;
      rollNo?: string;
      classId?: number | null;
      linkedStudentId?: number | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const email = data.email.trim().toLowerCase();
    const res = await dbExec(
      `INSERT INTO users (name, email, password_hash, role, phone, roll_no, class_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.name.trim(),
        email,
        hashPassword(data.password),
        data.role,
        data.phone?.trim() || null,
        data.rollNo?.trim() || null,
        data.classId || null,
      ],
    );

    if (data.role === "parent" && data.linkedStudentId) {
      await dbExec(
        "INSERT IGNORE INTO parent_students (parent_id, student_id, relationship) VALUES (?, ?, 'Parent')",
        [res.insertId, data.linkedStudentId],
      );
    }

    return { ok: true, id: res.insertId };
  });
