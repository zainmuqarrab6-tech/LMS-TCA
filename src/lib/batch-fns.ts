import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import { NOT_PAID } from "./types";
import type {
  AcademicStream,
  BatchEnrollmentAdminRow,
  BatchItem,
  CourseLaunchStatus,
  FeePeriod,
  OfficialFeeReceipt,
  PaymentSettings,
  TeacherStudentRow,
} from "./types";
import { addDaysPK, sessionEnd, todayPK } from "./utils";
import { dbExec, dbQuery, marks, transaction } from "./server/db";
import { getRequestHeader } from "@tanstack/react-start/server";
import { ownStudentIds } from "./server/access";
import { hashPassword, requireRole, requireUser, setSessionCookie } from "./server/auth";
import { OPEN_FOR_NEW, SET_CLASS, createEnrollment, generateReceiptNo } from "./server/enrollment";
import { readStoredFile } from "./server/files";
import { countOnce, tooOften } from "./server/limits";
import { sendFeeReceiptEmail } from "./server/mailer";
import { getPaymentSettings, savePaymentSettings } from "./server/payment-settings";

async function loadOfficialReceipt(enrollmentId: number): Promise<OfficialFeeReceipt | null> {
  const [r] = await dbQuery<{
    enrollment_id: number;
    receipt_no: string | null;
    application_no: string | null;
    receipt_issued_at: string | null;
    reviewed_at: string | null;
    created_at: string;
    student_name: string;
    father_name: string | null;
    cnic: string | null;
    student_email: string;
    student_phone: string | null;
    roll_no: string | null;
    course_name: string;
    batch_title: string;
    start_date: string;
    end_date: string | null;
    instructor_name: string | null;
    amount_paid: string;
    fee_amount: string;
    fee_period: string;
    payment_method: string;
    transaction_id: string | null;
    verified_by_name: string | null;
    admin_note: string | null;
  }>(
    `SELECT be.id AS enrollment_id, be.receipt_no, be.application_no, be.receipt_issued_at, be.reviewed_at, be.created_at,
            u.name AS student_name, u.father_name, u.cnic, u.email AS student_email, u.phone AS student_phone, u.roll_no,
            c.name AS course_name, b.title AS batch_title, b.start_date, b.end_date,
            (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
             WHERE s2.class_id = c.id AND s2.teacher_id IS NOT NULL
             ORDER BY s2.id ASC LIMIT 1) AS instructor_name,
            be.amount_paid, b.fee_amount, b.fee_period, be.payment_method, be.transaction_id,
            rev.name AS verified_by_name, be.admin_note
     FROM batch_enrollments be
     JOIN batches b ON b.id = be.batch_id
     JOIN classes c ON c.id = b.class_id
     JOIN users u ON u.id = be.student_id
     LEFT JOIN users rev ON rev.id = be.reviewed_by
     WHERE be.id = ? AND be.status = 'approved' AND be.payment_confirmed = 1
     LIMIT 1`,
    [enrollmentId],
  );
  if (!r) return null;
  return {
    enrollmentId: r.enrollment_id,
    receiptNo: r.receipt_no || generateReceiptNo(r.enrollment_id),
    applicationNo: r.application_no,
    issuedAt: r.receipt_issued_at ?? r.reviewed_at ?? r.created_at,
    studentName: r.student_name,
    fatherName: r.father_name,
    cnic: r.cnic,
    studentEmail: r.student_email,
    studentPhone: r.student_phone,
    rollNo: r.roll_no,
    courseName: r.course_name,
    batchTitle: r.batch_title,
    startDate: r.start_date,
    endDate: r.end_date,
    instructorName: r.instructor_name,
    amountPaid: Number(r.amount_paid),
    feeAmount: Number(r.fee_amount),
    feePeriod: r.fee_period === "monthly" ? "monthly" : "total",
    paymentMethod: r.payment_method,
    transactionId: r.transaction_id,
    verifiedByName: r.verified_by_name,
    adminNote: r.admin_note,
  };
}

export const getBatchesFn = createServerFn({ method: "GET" }).handler(async (): Promise<BatchItem[]> => {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const isTeacher = user.role === "teacher";
  const studentIds = isAdmin || isTeacher ? [] : ((await ownStudentIds(user)) ?? []);

  // Strict isolation: students/parents with no linked students see nothing.
  if (!isAdmin && !isTeacher && studentIds.length === 0) return [];

  const whereClause = isAdmin
    ? ""
    : isTeacher
      ? "WHERE b.class_id IN (SELECT DISTINCT class_id FROM subjects WHERE teacher_id = ?)"
      : `WHERE EXISTS (SELECT 1 FROM batch_enrollments m
                       WHERE m.batch_id = b.id AND m.student_id IN (${marks(studentIds)}))`;

  const params: (string | number)[] = isAdmin ? [] : isTeacher ? [user.id] : studentIds;

  const rows = await dbQuery<{
    id: number;
    title: string;
    class_id: number;
    class_name: string;
    stream: AcademicStream;
    teacher_name: string | null;
    fee_amount: string;
    fee_period: string;
    start_date: string;
    start_time: string;
    starts_at: string;
    has_started: number;
    end_date: string | null;
    description: string | null;
    payment_instructions: string | null;
    is_active: number;
    enrolled_count: number;
  }>(
    `SELECT b.id, b.title, b.class_id, c.name AS class_name, c.stream,
            (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
             WHERE s2.class_id = b.class_id AND s2.teacher_id IS NOT NULL
             ORDER BY s2.id ASC LIMIT 1) AS teacher_name,
            b.fee_amount, b.fee_period, b.start_date, b.start_time,
            TIMESTAMP(b.start_date, b.start_time) AS starts_at,
            TIMESTAMP(b.start_date, b.start_time) <= NOW() AS has_started, b.end_date, b.description, b.payment_instructions, b.is_active,
            (SELECT COUNT(*) FROM batch_enrollments be
             WHERE be.batch_id = b.id AND be.status = 'approved' AND be.payment_confirmed = 1) AS enrolled_count
     FROM batches b
     JOIN classes c ON c.id = b.class_id
     ${whereClause}
     ORDER BY b.is_active DESC, b.start_date DESC, b.id DESC`,
    params,
  );

  const mine = new Map<number, BatchItem["myEnrollment"]>();
  if (studentIds.length > 0) {
    const enrollments = await dbQuery<{
      id: number;
      application_no: string | null;
      batch_id: number;
      status: "pending" | "approved" | "rejected";
      payment_confirmed: number;
      transaction_id: string | null;
      payment_method: string;
      amount_paid: string;
      preferred_timing: string | null;
      admin_note: string | null;
      receipt_no: string | null;
      receipt_issued_at: string | null;
      created_at: string;
    }>(
      `SELECT id, application_no, batch_id, status, payment_confirmed, transaction_id, payment_method,
              amount_paid, preferred_timing, admin_note, receipt_no, receipt_issued_at, created_at
       FROM batch_enrollments WHERE student_id IN (${marks(studentIds)})
       ORDER BY FIELD(status, 'approved', 'pending', 'rejected'), id DESC`,
      studentIds,
    );
    for (const m of enrollments) {
      if (mine.has(m.batch_id)) continue;
      mine.set(m.batch_id, {
        id: m.id,
        applicationNo: m.application_no,
        status: m.status,
        paymentConfirmed: Boolean(Number(m.payment_confirmed)),
        transactionId: m.transaction_id,
        paymentMethod: m.payment_method,
        amountPaid: Number(m.amount_paid),
        preferredTiming: m.preferred_timing,
        adminNote: m.admin_note,
        receiptNo: m.receipt_no,
        receiptIssuedAt: m.receipt_issued_at,
        createdAt: m.created_at,
      });
    }
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    classId: r.class_id,
    className: r.class_name,
    stream: r.stream,
    teacherName: r.teacher_name,
    feeAmount: Number(r.fee_amount),
    feePeriod: r.fee_period === "monthly" ? "monthly" : "total",
    startDate: r.start_date,
    startTime: r.start_time.slice(0, 5),
    startsAt: r.starts_at,
    hasStarted: Boolean(Number(r.has_started)),
    endDate: r.end_date,
    description: r.description,
    paymentInstructions: r.payment_instructions,
    isActive: Boolean(r.is_active),
    enrolledCount: Number(r.enrolled_count),
    myEnrollment: mine.get(r.id) ?? null,
  }));
});

