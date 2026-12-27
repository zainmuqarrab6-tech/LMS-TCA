import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import type {
  AcademicStream,
  AssignmentItem,
  AssignmentSubmission,
  ChildResult,
  ClassGroup,
  LessonAssignmentSummary,
  LessonItem,
  QuizAttemptRow,
  QuizItem,
  QuizQuestion,
  SubjectItem,
} from "./types";
import { dbExec, dbQuery, marks, transaction } from "./server/db";
import { ownStudentIds, requireOwnSubject, studentClasses, subjectScope, taughtClassIds } from "./server/access";
import { requireRole, requireUser } from "./server/auth";
import { addDaysPK, parseVideoSource, toNotesPreviewUrl, todayPK } from "./utils";

const LOCKED = "Enroll in an active batch and complete payment verification to unlock lectures.";

/** May this student open things of this subject now? */
async function requireOpenSubject(studentId: number, subjectId: number): Promise<void> {
  const [subject] = await dbQuery<{ class_id: number }>("SELECT class_id FROM subjects WHERE id = ?", [subjectId]);
  const access = await studentClasses([studentId]);
  if (!subject || !access.mine.includes(subject.class_id)) throw new Error("FORBIDDEN");
  if (!access.open.includes(subject.class_id)) throw new Error("PAYMENT_REQUIRED");
}

// -------- Classes & Subjects (Courses) --------

/** Admin: all classes. Teacher: the classes they teach. */
export const getClassesFn = createServerFn({ method: "GET" }).handler(async (): Promise<ClassGroup[]> => {
  const user = await requireRole(["admin", "teacher"]);
  const taught = await taughtClassIds(user);
  if (taught && taught.length === 0) return [];
  const rows = await dbQuery<{
    id: number;
    name: string;
    stream: AcademicStream;
    session_year: string;
    start_date: string | null;
    end_date: string | null;
    student_count: number;
  }>(
    `SELECT c.id, c.name, c.stream, c.session_year, c.start_date, c.end_date, COUNT(u.id) AS student_count
     FROM classes c
     LEFT JOIN users u ON u.class_id = c.id AND u.role = 'student' AND u.is_active = 1
     ${taught ? `WHERE c.id IN (${marks(taught)})` : ""}
     GROUP BY c.id
     ORDER BY c.stream ASC, c.name ASC`,
    taught ?? [],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    stream: r.stream,
    sessionYear: r.session_year,
    startDate: r.start_date,
    endDate: r.end_date,
    studentCount: Number(r.student_count),
  }));
});

const monthName = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** A class has either a session name ("2026-2027") or exact dates. */
export const saveClassFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      /** Left out for a new class. */
      id?: number | null;
      name: string;
      stream: AcademicStream;
      sessionYear?: string;
      startDate?: string | null;
      endDate?: string | null;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const name = input.text(data.name, "the class name", 120);
    const stream = input.text(data.stream, "the course type", 40);
    const start = data.startDate ? input.date(data.startDate, "Start date") : null;
    const end = start ? input.date(data.endDate, "End date") : null;
    if (start && end && end < start) throw new Error("The end date is before the start date.");
    const session =
      start && end ? `${monthName(start)} - ${monthName(end)}` : input.text(data.sessionYear, "the session", 20);
    const values = [name, stream, session, start, end];
    try {
      if (data.id) {
        const id = input.id(data.id, "the class");
        await dbExec(
          "UPDATE classes SET name = ?, stream = ?, session_year = ?, start_date = ?, end_date = ? WHERE id = ?",
          [...values, id],
        );
        return { ok: true, id };
      }
      const res = await dbExec(
        "INSERT INTO classes (name, stream, session_year, start_date, end_date) VALUES (?, ?, ?, ?, ?)",
        values,
      );
      return { ok: true, id: res.insertId };
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error("A class with this name and session already exists.");
      }
      throw err;
    }
  });

