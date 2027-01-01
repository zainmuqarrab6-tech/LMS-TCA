/**
 * Months 2, 3, ... of a monthly batch. Month 1 is paid with the enrollment itself.
 * Pure date maths on "YYYY-MM-DD" (Pakistan dates), so it can be tested without a database.
 */

/** A month's voucher is made this many days before it is due, so the student sees it in time. */
export const VOUCHER_LEAD_DAYS = 7;
/** Weeks that open on or after the due date lock when the fee is this many days late. */
export const FEE_GRACE_DAYS = 7;
/** Safety cap for a batch without an end date. */
export const MAX_FEE_PERIODS = 24;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** 15 Jan + 1 month = 15 Feb; 31 Jan + 1 month = 28 (or 29) Feb. */
export function addMonthsPK(day: string, months: number): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, lastDay))).toISOString().slice(0, 10);
}

function shiftDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2027-02-15" -> "February 2027", the same words the admin's voucher form stores. */
export function voucherMonthLabel(day: string): string {
  const [year, month] = day.split("-").map(Number);
  return `${MONTHS[(month ?? 1) - 1]} ${year}`;
}

export interface FeePeriod {
  /** 2 for the second month of the batch, and so on. */
  periodNo: number;
  dueDate: string;
  label: string;
}

/**
 * The monthly vouchers a batch should have by `today`: month n is due n-1 months after the start
 * and is made VOUCHER_LEAD_DAYS before that. A month that starts after the batch ends is not billed.
 */
export function duePeriods(startDate: string, endDate: string | null, today: string): FeePeriod[] {
  const start = startDate.slice(0, 10);
  const end = endDate ? endDate.slice(0, 10) : null;
  const periods: FeePeriod[] = [];
  for (let periodNo = 2; periodNo <= MAX_FEE_PERIODS; periodNo += 1) {
    const dueDate = addMonthsPK(start, periodNo - 1);
    if (end && dueDate > end) break;
    if (shiftDays(dueDate, -VOUCHER_LEAD_DAYS) > today) break;
    periods.push({ periodNo, dueDate, label: voucherMonthLabel(dueDate) });
  }
  return periods;
}

/** Due dates before this day are more than FEE_GRACE_DAYS late. */
export function lateBefore(today: string): string {
  return shiftDays(today, -FEE_GRACE_DAYS);
}

/** Is a week that opens at `opensAt` ("YYYY-MM-DD HH:MM:SS") closed by a late fee due on `lockFrom`? */
export function weekFeeLocked(opensAt: string | null, lockFrom: string | null | undefined): boolean {
  if (!opensAt || !lockFrom) return false;
  return opensAt.slice(0, 10) >= lockFrom.slice(0, 10);
}