export const saveBatchFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      /** Left out for a new batch. */
      id?: number | null;
      title: string;
      classId: number;
      feeAmount: number;
      feePeriod?: FeePeriod;
      startDate: string;
      startTime?: string;
      endDate?: string;
      description?: string;
      paymentInstructions?: string;
      isActive?: boolean;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const start = input.date(data.startDate, "Start date");
    const end = data.endDate ? input.date(data.endDate, "End date") : null;
    if (end && end < start) throw new Error("The end date is before the start date.");
    const fee = input.number(data.feeAmount, "Fee", 0, 10_000_000);
    const hasFeePeriod = data.feePeriod === "monthly" || data.feePeriod === "total";
    const feePeriodVal: FeePeriod = data.feePeriod === "monthly" ? "monthly" : "total";
    // Optional extra note per batch; global JazzCash/EasyPaisa/Bank accounts come from Payment Settings.
    const instructions = input.optionalText(data.paymentInstructions, "The payment instructions", 2000);
    const title = input.text(data.title, "the batch title", 160);
    const startTime = input.time(data.startTime || "00:00", "Start time");
    const description = input.optionalText(data.description, "The description", 2000);
    const hasActiveFlag = typeof data.isActive === "boolean";
    const isActiveVal = data.isActive === false ? 0 : 1;
    if (data.id) {
      // The class stays: its students already have access through it
      const id = input.id(data.id, "the batch");
      const updates = [
        "title = ?",
        "fee_amount = ?",
        ...(hasFeePeriod ? ["fee_period = ?"] : []),
        "start_date = ?",
        "start_time = ?",
        "end_date = ?",
        "description = ?",
        "payment_instructions = ?",
        ...(hasActiveFlag ? ["is_active = ?"] : []),
      ];
      const values: (string | number | null)[] = [
        title,
        fee,
        ...(hasFeePeriod ? [feePeriodVal] : []),
        start,
        startTime,
        end,
        description,
        instructions,
        ...(hasActiveFlag ? [isActiveVal] : []),
        id,
      ];
      await dbExec(`UPDATE batches SET ${updates.join(", ")} WHERE id = ?`, values);
      return { ok: true, id };
    }
    const res = await dbExec(
      `INSERT INTO batches (title, class_id, fee_amount, fee_period, start_date, start_time, end_date, description, payment_instructions, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, input.id(data.classId, "the class"), fee, feePeriodVal, start, startTime, end, description, instructions, isActiveVal],
    );
    return { ok: true, id: res.insertId };
  });

export const deleteBatchFn = createServerFn({ method: "POST" })
  .validator((data: { batchId: number }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const batchId = input.id(data.batchId, "the batch");
    const res = await dbExec(
      `DELETE FROM batches
       WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM batch_enrollments WHERE batch_id = ?)`,
      [batchId, batchId],
    );
    if (res.affectedRows === 0) {
      throw new Error("Cannot delete a batch that already has student applications. Mark it Coming Soon (Closed) instead.");
    }
    return { ok: true };
  });

/** A closed batch takes no new students. Those already approved keep their lectures. */
export const setBatchActiveFn = createServerFn({ method: "POST" })
  .validator((data: { batchId: number; isActive: boolean }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    await dbExec("UPDATE batches SET is_active = ? WHERE id = ?", [
      data.isActive ? 1 : 0,
      input.id(data.batchId, "the batch"),
    ]);
    return { ok: true };
  });

const LAUNCH_STATUSES: readonly CourseLaunchStatus[] = ["open_now", "enrollment_open", "coming_soon"];

/** 3-state batch control: Open Now (live immediately), Enrollment Open (scheduled start), or Coming Soon (closed). */
export const setBatchStatusFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      batchId: number;
      status: CourseLaunchStatus;
      startDate?: string | null;
      startTime?: string | null;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const batchId = input.id(data.batchId, "the batch");
    const status = input.oneOf(data.status, "the batch status", LAUNCH_STATUSES);
    const [batch] = await dbQuery<{
      id: number;
      class_id: number;
      start_date: string;
      end_date: string | null;
      started: number;
      enrolled: number;
      other_batches: number;
    }>(
      `SELECT b.id, b.class_id, b.start_date, b.end_date,
              TIMESTAMP(b.start_date, b.start_time) <= NOW() AS started,
              (SELECT COUNT(*) FROM batch_enrollments be WHERE be.batch_id = b.id AND be.status = 'approved') AS enrolled,
              (SELECT COUNT(*) FROM batches b2 WHERE b2.class_id = b.class_id AND b2.id <> b.id) AS other_batches
       FROM batches b WHERE b.id = ?`,
      [batchId],
    );
    if (!batch) throw new Error("This batch was not found.");

    const today = todayPK();
    const running = Number(batch.started) === 1 || Number(batch.enrolled) > 0;
    const onlyBatch = Number(batch.other_batches) === 0;

    if (status === "coming_soon") {
      await dbExec("UPDATE batches SET is_active = 0 WHERE id = ?", [batchId]);
      return { ok: true, status, startDate: batch.start_date, endDate: batch.end_date };
    }

    if (status === "open_now") {
      if (running) {
        // Never move the start date of a running batch or one with confirmed students
        await dbExec("UPDATE batches SET is_active = 1 WHERE id = ?", [batchId]);
        return { ok: true, status, startDate: batch.start_date, endDate: batch.end_date };
      }
      const nextEnd = !batch.end_date || batch.end_date <= today ? sessionEnd(today, 3) : batch.end_date;
      await transaction(async (tx) => {
        await dbExec(
          "UPDATE batches SET is_active = 1, start_date = ?, start_time = '00:00:00', end_date = ? WHERE id = ?",
          [today, nextEnd, batchId],
          tx,
        );
        if (onlyBatch) {
          await dbExec(
            "UPDATE classes SET start_date = ?, end_date = ? WHERE id = ?",
            [today, nextEnd, batch.class_id],
            tx,
          );
        }
      });
      return { ok: true, status, startDate: today, endDate: nextEnd };
    }

    // status === "enrollment_open"
    if (running) {
      throw new Error("This batch has already started or has students. Create a new batch instead.");
    }
    const targetStart = data.startDate
      ? input.date(data.startDate, "Start date")
      : batch.start_date > today
        ? batch.start_date
        : addDaysPK(today, 7);
    const targetTime = data.startTime ? input.time(data.startTime, "Start time") : "16:00:00";
    const targetEnd =
      !batch.end_date || batch.end_date <= targetStart ? sessionEnd(targetStart, 3) : batch.end_date;
    await transaction(async (tx) => {
      await dbExec(
        "UPDATE batches SET is_active = 1, start_date = ?, start_time = ?, end_date = ? WHERE id = ?",
        [targetStart, targetTime, targetEnd, batchId],
        tx,
      );
      if (onlyBatch) {
        await dbExec(
          "UPDATE classes SET start_date = ?, end_date = ? WHERE id = ?",
          [targetStart, targetEnd, batch.class_id],
          tx,
        );
      }
    });
    return { ok: true, status, startDate: targetStart, endDate: targetEnd };
  });

/** Direct 3-state course control from Admin Courses tab; auto-creates a new batch when none exists or the latest ended. */
export const setCourseStatusFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      classId: number;
      status: CourseLaunchStatus;
      startDate?: string | null;
      feeAmount?: number;
      feePeriod?: FeePeriod;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const classId = input.id(data.classId, "the course");
    const status = input.oneOf(data.status, "the course status", LAUNCH_STATUSES);
    const [course] = await dbQuery<{ id: number; name: string }>("SELECT id, name FROM classes WHERE id = ?", [classId]);
    if (!course) throw new Error("This course was not found.");

    if (status === "coming_soon") {
      await dbExec("UPDATE batches SET is_active = 0 WHERE class_id = ?", [classId]);
      return { ok: true, status };
    }

    const [latest] = await dbQuery<{
      id: number;
      start_date: string;
      end_date: string | null;
      started: number;
      enrolled: number;
      batch_count: number;
    }>(
      `SELECT b.id, b.start_date, b.end_date,
              TIMESTAMP(b.start_date, b.start_time) <= NOW() AS started,
              (SELECT COUNT(*) FROM batch_enrollments be WHERE be.batch_id = b.id AND be.status = 'approved') AS enrolled,
              (SELECT COUNT(*) FROM batches b2 WHERE b2.class_id = b.class_id) AS batch_count
       FROM batches b
       WHERE b.class_id = ?
       ORDER BY b.id DESC LIMIT 1`,
      [classId],
    );

    const today = todayPK();
    const latestEnded = Boolean(latest?.end_date && latest.end_date < today);

    if (!latest || latestEnded) {
      const nextNum = latest ? Number(latest.batch_count) + 1 : 1;
      const startDate =
        status === "open_now"
          ? today
          : data.startDate
            ? input.date(data.startDate, "Start date")
            : addDaysPK(today, 7);
      const startTime = status === "open_now" ? "00:00:00" : "16:00:00";
      const endDate = sessionEnd(startDate, 3);
      const feeAmount = data.feeAmount !== undefined ? input.number(data.feeAmount, "Fee", 0, 10_000_000) : 1500;
      const feePeriod: FeePeriod = data.feePeriod === "total" ? "total" : "monthly";
      await transaction(async (tx) => {
        await dbExec(
          `INSERT INTO batches (title, class_id, fee_amount, fee_period, start_date, start_time, end_date, description, payment_instructions, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1)`,
          [
            `Batch ${nextNum} — ${course.name}`,
            classId,
            feeAmount,
            feePeriod,
            startDate,
            startTime,
            endDate,
            `${course.name} — Batch ${nextNum}`,
          ],
          tx,
        );
        if (!latest) {
          await dbExec("UPDATE classes SET start_date = ?, end_date = ? WHERE id = ?", [startDate, endDate, classId], tx);
        }
      });
      return { ok: true, status, startDate, endDate };
    }

    const running = Number(latest.started) === 1 || Number(latest.enrolled) > 0;
    const onlyBatch = Number(latest.batch_count) === 1;

    if (status === "open_now") {
      if (running) {
        await dbExec("UPDATE batches SET is_active = 1 WHERE id = ?", [latest.id]);
        return { ok: true, status, startDate: latest.start_date, endDate: latest.end_date };
      }
      const nextEnd = !latest.end_date || latest.end_date <= today ? sessionEnd(today, 3) : latest.end_date;
      await transaction(async (tx) => {
        await dbExec(
          "UPDATE batches SET is_active = 1, start_date = ?, start_time = '00:00:00', end_date = ? WHERE id = ?",
          [today, nextEnd, latest.id],
          tx,
        );
        if (onlyBatch) {
          await dbExec("UPDATE classes SET start_date = ?, end_date = ? WHERE id = ?", [today, nextEnd, classId], tx);
        }
      });
      return { ok: true, status, startDate: today, endDate: nextEnd };
    }

    if (running) {
      throw new Error("The latest batch has already started or has students. Create a new batch instead.");
    }
    const targetStart = data.startDate
      ? input.date(data.startDate, "Start date")
      : latest.start_date > today
        ? latest.start_date
        : addDaysPK(today, 7);
    const targetEnd = !latest.end_date || latest.end_date <= targetStart ? sessionEnd(targetStart, 3) : latest.end_date;
    await transaction(async (tx) => {
      await dbExec(
        "UPDATE batches SET is_active = 1, start_date = ?, start_time = '16:00:00', end_date = ? WHERE id = ?",
        [targetStart, targetEnd, latest.id],
        tx,
      );
      if (onlyBatch) {
        await dbExec("UPDATE classes SET start_date = ?, end_date = ? WHERE id = ?", [targetStart, targetEnd, classId], tx);
      }
    });
    return { ok: true, status, startDate: targetStart, endDate: targetEnd };
  });

export const requestBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      batchId: number;
      paymentMethod?: string;
      transactionId?: string;
      proofFileName?: string | null;
      proofFileData?: string | null;
    }) => data,
  )
  .handler(async ({ data }): Promise<{ status: "approved" | "pending" }> => {
    const user = await requireRole(["student"]);
    const batchId = input.id(data.batchId, "the batch");
    const [batch] = await dbQuery<{ fee_amount: string }>(
      `SELECT b.fee_amount FROM batches b WHERE b.id = ? AND ${OPEN_FOR_NEW}`,
      [batchId],
    );
    if (!batch) throw new Error("This batch is closed.");
    const free = Number(batch.fee_amount) === 0;
    const status = free ? "approved" : "pending";
    const confirmed = free ? 1 : 0;
    const method = free
      ? "Free"
      : input.oneOf(data.paymentMethod, "how you paid", ["JazzCash", "EasyPaisa", "Bank Transfer"] as const);
    const reference = free ? null : input.text(data.transactionId, "the transaction ID", 120);
    const proof = free ? null : input.file(data.proofFileName, data.proofFileData);

    const values = {
      batchId,
      studentId: user.id,
      feeAmount: Number(batch.fee_amount),
      paymentMethod: method,
      transactionId: reference,
      proof,
      allowReapply: true,
      duplicateErrorMessage: "You have already sent a request for this batch.",
    };
    const res = await transaction(async (tx) => createEnrollment(tx, values));
    return { status: res.status };
  });

export const getBatchEnrollmentsAdminFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<BatchEnrollmentAdminRow[]> => {
    await requireRole(["admin"]);
    const rows = await dbQuery<{
      id: number;
      application_no: string | null;
      batch_id: number;
      batch_title: string;
      class_id: number;
      class_name: string;
      teacher_name: string | null;
      fee_amount: string;
      fee_period: string;
      student_id: number;
      student_name: string;
      student_email: string;
      student_phone: string | null;
      father_name: string | null;
      cnic: string | null;
      city: string | null;
      qualification: string | null;
      gender: string | null;
      preferred_timing: string | null;
      applicant_notes: string | null;
      roll_no: string | null;
      payment_method: string;
      transaction_id: string | null;
      amount_paid: string;
      payment_confirmed: number;
      proof_file_name: string | null;
      status: "pending" | "approved" | "rejected";
      receipt_no: string | null;
      receipt_issued_at: string | null;
      receipt_emailed_at: string | null;
      admin_note: string | null;
      created_at: string;
    }>(
      `SELECT be.id, be.application_no, be.batch_id, b.title AS batch_title, c.id AS class_id, c.name AS class_name,
              (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
               WHERE s2.class_id = c.id AND s2.teacher_id IS NOT NULL
               ORDER BY s2.id ASC LIMIT 1) AS teacher_name,
              b.fee_amount, b.fee_period,
              be.student_id, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
              u.father_name, u.cnic, u.city, u.qualification, u.gender,
              be.preferred_timing, be.applicant_notes, u.roll_no,
              be.payment_method, be.transaction_id, be.amount_paid, be.payment_confirmed,
              IF(be.proof_file_id IS NULL AND be.proof_file_data IS NULL, NULL, COALESCE(be.proof_file_name, 'receipt')) AS proof_file_name,
              be.status, be.receipt_no, be.receipt_issued_at, be.receipt_emailed_at, be.admin_note, be.created_at
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       JOIN users u ON u.id = be.student_id
       ORDER BY FIELD(be.status, 'pending', 'approved', 'rejected'), be.created_at DESC, be.id DESC`,
    );
    return rows.map((r) => ({
      id: r.id,
      applicationNo: r.application_no,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      classId: r.class_id,
      className: r.class_name,
      teacherName: r.teacher_name,
      feeAmount: Number(r.fee_amount),
      feePeriod: r.fee_period === "monthly" ? "monthly" : "total",
      studentId: r.student_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      studentPhone: r.student_phone,
      fatherName: r.father_name,
      cnic: r.cnic,
      city: r.city,
      qualification: r.qualification,
      gender: r.gender,
      preferredTiming: r.preferred_timing,
      applicantNotes: r.applicant_notes,
      rollNo: r.roll_no,
      paymentMethod: r.payment_method,
      transactionId: r.transaction_id,
      amountPaid: Number(r.amount_paid),
      paymentConfirmed: Boolean(Number(r.payment_confirmed)),
      proofFileName: r.proof_file_name,
      status: r.status,
      receiptNo: r.receipt_no,
      receiptIssuedAt: r.receipt_issued_at,
      receiptEmailedAt: r.receipt_emailed_at,
      adminNote: r.admin_note,
      createdAt: r.created_at,
    }));
  },
);

export const getPaymentProofFn = createServerFn({ method: "GET" })
  .validator((data: { enrollmentId: number }) => data)
  .handler(async ({ data }): Promise<{ name: string; data: string }> => {
    await requireRole(["admin"]);
    const [row] = await dbQuery<{ file_id: number | null; name: string | null; data: string | null }>(
      "SELECT proof_file_id AS file_id, proof_file_name AS name, proof_file_data AS data FROM batch_enrollments WHERE id = ?",
      [input.id(data.enrollmentId, "the receipt")],
    );
    if (!row) throw new Error("This receipt was not found.");
    if (row.file_id) {
      const stored = await readStoredFile(row.file_id);
      if (stored) return { name: row.name || stored.name, data: stored.data };
    }
    if (!row.data) throw new Error("This receipt was not found.");
    return { name: row.name || "receipt", data: row.data };
  });

export const reviewBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator((data: { enrollmentId: number; status: "approved" | "rejected"; adminNote?: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; receiptNo: string | null; emailSent: boolean }> => {
    const admin = await requireRole(["admin"]);
    const enrollmentId = input.id(data.enrollmentId, "the request");
    const status = input.oneOf(data.status, "approve or reject", ["approved", "rejected"] as const);
    const note = input.optionalText(data.adminNote, "The note", 255);
    const generatedReceipt = status === "approved" ? generateReceiptNo(enrollmentId) : null;
    await transaction(async (tx) => {
      // Two admins cannot decide the same request twice
      const res = await dbExec(
        `UPDATE batch_enrollments
         SET status = ?, payment_confirmed = IF(? = 'approved', 1, 0), admin_note = ?, reviewed_by = ?, reviewed_at = NOW(),
             receipt_no = IF(? = 'approved', COALESCE(receipt_no, ?), receipt_no),
             receipt_issued_at = IF(? = 'approved', COALESCE(receipt_issued_at, NOW()), receipt_issued_at)
         WHERE id = ? AND status = 'pending'`,
        [status, status, note, admin.id, status, generatedReceipt, status, enrollmentId],
        tx,
      );
      if (res.affectedRows === 0) throw new Error("This request was already decided. Please reload the page.");
      const [row] = await dbQuery<{ batch_id: number; student_id: number }>(
        "SELECT batch_id, student_id FROM batch_enrollments WHERE id = ?",
        [enrollmentId],
        tx,
      );
      if (status === "approved") {
        // Approved without an online payment: the student paid at the office
        await dbExec(
          `UPDATE batch_enrollments be JOIN batches b ON b.id = be.batch_id
           SET be.payment_method = 'Cash at office', be.amount_paid = b.fee_amount, be.payment_confirmed = 1
           WHERE be.id = ? AND be.payment_method = ?`,
          [enrollmentId, NOT_PAID],
          tx,
        );
      }
      if (row) await dbExec(SET_CLASS, [row.batch_id, row.student_id], tx);
    });

    if (status === "approved") {
      const receipt = await loadOfficialReceipt(enrollmentId);
      if (receipt) {
        const mail = await sendFeeReceiptEmail(receipt);
        if (mail.sent) {
          await dbExec("UPDATE batch_enrollments SET receipt_emailed_at = NOW() WHERE id = ?", [enrollmentId]);
        }
        return { ok: true, receiptNo: receipt.receiptNo, emailSent: mail.sent };
      }
      return { ok: true, receiptNo: generatedReceipt, emailSent: false };
    }
    return { ok: true, receiptNo: null, emailSent: false };
  });

/** Admin reverses an approved enrollment back to pending/rejected and revokes access if no other confirmed enrollment remains. */
export const reverseBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator((data: { enrollmentId: number; status?: "pending" | "rejected"; adminNote?: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const admin = await requireRole(["admin"]);
    const enrollmentId = input.id(data.enrollmentId, "the enrollment");
    const targetStatus = data.status === "rejected" ? "rejected" : "pending";
    const note = input.optionalText(data.adminNote, "The note", 255) || "Enrollment reversed by admin.";
    await transaction(async (tx) => {
      const [row] = await dbQuery<{ batch_id: number; student_id: number; class_id: number }>(
        `SELECT be.batch_id, be.student_id, b.class_id
         FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
         WHERE be.id = ? LIMIT 1 FOR UPDATE`,
        [enrollmentId],
        tx,
      );
      if (!row) throw new Error("Enrollment not found.");
      const res = await dbExec(
        `UPDATE batch_enrollments
         SET status = ?, payment_confirmed = 0, admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ? AND status = 'approved'`,
        [targetStatus, note, admin.id, enrollmentId],
        tx,
      );
      if (res.affectedRows === 0) throw new Error("Only approved enrollments can be reversed.");
      const [other] = await dbQuery<{ id: number }>(
        `SELECT be.id FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
         WHERE be.student_id = ? AND b.class_id = ? AND be.status = 'approved' AND be.payment_confirmed = 1
         LIMIT 1`,
        [row.student_id, row.class_id],
        tx,
      );
      if (!other) {
        await dbExec("UPDATE users SET class_id = NULL WHERE id = ? AND class_id = ?", [
          row.student_id,
          row.class_id,
        ], tx);
      }
      await dbExec(
        "UPDATE certificates SET status = 'revoked' WHERE batch_id = ? AND student_id = ? AND status = 'issued'",
        [row.batch_id, row.student_id],
        tx,
      );
    });
    return { ok: true };
  });

/** Admin, owning student, or linked parent can fetch an Official Fee Receipt for a confirmed enrollment. */
export const getOfficialReceiptFn = createServerFn({ method: "GET" })
  .validator((data: { enrollmentId: number }) => data)
  .handler(async ({ data }): Promise<OfficialFeeReceipt> => {
    const user = await requireRole(["admin", "student", "parent"]);
    const enrollmentId = input.id(data.enrollmentId, "the receipt");
    if (user.role !== "admin") {
      const own = (await ownStudentIds(user)) ?? [];
      if (own.length === 0) throw new Error("FORBIDDEN");
      const [check] = await dbQuery<{ student_id: number }>(
        "SELECT student_id FROM batch_enrollments WHERE id = ? AND status = 'approved' AND payment_confirmed = 1 LIMIT 1",
        [enrollmentId],
      );
      if (!check || !own.includes(check.student_id)) throw new Error("FORBIDDEN");
    }
    const receipt = await loadOfficialReceipt(enrollmentId);
    if (!receipt) throw new Error("This payment has not been confirmed yet.");
    return receipt;
  });

/** Admin resends an official fee receipt email to the student. */
export const resendReceiptEmailFn = createServerFn({ method: "POST" })
  .validator((data: { enrollmentId: number }) => data)
  .handler(async ({ data }): Promise<{ ok: true; emailSent: boolean; reason?: string }> => {
    await requireRole(["admin"]);
    const enrollmentId = input.id(data.enrollmentId, "the receipt");
    const receipt = await loadOfficialReceipt(enrollmentId);
    if (!receipt) throw new Error("This payment has not been confirmed yet.");
    const mail = await sendFeeReceiptEmail(receipt);
    if (mail.sent) {
      await dbExec("UPDATE batch_enrollments SET receipt_emailed_at = NOW() WHERE id = ?", [enrollmentId]);
    }
    return { ok: true, emailSent: mail.sent, reason: mail.reason };
  });

// -------- Applying from the website --------

export interface PublicBatch {
  id: number;
  title: string;
  classId: number;
  className: string;
  stream: string;
  feeAmount: number;
  feePeriod: FeePeriod;
  startsAt: string;
  hasStarted: boolean;
  status: "open_now" | "enrollment_open";
  endDate: string | null;
  description: string | null;
}

/** For visitors without an account: which batches take students (without payment details). */
export const getOpenBatchesFn = createServerFn({ method: "GET" }).handler(async (): Promise<PublicBatch[]> => {
  const rows = await dbQuery<{
    id: number;
    title: string;
    class_id: number;
    class_name: string;
    stream: string;
    fee_amount: string;
    fee_period: string;
    starts_at: string;
    has_started: number;
    end_date: string | null;
    description: string | null;
  }>(
    `SELECT b.id, b.title, b.class_id, c.name AS class_name, c.stream, b.fee_amount, b.fee_period,
            TIMESTAMP(b.start_date, b.start_time) AS starts_at,
            TIMESTAMP(b.start_date, b.start_time) <= NOW() AS has_started,
            b.end_date, b.description
     FROM batches b JOIN classes c ON c.id = b.class_id
     WHERE ${OPEN_FOR_NEW} ORDER BY starts_at ASC, b.id ASC`,
  );
  return rows.map((r) => {
    const hasStarted = Boolean(Number(r.has_started));
    return {
      id: r.id,
      title: r.title,
      classId: r.class_id,
      className: r.class_name,
      stream: r.stream,
      feeAmount: Number(r.fee_amount),
      feePeriod: r.fee_period === "monthly" ? "monthly" : "total",
      startsAt: r.starts_at,
      hasStarted,
      status: hasStarted ? "open_now" : "enrollment_open",
      endDate: r.end_date,
      description: r.description,
    };
  });
});

/** Courses that do not currently have an open batch (shown as Coming Soon on /apply). */
export const getComingSoonCoursesFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ id: number; name: string; stream: string }[]> => {
    const rows = await dbQuery<{ id: number; name: string; stream: string }>(
      `SELECT c.id, c.name, c.stream
       FROM classes c
       WHERE NOT EXISTS (SELECT 1 FROM batches b WHERE b.class_id = c.id AND ${OPEN_FOR_NEW})
       ORDER BY c.stream ASC, c.name ASC`,
    );
    return rows.map((r) => ({ id: r.id, name: r.name, stream: r.stream }));
  },
);

/** Payment instructions for an open batch when an applicant chooses to pay immediately on /apply. */
export const getBatchPaymentInfoFn = createServerFn({ method: "GET" })
  .validator((data: { batchId: number }) => data)
  .handler(
    async ({
      data,
    }): Promise<{ feeAmount: number; feePeriod: FeePeriod; paymentInstructions: string | null; paymentSettings: PaymentSettings }> => {
      const batchId = input.id(data.batchId, "the batch");
      const [[row], paymentSettings] = await Promise.all([
        dbQuery<{ fee_amount: string; fee_period: string; payment_instructions: string | null }>(
          `SELECT b.fee_amount, b.fee_period, b.payment_instructions FROM batches b WHERE b.id = ? AND ${OPEN_FOR_NEW}`,
          [batchId],
        ),
        getPaymentSettings(),
      ]);
      if (!row) throw new Error("This batch is closed.");
      return {
        feeAmount: Number(row.fee_amount),
        feePeriod: row.fee_period === "monthly" ? "monthly" : "total",
        paymentInstructions: row.payment_instructions,
        paymentSettings,
      };
    },
  );

/** Public read of configured payment accounts (JazzCash / EasyPaisa / Bank Account). */
export const getPaymentSettingsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<PaymentSettings> => {
    const s = await getPaymentSettings();
    return {
      ...s,
      jazzcashTitle: s.jazzcashEnabled ? s.jazzcashTitle : null,
      jazzcashNumber: s.jazzcashEnabled ? s.jazzcashNumber : null,
      easypaisaTitle: s.easypaisaEnabled ? s.easypaisaTitle : null,
      easypaisaNumber: s.easypaisaEnabled ? s.easypaisaNumber : null,
      bankName: s.bankEnabled ? s.bankName : null,
      bankTitle: s.bankEnabled ? s.bankTitle : null,
      bankAccount: s.bankEnabled ? s.bankAccount : null,
      bankIban: s.bankEnabled ? s.bankIban : null,
    };
  },
);

/** Admin saves global payment accounts (JazzCash / EasyPaisa / Bank Account). */
export const savePaymentSettingsFn = createServerFn({ method: "POST" })
  .validator((data: Partial<PaymentSettings>) => data)
  .handler(async ({ data }): Promise<PaymentSettings> => {
    await requireRole(["admin"]);
    return savePaymentSettings(data);
  });

/** Teacher sees ONLY students enrolled in their assigned courses; admin sees all. */
export const getTeacherStudentsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<TeacherStudentRow[]> => {
    const user = await requireRole(["teacher", "admin"]);
    const isAdmin = user.role === "admin";
    const rows = await dbQuery<{
      student_id: number;
      student_name: string;
      student_email: string;
      student_phone: string | null;
      roll_no: string | null;
      father_name: string | null;
      city: string | null;
      class_id: number;
      class_name: string;
      batch_id: number;
      batch_title: string;
      application_no: string | null;
      status: "pending" | "approved" | "rejected";
      payment_confirmed: number;
      created_at: string;
    }>(
      `SELECT u.id AS student_id, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
              u.roll_no, u.father_name, u.city, c.id AS class_id, c.name AS class_name,
              b.id AS batch_id, b.title AS batch_title, be.application_no, be.status,
              be.payment_confirmed, be.created_at
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       JOIN users u ON u.id = be.student_id
       WHERE be.status != 'rejected'
         ${isAdmin ? "" : "AND b.class_id IN (SELECT DISTINCT class_id FROM subjects WHERE teacher_id = ?)"}
       ORDER BY be.payment_confirmed DESC, be.created_at DESC, be.id DESC`,
      isAdmin ? [] : [user.id],
    );
    return rows.map((r) => ({
      studentId: r.student_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      studentPhone: isAdmin || (r.status === "approved" && Number(r.payment_confirmed) === 1) ? r.student_phone : null,
      rollNo: r.roll_no,
      fatherName: r.father_name,
      city: r.city,
      classId: r.class_id,
      className: r.class_name,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      applicationNo: r.application_no,
      status: r.status,
      paymentConfirmed: Boolean(Number(r.payment_confirmed)),
      createdAt: r.created_at,
    }));
  },
);

/** Makes the student's own account, signs them in and puts them into the batch they applied for. */
export const applyFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      batchId: number;
      name: string;
      email: string;
      phone: string;
      password: string;
      website?: string;
      fatherName?: string;
      cnic?: string;
      gender?: string;
      city?: string;
      qualification?: string;
      address?: string;
      preferredTiming?: string;
      applicantNotes?: string;
      payNow?: boolean;
      paymentMethod?: string;
      transactionId?: string;
      proofFileName?: string | null;
      proofFileData?: string | null;
    }) => data,
  )
  .handler(
    async ({
      data,
    }): Promise<{ batchId: number; mustPay: boolean; applicationNo: string; paymentSubmitted: boolean }> => {
      // People never see this field, programs that fill in every form do
      if (data.website) throw new Error("The application could not be sent.");
      const batchId = input.id(data.batchId, "a batch");
      const name = input.text(data.name, "your name", 120);
      const email = input.email(data.email);
      const phone = input.text(data.phone, "your phone number", 40);
      if (phone.replace(/\D/g, "").length < 10) throw new Error("The phone number is not complete.");
      const password = input.password(data.password);

      const fatherName = input.optionalText(data.fatherName, "Father / Guardian name", 120);
      const cnic = input.optionalText(data.cnic, "CNIC / B-Form", 20);
      if (cnic && cnic.replace(/\D/g, "").length !== 13) {
        throw new Error("CNIC / B-Form must be 13 digits (e.g. 33100-1234567-1).");
      }
      const gender = input.optionalText(data.gender, "Gender", 20);
      const city = input.optionalText(data.city, "City", 80);
      const qualification = input.optionalText(data.qualification, "Qualification", 120);
      const address = input.optionalText(data.address, "Address", 255);
      const preferredTiming = input.optionalText(data.preferredTiming, "Preferred timing", 80);
      const applicantNotes = input.optionalText(data.applicantNotes, "Notes", 2000);

      const key = `apply|${(getRequestHeader("x-forwarded-for") || "").split(",")[0]!.trim()}`;
      if (tooOften(key, 30)) throw new Error("Too many applications. Please try again in 15 minutes.");
      countOnce(key);

      const [batch] = await dbQuery<{ fee_amount: string }>(
        `SELECT b.fee_amount FROM batches b WHERE b.id = ? AND ${OPEN_FOR_NEW}`,
        [batchId],
      );
      if (!batch) throw new Error("This batch does not take students any more. Please choose another.");
      const feeAmount = Number(batch.fee_amount);
      const mustPay = feeAmount > 0;
      const paymentSubmitted = Boolean(mustPay && data.payNow);

      const payMethod = !mustPay
        ? "Free"
        : paymentSubmitted
          ? input.oneOf(data.paymentMethod, "how you paid", ["JazzCash", "EasyPaisa", "Bank Transfer"] as const)
          : NOT_PAID;
      const transactionId = paymentSubmitted ? input.text(data.transactionId, "the transaction ID", 120) : null;
      const proof = paymentSubmitted ? input.file(data.proofFileName, data.proofFileData) : null;

      const hash = hashPassword(password);
      const { userId, applicationNo } = await transaction(async (tx) => {
        let id: number;
        try {
          const res = await dbExec(
            `INSERT INTO users (name, email, password_hash, role, phone, father_name, cnic, gender, city, qualification, address)
             VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?)`,
            [name, email, hash, phone, fatherName, cnic, gender, city, qualification, address],
            tx,
          );
          id = res.insertId;
        } catch (err) {
          if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
            throw new Error("Could not complete registration with these details. If you already have an account, please sign in.");
          }
          throw err;
        }
        const enr = await createEnrollment(tx, {
          batchId,
          studentId: id,
          feeAmount,
          paymentMethod: payMethod,
          transactionId,
          proof,
          preferredTiming,
          applicantNotes,
        });
        return { userId: id, applicationNo: enr.applicationNo };
      });
      setSessionCookie(userId, hash);
      return { batchId, mustPay, applicationNo, paymentSubmitted };
    },
  );

/** Allows an already signed-in student to enroll in another course/batch. */
export const enrollExistingStudentFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      batchId: number;
      fatherName?: string;
      cnic?: string;
      gender?: string;
      city?: string;
      qualification?: string;
      address?: string;
      preferredTiming?: string;
      applicantNotes?: string;
      payNow?: boolean;
      paymentMethod?: string;
      transactionId?: string;
      proofFileName?: string | null;
      proofFileData?: string | null;
    }) => data,
  )
  .handler(
    async ({
      data,
    }): Promise<{ batchId: number; mustPay: boolean; applicationNo: string; paymentSubmitted: boolean }> => {
      const user = await requireRole(["student"]);
      const batchId = input.id(data.batchId, "a batch");
      const [batch] = await dbQuery<{ fee_amount: string }>(
        `SELECT b.fee_amount FROM batches b WHERE b.id = ? AND ${OPEN_FOR_NEW}`,
        [batchId],
      );
      if (!batch) throw new Error("This batch does not take students any more. Please choose another.");

      const fatherName = input.optionalText(data.fatherName, "Father / Guardian name", 120);
      const cnic = input.optionalText(data.cnic, "CNIC / B-Form", 20);
      if (cnic && cnic.replace(/\D/g, "").length !== 13) {
        throw new Error("CNIC / B-Form must be 13 digits (e.g. 33100-1234567-1).");
      }
      const gender = input.optionalText(data.gender, "Gender", 20);
      const city = input.optionalText(data.city, "City", 80);
      const qualification = input.optionalText(data.qualification, "Qualification", 120);
      const address = input.optionalText(data.address, "Address", 255);
      const preferredTiming = input.optionalText(data.preferredTiming, "Preferred timing", 80);
      const applicantNotes = input.optionalText(data.applicantNotes, "Notes", 2000);

      const feeAmount = Number(batch.fee_amount);
      const mustPay = feeAmount > 0;
      const paymentSubmitted = Boolean(mustPay && data.payNow);
      const payMethod = !mustPay
        ? "Free"
        : paymentSubmitted
          ? input.oneOf(data.paymentMethod, "how you paid", ["JazzCash", "EasyPaisa", "Bank Transfer"] as const)
          : NOT_PAID;
      const transactionId = paymentSubmitted ? input.text(data.transactionId, "the transaction ID", 120) : null;
      const proof = paymentSubmitted ? input.file(data.proofFileName, data.proofFileData) : null;

      const applicationNo = await transaction(async (tx) => {
        await dbExec(
          `UPDATE users
           SET father_name = COALESCE(?, father_name), cnic = COALESCE(?, cnic),
               gender = COALESCE(?, gender), city = COALESCE(?, city),
               qualification = COALESCE(?, qualification), address = COALESCE(?, address)
           WHERE id = ?`,
          [fatherName, cnic, gender, city, qualification, address, user.id],
          tx,
        );
        const enr = await createEnrollment(tx, {
          batchId,
          studentId: user.id,
          feeAmount,
          paymentMethod: payMethod,
          transactionId,
          proof,
          preferredTiming,
          applicantNotes,
          duplicateErrorMessage: "You have already enrolled in this batch. Check Batches & Payments.",
        });
        return enr.applicationNo;
      });

      return { batchId, mustPay, applicationNo, paymentSubmitted };
    },
  );

/** The office adds a student: a new account or one that exists, straight into a batch. */
export const addStudentFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      /** An existing student; the fields of the account are then not needed. */
      studentId?: number | null;
      name?: string;
      email?: string;
      phone?: string;
      rollNo?: string;
      password?: string;
      batchId?: number | null;
      /** The fee of the batch has been received at the office. */
      feeReceived?: boolean;
    }) => data,
  )
  .handler(async ({ data }): Promise<{ id: number; waits: boolean; receiptNo: string | null; emailSent: boolean }> => {
    const admin = await requireRole(["admin"]);
    const batchId = data.batchId ? input.id(data.batchId, "the batch") : null;
    const [batch] = batchId ? await dbQuery<{ fee_amount: string }>("SELECT fee_amount FROM batches WHERE id = ?", [batchId]) : [];
    if (batchId && !batch) throw new Error("This batch was not found.");
    const fee = Number(batch?.fee_amount ?? 0);
    const waits = fee > 0 && !data.feeReceived;

    const existing = data.studentId ? input.id(data.studentId, "the student") : null;
    if (existing) {
      if (!batchId) throw new Error("Please choose a batch.");
      const [student] = await dbQuery("SELECT id FROM users WHERE id = ? AND role = 'student'", [existing]);
      if (!student) throw new Error("This student was not found.");
    }
    const account = existing
      ? null
      : [
          input.text(data.name, "the name", 120),
          input.email(data.email),
          hashPassword(input.password(data.password)),
          input.optionalText(data.phone, "The phone number", 40),
          input.optionalText(data.rollNo, "The roll number", 40),
        ];

    const result = await transaction(async (tx) => {
      let id = existing ?? 0;
      try {
        if (account) {
          const res = await dbExec(
            "INSERT INTO users (name, email, password_hash, phone, roll_no, role) VALUES (?, ?, ?, ?, ?, 'student')",
            account,
            tx,
          );
          id = res.insertId;
        }
      } catch (err) {
        if ((err as { code?: string }).code === "ER_DUP_ENTRY") throw new Error("Another account already uses this e-mail.");
        throw err;
      }
      if (!batchId) return { id, waits: false, enrollmentId: null as number | null, receiptNo: null as string | null };
      const enr = await createEnrollment(tx, {
        batchId,
        studentId: id,
        feeAmount: fee,
        paymentMethod: fee === 0 ? "Free" : waits ? NOT_PAID : "Cash at office",
        approvedImmediately: !waits,
        reviewedBy: waits ? null : admin.id,
        duplicateErrorMessage: "This student has already applied for this batch. See Batches & Payments.",
      });
      return { id, waits, enrollmentId: enr.enrollmentId, receiptNo: enr.receiptNo };
    });

    let emailSent = false;
    if (!result.waits && result.enrollmentId && fee > 0) {
      const receipt = await loadOfficialReceipt(result.enrollmentId);
      if (receipt) {
        const mail = await sendFeeReceiptEmail(receipt);
        emailSent = mail.sent;
        if (mail.sent) {
          await dbExec("UPDATE batch_enrollments SET receipt_emailed_at = NOW() WHERE id = ?", [
            result.enrollmentId,
          ]);
        }
      }
    }
    return { id: result.id, waits: result.waits, receiptNo: result.receiptNo, emailSent };
  });