export const getSubjectsFn = createServerFn({ method: "GET" }).handler(async (): Promise<SubjectItem[]> => {
  const user = await requireUser();
  const studentIds = await ownStudentIds(user);
  const access = studentIds ? await studentClasses(studentIds) : null;
  if (access && access.mine.length === 0) return [];

  const where = access
    ? `WHERE s.class_id IN (${marks(access.mine)})`
    : user.role === "teacher"
      ? "WHERE s.teacher_id = ?"
      : "";
  const rows = await dbQuery<{
    id: number;
    class_id: number;
    class_name: string;
    stream: AcademicStream;
    code: string;
    name: string;
    teacher_id: number | null;
    teacher_name: string | null;
    description: string | null;
    lesson_count: number;
  }>(
    `SELECT s.id, s.class_id, c.name AS class_name, c.stream, s.code, s.name,
            s.teacher_id, u.name AS teacher_name, s.description,
            (SELECT COUNT(*) FROM lessons l WHERE l.subject_id = s.id) AS lesson_count
     FROM subjects s
     JOIN classes c ON c.id = s.class_id
     LEFT JOIN users u ON u.id = s.teacher_id
     ${where}
     ORDER BY c.stream ASC, c.name ASC, s.name ASC`,
    access ? access.mine : user.role === "teacher" ? [user.id] : [],
  );

  const completed = new Map<number, number>();
  if (user.role === "student") {
    const done = await dbQuery<{ subject_id: number; cnt: number }>(
      `SELECT l.subject_id, COUNT(*) AS cnt
       FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id
       WHERE lp.student_id = ? GROUP BY l.subject_id`,
      [user.id],
    );
    for (const r of done) completed.set(r.subject_id, Number(r.cnt));
  }

  return rows.map((r) => {
    const hasAccess = !access || access.open.includes(r.class_id);
    return {
      id: r.id,
      classId: r.class_id,
      className: r.class_name,
      stream: r.stream,
      code: r.code,
      name: r.name,
      teacherId: r.teacher_id,
      teacherName: r.teacher_name,
      description: r.description,
      lessonCount: Number(r.lesson_count),
      completedCount: completed.get(r.id) ?? 0,
      hasAccess,
      accessReason: hasAccess ? null : LOCKED,
    };
  });
});

export const saveSubjectFn = createServerFn({ method: "POST" })
  .validator(
    (data: { id?: number | null; classId: number; code: string; name: string; teacherId?: number | null }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const classId = input.id(data.classId, "the class");
    const code = input.text(data.code, "the subject code", 30).toUpperCase();
    const name = input.text(data.name, "the subject name", 120);
    const teacherId = data.teacherId ? input.id(data.teacherId, "the teacher") : null;
    if (teacherId) {
      const [teacher] = await dbQuery("SELECT id FROM users WHERE id = ? AND role = 'teacher'", [teacherId]);
      if (!teacher) throw new Error("This teacher was not found.");
    }
    if (data.id) {
      await dbExec("UPDATE subjects SET code = ?, name = ?, teacher_id = ? WHERE id = ?", [
        code,
        name,
        teacherId,
        input.id(data.id, "the subject"),
      ]);
      return { ok: true, id: data.id };
    }
    const res = await dbExec("INSERT INTO subjects (class_id, code, name, teacher_id) VALUES (?, ?, ?, ?)", [
      classId,
      code,
      name,
      teacherId,
    ]);
    return { ok: true, id: res.insertId };
  });

// -------- Lectures --------

interface SubmissionRow {
  id: number;
  assignment_id: number;
  student_id: number;
  student_name?: string;
  roll_no?: string | null;
  submission_url: string | null;
  submission_file_name: string | null;
  submission_file_mime: string | null;
  answer_text: string | null;
  submitted_at: string;
  marks_obtained: string | null;
  feedback: string | null;
  status: "submitted" | "graded";
}

/** Everything but the file itself, which can be 4 MB for each student. */
const SUBMISSION_COLUMNS = `sub.id, sub.assignment_id, sub.student_id, sub.submission_url,
  sub.submission_file_name, sub.submission_file_mime, sub.answer_text, sub.submitted_at,
  sub.marks_obtained, sub.feedback, sub.status`;

const toSubmission = (r: SubmissionRow): AssignmentSubmission => ({
  id: r.id,
  assignmentId: r.assignment_id,
  studentId: r.student_id,
  studentName: r.student_name,
  rollNo: r.roll_no,
  submissionUrl: r.submission_url,
  submissionFileName: r.submission_file_name,
  submissionFileMime: r.submission_file_mime,
  answerText: r.answer_text,
  submittedAt: r.submitted_at,
  marksObtained: r.marks_obtained === null ? null : Number(r.marks_obtained),
  feedback: r.feedback,
  status: r.status,
});

