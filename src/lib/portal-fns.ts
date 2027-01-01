import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import { LIVE_PLATFORMS, isInLms, type LiveMessage, type LivePlatform } from "./types";
import type {
  AnnouncementItem,
  AttendanceRow,
  DoubtMessageItem,
  DoubtThreadItem,
  ExamMarkRow,
  FeeVoucherRow,
  LessonDiscussionItem,
  LiveClassItem,
  SessionUser,
} from "./types";
import { dbExec, dbQuery, marks, transaction } from "./server/db";
import {
  JOIN_LINK,
  liveClassScope,
  lockedError,
  ownStudentIds,
  requireOwnSubject,
  studentClasses,
  studentsOfClass,
  subjectScope,
  taughtClassIds,
  weekClosedError,
  weekTimes,
  type ClassStudent,
} from "./server/access";
import { announcementScope } from "./server/announcements";
import { requireRole, requireUser } from "./server/auth";
import { countOnce, countOnceDb, tooOften, tooOftenDb } from "./server/limits";
import { deleteStoredFile, readStoredFile, saveStoredFile } from "./server/files";
import { ensureAllMonthlyVouchers, ensureMonthlyVouchers } from "./server/monthly-fees";
import { lateBefore } from "./fee-schedule";
import { liveRoom, liveRoomReady, type LiveRoom } from "./server/live-room";
import { addDaysPK, parsePK, parseVideoSource, todayPK } from "./utils";

async function requireTaughtClass(user: SessionUser, classId: number): Promise<void> {
  const taught = await taughtClassIds(user);
  if (taught && !taught.includes(classId)) throw new Error("FORBIDDEN");
}

/** Students of one class, for attendance and marks. */
export const getClassStudentsFn = createServerFn({ method: "GET" })
  .validator((data: { classId: number }) => data)
  .handler(async ({ data }): Promise<ClassStudent[]> => {
    const user = await requireRole(["admin", "teacher"]);
    const classId = input.id(data.classId, "the class");
    await requireTaughtClass(user, classId);
    return studentsOfClass(classId);
  });

// -------- Attendance --------

const STATUSES = ["present", "absent", "leave", "late"] as const;

/** Staff: one class on one day. Student and parent: their own records, newest first. */
export const getAttendanceFn = createServerFn({ method: "GET" })
  .validator((data: { date?: string; classId?: number | null }) => data)
  .handler(async ({ data }): Promise<AttendanceRow[]> => {
    const user = await requireUser();
    const own = await ownStudentIds(user);
    let where: string;
    let params: (string | number)[];
    if (own) {
      if (own.length === 0) return [];
      where = `ar.student_id IN (${marks(own)})`;
      params = own;
    } else {
      const classId = input.id(data.classId, "the class");
      await requireTaughtClass(user, classId);
      where = "ar.class_id = ? AND ar.attendance_date = ?";
      params = [classId, input.date(data.date, "Date")];
    }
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
      `SELECT ar.id, ar.student_id, ar.class_id, ar.attendance_date, ar.status, ar.remarks,
              u.name AS student_name, u.roll_no, c.name AS class_name
       FROM attendance_records ar
       JOIN users u ON u.id = ar.student_id
       JOIN classes c ON c.id = ar.class_id
       WHERE ${where}
       ORDER BY ar.attendance_date DESC, u.name ASC
       LIMIT 1000`,
      params,
    );
    return rows.map((r) => ({
      id: r.id,
      studentId: r.student_id,
      studentName: r.student_name,
      rollNo: r.roll_no,
      classId: r.class_id,
      className: r.class_name,
      attendanceDate: r.attendance_date,
      status: r.status,
      remarks: r.remarks,
    }));
  });

/** Saves only the students a person has marked. Nobody is marked present by itself. */
export const markAttendanceFn = createServerFn({ method: "POST" })
  .validator(
    (data: { classId: number; date: string; entries: { studentId: number; status: AttendanceRow["status"] }[] }) =>
      data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const classId = input.id(data.classId, "the class");
    const date = input.date(data.date, "Date");
    if (date > todayPK()) throw new Error("Attendance cannot be marked for a coming day.");
    await requireTaughtClass(user, classId);
    if (!Array.isArray(data.entries) || data.entries.length === 0) throw new Error("Mark at least one student.");
    const inClass = new Set((await studentsOfClass(classId)).map((s) => s.id));
    const entries = data.entries.map((e) => {
      if (!inClass.has(e.studentId)) throw new Error("A student is not in this class. Please reload the page.");
      return { studentId: e.studentId, status: input.oneOf(e.status, "the status", STATUSES) };
    });
    await transaction(async (tx) => {
      for (const e of entries) {
        await dbExec(
          `INSERT INTO attendance_records (student_id, class_id, attendance_date, status, marked_by)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE status = VALUES(status), marked_by = VALUES(marked_by)`,
          [e.studentId, classId, date, e.status, user.id],
          tx,
        );
      }
    });
    return { ok: true, saved: entries.length };
  });

// -------- Exam Marks & Results --------

