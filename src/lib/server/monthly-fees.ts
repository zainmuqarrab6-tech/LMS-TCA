import { LMS_KEEPS_SCHOOL_RECORDS } from "../features";
import { duePeriods } from "../fee-schedule";
import { todayPK } from "../utils";
import { dbExec, dbQuery, marks } from "./db";
import { log } from "./logger";

/**
 * Makes the vouchers for months 2, 3, ... of every approved enrollment in a monthly batch.
 * Month 1 is the enrollment payment itself. Safe to run any number of times: each month of each
 * enrollment gets one voucher (unique key), and a voucher the admin already made by hand for the
 * same student and month is taken over instead of billing twice.
 */
export async function ensureMonthlyVouchers(studentIds?: number[], today = todayPK()): Promise<number> {
  if (!LMS_KEEPS_SCHOOL_RECORDS) return 0;
  if (studentIds && studentIds.length === 0) return 0;
  const enrollments = await dbQuery<{
    enrollment_id: number;
    student_id: number;
    start_date: string;
    end_date: string | null;
    fee_amount: string;
  }>(
    `SELECT be.id AS enrollment_id, be.student_id, b.start_date, b.end_date, b.fee_amount
     FROM batch_enrollments be
     JOIN batches b ON b.id = be.batch_id
     JOIN users u ON u.id = be.student_id
     WHERE be.status = 'approved' AND be.payment_confirmed = 1
       AND b.fee_period = 'monthly' AND b.fee_amount > 0
       AND u.is_active = 1
       AND b.start_date <= ?
       ${studentIds ? `AND be.student_id IN (${marks(studentIds)})` : ""}`,
    [today, ...(studentIds ?? [])],
  );
  let made = 0;
  for (const e of enrollments) {
    for (const p of duePeriods(String(e.start_date), e.end_date ? String(e.end_date) : null, today)) {
      const [mine] = await dbQuery<{ id: number }>(
        "SELECT id FROM fee_vouchers WHERE enrollment_id = ? AND period_no = ? LIMIT 1",
        [e.enrollment_id, p.periodNo],
      );
      if (mine) continue;
      const [same] = await dbQuery<{ id: number; enrollment_id: number | null }>(
        "SELECT id, enrollment_id FROM fee_vouchers WHERE student_id = ? AND voucher_month = ? LIMIT 1",
        [e.student_id, p.label],
      );
      if (same && same.enrollment_id === null) {
        // The admin made this month by hand: link it, so it counts for this batch and is not billed twice
        await dbExec("UPDATE fee_vouchers SET enrollment_id = ?, period_no = ? WHERE id = ? AND enrollment_id IS NULL", [
          e.enrollment_id,
          p.periodNo,
          same.id,
        ]);
        continue;
      }
      // Two monthly courses of one student in the same month: each keeps its own voucher
      const label = same ? `${p.label} #${e.enrollment_id}` : p.label;
      const res = await dbExec(
        `INSERT INTO fee_vouchers (student_id, voucher_month, amount, due_date, enrollment_id, period_no)
         VALUES (?, ?, CAST(? AS DECIMAL(10,2)), ?, ?, ?)
         ON DUPLICATE KEY UPDATE id = id`,
        [e.student_id, label, Number(e.fee_amount).toFixed(2), p.dueDate, e.enrollment_id, p.periodNo],
      );
      if (res.affectedRows === 1) made += 1;
    }
  }
  return made;
}

const EVERY_MS = 60 * 60_000;
let lastFullRun = 0;
let running: Promise<void> | null = null;

/** The whole school at most once an hour; a student's own months whenever they look. */
export async function ensureAllMonthlyVouchers(force = false): Promise<void> {
  if (!force && Date.now() - lastFullRun < EVERY_MS) return;
  running ??= ensureMonthlyVouchers()
    .then((made) => {
      lastFullRun = Date.now();
      if (made > 0) log("info", "fees.monthly", "Made monthly fee vouchers", { made });
    })
    .catch((err) => log("error", "fees.monthly", err))
    .finally(() => {
      running = null;
    });
  await running;
}

/** Runs at start and every hour, so a student who never opens the LMS still gets the voucher. */
export function startMonthlyFeeJob(): void {
  if (!LMS_KEEPS_SCHOOL_RECORDS) return;
  // unref: the timers never keep the process alive on their own (DOM and Node timer types differ)
  const soon = setTimeout(() => void ensureAllMonthlyVouchers(true), 30_000) as unknown as { unref?: () => void };
  const hourly = setInterval(() => void ensureAllMonthlyVouchers(true), EVERY_MS) as unknown as { unref?: () => void };
  soon.unref?.();
  hourly.unref?.();
}
