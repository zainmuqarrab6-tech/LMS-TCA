import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import type { AcademicStream, BatchEnrollmentAdminRow, BatchItem } from "./types";
import { dbExec, dbQuery, transaction } from "./server/db";
import { requireRole, requireUser } from "./server/auth";

export const getBatchesFn = createServerFn({ method: "GET" }).handler(async (): Promise<BatchItem[]> => {
  const user = await requireUser();
  const rows = await dbQuery<{
    id: number;
    title: string;
    class_id: number;
    class_name: string;
    stream: AcademicStream;
    fee_amount: string;
    start_date: string;
    end_date: string | null;
    description: string | null;
    payment_instructions: string | null;
    is_active: number;
    enrolled_count: number;
  }>(
    `SELECT b.id, b.title, b.class_id, c.name AS class_name, c.stream, b.fee_amount, b.start_date,
            b.end_date, b.description, b.payment_instructions, b.is_active,
            (SELECT COUNT(*) FROM batch_enrollments be
             WHERE be.batch_id = b.id AND be.status = 'approved') AS enrolled_count
     FROM batches b
     JOIN classes c ON c.id = b.class_id
     ${user.role === "admin" ? "" : "WHERE b.is_active = 1"}
     ORDER BY b.is_active DESC, b.start_date DESC, b.id DESC`,
  );

  const mine = new Map<number, BatchItem["myEnrollment"]>();
  if (user.role === "student") {
    const enrollments = await dbQuery<{
      id: number;
      batch_id: number;
      status: "pending" | "approved" | "rejected";
      transaction_id: string | null;
      payment_method: string;
      amount_paid: string;
      admin_note: string | null;
      created_at: string;
    }>(
      `SELECT id, batch_id, status, transaction_id, payment_method, amount_paid, admin_note, created_at
       FROM batch_enrollments WHERE student_id = ?`,
      [user.id],
    );
    for (const m of enrollments) {
      mine.set(m.batch_id, {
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
    startDate: r.start_date,
    endDate: r.end_date,
    description: r.description,
    paymentInstructions: r.payment_instructions,
    isActive: Boolean(r.is_active),
    enrolledCount: Number(r.enrolled_count),
    myEnrollment: mine.get(r.id) ?? null,
  }));
});

export const createBatchFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      title: string;
      classId: number;
      feeAmount: number;
      startDate: string;
      endDate?: string;
      description?: string;
      paymentInstructions?: string;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const start = input.date(data.startDate, "Start date");
    const end = data.endDate ? input.date(data.endDate, "End date") : null;
    if (end && end < start) throw new Error("The end date is before the start date.");
    const fee = input.number(data.feeAmount, "Fee", 0, 10_000_000);
    const instructions = input.optionalText(data.paymentInstructions, "The payment instructions", 2000);
    if (fee > 0 && !instructions) throw new Error("Write where students should send the fee.");
    const res = await dbExec(
      `INSERT INTO batches (title, class_id, fee_amount, start_date, end_date, description, payment_instructions, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        input.text(data.title, "the batch title", 160),
        input.id(data.classId, "the class"),
        fee,
        start,
        end,
        input.optionalText(data.description, "The description", 2000),
        instructions,
      ],
    );
    return { ok: true, id: res.insertId };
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

/** A student without a class gets the class of the batch, so its subjects appear. */
const SET_CLASS = `UPDATE users u JOIN batch_enrollments be ON be.student_id = u.id
  JOIN batches b ON b.id = be.batch_id
  SET u.class_id = COALESCE(u.class_id, b.class_id)
  WHERE be.batch_id = ? AND be.student_id = ? AND be.status = 'approved'`;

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
      "SELECT fee_amount FROM batches WHERE id = ? AND is_active = 1",
      [batchId],
    );
    if (!batch) throw new Error("This batch is closed.");
    const free = Number(batch.fee_amount) === 0;
    const status = free ? "approved" : "pending";
    const method = free
      ? "Free"
      : input.oneOf(data.paymentMethod, "how you paid", ["JazzCash", "EasyPaisa", "Bank Transfer"] as const);
    const reference = free ? null : input.text(data.transactionId, "the transaction ID", 120);
    const proof = free ? null : input.file(data.proofFileName, data.proofFileData);

    if (reference) {
      const [used] = await dbQuery(
        `SELECT id FROM batch_enrollments WHERE transaction_id = ? AND payment_method = ?
           AND status != 'rejected' AND NOT (batch_id = ? AND student_id = ?)`,
        [reference, method, batchId, user.id],
      );
      if (used) throw new Error("This transaction ID was already used. Please check it.");
    }

    const values = [method, reference, Number(batch.fee_amount), proof?.name ?? null, proof?.data ?? null, status];
    await transaction(async (tx) => {
      // Only a rejected request can be sent again
      const again = await dbExec(
        `UPDATE batch_enrollments
         SET payment_method = ?, transaction_id = ?, amount_paid = ?, proof_file_name = ?, proof_file_data = ?,
             status = ?, admin_note = NULL, reviewed_by = NULL, reviewed_at = NULL, created_at = NOW()
         WHERE batch_id = ? AND student_id = ? AND status = 'rejected'`,
        [...values, batchId, user.id],
        tx,
      );
      if (again.affectedRows === 0) {
        try {
          await dbExec(
            `INSERT INTO batch_enrollments
               (payment_method, transaction_id, amount_paid, proof_file_name, proof_file_data, status, batch_id, student_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [...values, batchId, user.id],
            tx,
          );
        } catch (err) {
          if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
            throw new Error("You have already sent a request for this batch.");
          }
          throw err;
        }
      }
      if (free) await dbExec(SET_CLASS, [batchId, user.id], tx);
    });
    return { status };
  });

export const getBatchEnrollmentsAdminFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<BatchEnrollmentAdminRow[]> => {
    await requireRole(["admin"]);
    const rows = await dbQuery<{
      id: number;
      batch_id: number;
      batch_title: string;
      class_name: string;
      fee_amount: string;
      student_id: number;
      student_name: string;
      student_email: string;
      roll_no: string | null;
      payment_method: string;
      transaction_id: string | null;
      amount_paid: string;
      proof_file_name: string | null;
      status: "pending" | "approved" | "rejected";
      admin_note: string | null;
      created_at: string;
    }>(
      `SELECT be.id, be.batch_id, b.title AS batch_title, c.name AS class_name, b.fee_amount,
              be.student_id, u.name AS student_name, u.email AS student_email, u.roll_no,
              be.payment_method, be.transaction_id, be.amount_paid,
              IF(be.proof_file_data IS NULL, NULL, COALESCE(be.proof_file_name, 'receipt')) AS proof_file_name,
              be.status, be.admin_note, be.created_at
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       JOIN users u ON u.id = be.student_id
       ORDER BY FIELD(be.status, 'pending', 'approved', 'rejected'), be.created_at DESC, be.id DESC`,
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
      status: r.status,
      adminNote: r.admin_note,
      createdAt: r.created_at,
    }));
  },
);

export const getPaymentProofFn = createServerFn({ method: "GET" })
  .validator((data: { enrollmentId: number }) => data)
  .handler(async ({ data }): Promise<{ name: string; data: string }> => {
    await requireRole(["admin"]);
    const [row] = await dbQuery<{ name: string | null; data: string | null }>(
      "SELECT proof_file_name AS name, proof_file_data AS data FROM batch_enrollments WHERE id = ?",
      [input.id(data.enrollmentId, "the receipt")],
    );
    if (!row?.data) throw new Error("This receipt was not found.");
    return { name: row.name || "receipt", data: row.data };
  });

export const reviewBatchEnrollmentFn = createServerFn({ method: "POST" })
  .validator((data: { enrollmentId: number; status: "approved" | "rejected"; adminNote?: string }) => data)
  .handler(async ({ data }) => {
    const admin = await requireRole(["admin"]);
    const enrollmentId = input.id(data.enrollmentId, "the request");
    const status = input.oneOf(data.status, "approve or reject", ["approved", "rejected"] as const);
    const note = input.optionalText(data.adminNote, "The note", 255);
    await transaction(async (tx) => {
      // Two admins cannot decide the same request twice
      const res = await dbExec(
        `UPDATE batch_enrollments SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ? AND status = 'pending'`,
        [status, note, admin.id, enrollmentId],
        tx,
      );
      if (res.affectedRows === 0) throw new Error("This request was already decided. Please reload the page.");
      const [row] = await dbQuery<{ batch_id: number; student_id: number }>(
        "SELECT batch_id, student_id FROM batch_enrollments WHERE id = ?",
        [enrollmentId],
        tx,
      );
      if (row) await dbExec(SET_CLASS, [row.batch_id, row.student_id], tx);
    });
    return { ok: true };
  });
