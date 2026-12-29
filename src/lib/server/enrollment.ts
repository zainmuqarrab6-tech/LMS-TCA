import { dbQuery, type transaction } from "./db";

/** Batches (alias "b") that still take students. */
export const OPEN_FOR_NEW = "(b.is_active = 1 AND (b.end_date IS NULL OR b.end_date >= CURDATE()))";

/** A student without a class gets the class of the batch only after payment is confirmed. */
export const SET_CLASS = `UPDATE users u JOIN batch_enrollments be ON be.student_id = u.id
  JOIN batches b ON b.id = be.batch_id
  SET u.class_id = COALESCE(u.class_id, b.class_id)
  WHERE be.batch_id = ? AND be.student_id = ? AND be.status = 'approved' AND be.payment_confirmed = 1`;

/** Generates a readable application reference like TCA-2026-0001. */
export async function generateApplicationNo(
  tx: Parameters<Parameters<typeof transaction>[0]>[0],
): Promise<string> {
  const year = new Date().getFullYear();
  const [row] = await dbQuery<{ next_id: number }>(
    "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM batch_enrollments",
    [],
    tx,
  );
  const seq = Number(row?.next_id ?? 1);
  return `TCA-${year}-${String(seq).padStart(4, "0")}`;
}

/** Generates a readable official receipt reference like TCA-RCP-2027-0001. */
export function generateReceiptNo(enrollmentId: number): string {
  const year = new Date().getFullYear();
  return `TCA-RCP-${year}-${String(enrollmentId).padStart(4, "0")}`;
}
