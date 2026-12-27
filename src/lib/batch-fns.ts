import { createServerFn } from "@tanstack/react-start";
import type { AcademicStream, BatchEnrollmentAdminRow, BatchItem } from "./types";
import { dbExec, dbQuery } from "./server/db";
import { requireRole, requireUser } from "./server/auth";

export const getBatchesFn = createServerFn({ method: "GET" }).handler(async (): Promise<BatchItem[]> => {
  const user = await requireUser();

  const rows = await dbQuery<{
    id: number;
    title: string;
    class_id: number;
    class_name: string;
    stream: AcademicStream;
    fee_amount: number;
    start_date: string;
    end_date: string | null;
    description: string | null;
    payment_instructions: string | null;
    is_active: number;
    enrolled_count: number;
  }>(
    `SELECT b.*, c.name AS class_name, c.stream,
            SUM(CASE WHEN be.status = 'approved' THEN 1 ELSE 0 END) AS enrolled_count
     FROM batches b
     JOIN classes c ON c.id = b.class_id
     LEFT JOIN batch_enrollments be ON be.batch_id = b.id
     ${user.role === "admin" ? "" : "WHERE b.is_active = 1"}
     GROUP BY b.id
     ORDER BY b.start_date DESC, b.id DESC`,
  );

  const myMap = new Map<number, BatchItem["myEnrollment"]>();
  if (user.role === "student") {
    const mine = await dbQuery<{
      id: number;
      batch_id: number;
      status: "pending" | "approved" | "rejected";
      transaction_id: string | null;
      payment_method: string;
      amount_paid: number;
      admin_note: string | null;
      created_at: string;
    }>(
      `SELECT id, batch_id, status, transaction_id, payment_method, amount_paid, admin_note, created_at
       FROM batch_enrollments
       WHERE student_id = ?`,
      [user.id],
    );
    for (const m of mine) {
      myMap.set(m.batch_id, {
        id: m.id,
        status: m.status,
        transactionId: m.transaction_id,
        paymentMethod: m.payment_method,
        amountPaid: Number(m.amount_paid),
        adminNote: m.admin_note,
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
    feeAmount: Number(r.fee_amount),
    startDate: String(r.start_date).slice(0, 10),
    endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
    description: r.description,
    paymentInstructions: r.payment_instructions,
    isActive: Boolean(r.is_active),
    enrolledCount: Number(r.enrolled_count ?? 0),
    myEnrollment: myMap.get(r.id) ?? null,
  }));
});

export const createBatchFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      title: string;
      classId: number;
      feeAmount: number;
      startDate: string;
      endDate?: string;
      description?: string;
      paymentInstructions?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const res = await dbExec(
      `INSERT INTO batches (title, class_id, fee_amount, start_date, end_date, description, payment_instructions, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        data.title.trim(),
        Number(data.classId),
        Number(data.feeAmount || 0),
        data.startDate,
        data.endDate || null,
        data.description?.trim() || null,
        data.paymentInstructions?.trim() || null,
      ],
    );
    return { ok: true, id: res.insertId };
  });

export const requestBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      batchId: number;
      paymentMethod: string;
      transactionId: string;
      amountPaid: number;
      proofFileName?: string | null;
      proofFileData?: string | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);

    // Reject oversized payment proof uploads (> 4 MB encoded)
    if (data.proofFileData && data.proofFileData.length > 5_600_000) {
      throw new Error("Receipt file is too large. Maximum allowed size is 4 MB.");
    }

    await dbExec(
      `INSERT INTO batch_enrollments
         (batch_id, student_id, payment_method, transaction_id, amount_paid, proof_file_name, proof_file_data, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE
         payment_method = VALUES(payment_method),
         transaction_id = VALUES(transaction_id),
         amount_paid = VALUES(amount_paid),
         proof_file_name = COALESCE(VALUES(proof_file_name), proof_file_name),
         proof_file_data = COALESCE(VALUES(proof_file_data), proof_file_data),
         status = IF(status = 'approved', 'approved', 'pending'),
         admin_note = IF(status = 'approved', admin_note, NULL)`,
      [
        Number(data.batchId),
        user.id,
        data.paymentMethod.trim(),
        data.transactionId.trim(),
        Number(data.amountPaid || 0),
        data.proofFileName?.trim() || null,
        data.proofFileData || null,
      ],
    );

    return { ok: true };
  });

export const getBatchEnrollmentsAdminFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<BatchEnrollmentAdminRow[]> => {
    await requireRole(["admin"]);
    const rows = await dbQuery<{
      id: number;
      batch_id: number;
      batch_title: string;
      class_name: string;
      fee_amount: number;
      student_id: number;
      student_name: string;
      student_email: string;
      roll_no: string | null;
      payment_method: string;
      transaction_id: string | null;
      amount_paid: number;
      proof_file_name: string | null;
      proof_file_data: string | null;
      status: "pending" | "approved" | "rejected";
      admin_note: string | null;
      created_at: string;
    }>(
      `SELECT be.id, be.batch_id, b.title AS batch_title, c.name AS class_name, b.fee_amount,
              be.student_id, u.name AS student_name, u.email AS student_email, u.roll_no,
              be.payment_method, be.transaction_id, be.amount_paid,
              be.proof_file_name, be.proof_file_data, be.status, be.admin_note, be.created_at
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       JOIN users u ON u.id = be.student_id
       ORDER BY FIELD(be.status, 'pending', 'approved', 'rejected'), be.created_at DESC`,
    );

    return rows.map((r) => ({
      id: r.id,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      className: r.class_name,
      feeAmount: Number(r.fee_amount),
      studentId: r.student_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      rollNo: r.roll_no,
      paymentMethod: r.payment_method,
      transactionId: r.transaction_id,
      amountPaid: Number(r.amount_paid),
      proofFileName: r.proof_file_name,
      proofFileData: r.proof_file_data,
      status: r.status,
      adminNote: r.admin_note,
      createdAt: r.created_at,
    }));
  },
);

export const reviewBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator(
    (input: { enrollmentId: number; status: "approved" | "rejected"; adminNote?: string }) => input,
  )
  .handler(async ({ data }) => {
    const admin = await requireRole(["admin"]);

    await dbExec(
      `UPDATE batch_enrollments
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [data.status, data.adminNote?.trim() || null, admin.id, Number(data.enrollmentId)],
    );

    // If approved, automatically enroll the student into that batch's class so all subjects appear
    if (data.status === "approved") {
      const rows = await dbQuery<{ student_id: number; class_id: number }>(
        `SELECT be.student_id, b.class_id
         FROM batch_enrollments be
         JOIN batches b ON b.id = be.batch_id
         WHERE be.id = ?
         LIMIT 1`,
        [Number(data.enrollmentId)],
      );
      const match = rows[0];
      if (match) {
        await dbExec(
          "UPDATE users SET class_id = COALESCE(class_id, ?) WHERE id = ?",
          [match.class_id, match.student_id],
        );
      }
    }

    return { ok: true };
  });
