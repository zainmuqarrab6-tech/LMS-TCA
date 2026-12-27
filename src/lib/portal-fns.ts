import { createServerFn } from "@tanstack/react-start";
import type {
  AnnouncementItem,
  AttendanceRow,
  DoubtMessageItem,
  DoubtThreadItem,
  ExamMarkRow,
  FeeVoucherRow,
  LiveClassItem,
  SessionUser,
} from "./types";
import { dbExec, dbQuery } from "./server/db";
import { getLinkedStudentIds, requireRole, requireUser } from "./server/auth";

// Helper to resolve which student IDs the current user is allowed to view
async function resolveScopedStudentIds(user: SessionUser): Promise<number[] | null> {
  if (user.role === "admin" || user.role === "teacher") return null; // null = unrestricted
  if (user.role === "student") return [user.id];
  return await getLinkedStudentIds(user.id);
}

// -------- Attendance --------

export const getAttendanceFn = createServerFn({ method: "GET" })
  .validator((input: { date?: string; classId?: number | null }) => input)
  .handler(async ({ data }): Promise<AttendanceRow[]> => {
    const user = await requireUser();
    const scoped = await resolveScopedStudentIds(user);
    if (scoped && scoped.length === 0) return [];

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (scoped) {
      conditions.push(`ar.student_id IN (${scoped.map(() => "?").join(",")})`);
      params.push(...scoped);
    }
    if (data.date) {
      conditions.push("ar.attendance_date = ?");
      params.push(data.date);
    }
    if (data.classId) {
      conditions.push("ar.class_id = ?");
      params.push(data.classId);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = await dbQuery<{
      id: number;
      student_id: number;
      student_name: string;
      roll_no: string | null;
      class_id: number;
      class_name: string;
      attendance_date: string;
      status: AttendanceRow["status"];
      remarks: string | null;
    }>(
      `SELECT ar.*, u.name AS student_name, u.roll_no, c.name AS class_name
       FROM attendance_records ar
       JOIN users u ON u.id = ar.student_id
       JOIN classes c ON c.id = ar.class_id
       ${where}
       ORDER BY ar.attendance_date DESC, u.name ASC
       LIMIT 200`,
      params,
    );

    return rows.map((r) => ({
      id: r.id,
      studentId: r.student_id,
      studentName: r.student_name,
      rollNo: r.roll_no,
      classId: r.class_id,
      className: r.class_name,
      attendanceDate: String(r.attendance_date).slice(0, 10),
      status: r.status,
      remarks: r.remarks,
    }));
  });

export const markAttendanceFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      studentId: number;
      classId: number;
      attendanceDate: string;
      status: AttendanceRow["status"];
      remarks?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    await dbExec(
      `INSERT INTO attendance_records (student_id, class_id, attendance_date, status, remarks, marked_by)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         status = VALUES(status),
         remarks = VALUES(remarks),
         marked_by = VALUES(marked_by)`,
      [data.studentId, data.classId, data.attendanceDate, data.status, data.remarks?.trim() || null, user.id],
    );
    return { ok: true };
  });

// -------- Exam Marks & Results --------

export const getExamMarksFn = createServerFn({ method: "GET" }).handler(async (): Promise<ExamMarkRow[]> => {
  const user = await requireUser();
  const scoped = await resolveScopedStudentIds(user);
  if (scoped && scoped.length === 0) return [];

  const where = scoped ? `WHERE em.student_id IN (${scoped.map(() => "?").join(",")})` : "";
  const params = scoped ?? [];

  const rows = await dbQuery<{
    id: number;
    student_id: number;
    student_name: string;
    roll_no: string | null;
    subject_id: number;
    subject_name: string;
    exam_title: string;
    total_marks: number;
    obtained_marks: number;
    exam_date: string;
    remarks: string | null;
  }>(
    `SELECT em.*, u.name AS student_name, u.roll_no, s.name AS subject_name
     FROM exam_marks em
     JOIN users u ON u.id = em.student_id
     JOIN subjects s ON s.id = em.subject_id
     ${where}
     ORDER BY em.exam_date DESC, s.name ASC
     LIMIT 200`,
    params,
  );

  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    rollNo: r.roll_no,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    examTitle: r.exam_title,
    totalMarks: Number(r.total_marks),
    obtainedMarks: Number(r.obtained_marks),
    examDate: String(r.exam_date).slice(0, 10),
    remarks: r.remarks,
  }));
});