export const getLessonsFn = createServerFn({ method: "GET" })
  .validator((data: { subjectId: number }) => data)
  .handler(async ({ data }): Promise<LessonItem[]> => {
    const user = await requireUser();
    const subjectId = input.id(data.subjectId, "the subject");
    const isStaff = user.role === "admin" || user.role === "teacher";
    if (isStaff) {
      await requireOwnSubject(user, subjectId);
    } else {
      const scope = await subjectScope(user);
      const [open] = await dbQuery(`SELECT s.id FROM subjects s WHERE s.id = ? AND ${scope.where}`, [
        subjectId,
        ...scope.params,
      ]);
      if (!open) throw new Error("PAYMENT_REQUIRED");
    }

    const rows = await dbQuery<{
      id: number;
      subject_id: number;
      chapter_title: string;
      title: string;
      description: string | null;
      video_url: string | null;
      notes_url: string | null;
      duration_minutes: number;
      sort_order: number;
      created_at: string;
    }>(
      `SELECT id, subject_id, chapter_title, title, description, video_url, notes_url,
              duration_minutes, sort_order, created_at
       FROM lessons WHERE subject_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [subjectId],
    );

    const progress = new Map<number, number>();
    if (user.role === "student") {
      const watched = await dbQuery<{ lesson_id: number; watch_percent: number }>(
        "SELECT lesson_id, watch_percent FROM lesson_progress WHERE student_id = ?",
        [user.id],
      );
      for (const r of watched) progress.set(r.lesson_id, Number(r.watch_percent));
    }

    // The task that belongs to a lecture is shown right below its video
    const tasks = await dbQuery<{
      id: number;
      lesson_id: number;
      title: string;
      instructions: string;
      due_date: string;
      max_marks: number;
    }>(
      `SELECT id, lesson_id, title, instructions, due_date, max_marks FROM assignments
       WHERE subject_id = ? AND lesson_id IS NOT NULL ORDER BY id DESC`,
      [subjectId],
    );
    const mine = new Map<number, AssignmentSubmission>();
    if (user.role === "student" && tasks.length > 0) {
      const subs = await dbQuery<SubmissionRow>(
        `SELECT ${SUBMISSION_COLUMNS} FROM assignment_submissions sub
         WHERE sub.student_id = ? AND sub.assignment_id IN (${marks(tasks)})`,
        [user.id, ...tasks.map((t) => t.id)],
      );
      for (const s of subs) mine.set(s.assignment_id, toSubmission(s));
    }
    const taskByLesson = new Map<number, LessonAssignmentSummary>();
    for (const t of tasks) {
      if (taskByLesson.has(t.lesson_id)) continue;
      taskByLesson.set(t.lesson_id, {
        id: t.id,
        title: t.title,
        instructions: t.instructions,
        dueDate: t.due_date,
        maxMarks: Number(t.max_marks),
        mySubmission: mine.get(t.id) ?? null,
      });
    }

    return rows.map((r) => {
      const video = parseVideoSource(r.video_url);
      return {
        id: r.id,
        subjectId: r.subject_id,
        chapterTitle: r.chapter_title,
        title: r.title,
        description: r.description,
        videoUrl: isStaff ? r.video_url : null,
        videoProvider: video.provider,
        youtubeId: video.youtubeId,
        embedUrl: video.provider === "youtube" ? null : video.embedUrl,
        notesPreviewUrl: toNotesPreviewUrl(r.notes_url),
        durationMinutes: Number(r.duration_minutes),
        sortOrder: Number(r.sort_order),
        completed: progress.has(r.id),
        watchPercent: progress.get(r.id) ?? 0,
        assignment: taskByLesson.get(r.id) ?? null,
        createdAt: r.created_at,
      };
    });
  });

export const saveLessonFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      /** Left out for a new lecture. */
      id?: number | null;
      subjectId: number;
      chapterTitle: string;
      title: string;
      description?: string;
      videoUrl?: string;
      notesUrl?: string;
      durationMinutes?: number;
      inlineAssignmentTitle?: string;
      inlineAssignmentInstructions?: string;
      inlineAssignmentDueDate?: string;
      inlineAssignmentMaxMarks?: number;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const chapter = input.text(data.chapterTitle, "the chapter", 160);
    const title = input.text(data.title, "the lecture title", 200);
    const description = input.optionalText(data.description, "The summary", 5000);
    const videoUrl = input.webLink(data.videoUrl, "The video link");
    if (videoUrl && parseVideoSource(videoUrl).provider === "none") {
      throw new Error("This video link is not supported. Use a YouTube, Vimeo or Google Drive file link.");
    }
    const notesUrl = input.webLink(data.notesUrl, "The notes link");
    const minutes = input.whole(data.durationMinutes || 0, "Duration", 0, 1000);
    if (data.id) {
      await dbExec(
        `UPDATE lessons SET chapter_title = ?, title = ?, description = ?, video_url = ?, notes_url = ?,
                duration_minutes = ? WHERE id = ? AND subject_id = ?`,
        [chapter, title, description, videoUrl, notesUrl, minutes, input.id(data.id, "the lecture"), subjectId],
      );
      return { ok: true, id: data.id };
    }
    const taskTitle = input.optionalText(data.inlineAssignmentTitle, "The assignment title", 200);
    const task = taskTitle && {
      title: taskTitle,
      instructions:
        input.optionalText(data.inlineAssignmentInstructions, "The instructions", 10_000) ||
        "Complete the task explained in this lecture and upload your work below.",
      dueDate: data.inlineAssignmentDueDate
        ? input.dateTime(data.inlineAssignmentDueDate, "Due date")
        : `${addDaysPK(todayPK(), 7)} 23:59:00`,
      maxMarks: input.whole(data.inlineAssignmentMaxMarks || 20, "Marks", 1, 1000),
    };

    return transaction(async (tx) => {
      const res = await dbExec(
        `INSERT INTO lessons (subject_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by)
         SELECT ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1, ? FROM lessons WHERE subject_id = ?`,
        [subjectId, chapter, title, description, videoUrl, notesUrl, minutes, user.id, subjectId],
        tx,
      );
      if (task) {
        await dbExec(
          `INSERT INTO assignments (subject_id, lesson_id, teacher_id, title, instructions, due_date, max_marks)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [subjectId, res.insertId, user.id, task.title, task.instructions, task.dueDate, task.maxMarks],
          tx,
        );
      }
      return { ok: true, id: res.insertId };
    });
  });