export const getExamMarksFn = createServerFn({ method: "GET" }).handler(async (): Promise<ExamMarkRow[]> => {
  const user = await requireUser();
  const own = await ownStudentIds(user);
  if (own && own.length === 0) return [];
  const where = own ? `em.student_id IN (${marks(own)})` : user.role === "teacher" ? "s.teacher_id = ?" : "1 = 1";
  const rows = await dbQuery<{
    id: number;
    student_id: number;
    student_name: string;
    roll_no: string | null;
    subject_id: number;
    subject_name: string;
    exam_title: string;
    total_marks: string;
    obtained_marks: string;
    exam_date: string;
    remarks: string | null;
  }>(
    `SELECT em.id, em.student_id, em.subject_id, em.exam_title, em.total_marks, em.obtained_marks,
            em.exam_date, em.remarks, u.name AS student_name, u.roll_no, s.name AS subject_name
     FROM exam_marks em
     JOIN users u ON u.id = em.student_id
     JOIN subjects s ON s.id = em.subject_id
     WHERE ${where}
     ORDER BY em.exam_date DESC, em.id DESC
     LIMIT 1000`,
    own ?? (user.role === "teacher" ? [user.id] : []),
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
    examDate: r.exam_date,
    remarks: r.remarks,
  }));
});

