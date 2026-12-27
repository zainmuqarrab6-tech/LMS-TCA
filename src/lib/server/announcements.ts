import type { SessionUser } from "../types";
import { ownStudentIds, studentClasses, taughtClassIds } from "./access";
import { marks } from "./db";

/** SQL condition for the announcements (alias "a") meant for this person. */
export async function announcementScope(user: SessionUser): Promise<{ where: string; params: number[] }> {
  if (user.role === "admin") return { where: "1 = 1", params: [] };
  const audience = { teacher: "teachers", student: "students", parent: "parents" }[user.role];
  const classes =
    user.role === "teacher"
      ? ((await taughtClassIds(user)) ?? [])
      : (await studentClasses((await ownStudentIds(user)) ?? [])).member;
  const parts = [`a.audience IN ('all', '${audience}')`];
  const params: number[] = [];
  if (classes.length > 0) {
    parts.push(`(a.audience = 'class' AND a.class_id IN (${marks(classes)}))`);
    params.push(...classes);
  }
  if (user.role === "teacher") {
    parts.push("a.author_id = ?");
    params.push(user.id);
  }
  return { where: `(${parts.join(" OR ")})`, params };
}