export const addExamMarkFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      studentId: number;
      subjectId: number;
      examTitle: string;
      totalMarks: number;
      obtainedMarks: number;
      examDate: string;
      remarks?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    await dbExec(
      `INSERT INTO exam_marks (student_id, subject_id, exam_title, total_marks, obtained_marks, exam_date, remarks, entered_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.studentId,
        data.subjectId,
        data.examTitle.trim(),
        Number(data.totalMarks),
        Number(data.obtainedMarks),
        data.examDate,
        data.remarks?.trim() || null,
        user.id,
      ],
    );
    return { ok: true };
  });

// -------- Fee Vouchers --------

export const getFeeVouchersFn = createServerFn({ method: "GET" }).handler(async (): Promise<FeeVoucherRow[]> => {
  const user = await requireUser();
  if (user.role === "teacher") return []; // Teachers do not manage student fee records
  const scoped = await resolveScopedStudentIds(user);
  if (scoped && scoped.length === 0) return [];

  const where = scoped ? `WHERE fv.student_id IN (${scoped.map(() => "?").join(",")})` : "";
  const params = scoped ?? [];

  const rows = await dbQuery<{
    id: number;
    student_id: number;
    student_name: string;
    roll_no: string | null;
    class_name: string | null;
    voucher_month: string;
    amount: number;
    due_date: string;
    status: FeeVoucherRow["status"];
    paid_amount: number;
    paid_at: string | null;
  }>(
    `SELECT fv.*, u.name AS student_name, u.roll_no, c.name AS class_name
     FROM fee_vouchers fv
     JOIN users u ON u.id = fv.student_id
     LEFT JOIN classes c ON c.id = u.class_id
     ${where}
     ORDER BY fv.due_date DESC
     LIMIT 200`,
    params,
  );

  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    rollNo: r.roll_no,
    className: r.class_name ?? undefined,
    voucherMonth: r.voucher_month,
    amount: Number(r.amount),
    dueDate: String(r.due_date).slice(0, 10),
    status: r.status,
    paidAmount: Number(r.paid_amount),
    paidAt: r.paid_at,
  }));
});

export const createFeeVoucherFn = createServerFn({ method: "POST" })
  .validator(
    (input: { studentId: number; voucherMonth: string; amount: number; dueDate: string }) => input,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    await dbExec(
      `INSERT INTO fee_vouchers (student_id, voucher_month, amount, due_date, status, paid_amount)
       VALUES (?, ?, ?, ?, 'unpaid', 0)
       ON DUPLICATE KEY UPDATE amount = VALUES(amount), due_date = VALUES(due_date)`,
      [data.studentId, data.voucherMonth.trim(), Number(data.amount), data.dueDate],
    );
    return { ok: true };
  });

export const markFeePaidFn = createServerFn({ method: "POST" })
  .validator((input: { voucherId: number; paidAmount: number; status: "paid" | "partial" | "unpaid" }) => input)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    await dbExec(
      `UPDATE fee_vouchers
       SET status = ?, paid_amount = ?, paid_at = ${data.status === "paid" ? "NOW()" : "NULL"}
       WHERE id = ?`,
      [data.status, Number(data.paidAmount), data.voucherId],
    );
    return { ok: true };
  });

// -------- Live Classes (Zoom / Google Meet) --------

export const getLiveClassesFn = createServerFn({ method: "GET" }).handler(async (): Promise<LiveClassItem[]> => {
  await requireUser();
  const rows = await dbQuery<{
    id: number;
    subject_id: number;
    subject_name: string;
    class_id: number;
    class_name: string;
    teacher_id: number;
    teacher_name: string;
    title: string;
    platform: LiveClassItem["platform"];
    meeting_url: string;
    meeting_id: string | null;
    scheduled_at: string;
    duration_minutes: number;
  }>(
    `SELECT lc.*, s.name AS subject_name, s.class_id, c.name AS class_name, u.name AS teacher_name
     FROM live_classes lc
     JOIN subjects s ON s.id = lc.subject_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = lc.teacher_id
     ORDER BY lc.scheduled_at DESC
     LIMIT 100`,
  );

  return rows.map((r) => ({
    id: r.id,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    classId: r.class_id,
    className: r.class_name,
    teacherId: r.teacher_id,
    teacherName: r.teacher_name,
    title: r.title,
    platform: r.platform,
    meetingUrl: r.meeting_url,
    meetingId: r.meeting_id,
    scheduledAt: r.scheduled_at,
    durationMinutes: Number(r.duration_minutes),
  }));
});

export const createLiveClassFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      subjectId: number;
      title: string;
      platform: LiveClassItem["platform"];
      meetingUrl: string;
      meetingId?: string;
      scheduledAt: string;
      durationMinutes: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    await dbExec(
      `INSERT INTO live_classes (subject_id, teacher_id, title, platform, meeting_url, meeting_id, scheduled_at, duration_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.subjectId,
        user.id,
        data.title.trim(),
        data.platform,
        data.meetingUrl.trim(),
        data.meetingId?.trim() || null,
        data.scheduledAt,
        Number(data.durationMinutes || 45),
      ],
    );
    return { ok: true };
  });

// -------- Announcements --------

