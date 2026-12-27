import type { SessionUser } from "../types";
import { dbQuery, marks } from "./db";
import { getLinkedStudentIds } from "./auth";

/** Classes a student belongs to: the one set by the office and those of approved batches. */
const STUDENT_CLASSES = `
  SELECT u.id AS student_id, u.class_id FROM users u WHERE u.role = 'student' AND u.class_id IS NOT NULL
  UNION
  SELECT be.student_id, b.class_id FROM batch_enrollments be
  JOIN batches b ON b.id = be.batch_id WHERE be.status = 'approved'`;

export interface ClassAccess {
  /** All classes of the student. */
  mine: number[];
  /** Those of them whose lectures, tests and links may be opened. */
  open: number[];
}

/** A class with a paid batch opens only after the payment is approved. */
export async function studentClasses(studentIds: number[]): Promise<ClassAccess> {
  if (studentIds.length === 0) return { mine: [], open: [] };
  const rows = await dbQuery<{ class_id: number; is_open: number }>(
    `SELECT sc.class_id,
            (NOT EXISTS (SELECT 1 FROM batches b
                         WHERE b.class_id = sc.class_id AND b.is_active = 1 AND b.fee_amount > 0)
             OR EXISTS (SELECT 1 FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
                        WHERE b.class_id = sc.class_id AND be.student_id = sc.student_id
                          AND be.status = 'approved')) AS is_open
     FROM (${STUDENT_CLASSES}) sc
     WHERE sc.student_id IN (${marks(studentIds)})`,
    studentIds,
  );
  return {
    mine: [...new Set(rows.map((r) => r.class_id))],
    open: [...new Set(rows.filter((r) => Number(r.is_open)).map((r) => r.class_id))],
  };
}

/** The students a student or parent account is about; null for staff. */
export async function ownStudentIds(user: SessionUser): Promise<number[] | null> {
  if (user.role === "admin" || user.role === "teacher") return null;
  return user.role === "student" ? [user.id] : getLinkedStudentIds(user.id);
}

/**
 * SQL condition for rows of a subject (alias "s") that this person may see. `own` lists columns
 * with the teacher who made the row, so a teacher keeps seeing their own work.
 */
export async function subjectScope(
  user: SessionUser,
  own?: string,
): Promise<{ where: string; params: number[] }> {
  if (user.role === "admin") return { where: "1 = 1", params: [] };
  if (user.role === "teacher") {
    return own
      ? { where: `(s.teacher_id = ? OR ${own} = ?)`, params: [user.id, user.id] }
      : { where: "s.teacher_id = ?", params: [user.id] };
  }
  const { open } = await studentClasses((await ownStudentIds(user)) ?? []);
  return open.length > 0
    ? { where: `s.class_id IN (${marks(open)})`, params: open }
    : { where: "1 = 0", params: [] };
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
