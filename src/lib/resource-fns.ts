import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import { requireRole, requireUser } from "./server/auth";
import { ownStudentIds, requireOwnSubject, studentClasses, subjectScope, weekTimes } from "./server/access";
import { dbExec, dbQuery } from "./server/db";
import type { CourseResourceItem, ResourceCategory } from "./types";

const CATEGORIES: readonly ResourceCategory[] = ["notes", "slides", "practice", "guide"];

interface ResourceRow {
  id: number;
  subject_id: number;
  subject_name: string;
  class_id: number;
  class_name: string;
  week_id: number | null;
  week_no: number | null;
  week_title: string | null;
  title: string;
  category: ResourceCategory;
  description: string | null;
  file_url: string;
  file_type: string;
  sort_order: number;
  created_at: string;
}

export const getCourseResourcesFn = createServerFn({ method: "GET" })
  .validator((data?: { subjectId?: number | null }) => data ?? {})
  .handler(async ({ data }): Promise<CourseResourceItem[]> => {
    const user = await requireUser();
    const isStaff = user.role === "admin" || user.role === "teacher";
    const subjectId = data?.subjectId ? input.id(data.subjectId, "the course") : null;

    if (isStaff && subjectId) {
      await requireOwnSubject(user, subjectId);
    }

    const ownIds = isStaff ? null : await ownStudentIds(user);
    const access = ownIds ? await studentClasses(ownIds) : null;
    if (access && access.member.length === 0) return [];

    // Paid students/parents see locked resources (with fileUrl: null & opensAt) even before batch start
    const whereParts: string[] = [];
    const params: (string | number)[] = [];
    if (access) {
      whereParts.push(`s.class_id IN (${access.member.map(() => "?").join(", ")})`);
      params.push(...access.member);
    } else {
      const scope = await subjectScope(user);
      whereParts.push(scope.where);
      params.push(...scope.params);
    }

    if (subjectId) {
      whereParts.push("cr.subject_id = ?");
      params.push(subjectId);
    }

    const rows = await dbQuery<ResourceRow>(
      `SELECT cr.id, cr.subject_id, s.name AS subject_name, s.class_id, c.name AS class_name,
              cr.week_id, w.week_no, w.title AS week_title,
              cr.title, cr.category, cr.description, cr.file_url, cr.file_type,
              cr.sort_order, cr.created_at
       FROM course_resources cr
       JOIN subjects s ON s.id = cr.subject_id
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN course_weeks w ON w.id = cr.week_id
       WHERE ${whereParts.join(" AND ")}
       ORDER BY COALESCE(w.week_no, 0) ASC, cr.sort_order ASC, cr.id ASC`,
      params,
    );

    const visible = access ? rows.filter((r) => access.member.includes(r.class_id)) : rows;

    return visible.map((r) => {
      const times = access
        ? weekTimes(access, r.class_id, r.week_no)
        : { open: true, opensAt: null, endsAt: null, over: false };
      return {
        id: r.id,
        subjectId: r.subject_id,
        subjectName: r.subject_name,
        classId: r.class_id,
        className: r.class_name,
        weekId: r.week_id,
        weekNo: r.week_no,
        weekTitle: r.week_title,
        title: r.title,
        category: r.category,
        description: r.description,
        fileUrl: times.open ? r.file_url : null,
        fileType: r.file_type,
        open: times.open,
        opensAt: times.opensAt,
        sortOrder: Number(r.sort_order),
        createdAt: r.created_at,
      };
    });
  });

export const saveCourseResourceFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      subjectId: number;
      weekId?: number | null;
      title: string;
      category: ResourceCategory;
      description?: string;
      fileUrl: string;
      fileType?: string;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the course");
    await requireOwnSubject(user, subjectId);

    let weekId: number | null = null;
    if (data.weekId) {
      weekId = input.id(data.weekId, "the week");
      const [week] = await dbQuery("SELECT id FROM course_weeks WHERE id = ? AND subject_id = ?", [weekId, subjectId]);
      if (!week) throw new Error("This week belongs to another course.");
    }

    const title = input.text(data.title, "the resource title", 200);
    const category = input.oneOf(data.category, "the category", CATEGORIES);
    const description = input.optionalText(data.description, "The description", 2000);
    const fileUrl = input.webLink(data.fileUrl, "The file link");
    if (!fileUrl) throw new Error("Please add a valid file link.");
    const guessedType = /\.zip(\?|$)/i.test(fileUrl) ? "ZIP" : /\.pdf(\?|$)/i.test(fileUrl) ? "PDF" : "FILE";
    const fileType = (input.optionalText(data.fileType, "File type", 40) || guessedType).toUpperCase();

    const res = await dbExec(
      `INSERT INTO course_resources (subject_id, week_id, title, category, description, file_url, file_type, sort_order, created_by)
       SELECT ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1, ? FROM course_resources WHERE subject_id = ?`,
      [subjectId, weekId, title, category, description, fileUrl, fileType, user.id, subjectId],
    );
    return { ok: true, id: res.insertId };
  });

export const deleteCourseResourceFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const resourceId = input.id(data.id, "the resource");
    const [row] = await dbQuery<{ subject_id: number }>("SELECT subject_id FROM course_resources WHERE id = ?", [resourceId]);
    if (!row) throw new Error("This resource was not found.");
    await requireOwnSubject(user, row.subject_id);
    await dbExec("DELETE FROM course_resources WHERE id = ?", [resourceId]);
    return { ok: true };
  });