export const deleteLessonFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const lessonId = input.id(data.id, "the lecture");
    const [lesson] = await dbQuery<{ subject_id: number }>("SELECT subject_id FROM lessons WHERE id = ?", [lessonId]);
    if (!lesson) return { ok: true };
    await requireOwnSubject(user, lesson.subject_id);
    // Its assignment stays, with the work students handed in.
    await transaction(async (tx) => {
      await dbExec("UPDATE assignments SET lesson_id = NULL WHERE lesson_id = ?", [lessonId], tx);
      await dbExec("DELETE FROM lessons WHERE id = ?", [lessonId], tx);
    });
    return { ok: true };
  });

export const toggleLessonCompleteFn = createServerFn({ method: "POST" })
  .validator((data: { lessonId: number; completed: boolean }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const lessonId = input.id(data.lessonId, "the lecture");
    const [lesson] = await dbQuery<{ subject_id: number }>("SELECT subject_id FROM lessons WHERE id = ?", [lessonId]);
    if (!lesson) throw new Error("This lecture was not found.");
    await requireOpenSubject(user.id, lesson.subject_id);
    if (data.completed) {
      await dbExec(
        `INSERT INTO lesson_progress (lesson_id, student_id, watch_percent) VALUES (?, ?, 100)
         ON DUPLICATE KEY UPDATE watch_percent = 100`,
        [lessonId, user.id],
      );
    } else {
      await dbExec("DELETE FROM lesson_progress WHERE lesson_id = ? AND student_id = ?", [lessonId, user.id]);
    }
    return { ok: true };
  });

// -------- Assignments & Grading --------

/** Groups each child's result by assignment or quiz, for the parent's view. */
function byItem(rows: { item_id: number; student_name: string; result: string }[]) {
  const map = new Map<number, ChildResult[]>();
  for (const r of rows) {
    map.set(r.item_id, [...(map.get(r.item_id) ?? []), { studentName: r.student_name, result: r.result }]);
  }
  return map;
}

export const getAssignmentsFn = createServerFn({ method: "GET" }).handler(async (): Promise<AssignmentItem[]> => {
  const user = await requireUser();
  const scope = await subjectScope(user, "a.teacher_id");
  const rows = await dbQuery<{
    id: number;
    subject_id: number;
    lesson_id: number | null;
    lesson_title: string | null;
    subject_name: string;
    class_id: number;
    class_name: string;
    teacher_id: number;
    teacher_name: string;
    title: string;
    instructions: string;
    attachment_url: string | null;
    due_date: string;
    max_marks: number;
    submission_count: number;
  }>(
    `SELECT a.id, a.subject_id, a.lesson_id, l.title AS lesson_title,
            s.name AS subject_name, s.class_id, c.name AS class_name,
            a.teacher_id, u.name AS teacher_name, a.title, a.instructions, a.attachment_url,
            a.due_date, a.max_marks,
            (SELECT COUNT(*) FROM assignment_submissions sub WHERE sub.assignment_id = a.id) AS submission_count
     FROM assignments a
     JOIN subjects s ON s.id = a.subject_id
     LEFT JOIN lessons l ON l.id = a.lesson_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = a.teacher_id
     WHERE ${scope.where}
     ORDER BY a.due_date DESC, a.id DESC`,
    scope.params,
  );

  const studentIds = (await ownStudentIds(user)) ?? [];
  const mine = new Map<number, AssignmentSubmission>();
  let children = new Map<number, ChildResult[]>();
  if (studentIds.length > 0) {
    const subs = await dbQuery<SubmissionRow>(
      `SELECT ${SUBMISSION_COLUMNS}, u.name AS student_name
       FROM assignment_submissions sub JOIN users u ON u.id = sub.student_id
       WHERE sub.student_id IN (${marks(studentIds)})`,
      studentIds,
    );
    if (user.role === "student") for (const s of subs) mine.set(s.assignment_id, toSubmission(s));
    else {
      children = byItem(
        subs.map((s) => ({
          item_id: s.assignment_id,
          student_name: s.student_name!,
          result: s.status === "graded" ? `${Number(s.marks_obtained)} marks` : "Submitted",
        })),
      );
    }
  }

  return rows.map((r) => ({
    id: r.id,
    subjectId: r.subject_id,
    lessonId: r.lesson_id,
    lessonTitle: r.lesson_title,
    subjectName: r.subject_name,
    classId: r.class_id,
    className: r.class_name,
    teacherId: r.teacher_id,
    teacherName: r.teacher_name,
    title: r.title,
    instructions: r.instructions,
    attachmentUrl: r.attachment_url,
    dueDate: r.due_date,
    maxMarks: Number(r.max_marks),
    submissionCount: Number(r.submission_count),
    mySubmission: mine.get(r.id) ?? null,
    children: children.get(r.id),
  }));
});

