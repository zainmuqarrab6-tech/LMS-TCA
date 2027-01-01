import type { SessionUser } from "../types";
import { dbQuery, marks } from "./db";
import { getLinkedStudentIds } from "./auth";
import { addDaysPK, parsePK } from "../utils";

/** Classes a student belongs to: the one set by the office and those of payment-confirmed approved batches. */
const STUDENT_CLASSES = `
  SELECT u.id AS student_id, u.class_id FROM users u WHERE u.role = 'student' AND u.class_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM batches p WHERE p.class_id = u.class_id AND p.is_active = 1 AND p.fee_amount > 0)
    AND NOT EXISTS (SELECT 1 FROM batch_enrollments pe JOIN batches pb ON pb.id = pe.batch_id
                    WHERE pe.student_id = u.id AND pb.class_id = u.class_id
                      AND (pe.status != 'approved' OR pe.payment_confirmed = 0))
  UNION
  SELECT be.student_id, b.class_id FROM batch_enrollments be
  JOIN batches b ON b.id = be.batch_id WHERE be.status = 'approved' AND be.payment_confirmed = 1`;

export interface ClassAccess {
  /** All classes of the student, also those that are still locked. */
  mine: number[];
  /** Paid or given by the office; the batch may start later. */
  member: number[];
  /** Those whose lectures, tests and links may be opened now. */
  open: number[];
  /** When a class opens, for members whose batch has not started: "2027-01-15 16:00:00". */
  opensAt: Map<number, string>;
  /** From when the weeks of a course are counted. Missing: there is no start, so every week is open. */
  startsAt: Map<number, string>;
}

/** Week 2 opens 7 days after the start of the batch, at the same time of day, and ends when week 3 opens. */
export function weekTimes(access: ClassAccess, classId: number, weekNo: number | null) {
  const start = access.startsAt.get(classId);
  const classOpen = access.open.includes(classId);
  if (!weekNo || !start) return { opensAt: null, endsAt: null, open: classOpen, over: false };
  const after = (weeks: number) => addDaysPK(start.slice(0, 10), weeks * 7) + start.slice(10);
  const opensAt = after(weekNo - 1);
  const endsAt = after(weekNo);
  const now = Date.now();
  return { opensAt, endsAt, open: classOpen && parsePK(opensAt).getTime() <= now, over: parsePK(endsAt).getTime() <= now };
}

/**
 * Who may open what:
 * - in an approved batch: from its start date and time;
 * - applied for a batch: after the payment is approved;
 * - put into a class by the office: at once, unless that class has a paid batch.
 */
export async function studentClasses(studentIds: number[]): Promise<ClassAccess> {
  const access: ClassAccess = { mine: [], member: [], open: [], opensAt: new Map(), startsAt: new Map() };
  if (studentIds.length === 0) return access;
  const rows = await dbQuery<{
    student_id: number;
    class_id: number;
    status: "office" | "approved" | "pending";
    starts_at: string | null;
    started: number;
    paid: number;
  }>(
    `SELECT x.*, EXISTS (SELECT 1 FROM batches p
                         WHERE p.class_id = x.class_id AND p.is_active = 1 AND p.fee_amount > 0) AS paid
     FROM (
       SELECT u.id AS student_id, u.class_id, 'office' AS status, TIMESTAMP(c.start_date) AS starts_at, 0 AS started
       FROM users u JOIN classes c ON c.id = u.class_id WHERE u.role = 'student' AND u.class_id IS NOT NULL
       UNION ALL
       SELECT be.student_id, b.class_id,
              IF(be.status = 'approved' AND be.payment_confirmed = 1, 'approved', 'pending') AS status,
              TIMESTAMP(b.start_date, b.start_time),
              TIMESTAMP(b.start_date, b.start_time) <= NOW()
       FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
       WHERE be.status IN ('approved', 'pending')
     ) x
     WHERE x.student_id IN (${marks(studentIds)})`,
    studentIds,
  );
  const mine = new Set(rows.map((r) => r.class_id));
  const member = new Set<number>();
  const open = new Set<number>();
  // Of two children in one class, the one who is further on counts
  const always = new Set<number>();
  const count = (classId: number, start: string | null) => {
    if (!start) always.add(classId);
    const known = access.startsAt.get(classId);
    if (start && (!known || start < known)) access.startsAt.set(classId, start);
  };
  for (const key of new Set(rows.map((r) => `${r.student_id}-${r.class_id}`))) {
    const own = rows.filter((r) => `${r.student_id}-${r.class_id}` === key);
    const classId = own[0]!.class_id;
    const approved = own.filter((r) => r.status === "approved");
    if (approved.length === 0) {
      if (own.some((r) => r.status === "office" && !Number(r.paid)) && !own.some((r) => r.status === "pending")) {
        member.add(classId);
        open.add(classId);
        count(classId, own.find((r) => r.status === "office")!.starts_at);
      }
      continue;
    }
    member.add(classId);
    count(classId, approved.map((r) => r.starts_at!).sort()[0]!);
    if (approved.some((r) => Number(r.started))) {
      open.add(classId);
      continue;
    }
    const first = [...approved.map((r) => r.starts_at!), access.opensAt.get(classId)].filter(Boolean).sort()[0]!;
    access.opensAt.set(classId, first);
  }
  // A parent with two children in one class sees it as soon as one child may
  for (const classId of open) access.opensAt.delete(classId);
  for (const classId of always) access.startsAt.delete(classId);
  return { ...access, mine: [...mine], member: [...member], open: [...open] };
}

