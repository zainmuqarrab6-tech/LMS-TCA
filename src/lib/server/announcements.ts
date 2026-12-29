import type { SessionUser } from "../types";
import { ownStudentIds, studentClasses, taughtClassIds } from "./access";
import { marks } from "./db";

/** SQL condition for the announcements (alias "a") meant for this person. */
export async function announcementScope(user: SessionUser): Promise<{ where: string; params: (number | string)[] }> {
  if (user.role === "admin") return { where: "1 = 1", params: [] };
  const audience = { teacher: "teachers", student: "students", parent: "parents" }[user.role];
  const studentIds = user.role === "teacher" ? [] : ((await ownStudentIds(user)) ?? []);
  const classes =
    user.role === "teacher"
      ? ((await taughtClassIds(user)) ?? [])
      : (await studentClasses(studentIds)).member;
  const parts = [`a.audience IN ('all', '${audience}')`];
  const params: (number | string)[] = [];
  if (classes.length > 0) {
    if (user.role === "teacher") {
      parts.push(`(a.audience = 'class' AND a.class_id IN (${marks(classes)}))`);
      params.push(...classes);
    } else if (studentIds.length > 0) {
      parts.push(
        `(a.audience = 'class' AND a.class_id IN (${marks(classes)}) AND (a.batch_id IS NULL OR EXISTS (
          SELECT 1 FROM batch_enrollments be
          WHERE be.batch_id = a.batch_id AND be.status = 'approved' AND be.payment_confirmed = 1
            AND be.student_id IN (${marks(studentIds)})
        )))`,
      );
      params.push(...classes, ...studentIds);
    }
  }
  if (user.role === "teacher") {
    parts.push("a.author_id = ?");
    params.push(user.id);
  }
  return { where: `(${parts.join(" OR ")})`, params };
}