export const createAssignmentFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      subjectId: number;
      title: string;
      instructions: string;
      attachmentUrl?: string;
      dueDate: string;
      maxMarks: number;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const res = await dbExec(
      `INSERT INTO assignments (subject_id, teacher_id, title, instructions, attachment_url, due_date, max_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        subjectId,
        user.id,
        input.text(data.title, "the assignment title", 200),
        input.text(data.instructions, "the instructions", 10_000),
        input.webLink(data.attachmentUrl, "The worksheet link"),
        input.dateTime(data.dueDate, "Due date"),
        input.whole(data.maxMarks, "Marks", 1, 1000),
      ],
    );
    return { ok: true, id: res.insertId };
  });

/** The assignment, if this staff member may manage it. */
async function requireOwnAssignment(user: { id: number; role: string }, assignmentId: number) {
  const [row] = await dbQuery<{ id: number; max_marks: number; teacher_id: number; subject_teacher: number | null }>(
    `SELECT a.id, a.max_marks, a.teacher_id, s.teacher_id AS subject_teacher
     FROM assignments a JOIN subjects s ON s.id = a.subject_id WHERE a.id = ?`,
    [assignmentId],
  );
  if (!row) throw new Error("This assignment was not found.");
  if (user.role !== "admin" && row.teacher_id !== user.id && row.subject_teacher !== user.id) {
    throw new Error("FORBIDDEN");
  }
  return row;
}

export const deleteAssignmentFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const assignmentId = input.id(data.id, "the assignment");
    await requireOwnAssignment(user, assignmentId);
    const res = await dbExec(
      `DELETE FROM assignments WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM assignment_submissions sub WHERE sub.assignment_id = ?)`,
      [assignmentId, assignmentId],
    );
    if (res.affectedRows === 0) {
      throw new Error("Students have already handed in work, so this assignment cannot be deleted.");
    }
    return { ok: true };
  });

export const submitAssignmentFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      assignmentId: number;
      submissionUrl?: string;
      answerText?: string;
      fileName?: string | null;
      fileData?: string | null;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const assignmentId = input.id(data.assignmentId, "the assignment");
    const [assignment] = await dbQuery<{ subject_id: number }>("SELECT subject_id FROM assignments WHERE id = ?", [
      assignmentId,
    ]);
    if (!assignment) throw new Error("This assignment was not found.");
    await requireOpenSubject(user.id, assignment.subject_id);

    const link = input.webLink(data.submissionUrl, "The link");
    const answer = input.optionalText(data.answerText, "The answer", 20_000);
    const file = input.file(data.fileName, data.fileData);
    if (!link && !answer && !file) throw new Error("Please write your answer or choose a file.");

    // What is left empty keeps what was handed in before. Marked work is final.
    const res = await dbExec(
      `UPDATE assignment_submissions
       SET submission_url = COALESCE(?, submission_url), answer_text = COALESCE(?, answer_text),
           submission_file_name = COALESCE(?, submission_file_name),
           submission_file_mime = COALESCE(?, submission_file_mime),
           submission_file_data = COALESCE(?, submission_file_data), submitted_at = NOW()
       WHERE assignment_id = ? AND student_id = ? AND status = 'submitted'`,
      [link, answer, file?.name ?? null, file?.mime ?? null, file?.data ?? null, assignmentId, user.id],
    );
    if (res.affectedRows > 0) return { ok: true };
    try {
      await dbExec(
        `INSERT INTO assignment_submissions
           (assignment_id, student_id, submission_url, submission_file_name, submission_file_mime, submission_file_data, answer_text)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [assignmentId, user.id, link, file?.name ?? null, file?.mime ?? null, file?.data ?? null, answer],
      );
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error("Your work is already marked, so it cannot be changed.");
      }
      throw err;
    }
    return { ok: true };
  });

export const getSubmissionsFn = createServerFn({ method: "GET" })
  .validator((data: { assignmentId: number }) => data)
  .handler(async ({ data }): Promise<AssignmentSubmission[]> => {
    const user = await requireRole(["admin", "teacher"]);
    const assignmentId = input.id(data.assignmentId, "the assignment");
    await requireOwnAssignment(user, assignmentId);
    const rows = await dbQuery<SubmissionRow>(
      `SELECT ${SUBMISSION_COLUMNS}, u.name AS student_name, u.roll_no
       FROM assignment_submissions sub JOIN users u ON u.id = sub.student_id
       WHERE sub.assignment_id = ? ORDER BY sub.submitted_at DESC, sub.id DESC`,
      [assignmentId],
    );
    return rows.map(toSubmission);
  });

