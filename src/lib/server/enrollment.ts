import type { UploadedFile } from "../input";
import { NOT_PAID } from "../types";
import { todayPK } from "../utils";
import { dbExec, dbQuery, type transaction } from "./db";
import { saveStoredFile } from "./files";

type Tx = Parameters<Parameters<typeof transaction>[0]>[0];

/** Batches (alias "b") that still take students. */
export const OPEN_FOR_NEW = "(b.is_active = 1 AND (b.end_date IS NULL OR b.end_date >= CURDATE()))";

/** A student without a class gets the class of the batch only after payment is confirmed. */
export const SET_CLASS = `UPDATE users u JOIN batch_enrollments be ON be.student_id = u.id
  JOIN batches b ON b.id = be.batch_id
  SET u.class_id = COALESCE(u.class_id, b.class_id)
  WHERE be.batch_id = ? AND be.student_id = ? AND be.status = 'approved' AND be.payment_confirmed = 1`;

/** Generates a readable official receipt reference using Pakistan year: TCA-RCP-2027-0001. */
export function generateReceiptNo(enrollmentId: number): string {
  const year = todayPK().slice(0, 4);
  return `TCA-RCP-${year}-${String(enrollmentId).padStart(4, "0")}`;
}

/** Assigns a race-safe application_no derived from the row's own primary key id. */
export async function assignApplicationNo(tx: Tx, enrollmentId: number): Promise<string> {
  const year = todayPK().slice(0, 4);
  await dbExec(
    `UPDATE batch_enrollments
     SET application_no = COALESCE(application_no, CONCAT('TCA-', ?, '-', LPAD(id, 4, '0')))
     WHERE id = ?`,
    [year, enrollmentId],
    tx,
  );
  const [row] = await dbQuery<{ application_no: string }>(
    "SELECT application_no FROM batch_enrollments WHERE id = ? LIMIT 1",
    [enrollmentId],
    tx,
  );
  return row?.application_no || `TCA-${year}-${String(enrollmentId).padStart(4, "0")}`;
}

export interface CreateEnrollmentInput {
  batchId: number;
  studentId: number;
  feeAmount: number;
  paymentMethod: string;
  transactionId?: string | null;
  proof?: UploadedFile | null;
  preferredTiming?: string | null;
  applicantNotes?: string | null;
  /** When set true by admin ("Cash at office" received), approves immediately. */
  approvedImmediately?: boolean;
  reviewedBy?: number | null;
  /** Allows updating a rejected or NOT_PAID pending enrollment row for the same (batch, student). */
  allowReapply?: boolean;
  duplicateErrorMessage?: string;
}

export interface CreateEnrollmentResult {
  enrollmentId: number;
  applicationNo: string;
  status: "approved" | "pending";
  paymentConfirmed: boolean;
  receiptNo: string | null;
}

/**
 * Single unified enrollment creation path used across applyFn, enrollExistingStudentFn,
 * requestBatchEnrollmentFn, addStudentFn, and /api/public/enroll.
 */