export const getAnnouncementsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<AnnouncementItem[]> => {
    await requireUser();
    const rows = await dbQuery<{
      id: number;
      title: string;
      body: string;
      audience: AnnouncementItem["audience"];
      class_id: number | null;
      class_name: string | null;
      is_pinned: number;
      author_name: string;
      created_at: string;
    }>(
      `SELECT a.*, c.name AS class_name, u.name AS author_name
       FROM announcements a
       LEFT JOIN classes c ON c.id = a.class_id
       JOIN users u ON u.id = a.author_id
       ORDER BY a.is_pinned DESC, a.created_at DESC
       LIMIT 100`,
    );

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      audience: r.audience,
      classId: r.class_id,
      className: r.class_name,
      isPinned: Boolean(r.is_pinned),
      authorName: r.author_name,
      createdAt: r.created_at,
    }));
  },
);

export const createAnnouncementFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      title: string;
      body: string;
      audience: AnnouncementItem["audience"];
      classId?: number | null;
      isPinned?: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    await dbExec(
      `INSERT INTO announcements (title, body, audience, class_id, is_pinned, author_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.title.trim(),
        data.body.trim(),
        data.audience,
        data.classId || null,
        data.isPinned ? 1 : 0,
        user.id,
      ],
    );
    return { ok: true };
  });

// -------- Doubt & Discussion Chat --------

export const getDoubtThreadsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<DoubtThreadItem[]> => {
    await requireUser();
    const rows = await dbQuery<{
      id: number;
      subject_id: number;
      subject_name: string;
      class_id: number;
      student_id: number;
      student_name: string;
      title: string;
      status: "open" | "resolved";
      message_count: number;
      last_message_at: string;
      created_at: string;
    }>(
      `SELECT dt.*, s.name AS subject_name, s.class_id, u.name AS student_name,
              COUNT(dm.id) AS message_count,
              COALESCE(MAX(dm.created_at), dt.created_at) AS last_message_at
       FROM doubt_threads dt
       JOIN subjects s ON s.id = dt.subject_id
       JOIN users u ON u.id = dt.student_id
       LEFT JOIN doubt_messages dm ON dm.thread_id = dt.id
       GROUP BY dt.id
       ORDER BY dt.status ASC, last_message_at DESC
       LIMIT 100`,
    );

    return rows.map((r) => ({
      id: r.id,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      classId: r.class_id,
      studentId: r.student_id,
      studentName: r.student_name,
      title: r.title,
      status: r.status,
      messageCount: Number(r.message_count),
      lastMessageAt: r.last_message_at,
      createdAt: r.created_at,
    }));
  },
);

export const createDoubtThreadFn = createServerFn({ method: "POST" })
  .validator((input: { subjectId: number; title: string; message: string }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["student", "teacher", "admin"]);
    const res = await dbExec(
      "INSERT INTO doubt_threads (subject_id, student_id, title, status) VALUES (?, ?, ?, 'open')",
      [data.subjectId, user.id, data.title.trim()],
    );
    await dbExec(
      "INSERT INTO doubt_messages (thread_id, sender_id, message) VALUES (?, ?, ?)",
      [res.insertId, user.id, data.message.trim()],
    );
    return { ok: true, id: res.insertId };
  });

export const getDoubtMessagesFn = createServerFn({ method: "GET" })
  .validator((input: { threadId: number }) => input)
  .handler(async ({ data }): Promise<DoubtMessageItem[]> => {
    await requireUser();
    const rows = await dbQuery<{
      id: number;
      thread_id: number;
      sender_id: number;
      sender_name: string;
      sender_role: SessionUser["role"];
      message: string;
      created_at: string;
    }>(
      `SELECT dm.*, u.name AS sender_name, u.role AS sender_role
       FROM doubt_messages dm
       JOIN users u ON u.id = dm.sender_id
       WHERE dm.thread_id = ?
       ORDER BY dm.created_at ASC`,
      [data.threadId],
    );

    return rows.map((r) => ({
      id: r.id,
      threadId: r.thread_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderRole: r.sender_role,
      message: r.message,
      createdAt: r.created_at,
    }));
  });

export const replyDoubtThreadFn = createServerFn({ method: "POST" })
  .validator((input: { threadId: number; message: string; resolve?: boolean }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher", "student"]);
    await dbExec(
      "INSERT INTO doubt_messages (thread_id, sender_id, message) VALUES (?, ?, ?)",
      [data.threadId, user.id, data.message.trim()],
    );
    if (data.resolve && (user.role === "admin" || user.role === "teacher")) {
      await dbExec("UPDATE doubt_threads SET status = 'resolved' WHERE id = ?", [data.threadId]);
    }
    return { ok: true };
  });

// -------- Directory (Admin / Teacher helpers) --------

export const getDirectoryUsersFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser[]> => {
    await requireRole(["admin", "teacher"]);
    const rows = await dbQuery<{
      id: number;
      name: string;
      email: string;
      role: SessionUser["role"];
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
       ORDER BY u.role ASC, u.name ASC`,
    );

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      phone: r.phone,
      rollNo: r.roll_no,
      classId: r.class_id,
      className: r.class_name,
      stream: r.stream,
      isActive: Boolean(r.is_active),
    }));
  },
);