/** One exam of a class. The same student, exam and day again corrects the marks, no second row. */
export const saveExamMarksFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      subjectId: number;
      examTitle: string;
      totalMarks: number;
      examDate: string;
      entries: { studentId: number; obtainedMarks: number }[];
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    const classId = await requireOwnSubject(user, subjectId);
    const title = input.text(data.examTitle, "the exam title", 160);
    const total = input.number(data.totalMarks, "Total marks", 1, 9999);
    const date = input.date(data.examDate, "Exam date");
    if (date > todayPK()) throw new Error("The exam date is in the future.");
    if (!Array.isArray(data.entries) || data.entries.length === 0) throw new Error("Write marks for at least one student.");
    const students = new Map((await studentsOfClass(classId)).map((s) => [s.id, s.name]));
    const entries = data.entries.map((e) => {
      const name = students.get(e.studentId);
      if (!name) throw new Error("A student is not in this class. Please reload the page.");
      return { studentId: e.studentId, obtained: input.number(e.obtainedMarks, `Marks of ${name}`, 0, total) };
    });
    await transaction(async (tx) => {
      for (const e of entries) {
        const [existing] = await dbQuery<{ id: number }>(
          "SELECT id FROM exam_marks WHERE student_id = ? AND subject_id = ? AND exam_title = ? AND exam_date = ? LIMIT 1 FOR UPDATE",
          [e.studentId, subjectId, title, date],
          tx,
        );
        if (existing) {
          await dbExec(
            "UPDATE exam_marks SET total_marks = ?, obtained_marks = ?, entered_by = ? WHERE id = ?",
            [total, e.obtained, user.id, existing.id],
            tx,
          );
        } else {
          await dbExec(
            `INSERT INTO exam_marks (student_id, subject_id, exam_title, total_marks, obtained_marks, exam_date, entered_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [e.studentId, subjectId, title, total, e.obtained, date, user.id],
            tx,
          );
        }
      }
    });
    return { ok: true, saved: entries.length };
  });

// -------- Fee Vouchers --------

export const getFeeVouchersFn = createServerFn({ method: "GET" }).handler(async (): Promise<FeeVoucherRow[]> => {
  const user = await requireRole(["admin", "student", "parent"]);
  const own = await ownStudentIds(user);
  if (own && own.length === 0) return [];
  // Months 2, 3, ... of monthly batches are made by the LMS itself
  try {
    if (own) await ensureMonthlyVouchers(own);
    else await ensureAllMonthlyVouchers();
  } catch {
    // The list still shows what is there; the hourly job tries again
  }
  const rows = await dbQuery<{
    id: number;
    student_id: number;
    student_name: string;
    roll_no: string | null;
    class_name: string | null;
    voucher_month: string;
    amount: string;
    due_date: string;
    status: FeeVoucherRow["status"];
    paid_amount: string;
    paid_at: string | null;
    period_no: number | null;
    batch_title: string | null;
    proof_status: string;
    proof_method: string | null;
    proof_transaction_id: string | null;
    has_proof_file: number;
    proof_note: string | null;
    proof_submitted_at: string | null;
    locks_weeks: number;
  }>(
    `SELECT fv.id, fv.student_id, fv.voucher_month, fv.amount, fv.due_date, fv.status, fv.paid_amount,
            fv.paid_at, u.name AS student_name, u.roll_no, COALESCE(bc.name, c.name) AS class_name,
            fv.period_no, b.title AS batch_title, fv.proof_status, fv.proof_method, fv.proof_transaction_id,
            fv.proof_file_id IS NOT NULL AS has_proof_file, fv.proof_note, fv.proof_submitted_at,
            (fv.enrollment_id IS NOT NULL AND fv.status != 'paid' AND fv.proof_status != 'pending'
              AND fv.due_date < ?) AS locks_weeks
     FROM fee_vouchers fv
     JOIN users u ON u.id = fv.student_id
     LEFT JOIN classes c ON c.id = u.class_id
     LEFT JOIN batch_enrollments be ON be.id = fv.enrollment_id
     LEFT JOIN batches b ON b.id = be.batch_id
     LEFT JOIN classes bc ON bc.id = b.class_id
     ${own ? `WHERE fv.student_id IN (${marks(own)})` : ""}
     ORDER BY fv.proof_status = 'pending' DESC, fv.due_date DESC, fv.id DESC
     LIMIT 5000`,
    [lateBefore(todayPK()), ...(own ?? [])],
  );
  const proofStatus = (v: string): FeeVoucherRow["proofStatus"] =>
    v === "pending" || v === "approved" || v === "rejected" ? v : "none";
  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    rollNo: r.roll_no,
    className: r.class_name ?? undefined,
    voucherMonth: r.voucher_month,
    amount: Number(r.amount),
    dueDate: r.due_date,
    status: r.status,
    paidAmount: Number(r.paid_amount),
    paidAt: r.paid_at,
    periodNo: r.period_no === null ? null : Number(r.period_no),
    batchTitle: r.batch_title,
    proofStatus: proofStatus(r.proof_status),
    proofMethod: r.proof_method,
    proofTransactionId: r.proof_transaction_id,
    hasProofFile: Boolean(Number(r.has_proof_file)),
    proofNote: r.proof_note,
    proofSubmittedAt: r.proof_submitted_at,
    locksWeeks: Boolean(Number(r.locks_weeks)),
  }));
});

export const createFeeVoucherFn = createServerFn({ method: "POST" })
  .validator((data: { studentId: number; voucherMonth: string; amount: number; dueDate: string }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const studentId = input.id(data.studentId, "the student");
    // "2027-01" from the month field, stored as "January 2027"
    const month = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(data.voucherMonth));
    if (!month) throw new Error("Please choose the month.");
    const label = new Date(`${data.voucherMonth}-01T00:00:00Z`).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    const [student] = await dbQuery("SELECT id FROM users WHERE id = ? AND role = 'student'", [studentId]);
    if (!student) throw new Error("This student was not found.");
    try {
      await dbExec("INSERT INTO fee_vouchers (student_id, voucher_month, amount, due_date) VALUES (?, ?, ?, ?)", [
        studentId,
        label,
        input.number(data.amount, "Amount", 1, 10_000_000),
        input.date(data.dueDate, "Due date"),
      ]);
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error(`This student already has a voucher for ${label}.`);
      }
      throw err;
    }
    return { ok: true };
  });

/** Adds a payment. The status follows from the money, it is never set by hand. */
export const receiveFeeFn = createServerFn({ method: "POST" })
  .validator((data: { voucherId: number; amount: number }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const voucherId = input.id(data.voucherId, "the voucher");
    const amount = input.number(data.amount, "Amount", 1, 10_000_000).toFixed(2);
    // Exact money: a plain number would be added as a floating point value
    const money = "CAST(? AS DECIMAL(10,2))";
    // MySQL sets the columns from left to right: the status is worked out before the amount grows
    const res = await dbExec(
      `UPDATE fee_vouchers
       SET status = IF(paid_amount + ${money} >= amount, 'paid', 'partial'), paid_at = NOW(),
           paid_amount = paid_amount + ${money}
       WHERE id = ? AND paid_amount + ${money} <= amount`,
      [amount, amount, voucherId, amount],
    );
    if (res.affectedRows === 0) {
      throw new Error("This is more than the remaining fee. Please reload the page and check.");
    }
    // Paid in full at the office while a proof was waiting: that proof needs no more checking
    await dbExec(
      "UPDATE fee_vouchers SET proof_status = 'approved', proof_reviewed_at = NOW() WHERE id = ? AND status = 'paid' AND proof_status = 'pending'",
      [voucherId],
    );
    return { ok: true };
  });

const PROOF_METHODS = ["JazzCash", "EasyPaisa", "Bank Transfer"] as const;

/**
 * Student or parent: sends the JazzCash, EasyPaisa or bank payment of a monthly voucher for the
 * office to check, the same way as the first payment. While it waits, the weeks stay open.
 */
export const submitFeeProofFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      voucherId: number;
      paymentMethod: string;
      transactionId: string;
      proofFileName?: string | null;
      proofFileData?: string | null;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["student", "parent"]);
    const voucherId = input.id(data.voucherId, "the voucher");
    const method = input.oneOf(data.paymentMethod, "how you paid", PROOF_METHODS);
    const reference = input.text(data.transactionId, "the transaction ID", 120);
    const proof = input.file(data.proofFileName, data.proofFileData);
    const limitKey = `fee-proof:${user.id}`;
    if (await tooOftenDb(limitKey, 10)) throw new Error("Too many tries. Please wait 15 minutes.");
    await countOnceDb(limitKey);
    const own = (await ownStudentIds(user)) ?? [];
    await transaction(async (tx) => {
      const [voucher] = await dbQuery<{ id: number; status: string; proof_status: string; proof_file_id: number | null }>(
        `SELECT id, status, proof_status, proof_file_id FROM fee_vouchers
         WHERE id = ? AND student_id IN (${own.length > 0 ? marks(own) : "NULL"}) LIMIT 1 FOR UPDATE`,
        [voucherId, ...own],
        tx,
      );
      if (!voucher) throw new Error("FORBIDDEN");
      if (voucher.status === "paid") throw new Error("This fee is already paid.");
      if (voucher.proof_status === "pending") throw new Error("Your payment is already with the office for checking.");
      // One transaction pays one fee: not the first payment of a batch, not another month
      const [used] = await dbQuery<{ id: number }>(
        `SELECT id FROM batch_enrollments WHERE transaction_id = ? AND payment_method = ? AND status != 'rejected'
         UNION ALL
         SELECT id FROM fee_vouchers WHERE proof_transaction_id = ? AND proof_method = ?
           AND proof_status IN ('pending', 'approved') AND id != ?
         LIMIT 1`,
        [reference, method, reference, method, voucherId],
        tx,
      );
      if (used) throw new Error("This transaction ID was already used. Please check it.");
      const fileId = proof ? await saveStoredFile(proof, tx) : null;
      await dbExec(
        `UPDATE fee_vouchers
         SET proof_status = 'pending', proof_method = ?, proof_transaction_id = ?, proof_file_id = ?,
             proof_file_name = ?, proof_note = NULL, proof_submitted_at = NOW(), proof_reviewed_at = NULL
         WHERE id = ?`,
        [method, reference, fileId, proof?.name ?? null, voucherId],
        tx,
      );
      // The proof that was not accepted is replaced by the new one
      if (voucher.proof_file_id) await deleteStoredFile(voucher.proof_file_id, tx);
    });
    return { ok: true };
  });

/** Admin: the receipt or screenshot sent with a monthly fee. */
export const getFeeProofFn = createServerFn({ method: "GET" })
  .validator((data: { voucherId: number }) => data)
  .handler(async ({ data }): Promise<{ name: string; data: string }> => {
    await requireRole(["admin"]);
    const [row] = await dbQuery<{ file_id: number | null; name: string | null }>(
      "SELECT proof_file_id AS file_id, proof_file_name AS name FROM fee_vouchers WHERE id = ?",
      [input.id(data.voucherId, "the voucher")],
    );
    const stored = row?.file_id ? await readStoredFile(row.file_id) : null;
    if (!stored) throw new Error("No receipt was sent with this payment.");
    return { name: row?.name || stored.name, data: stored.data };
  });

/**
 * Admin: accepts a sent payment (the voucher is paid in full and its weeks open) or returns it
 * with a reason, so the student can send it again.
 */
export const reviewFeeProofFn = createServerFn({ method: "POST" })
  .validator((data: { voucherId: number; decision: "approved" | "rejected"; note?: string }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const voucherId = input.id(data.voucherId, "the voucher");
    const decision = input.oneOf(data.decision, "approve or reject", ["approved", "rejected"] as const);
    const note = input.optionalText(data.note, "The note", 255);
    if (decision === "rejected" && !note) throw new Error("Please write why the payment was not accepted.");
    // Two admins cannot decide the same payment twice
    const res =
      decision === "approved"
        ? await dbExec(
            `UPDATE fee_vouchers
             SET proof_status = 'approved', proof_note = ?, proof_reviewed_at = NOW(),
                 status = 'paid', paid_amount = amount, paid_at = NOW()
             WHERE id = ? AND proof_status = 'pending' AND status != 'paid'`,
            [note, voucherId],
          )
        : await dbExec(
            `UPDATE fee_vouchers SET proof_status = 'rejected', proof_note = ?, proof_reviewed_at = NOW()
             WHERE id = ? AND proof_status = 'pending'`,
            [note, voucherId],
          );
    if (res.affectedRows === 0) throw new Error("This payment was already decided. Please reload the page.");
    return { ok: true };
  });

// -------- Live Classes (Zoom / Google Meet) --------

export const getLiveClassesFn = createServerFn({ method: "GET" }).handler(async (): Promise<LiveClassItem[]> => {
  const user = await requireUser();
  const scope = await liveClassScope(user);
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
    meeting_url: string | null;
    meeting_id: string | null;
    batch_title: string | null;
    scheduled_at: string;
    duration_minutes: number;
    is_over: number;
  }>(
    `SELECT lc.id, lc.subject_id, lc.teacher_id, lc.title, lc.platform,
            ${scope.staff ? "lc.meeting_url" : JOIN_LINK} AS meeting_url, lc.meeting_id, b.title AS batch_title,
            lc.scheduled_at, lc.duration_minutes, s.name AS subject_name, s.class_id,
            c.name AS class_name, u.name AS teacher_name,
            DATE_ADD(lc.scheduled_at, INTERVAL lc.duration_minutes MINUTE) < NOW() AS is_over
     FROM live_classes lc
     JOIN subjects s ON s.id = lc.subject_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = lc.teacher_id
     LEFT JOIN batches b ON b.id = lc.batch_id
     WHERE ${scope.where}
     ORDER BY is_over ASC, IF(is_over, NULL, lc.scheduled_at) ASC, lc.scheduled_at DESC
     LIMIT 100`,
    scope.params,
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
    // Students open these on the page of the LMS and do not need the address
    meetingUrl: r.meeting_url && !scope.staff && isInLms(r.platform) ? "lms" : r.meeting_url,
    // The ID or passcode opens the class as well as the link does
    meetingId: r.meeting_url ? r.meeting_id : null,
    batchTitle: r.batch_title,
    scheduledAt: r.scheduled_at,
    durationMinutes: Number(r.duration_minutes),
    isOver: Boolean(Number(r.is_over)),
  }));
});

export const createLiveClassFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      subjectId: number;
      /** Only for the students of one batch; empty: for the whole class. */
      batchId?: number | null;
      title: string;
      platform: LiveClassItem["platform"];
      meetingUrl: string;
      meetingId?: string;
      scheduledAt: string;
      durationMinutes: number;
      /** Repeat every week on these days (0 = Sunday) up to and including the last day. */
      repeatDays?: number[];
      repeatUntil?: string;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    const classId = await requireOwnSubject(user, subjectId);
    const batchId = data.batchId ? input.id(data.batchId, "the batch") : null;
    if (batchId && !(await dbQuery("SELECT id FROM batches WHERE id = ? AND class_id = ?", [batchId, classId])).length) {
      throw new Error("This batch belongs to another class.");
    }
    const platform = input.oneOf(data.platform, "the platform", LIVE_PLATFORMS);
    let link: string | null = "lms";
    if (platform === "LMS video room") {
      if (!liveRoomReady()) throw new Error("The LMS video room is not set up yet.");
    } else {
      link = input.webLink(data.meetingUrl, "The link");
      if (!link) throw new Error("Please write the link.");
      if (platform === "YouTube Live" && !parseVideoSource(link).youtubeId) {
        throw new Error("This is not a link to a YouTube video.");
      }
    }
    const first = input.dateTime(data.scheduledAt, "Date and time");
    const times = [first];
    const days = (data.repeatDays ?? []).map(Number);
    if (days.length > 0) {
      const until = input.date(data.repeatUntil, "The last day");
      const firstDay = first.slice(0, 10);
      if (until < firstDay) throw new Error("The last day is before the first class.");
      if (until > addDaysPK(firstDay, 366)) throw new Error("Please plan at most one year.");
      for (let day = addDaysPK(firstDay, 1); day <= until; day = addDaysPK(day, 1)) {
        if (days.includes(new Date(`${day}T00:00:00Z`).getUTCDay())) times.push(day + first.slice(10));
      }
    }
    const rows = times.map((time) => [
        subjectId,
        batchId,
        user.id,
        input.text(data.title, "the title", 200),
        platform,
        link,
        input.optionalText(data.meetingId, "The meeting ID", 120),
        time,
        input.whole(data.durationMinutes, "Minutes", 5, 600),
    ]);
    await dbExec(
      `INSERT INTO live_classes (subject_id, batch_id, teacher_id, title, platform, meeting_url, meeting_id, scheduled_at, duration_minutes)
       VALUES ${rows.map((r) => `(${marks(r)})`).join(", ")}`,
      rows.flat(),
    );
    return { ok: true, count: rows.length };
  });

/** Can classes be held in the video room of the LMS? */
export const getLiveOptionsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireRole(["admin", "teacher"]);
  return { room: liveRoomReady() };
});

/** The class, if this person may be in it now. Staff may come at any time, students from 15 minutes before. */
async function requireLiveClass(user: SessionUser, id: unknown) {
  const scope = await liveClassScope(user);
  const [row] = await dbQuery<{
    id: number;
    title: string;
    platform: LivePlatform;
    meeting_url: string;
    teacher_id: number;
    ends_at: string;
    is_early: number;
    is_over: number;
  }>(
    `SELECT lc.id, lc.title, lc.platform, lc.meeting_url, lc.teacher_id,
            DATE_ADD(lc.scheduled_at, INTERVAL lc.duration_minutes MINUTE) AS ends_at,
            NOW() < DATE_SUB(lc.scheduled_at, INTERVAL 15 MINUTE) AS is_early,
            NOW() > DATE_ADD(lc.scheduled_at, INTERVAL lc.duration_minutes MINUTE) AS is_over
     FROM live_classes lc JOIN subjects s ON s.id = lc.subject_id
     WHERE lc.id = ? AND ${scope.where}`,
    [input.id(id, "the live class"), ...scope.params],
  );
  if (!row || !isInLms(row.platform)) throw new Error("FORBIDDEN");
  if (!scope.staff && Number(row.is_early)) throw new Error("This class opens 15 minutes before it starts.");
  if (!scope.staff && Number(row.is_over)) throw new Error("This class is over.");
  return row;
}

export interface LiveVisit {
  title: string;
  youtubeId: string | null;
  room: LiveRoom | null;
}

export const joinLiveClassFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }): Promise<LiveVisit> => {
    const user = await requireRole(["admin", "teacher", "student"]);
    const live = await requireLiveClass(user, data.id);
    if (live.platform === "YouTube Live") {
      return { title: live.title, youtubeId: parseVideoSource(live.meeting_url).youtubeId, room: null };
    }
    const moderator = user.role === "admin" || live.teacher_id === user.id;
    const room = liveRoom(live.id, { id: user.id, name: user.name, moderator }, parsePK(live.ends_at));
    if (!room) throw new Error("The LMS video room is not set up yet.");
    return { title: live.title, youtubeId: null, room };
  });

/** The newest questions and answers beside a YouTube class. */
export const getLiveMessagesFn = createServerFn({ method: "GET" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }): Promise<LiveMessage[]> => {
    const user = await requireUser();
    const live = await requireLiveClass(user, data.id);
    const rows = await dbQuery<{ id: number; user_id: number; name: string; role: string; message: string }>(
      `SELECT m.id, m.user_id, m.message, u.name, u.role
       FROM live_messages m JOIN users u ON u.id = m.user_id
       WHERE m.live_class_id = ? ORDER BY m.id DESC LIMIT 100`,
      [live.id],
    );
    return rows.reverse().map((r) => ({
      id: r.id,
      name: r.name,
      isTeacher: r.role === "teacher" || r.role === "admin",
      isMine: r.user_id === user.id,
      message: r.message,
    }));
  });

export const sendLiveMessageFn = createServerFn({ method: "POST" })
  .validator((data: { id: number; message: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher", "student"]);
    const live = await requireLiveClass(user, data.id);
    const message = input.text(data.message, "your message", 500);
    const key = `live|${user.id}`;
    if (tooOften(key, 100)) throw new Error("Too many messages. Please wait a few minutes.");
    countOnce(key);
    await dbExec("INSERT INTO live_messages (live_class_id, user_id, message) VALUES (?, ?, ?)", [
      live.id,
      user.id,
      message,
    ]);
    return { ok: true };
  });

/** Admin: any. Teacher: what they made themselves. */
export const deleteLiveClassFn = createServerFn({ method: "POST" })
  .validator((data: { id: number; andLater?: boolean }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const res = await dbExec(
      `DELETE lc FROM live_classes lc JOIN live_classes x ON x.id = ?
       WHERE (lc.id = x.id OR (? AND lc.subject_id = x.subject_id AND lc.batch_id <=> x.batch_id
              AND lc.teacher_id = x.teacher_id AND lc.title = x.title AND lc.scheduled_at >= x.scheduled_at))
         AND (x.teacher_id = ? OR ? = 'admin')`,
      [input.id(data.id, "the live class"), data.andLater ? 1 : 0, user.id, user.role],
    );
    if (res.affectedRows === 0) throw new Error("FORBIDDEN");
    return { ok: true };
  });

// -------- Announcements --------

export const getAnnouncementsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<AnnouncementItem[]> => {
    const user = await requireUser();
    const scope = await announcementScope(user);
    const rows = await dbQuery<{
      id: number;
      title: string;
      body: string;
      audience: AnnouncementItem["audience"];
      class_id: number | null;
      class_name: string | null;
      batch_id: number | null;
      batch_title: string | null;
      is_pinned: number;
      author_id: number;
      author_name: string;
      created_at: string;
    }>(
      `SELECT a.id, a.title, a.body, a.audience, a.class_id, a.batch_id, a.is_pinned, a.author_id, a.created_at,
              c.name AS class_name, b.title AS batch_title, u.name AS author_name
       FROM announcements a
       LEFT JOIN classes c ON c.id = a.class_id
       LEFT JOIN batches b ON b.id = a.batch_id
       JOIN users u ON u.id = a.author_id
       WHERE ${scope.where}
       ORDER BY a.is_pinned DESC, a.created_at DESC, a.id DESC
       LIMIT 100`,
      scope.params,
    );
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      audience: r.audience,
      classId: r.class_id,
      className: r.class_name,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      isPinned: Boolean(r.is_pinned),
      authorName: r.author_name,
      canDelete: user.role === "admin" || r.author_id === user.id,
      createdAt: r.created_at,
    }));
  },
);

export const createAnnouncementFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      title: string;
      body: string;
      audience: AnnouncementItem["audience"];
      classId?: number | null;
      batchId?: number | null;
      isPinned?: boolean;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const audience = input.oneOf(data.audience, "who should see it", [
      "all",
      "teachers",
      "students",
      "parents",
      "class",
    ] as const);
    if (user.role === "teacher" && audience !== "class") {
      throw new Error("FORBIDDEN");
    }
    const classId = audience === "class" ? input.id(data.classId, "the class") : null;
    if (classId) await requireTaughtClass(user, classId);
    const batchId = audience === "class" && data.batchId ? input.id(data.batchId, "the batch") : null;
    if (batchId && classId) {
      const [batch] = await dbQuery("SELECT id FROM batches WHERE id = ? AND class_id = ?", [batchId, classId]);
      if (!batch) throw new Error("This batch belongs to another course.");
    }
    await dbExec(
      "INSERT INTO announcements (title, body, audience, class_id, batch_id, is_pinned, author_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        input.text(data.title, "the title", 200),
        input.text(data.body, "the message", 10_000),
        audience,
        classId,
        batchId,
        data.isPinned ? 1 : 0,
        user.id,
      ],
    );
    return { ok: true };
  });

export const deleteAnnouncementFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const res = await dbExec("DELETE FROM announcements WHERE id = ? AND (author_id = ? OR ? = 'admin')", [
      input.id(data.id, "the announcement"),
      user.id,
      user.role,
    ]);
    if (res.affectedRows === 0) throw new Error("FORBIDDEN");
    return { ok: true };
  });

// -------- Doubt & Discussion Chat --------

/** Students: questions of their classes. Parents: only their children's own. */
async function doubtScope(user: SessionUser): Promise<{ where: string; params: number[] }> {
  if (user.role !== "parent") return subjectScope(user);
  const children = (await ownStudentIds(user)) ?? [];
  return children.length > 0
    ? { where: `dt.student_id IN (${marks(children)})`, params: children }
    : { where: "1 = 0", params: [] };
}

async function requireThread(user: SessionUser, threadId: number): Promise<void> {
  const scope = await doubtScope(user);
  const [row] = await dbQuery(
    `SELECT dt.id FROM doubt_threads dt JOIN subjects s ON s.id = dt.subject_id
     WHERE dt.id = ? AND ${scope.where}`,
    [threadId, ...scope.params],
  );
  if (!row) throw new Error("FORBIDDEN");
}

export const getDoubtThreadsFn = createServerFn({ method: "GET" }).handler(async (): Promise<DoubtThreadItem[]> => {
  const user = await requireUser();
  const scope = await doubtScope(user);
  const rows = await dbQuery<{
    id: number;
    subject_id: number;
    lesson_id: number | null;
    lesson_title: string | null;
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
    `SELECT dt.id, dt.subject_id, dt.lesson_id, l.title AS lesson_title, dt.student_id, dt.title, dt.status, dt.created_at,
            s.name AS subject_name, s.class_id, u.name AS student_name,
            (SELECT COUNT(*) FROM doubt_messages dm WHERE dm.thread_id = dt.id) AS message_count,
            COALESCE((SELECT MAX(dm.created_at) FROM doubt_messages dm WHERE dm.thread_id = dt.id),
                     dt.created_at) AS last_message_at
     FROM doubt_threads dt
     JOIN subjects s ON s.id = dt.subject_id
     LEFT JOIN lessons l ON l.id = dt.lesson_id
     JOIN users u ON u.id = dt.student_id
     WHERE ${scope.where}
     ORDER BY dt.status ASC, last_message_at DESC, dt.id DESC
     LIMIT 200`,
    scope.params,
  );
  return rows.map((r) => ({
    id: r.id,
    subjectId: r.subject_id,
    lessonId: r.lesson_id,
    lessonTitle: r.lesson_title,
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
});

export const getLessonDiscussionsFn = createServerFn({ method: "GET" })
  .validator((data: { lessonId: number }) => data)
  .handler(async ({ data }): Promise<LessonDiscussionItem[]> => {
    const user = await requireUser();
    const lessonId = input.id(data.lessonId, "the lecture");
    const [lesson] = await dbQuery<{
      id: number;
      subject_id: number;
      class_id: number;
      week_no: number | null;
    }>(
      `SELECT l.id, l.subject_id, s.class_id, w.week_no
       FROM lessons l
       JOIN subjects s ON s.id = l.subject_id
       LEFT JOIN course_weeks w ON w.id = l.week_id
       WHERE l.id = ?`,
      [lessonId],
    );
    if (!lesson) throw new Error("This lecture was not found.");

    let parentIds: number[] | null = null;
    if (user.role === "admin" || user.role === "teacher") {
      await requireOwnSubject(user, lesson.subject_id);
    } else {
      const own = (await ownStudentIds(user)) ?? [];
      if (own.length === 0) return [];
      const access = await studentClasses(own);
      if (!access.open.includes(lesson.class_id)) throw lockedError(access, lesson.class_id);
      const times = weekTimes(access, lesson.class_id, lesson.week_no);
      if (!times.open) throw weekClosedError(times);
      if (user.role === "parent") parentIds = own;
    }

    const threadRows = await dbQuery<{
      id: number;
      lesson_id: number;
      subject_id: number;
      student_id: number;
      student_name: string;
      title: string;
      status: "open" | "resolved";
      created_at: string;
    }>(
      `SELECT dt.id, dt.lesson_id, dt.subject_id, dt.student_id, u.name AS student_name,
              dt.title, dt.status, dt.created_at
       FROM doubt_threads dt
       JOIN users u ON u.id = dt.student_id
       WHERE dt.lesson_id = ?
         ${parentIds ? `AND dt.student_id IN (${marks(parentIds)})` : ""}
       ORDER BY dt.status ASC, dt.id DESC
       LIMIT 100`,
      parentIds ? [lessonId, ...parentIds] : [lessonId],
    );

    if (threadRows.length === 0) return [];
    const threadIds = threadRows.map((t) => t.id);
    const msgRows = await dbQuery<{
      id: number;
      thread_id: number;
      sender_id: number;
      sender_name: string;
      sender_role: SessionUser["role"];
      message: string;
      created_at: string;
    }>(
      `SELECT dm.id, dm.thread_id, dm.sender_id, dm.message, dm.created_at,
              u.name AS sender_name, u.role AS sender_role
       FROM doubt_messages dm
       JOIN users u ON u.id = dm.sender_id
       WHERE dm.thread_id IN (${marks(threadIds)})
       ORDER BY dm.id ASC`,
      threadIds,
    );

    const grouped = new Map<number, DoubtMessageItem[]>();
    for (const m of msgRows) {
      const list = grouped.get(m.thread_id) ?? [];
      list.push({
        id: m.id,
        threadId: m.thread_id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        senderRole: m.sender_role,
        message: m.message,
        createdAt: m.created_at,
      });
      grouped.set(m.thread_id, list);
    }

    return threadRows.map((t) => ({
      id: t.id,
      lessonId: t.lesson_id,
      subjectId: t.subject_id,
      studentId: t.student_id,
      studentName: t.student_name,
      title: t.title,
      status: t.status,
      createdAt: t.created_at,
      messages: grouped.get(t.id) ?? [],
    }));
  });

export const createDoubtThreadFn = createServerFn({ method: "POST" })
  .validator((data: { subjectId: number; lessonId?: number | null; title: string; message: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const key = `doubt|${user.id}`;
    if (tooOften(key, 30)) throw new Error("Too many questions. Please wait a few minutes.");
    countOnce(key);

    const subjectId = input.id(data.subjectId, "the subject");
    const lessonId = data.lessonId ? input.id(data.lessonId, "the lecture") : null;
    const title = input.text(data.title, "the question title", 200);
    const message = input.text(data.message, "the question", 5000);
    const [subject] = await dbQuery<{ class_id: number }>("SELECT class_id FROM subjects WHERE id = ?", [subjectId]);
    const access = await studentClasses([user.id]);
    if (!subject) throw new Error("This subject was not found.");
    if (!access.open.includes(subject.class_id)) throw lockedError(access, subject.class_id);

    if (lessonId) {
      const [lesson] = await dbQuery<{ id: number; week_no: number | null }>(
        `SELECT l.id, w.week_no
         FROM lessons l LEFT JOIN course_weeks w ON w.id = l.week_id
         WHERE l.id = ? AND l.subject_id = ?`,
        [lessonId, subjectId],
      );
      if (!lesson) throw new Error("This lecture was not found.");
      const times = weekTimes(access, subject.class_id, lesson.week_no);
      if (!times.open) throw weekClosedError(times);
    }

    return transaction(async (tx) => {
      const res = await dbExec(
        "INSERT INTO doubt_threads (subject_id, lesson_id, student_id, title) VALUES (?, ?, ?, ?)",
        [subjectId, lessonId, user.id, title],
        tx,
      );
      await dbExec(
        "INSERT INTO doubt_messages (thread_id, sender_id, message) VALUES (?, ?, ?)",
        [res.insertId, user.id, message],
        tx,
      );
      return { ok: true, id: res.insertId };
    });
  });

export const getDoubtMessagesFn = createServerFn({ method: "GET" })
  .validator((data: { threadId: number }) => data)
  .handler(async ({ data }): Promise<DoubtMessageItem[]> => {
    const user = await requireUser();
    const threadId = input.id(data.threadId, "the question");
    await requireThread(user, threadId);
    const rows = await dbQuery<{
      id: number;
      thread_id: number;
      sender_id: number;
      sender_name: string;
      sender_role: SessionUser["role"];
      message: string;
      created_at: string;
    }>(
      `SELECT dm.id, dm.thread_id, dm.sender_id, dm.message, dm.created_at,
              u.name AS sender_name, u.role AS sender_role
       FROM doubt_messages dm JOIN users u ON u.id = dm.sender_id
       WHERE dm.thread_id = ? ORDER BY dm.id ASC`,
      [threadId],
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
  .validator((data: { threadId: number; message: string; resolve?: boolean }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher", "student"]);
    const key = `doubt-reply|${user.id}`;
    if (tooOften(key, 60)) throw new Error("Too many replies. Please wait a few minutes.");
    countOnce(key);
    const threadId = input.id(data.threadId, "the question");
    const message = input.text(data.message, "a reply", 5000);
    await requireThread(user, threadId);
    await transaction(async (tx) => {
      await dbExec(
        "INSERT INTO doubt_messages (thread_id, sender_id, message) VALUES (?, ?, ?)",
        [threadId, user.id, message],
        tx,
      );
      if (user.role === "student") {
        // The student who asked is not satisfied yet: the question is open again
        await dbExec("UPDATE doubt_threads SET status = 'open' WHERE id = ? AND student_id = ?", [threadId, user.id], tx);
      } else if (data.resolve) {
        await dbExec("UPDATE doubt_threads SET status = 'resolved' WHERE id = ?", [threadId], tx);
      }
    });
    return { ok: true };
  });

// -------- Accounts (Admin) --------

export interface DirectoryUser extends SessionUser {
  /** For parents: their children. */
  childIds: number[];
  fatherName: string | null;
  cnic: string | null;
  gender: string | null;
  city: string | null;
  qualification: string | null;
}

export const getDirectoryUsersFn = createServerFn({ method: "GET" }).handler(async (): Promise<DirectoryUser[]> => {
  await requireRole(["admin"]);
  const [rows, links] = await Promise.all([
    dbQuery<{
      id: number;
      name: string;
      email: string;
      role: SessionUser["role"];
      phone: string | null;
      father_name: string | null;
      cnic: string | null;
      gender: string | null;
      city: string | null;
      qualification: string | null;
      roll_no: string | null;
      class_id: number | null;
      class_name: string | null;
      stream: SessionUser["stream"];
      is_active: number;
    }>(
      `SELECT u.id, u.name, u.email, u.role, u.phone, u.father_name, u.cnic, u.gender, u.city, u.qualification,
              u.roll_no, u.class_id, c.name AS class_name, c.stream, u.is_active
       FROM users u LEFT JOIN classes c ON c.id = u.class_id
       ORDER BY u.role ASC, u.name ASC, u.id ASC`,
    ),
    dbQuery<{ parent_id: number; student_id: number }>("SELECT parent_id, student_id FROM parent_students"),
  ]);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    phone: r.phone,
    fatherName: r.father_name,
    cnic: r.cnic,
    gender: r.gender,
    city: r.city,
    qualification: r.qualification,
    rollNo: r.roll_no,
    classId: r.class_id,
    className: r.class_name,
    stream: r.stream,
    isActive: Boolean(r.is_active),
    childIds: links.filter((l) => l.parent_id === r.id).map((l) => l.student_id),
  }));
});