export async function createEnrollment(
  tx: Tx,
  opts: CreateEnrollmentInput,
): Promise<CreateEnrollmentResult> {
  const feeAmount = Number(opts.feeAmount) || 0;
  const isFree = feeAmount === 0;
  const approved = isFree || Boolean(opts.approvedImmediately);
  const status: "approved" | "pending" = approved ? "approved" : "pending";
  const paymentConfirmed = approved ? 1 : 0;
  const paymentMethod = isFree ? "Free" : opts.paymentMethod;
  const transactionId = isFree ? null : (opts.transactionId ?? null);
  const hasSubmittedOnlinePayment = !isFree && paymentMethod !== NOT_PAID;
  const amountPaid = isFree ? 0 : hasSubmittedOnlinePayment || approved ? feeAmount : 0;

  if (transactionId) {
    const [used] = await dbQuery<{ id: number }>(
      `SELECT id FROM batch_enrollments
       WHERE transaction_id = ? AND payment_method = ?
         AND status != 'rejected'
         AND NOT (batch_id = ? AND student_id = ?)
       LIMIT 1`,
      [transactionId, paymentMethod, opts.batchId, opts.studentId],
      tx,
    );
    if (used) {
      throw new Error("This transaction ID was already used. Please check it.");
    }
  }

  const proofFileId = opts.proof ? await saveStoredFile(opts.proof, tx) : null;
  const proofFileName = opts.proof?.name ?? null;

  let enrollmentId = 0;

  if (opts.allowReapply) {
    const [prev] = await dbQuery<{ id: number; proof_file_id: number | null }>(
      `SELECT id, proof_file_id FROM batch_enrollments
       WHERE batch_id = ? AND student_id = ?
         AND (status = 'rejected' OR (status = 'pending' AND payment_method = ?))
       LIMIT 1`,
      [opts.batchId, opts.studentId, NOT_PAID],
      tx,
    );
    const again = await dbExec(
      `UPDATE batch_enrollments
       SET payment_method = ?, transaction_id = ?, amount_paid = ?, payment_confirmed = ?,
           proof_file_id = ?, proof_file_name = ?, proof_file_data = NULL,
           status = ?, admin_note = NULL,
           reviewed_by = ?, reviewed_at = IF(? = 'approved', NOW(), NULL),
           created_at = NOW()
       WHERE batch_id = ? AND student_id = ?
         AND (status = 'rejected' OR (status = 'pending' AND payment_method = ?))`,
      [
        paymentMethod,
        transactionId,
        amountPaid,
        paymentConfirmed,
        proofFileId,
        proofFileName,
        status,
        opts.reviewedBy ?? null,
        status,
        opts.batchId,
        opts.studentId,
        NOT_PAID,
      ],
      tx,
    );
    if (again.affectedRows > 0) {
      if (prev?.proof_file_id && prev.proof_file_id !== proofFileId) {
        await dbExec("DELETE FROM stored_files WHERE id = ?", [prev.proof_file_id], tx);
      }
      const [existing] = await dbQuery<{ id: number }>(
        "SELECT id FROM batch_enrollments WHERE batch_id = ? AND student_id = ? LIMIT 1",
        [opts.batchId, opts.studentId],
        tx,
      );
      enrollmentId = existing?.id ?? 0;
    }
  }

  if (!enrollmentId) {
    try {
      const ins = await dbExec(
        `INSERT INTO batch_enrollments
           (batch_id, student_id, preferred_timing, applicant_notes, payment_method, transaction_id, amount_paid, payment_confirmed, proof_file_id, proof_file_name, proof_file_data, status, reviewed_by, reviewed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, IF(? = 'approved', NOW(), NULL))`,
        [
          opts.batchId,
          opts.studentId,
          opts.preferredTiming ?? null,
          opts.applicantNotes ?? null,
          paymentMethod,
          transactionId,
          amountPaid,
          paymentConfirmed,
          proofFileId,
          proofFileName,
          status,
          opts.reviewedBy ?? null,
          status,
        ],
        tx,
      );
      enrollmentId = ins.insertId;
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error(
          opts.duplicateErrorMessage || "You have already sent a request for this batch.",
        );
      }
      throw err;
    }
  }

  const applicationNo = await assignApplicationNo(tx, enrollmentId);

  let receiptNo: string | null = null;
  if (approved) {
    receiptNo = generateReceiptNo(enrollmentId);
    await dbExec(
      "UPDATE batch_enrollments SET receipt_no = COALESCE(receipt_no, ?), receipt_issued_at = COALESCE(receipt_issued_at, NOW()) WHERE id = ?",
      [receiptNo, enrollmentId],
      tx,
    );
    await dbExec(SET_CLASS, [opts.batchId, opts.studentId], tx);
  }

  return {
    enrollmentId,
    applicationNo,
    status,
    paymentConfirmed: approved,
    receiptNo,
  };
}