export const getSubmissionFileFn = createServerFn({ method: "GET" })
  .validator((data: { submissionId: number }) => data)
  .handler(async ({ data }): Promise<{ name: string; data: string }> => {
    const user = await requireRole(["admin", "teacher", "student"]);
    const [row] = await dbQuery<{ assignment_id: number; student_id: number; name: string | null; data: string | null }>(
      `SELECT assignment_id, student_id, submission_file_name AS name, submission_file_data AS data
       FROM assignment_submissions WHERE id = ?`,
      [input.id(data.submissionId, "the file")],
    );
    if (!row?.data) throw new Error("This file was not found.");
    if (user.role === "student") {
      if (row.student_id !== user.id) throw new Error("FORBIDDEN");
    } else {
      await requireOwnAssignment(user, row.assignment_id);
    }
    return { name: row.name || "assignment", data: row.data };
  });

export const gradeSubmissionFn = createServerFn({ method: "POST" })
  .validator((data: { submissionId: number; marksObtained: number; feedback?: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const submissionId = input.id(data.submissionId, "the submission");
    const [row] = await dbQuery<{ assignment_id: number }>(
      "SELECT assignment_id FROM assignment_submissions WHERE id = ?",
      [submissionId],
    );
    if (!row) throw new Error("This submission was not found.");
    const assignment = await requireOwnAssignment(user, row.assignment_id);
    await dbExec(
      `UPDATE assignment_submissions
       SET marks_obtained = ?, feedback = ?, status = 'graded', graded_by = ?, graded_at = NOW()
       WHERE id = ?`,
      [
        input.number(data.marksObtained, "Marks", 0, Number(assignment.max_marks)),
        input.optionalText(data.feedback, "The feedback", 5000),
        user.id,
        submissionId,
      ],
    );
    return { ok: true };
  });

// -------- Quizzes & MCQs --------

type Option = "A" | "B" | "C" | "D";
const OPTIONS = ["A", "B", "C", "D"] as const;
/** Extra time for a slow connection when the clock reaches zero. */
const GRACE_SECONDS = 45;

export const getQuizzesFn = createServerFn({ method: "GET" }).handler(async (): Promise<QuizItem[]> => {
  const user = await requireUser();
  const isStaff = user.role === "admin" || user.role === "teacher";
  const scope = await subjectScope(user, "q.teacher_id");
  const rows = await dbQuery<{
    id: number;
    subject_id: number;
    subject_name: string;
    class_id: number;
    class_name: string;
    teacher_name: string;
    title: string;
    description: string | null;
    time_limit_minutes: number;
    is_published: number;
    question_count: number;
    total_marks: string;
    attempt_count: number;
  }>(
    `SELECT q.id, q.subject_id, s.name AS subject_name, s.class_id, c.name AS class_name,
            u.name AS teacher_name, q.title, q.description, q.time_limit_minutes, q.is_published,
            (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
            (SELECT COALESCE(SUM(qq.marks), 0) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS total_marks,
            (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count
     FROM quizzes q
     JOIN subjects s ON s.id = q.subject_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = q.teacher_id
     WHERE ${scope.where} ${isStaff ? "" : "AND q.is_published = 1"}
     ORDER BY q.created_at DESC, q.id DESC`,
    scope.params,
  );

  const studentIds = (await ownStudentIds(user)) ?? [];
  const attempts =
    studentIds.length === 0
      ? []
      : await dbQuery<{
          id: number;
          quiz_id: number;
          student_name: string;
          score: number;
          total_marks: number;
          submitted_at: string;
        }>(
          `SELECT qa.id, qa.quiz_id, u.name AS student_name, qa.score, qa.total_marks, qa.submitted_at
           FROM quiz_attempts qa JOIN users u ON u.id = qa.student_id
           WHERE qa.student_id IN (${marks(studentIds)})`,
          studentIds,
        );
  const mine = new Map(user.role === "student" ? attempts.map((a) => [a.quiz_id, a]) : []);
  const children = byItem(
    user.role === "parent"
      ? attempts.map((a) => ({
          item_id: a.quiz_id,
          student_name: a.student_name,
          result: `${a.score} / ${a.total_marks}`,
        }))
      : [],
  );

  return rows.map((r) => {
    const attempt = mine.get(r.id);
    return {
      id: r.id,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      classId: r.class_id,
      className: r.class_name,
      teacherName: r.teacher_name,
      title: r.title,
      description: r.description,
      timeLimitMinutes: Number(r.time_limit_minutes),
      totalMarks: Number(r.total_marks),
      isPublished: Boolean(r.is_published),
      questionCount: Number(r.question_count),
      attemptCount: Number(r.attempt_count),
      children: children.get(r.id),
      myAttempt: attempt
        ? {
            id: attempt.id,
            score: Number(attempt.score),
            totalMarks: Number(attempt.total_marks),
            submittedAt: attempt.submitted_at,
          }
        : null,
    };
  });
});

export const createQuizFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      subjectId: number;
      title: string;
      description?: string;
      timeLimitMinutes: number;
      questions: Array<{
        questionText: string;
        optionA: string;
        optionB: string;
        optionC: string;
        optionD: string;
        correctOption: Option;
        marks?: number;
      }>;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const title = input.text(data.title, "the quiz title", 200);
    const description = input.optionalText(data.description, "The description", 5000);
    const minutes = input.whole(data.timeLimitMinutes, "Time limit", 1, 300);
    if (!Array.isArray(data.questions) || data.questions.length === 0) throw new Error("Add at least one question.");
    if (data.questions.length > 200) throw new Error("A quiz can have at most 200 questions.");
    const questions = data.questions.map((q, i) => {
      const n = i + 1;
      return [
        input.text(q.questionText, `question ${n}`, 5000),
        ...OPTIONS.map((o) => input.text(q[`option${o}`], `option ${o} of question ${n}`, 300)),
        input.oneOf(q.correctOption, `the correct answer of question ${n}`, OPTIONS),
        input.whole(q.marks || 1, `Marks of question ${n}`, 1, 100),
      ];
    });

    return transaction(async (tx) => {
      const quiz = await dbExec(
        "INSERT INTO quizzes (subject_id, teacher_id, title, description, time_limit_minutes, is_published) VALUES (?, ?, ?, ?, ?, 1)",
        [subjectId, user.id, title, description, minutes],
        tx,
      );
      for (const q of questions) {
        await dbExec(
          `INSERT INTO quiz_questions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [quiz.insertId, ...q],
          tx,
        );
      }
      return { ok: true, id: quiz.insertId };
    });
  });

async function requireOwnQuiz(user: { id: number; role: string }, quizId: number): Promise<void> {
  const [row] = await dbQuery<{ teacher_id: number; subject_teacher: number | null }>(
    `SELECT q.teacher_id, s.teacher_id AS subject_teacher
     FROM quizzes q JOIN subjects s ON s.id = q.subject_id WHERE q.id = ?`,
    [quizId],
  );
  if (!row) throw new Error("This quiz was not found.");
  if (user.role !== "admin" && row.teacher_id !== user.id && row.subject_teacher !== user.id) {
    throw new Error("FORBIDDEN");
  }
}

export const deleteQuizFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const quizId = input.id(data.id, "the quiz");
    await requireOwnQuiz(user, quizId);
    const res = await dbExec(
      `DELETE FROM quizzes WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM quiz_attempts qa WHERE qa.quiz_id = ?)`,
      [quizId, quizId],
    );
    if (res.affectedRows === 0) throw new Error("Students have already taken this quiz, so it cannot be deleted.");
    return { ok: true };
  });

export const getQuizAttemptsFn = createServerFn({ method: "GET" })
  .validator((data: { quizId: number }) => data)
  .handler(async ({ data }): Promise<QuizAttemptRow[]> => {
    const user = await requireRole(["admin", "teacher"]);
    const quizId = input.id(data.quizId, "the quiz");
    await requireOwnQuiz(user, quizId);
    const rows = await dbQuery<{
      student_id: number;
      name: string;
      roll_no: string | null;
      score: number | null;
      total_marks: number | null;
      submitted_at: string | null;
    }>(
      `SELECT u.id AS student_id, u.name, u.roll_no, qa.score, qa.total_marks, qa.submitted_at
       FROM (SELECT student_id FROM quiz_attempts WHERE quiz_id = ?
             UNION SELECT student_id FROM quiz_starts WHERE quiz_id = ?) x
       JOIN users u ON u.id = x.student_id
       LEFT JOIN quiz_attempts qa ON qa.quiz_id = ? AND qa.student_id = u.id
       ORDER BY qa.score DESC, u.name ASC`,
      [quizId, quizId, quizId],
    );
    return rows.map((r) => ({
      studentId: r.student_id,
      studentName: r.name,
      rollNo: r.roll_no,
      score: r.score === null ? null : Number(r.score),
      totalMarks: Number(r.total_marks ?? 0),
      submittedAt: r.submitted_at,
    }));
  });

/** For a student whose phone or internet failed: the quiz can be taken once more. */
export const allowQuizAgainFn = createServerFn({ method: "POST" })
  .validator((data: { quizId: number; studentId: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const quizId = input.id(data.quizId, "the quiz");
    const studentId = input.id(data.studentId, "the student");
    await requireOwnQuiz(user, quizId);
    await transaction(async (tx) => {
      await dbExec("DELETE FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?", [quizId, studentId], tx);
      await dbExec("DELETE FROM quiz_starts WHERE quiz_id = ? AND student_id = ?", [quizId, studentId], tx);
    });
    return { ok: true };
  });

async function openQuiz(studentId: number, quizId: number) {
  const [quiz] = await dbQuery<{ subject_id: number; time_limit_minutes: number }>(
    "SELECT subject_id, time_limit_minutes FROM quizzes WHERE id = ? AND is_published = 1",
    [quizId],
  );
  if (!quiz) throw new Error("This quiz was not found.");
  await requireOpenSubject(studentId, quiz.subject_id);
  const [done] = await dbQuery("SELECT id FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?", [
    quizId,
    studentId,
  ]);
  if (done) throw new Error("You have already taken this quiz.");
  return quiz;
}

/** Seconds since the student opened the quiz, by the database clock; null if never opened. */
async function secondsUsed(quizId: number, studentId: number): Promise<number | null> {
  const [row] = await dbQuery<{ used: number }>(
    "SELECT TIMESTAMPDIFF(SECOND, started_at, NOW()) AS used FROM quiz_starts WHERE quiz_id = ? AND student_id = ?",
    [quizId, studentId],
  );
  return row ? Number(row.used) : null;
}

async function saveAttempt(quizId: number, studentId: number, answers: Record<string, Option>) {
  const questions = await dbQuery<{ id: number; correct_option: Option; marks: number }>(
    "SELECT id, correct_option, marks FROM quiz_questions WHERE quiz_id = ?",
    [quizId],
  );
  let score = 0;
  let totalMarks = 0;
  const given: Record<string, Option> = {};
  for (const q of questions) {
    totalMarks += Number(q.marks);
    const answer = answers[String(q.id)];
    if (!answer || !OPTIONS.includes(answer)) continue;
    given[String(q.id)] = answer;
    if (answer === q.correct_option) score += Number(q.marks);
  }
  try {
    await dbExec(
      "INSERT INTO quiz_attempts (quiz_id, student_id, answers_json, score, total_marks) VALUES (?, ?, ?, ?, ?)",
      [quizId, studentId, JSON.stringify(given), score, totalMarks],
    );
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") throw new Error("You have already taken this quiz.");
    throw err;
  }
  return { score, totalMarks };
}

/** Opens the quiz. The clock starts once and keeps running if the page is closed. */
export const startQuizFn = createServerFn({ method: "POST" })
  .validator((data: { quizId: number }) => data)
  .handler(
    async ({ data }): Promise<{ timeOver: true } | { timeOver: false; secondsLeft: number; questions: QuizQuestion[] }> => {
      const user = await requireRole(["student"]);
      const quizId = input.id(data.quizId, "the quiz");
      const quiz = await openQuiz(user.id, quizId);
      await dbExec("INSERT IGNORE INTO quiz_starts (quiz_id, student_id, started_at) VALUES (?, ?, NOW())", [
        quizId,
        user.id,
      ]);
      const secondsLeft = Number(quiz.time_limit_minutes) * 60 - ((await secondsUsed(quizId, user.id)) ?? 0);
      if (secondsLeft <= 0) {
        // Nothing was handed in while there was time. The teacher can allow another try.
        await saveAttempt(quizId, user.id, {});
        return { timeOver: true };
      }
      const rows = await dbQuery<{
        id: number;
        question_text: string;
        option_a: string;
        option_b: string;
        option_c: string;
        option_d: string;
        marks: number;
      }>(
        `SELECT id, question_text, option_a, option_b, option_c, option_d, marks
         FROM quiz_questions WHERE quiz_id = ? ORDER BY id ASC`,
        [quizId],
      );
      return {
        timeOver: false,
        secondsLeft,
        questions: rows.map((r) => ({
          id: r.id,
          quizId,
          questionText: r.question_text,
          optionA: r.option_a,
          optionB: r.option_b,
          optionC: r.option_c,
          optionD: r.option_d,
          marks: Number(r.marks),
        })),
      };
    },
  );

export const submitQuizAttemptFn = createServerFn({ method: "POST" })
  .validator((data: { quizId: number; answers: Record<string, Option> }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const quizId = input.id(data.quizId, "the quiz");
    const quiz = await openQuiz(user.id, quizId);
    const used = await secondsUsed(quizId, user.id);
    if (used === null) throw new Error("Please open the quiz first.");
    if (used > Number(quiz.time_limit_minutes) * 60 + GRACE_SECONDS) {
      throw new Error("The time for this quiz is over. Please talk to your teacher.");
    }
    return saveAttempt(quizId, user.id, data.answers && typeof data.answers === "object" ? data.answers : {});
  });