/** The students a student or parent account is about; null for staff. */
export async function ownStudentIds(user: SessionUser): Promise<number[] | null> {
  if (user.role === "admin" || user.role === "teacher") return null;
  return user.role === "student" ? [user.id] : getLinkedStudentIds(user.id);
}

export interface ScopeContext {
  studentIds?: number[] | null;
  access?: ClassAccess | null;
}

/**
 * SQL condition for rows of a subject (alias "s") that this person may see. `own` lists columns
 * with the teacher who made the row, so a teacher keeps seeing their own work.
 */
export async function subjectScope(
  user: SessionUser,
  own?: string,
  ctx?: ScopeContext,
): Promise<{ where: string; params: number[] }> {
  if (user.role === "admin") return { where: "1 = 1", params: [] };
  if (user.role === "teacher") {
    return own
      ? { where: `(s.teacher_id = ? OR ${own} = ?)`, params: [user.id, user.id] }
      : { where: "s.teacher_id = ?", params: [user.id] };
  }
  const studentIds = ctx?.studentIds !== undefined ? (ctx.studentIds ?? []) : ((await ownStudentIds(user)) ?? []);
  const { open } = ctx?.access ?? (await studentClasses(studentIds));
  return open.length > 0
    ? { where: `s.class_id IN (${marks(open)})`, params: open }
    : { where: "1 = 0", params: [] };
}

/** The join link is given to students from 15 minutes before a live class until its end. */
export const JOIN_LINK = `IF(NOW() BETWEEN DATE_SUB(lc.scheduled_at, INTERVAL 15 MINUTE)
  AND DATE_ADD(lc.scheduled_at, INTERVAL lc.duration_minutes MINUTE), lc.meeting_url, NULL)`;

/**
 * Live classes (alias "lc", subject "s") this person may see. Students see the timetable of their
 * classes also before the batch starts, and classes for one batch only if they are in it.
 */
export async function liveClassScope(
  user: SessionUser,
  ctx?: ScopeContext,
): Promise<{ where: string; params: (number | string)[]; staff: boolean }> {
  const studentIds = ctx?.studentIds !== undefined ? ctx.studentIds : await ownStudentIds(user);
  if (!studentIds) return { ...(await subjectScope(user, "lc.teacher_id", ctx)), staff: true };
  const { open, opensAt } = ctx?.access ?? (await studentClasses(studentIds));
  // Classes held before the batch starts belong to the batches before it
  const waiting = [...opensAt];
  const of = [
    ...(open.length > 0 ? [`s.class_id IN (${marks(open)})`] : []),
    ...waiting.map(() => "(s.class_id = ? AND lc.scheduled_at >= ?)"),
  ];
  if (of.length === 0) return { where: "1 = 0", params: [], staff: false };
  return {
    where: `(${of.join(" OR ")}) AND (lc.batch_id IS NULL OR EXISTS (
      SELECT 1 FROM batch_enrollments be WHERE be.batch_id = lc.batch_id AND be.status = 'approved'
        AND be.payment_confirmed = 1
        AND be.student_id IN (${marks(studentIds)})))`,
    params: [...open, ...waiting.flat(), ...studentIds],
    staff: false,
  };
}

/** Why a class is closed for its student. */
export function lockedError(access: ClassAccess, classId: number): Error {
  return new Error(access.opensAt.has(classId) ? "NOT_STARTED" : "PAYMENT_REQUIRED");
}

/** Admin: every subject. Teacher: only the subjects given to them. */
export async function requireOwnSubject(user: SessionUser, subjectId: number): Promise<number> {
  const [subject] = await dbQuery<{ class_id: number; teacher_id: number | null }>(
    "SELECT class_id, teacher_id FROM subjects WHERE id = ?",
    [subjectId],
  );
  if (!subject) throw new Error("This subject was not found.");
  if (user.role !== "admin" && subject.teacher_id !== user.id) throw new Error("FORBIDDEN");
  return subject.class_id;
}

/** Classes a teacher teaches; null for the admin, who has all. */
export async function taughtClassIds(user: SessionUser): Promise<number[] | null> {
  if (user.role === "admin") return null;
  const rows = await dbQuery<{ class_id: number }>(
    "SELECT DISTINCT class_id FROM subjects WHERE teacher_id = ?",
    [user.id],
  );
  return rows.map((r) => r.class_id);
}

export interface ClassStudent {
  id: number;
  name: string;
  rollNo: string | null;
}

export async function studentsOfClass(classId: number): Promise<ClassStudent[]> {
  const rows = await dbQuery<{ id: number; name: string; roll_no: string | null }>(
    `SELECT DISTINCT u.id, u.name, u.roll_no
     FROM (${STUDENT_CLASSES}) sc JOIN users u ON u.id = sc.student_id
     WHERE sc.class_id = ? AND u.is_active = 1
     ORDER BY u.name ASC, u.id ASC`,
    [classId],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, rollNo: r.roll_no }));
}
