import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import type {
  CourseWeek,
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
import { dbExec, dbQuery, marks, syncAcademyCourses, transaction } from "./server/db";
import { readStoredFile, saveStoredFile } from "./server/files";
import { type ClassAccess, lockedError, ownStudentIds, requireOwnSubject, studentClasses, subjectScope, taughtClassIds, weekClosedError, weekTimes } from "./server/access";
import { requireRole, requireUser } from "./server/auth";
import { addDaysPK, parseVideoSource, toNotesPreviewUrl, todayPK } from "./utils";

/** May this student open things of this subject now? */
async function requireOpenSubject(studentId: number, subjectId: number, weekId: number | null) {
  const [subject] = await dbQuery<{ class_id: number }>("SELECT class_id FROM subjects WHERE id = ?", [subjectId]);
  const access = await studentClasses([studentId]);
  if (!subject || !access.mine.includes(subject.class_id)) throw new Error("FORBIDDEN");
  if (!access.open.includes(subject.class_id)) throw lockedError(access, subject.class_id);
  const [week] = weekId ? await dbQuery<{ week_no: number }>("SELECT week_no FROM course_weeks WHERE id = ?", [weekId]) : [];
  const times = weekTimes(access, subject.class_id, week?.week_no ?? null);
  if (!times.open) throw weekClosedError(times);
  return times;
}

/** The week, if it belongs to this subject; null if none was chosen. */
async function weekOfSubject(weekId: number | null | undefined, subjectId: number): Promise<number | null> {
  if (!weekId) return null;
  const id = input.id(weekId, "the week");
  const [week] = await dbQuery("SELECT id FROM course_weeks WHERE id = ? AND subject_id = ?", [id, subjectId]);
  if (!week) throw new Error("This week belongs to another subject.");
  return id;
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
    subject_id: number | null;
    teacher_id: number | null;
    teacher_name: string | null;
    open_now_batch_count: number;
    open_batch_count: number;
    total_batch_count: number;
    next_start_date: string | null;
    fee_amount: string | null;
    fee_period: string | null;
    student_count: number;
    week_count: number;
    lesson_count: number;
    linked_video_count: number;
    resource_count: number;
    assignment_count: number;
    quiz_count: number;
  }>(
    `SELECT c.id, c.name, c.stream, c.session_year, c.start_date, c.end_date,
            (SELECT s.id FROM subjects s WHERE s.class_id = c.id ORDER BY s.id ASC LIMIT 1) AS subject_id,
            (SELECT s.teacher_id FROM subjects s WHERE s.class_id = c.id AND s.teacher_id IS NOT NULL ORDER BY s.id ASC LIMIT 1) AS teacher_id,
            (SELECT t.name FROM subjects s JOIN users t ON t.id = s.teacher_id WHERE s.class_id = c.id AND s.teacher_id IS NOT NULL ORDER BY s.id ASC LIMIT 1) AS teacher_name,
            (SELECT COUNT(*) FROM batches b WHERE b.class_id = c.id AND b.is_active = 1 AND TIMESTAMP(b.start_date, b.start_time) <= NOW() AND (b.end_date IS NULL OR b.end_date >= CURDATE())) AS open_now_batch_count,
            (SELECT COUNT(*) FROM batches b WHERE b.class_id = c.id AND b.is_active = 1 AND (b.end_date IS NULL OR b.end_date >= CURDATE())) AS open_batch_count,
            (SELECT COUNT(*) FROM batches b WHERE b.class_id = c.id) AS total_batch_count,
            (SELECT b.start_date FROM batches b WHERE b.class_id = c.id ORDER BY b.is_active DESC, b.start_date DESC, b.id DESC LIMIT 1) AS next_start_date,
            (SELECT b.fee_amount FROM batches b WHERE b.class_id = c.id ORDER BY b.is_active DESC, b.id DESC LIMIT 1) AS fee_amount,
            (SELECT b.fee_period FROM batches b WHERE b.class_id = c.id ORDER BY b.is_active DESC, b.id DESC LIMIT 1) AS fee_period,
            (SELECT COUNT(DISTINCT x.sid) FROM (
               SELECT u.id AS sid FROM users u WHERE u.class_id = c.id AND u.role = 'student' AND u.is_active = 1
               UNION
               SELECT be.student_id AS sid FROM batch_enrollments be
               JOIN batches b ON b.id = be.batch_id
               JOIN users u2 ON u2.id = be.student_id
               WHERE b.class_id = c.id AND be.status = 'approved' AND be.payment_confirmed = 1 AND u2.is_active = 1
             ) x) AS student_count,
            (SELECT COUNT(*) FROM course_weeks cw JOIN subjects s ON s.id = cw.subject_id WHERE s.class_id = c.id) AS week_count,
            (SELECT COUNT(*) FROM lessons l JOIN subjects s ON s.id = l.subject_id WHERE s.class_id = c.id) AS lesson_count,
            (SELECT COUNT(*) FROM lessons l JOIN subjects s ON s.id = l.subject_id WHERE s.class_id = c.id AND l.video_url IS NOT NULL AND TRIM(l.video_url) != '') AS linked_video_count,
            (SELECT COUNT(*) FROM course_resources cr JOIN subjects s ON s.id = cr.subject_id WHERE s.class_id = c.id) AS resource_count,
            (SELECT COUNT(*) FROM assignments a JOIN subjects s ON s.id = a.subject_id WHERE s.class_id = c.id) AS assignment_count,
            (SELECT COUNT(*) FROM quizzes q JOIN subjects s ON s.id = q.subject_id WHERE s.class_id = c.id) AS quiz_count
     FROM classes c
     ${taught ? `WHERE c.id IN (${marks(taught)})` : ""}
     ORDER BY c.stream ASC, c.name ASC`,
    taught ?? [],
  );
  return rows.map((r) => {
    const openNowCount = Number(r.open_now_batch_count);
    const openBatchCount = Number(r.open_batch_count);
    const courseStatus =
      openNowCount > 0 ? "open_now" : openBatchCount > 0 ? "enrollment_open" : "coming_soon";
    return {
      id: r.id,
      name: r.name,
      stream: r.stream,
      sessionYear: r.session_year,
      startDate: r.start_date,
      endDate: r.end_date,
      subjectId: r.subject_id,
      teacherId: r.teacher_id,
      teacherName: r.teacher_name,
      courseStatus,
      nextStartDate: r.next_start_date,
      feeAmount: r.fee_amount !== null ? Number(r.fee_amount) : null,
      feePeriod: r.fee_period === "monthly" ? "monthly" : "total",
      openBatchCount,
      totalBatchCount: Number(r.total_batch_count),
      studentCount: Number(r.student_count),
      weekCount: Number(r.week_count),
      lessonCount: Number(r.lesson_count),
      linkedVideoCount: Number(r.linked_video_count),
      resourceCount: Number(r.resource_count),
      assignmentCount: Number(r.assignment_count),
      quizCount: Number(r.quiz_count),
    };
  });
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
      /** With a new course: make its subject at once, so that lectures can be added. */
      withSubject?: boolean;
      teacherId?: number | null;
      /** Optional: create Batch 1 immediately when creating a new course. */
      createBatch?: {
        title?: string;
        feeAmount: number;
        feePeriod?: "monthly" | "total";
        startTime?: string;
        isActive?: boolean;
      } | null;
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const name = input.text(data.name, "the course name", 120);
    const stream = input.text(data.stream, "the course type", 40);
    const start = data.startDate ? input.date(data.startDate, "Start date") : null;
    const end = start ? input.date(data.endDate, "End date") : null;
    if (start && end && end < start) throw new Error("The end date is before the start date.");
    const session =
      start && end ? `${monthName(start)} - ${monthName(end)}` : input.text(data.sessionYear, "the session", 20);
    const values = [name, stream, session, start, end];
    const hasTeacherUpdate = data.teacherId !== undefined;
    const teacherId = data.teacherId ? input.id(data.teacherId, "the teacher") : null;
    if (teacherId) {
      const [teacher] = await dbQuery("SELECT id FROM users WHERE id = ? AND role = 'teacher'", [teacherId]);
      if (!teacher) throw new Error("This teacher was not found.");
    }
    try {
      if (data.id) {
        const id = input.id(data.id, "the class");
        return await transaction(async (tx) => {
          await dbExec(
            "UPDATE classes SET name = ?, stream = ?, session_year = ?, start_date = ?, end_date = ? WHERE id = ?",
            [...values, id],
            tx,
          );
          if (hasTeacherUpdate) {
            const subRes = await dbExec("UPDATE subjects SET teacher_id = ? WHERE class_id = ?", [teacherId, id], tx);
            if (subRes.affectedRows === 0) {
              const code = `${name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "CRS"}-${id}`;
              await dbExec(
                "INSERT INTO subjects (class_id, code, name, teacher_id) VALUES (?, ?, ?, ?)",
                [id, code, name, teacherId],
                tx,
              );
            }
          }
          return { ok: true, id };
        });
      }
      const batchInput = data.createBatch;
      const batchFee = batchInput ? input.number(batchInput.feeAmount, "Fee", 0, 10_000_000) : 0;
      const batchFeePeriod = batchInput?.feePeriod === "monthly" ? "monthly" : "total";
      const batchTime = batchInput ? input.time(batchInput.startTime || "16:00", "Start time") : "16:00:00";
      const batchStartDate = start || todayPK();
      const batchTitle = batchInput
        ? input.optionalText(batchInput.title, "Batch title", 160) || `Batch 1 — ${name}`
        : "";
      const batchActive = batchInput ? (batchInput.isActive === false ? 0 : 1) : 1;

      return await transaction(async (tx) => {
        const res = await dbExec(
          "INSERT INTO classes (name, stream, session_year, start_date, end_date) VALUES (?, ?, ?, ?, ?)",
          values,
          tx,
        );
        if (data.withSubject || teacherId) {
          const code = `${name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "CRS"}-${res.insertId}`;
          await dbExec(
            "INSERT INTO subjects (class_id, code, name, teacher_id) VALUES (?, ?, ?, ?)",
            [res.insertId, code, name, teacherId],
            tx,
          );
        }
        if (batchInput) {
          await dbExec(
            `INSERT INTO batches (title, class_id, fee_amount, fee_period, start_date, start_time, end_date, description, payment_instructions, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
            [batchTitle, res.insertId, batchFee, batchFeePeriod, batchStartDate, batchTime, end, `${name} — Batch 1`, batchActive],
            tx,
          );
        }
        return { ok: true, id: res.insertId };
      });
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new Error("A course with this name and session already exists.");
      }
      throw err;
    }
  });

export const deleteClassFn = createServerFn({ method: "POST" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const classId = input.id(data.id, "the course");
    const res = await dbExec(
      `DELETE FROM classes
       WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM batches WHERE class_id = ?)
         AND NOT EXISTS (SELECT 1 FROM users WHERE class_id = ?)`,
      [classId, classId, classId],
    );
    if (res.affectedRows === 0) {
      throw new Error("This course still has batches or enrolled students and cannot be deleted. Close its batches instead.");
    }
    return { ok: true };
  });

export const syncAcademyCoursesFn = createServerFn({ method: "POST" }).handler(async () => {
  await requireRole(["admin"]);
  return syncAcademyCourses();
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
      paymentConfirmed: !access || access.member.includes(r.class_id),
      opensAt: access?.opensAt.get(r.class_id) ?? null,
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
    let access: Awaited<ReturnType<typeof studentClasses>> | null = null;
    let classId = 0;
    if (isStaff) {
      await requireOwnSubject(user, subjectId);
    } else {
      access = await studentClasses((await ownStudentIds(user)) ?? []);
      const [subject] = await dbQuery<{ class_id: number }>("SELECT class_id FROM subjects WHERE id = ?", [subjectId]);
      if (!subject) throw new Error("This subject was not found.");
      classId = subject.class_id;
      if (!access.open.includes(classId)) throw lockedError(access, classId);
    }

    const all = await dbQuery<{
      id: number;
      subject_id: number;
      week_id: number | null;
      week_no: number | null;
      chapter_title: string;
      day_label: string;
      title: string;
      description: string | null;
      video_url: string | null;
      notes_url: string | null;
      duration_minutes: number;
      sort_order: number;
      created_at: string;
    }>(
      `SELECT l.id, l.subject_id, l.week_id, w.week_no, COALESCE(w.title, l.chapter_title) AS chapter_title,
              l.chapter_title AS day_label,
              l.title, l.description, l.video_url, l.notes_url, l.duration_minutes, l.sort_order, l.created_at
       FROM lessons l LEFT JOIN course_weeks w ON w.id = l.week_id
       WHERE l.subject_id = ?
       ORDER BY w.week_no ASC, l.sort_order ASC, l.id ASC`,
      [subjectId],
    );
    // Lectures of coming weeks are not sent at all
    const rows = access ? all.filter((l) => weekTimes(access, classId, l.week_no).open) : all;
    const weekNos = new Map(all.map((l) => [l.id, l.week_no]));

    const progress = new Map<
      number,
      { watchPercent: number; positionSeconds: number; watchedSeconds: number; durationSeconds: number; completed: boolean }
    >();
    if (user.role === "student") {
      const watched = await dbQuery<{
        lesson_id: number;
        watch_percent: number;
        position_seconds: number;
        watched_seconds: number;
        duration_seconds: number;
        completed_at: string | null;
      }>(
        "SELECT lesson_id, watch_percent, position_seconds, watched_seconds, duration_seconds, completed_at FROM lesson_progress WHERE student_id = ?",
        [user.id],
      );
      for (const r of watched) {
        const pct = Number(r.watch_percent);
        progress.set(r.lesson_id, {
          watchPercent: pct,
          positionSeconds: Number(r.position_seconds),
          watchedSeconds: Number(r.watched_seconds),
          durationSeconds: Number(r.duration_seconds),
          completed: Boolean(r.completed_at) || pct >= 80,
        });
      }
    }

    // The task that belongs to a lecture is shown right below its video
    const tasks = await dbQuery<{
      id: number;
      lesson_id: number;
      title: string;
      instructions: string;
      due_date: string | null;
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
        ...workTimes(access, classId, weekNos.get(t.lesson_id) ?? null, t.due_date),
        maxMarks: Number(t.max_marks),
        mySubmission: mine.get(t.id) ?? null,
      });
    }

    return rows.map((r) => {
      const video = parseVideoSource(r.video_url);
      return {
        id: r.id,
        subjectId: r.subject_id,
        weekId: r.week_id,
        chapterTitle: r.chapter_title,
        dayLabel: r.day_label,
        title: r.title,
        description: r.description,
        videoUrl: isStaff ? r.video_url : null,
        videoProvider: video.provider,
        youtubeId: video.youtubeId,
        embedUrl: video.provider === "youtube" ? null : video.embedUrl,
        notesPreviewUrl: toNotesPreviewUrl(r.notes_url),
        durationMinutes: Number(r.duration_minutes),
        sortOrder: Number(r.sort_order),
        completed: progress.get(r.id)?.completed ?? false,
        watchPercent: progress.get(r.id)?.watchPercent ?? 0,
        positionSeconds: progress.get(r.id)?.positionSeconds ?? 0,
        watchedSeconds: progress.get(r.id)?.watchedSeconds ?? 0,
        durationSeconds: progress.get(r.id)?.durationSeconds ?? 0,
        assignment: taskByLesson.get(r.id) ?? null,
        createdAt: r.created_at,
      };
    });
  });

/**
 * The outline of a course for everyone who may see it, also before it opens:
 * weeks, topics and names, but no links and no questions.
 */
export const getOutlineFn = createServerFn({ method: "GET" })
  .validator((data: { subjectId: number }) => data)
  .handler(async ({ data }): Promise<CourseWeek[]> => {
    const user = await requireUser();
    const subjectId = input.id(data.subjectId, "the subject");
    const isStaff = user.role === "admin" || user.role === "teacher";
    if (isStaff) await requireOwnSubject(user, subjectId);
    const access = isStaff ? null : await studentClasses((await ownStudentIds(user)) ?? []);
    const [subject] = await dbQuery<{ class_id: number }>("SELECT class_id FROM subjects WHERE id = ?", [subjectId]);
    if (!subject || (access && !access.mine.includes(subject.class_id))) throw new Error("FORBIDDEN");
    if (access && !access.member.includes(subject.class_id)) throw new Error("PAYMENT_REQUIRED");
    const me = user.role === "student" ? user.id : 0;
    interface Row {
      id: number;
      week_id: number | null;
      title: string;
      done: number;
    }
    const [weeks, lessons, assignments, quizzes] = await Promise.all([
      dbQuery<{ id: number; week_no: number; title: string; topics: string | null }>(
        "SELECT id, week_no, title, topics FROM course_weeks WHERE subject_id = ? ORDER BY week_no",
        [subjectId],
      ),
      dbQuery<Row & { chapter_title: string; duration_minutes: number; has_video: number; has_notes: number }>(
        `SELECT l.id, l.week_id, l.title, l.chapter_title, l.duration_minutes,
                (l.video_url IS NOT NULL AND TRIM(l.video_url) != '') AS has_video,
                (l.notes_url IS NOT NULL AND TRIM(l.notes_url) != '') AS has_notes,
                EXISTS (SELECT 1 FROM lesson_progress p WHERE p.lesson_id = l.id AND p.student_id = ? AND (p.completed_at IS NOT NULL OR p.watch_percent >= 80)) AS done
         FROM lessons l WHERE l.subject_id = ? ORDER BY l.sort_order, l.id`,
        [me, subjectId],
      ),
      dbQuery<Row & { due_date: string | null }>(
        `SELECT a.id, a.week_id, a.title, a.due_date,
                EXISTS (SELECT 1 FROM assignment_submissions x WHERE x.assignment_id = a.id AND x.student_id = ?) AS done
         FROM assignments a WHERE a.subject_id = ? ORDER BY a.id`,
        [me, subjectId],
      ),
      dbQuery<Row>(
        `SELECT q.id, q.week_id, q.title,
                EXISTS (SELECT 1 FROM quiz_attempts x WHERE x.quiz_id = q.id AND x.student_id = ?) AS done
         FROM quizzes q WHERE q.subject_id = ? AND q.is_published = 1 ORDER BY q.id`,
        [me, subjectId],
      ),
    ]);
    const known = new Set(weeks.map((w) => w.id));
    const outline = [{ id: null, week_no: null, title: "For the whole course", topics: null }, ...weeks].map((w): CourseWeek => {
      const own = <T extends Row>(rows: T[]) =>
        rows.filter((r) => (w.id === null ? !r.week_id || !known.has(r.week_id) : r.week_id === w.id));
      const times = access
        ? weekTimes(access, subject.class_id, w.week_no)
        : { open: true, opensAt: null, endsAt: null, over: false, feeLocked: false };
      return {
        id: w.id,
        weekNo: w.week_no,
        title: w.title,
        topics: w.topics,
        open: times.open,
        opensAt: times.opensAt,
        endsAt: times.endsAt,
        feeLocked: times.feeLocked,
        lessons: own(lessons).map((l) => ({
          id: l.id,
          title: l.title,
          dayLabel: l.chapter_title,
          durationMinutes: Number(l.duration_minutes),
          completed: Boolean(Number(l.done)),
          hasVideo: Boolean(Number(l.has_video)),
          hasNotes: Boolean(Number(l.has_notes)),
        })),
        assignments: own(assignments).map((a) => ({
          id: a.id,
          title: a.title,
          done: Boolean(Number(a.done)),
          closed: times.over,
        })),
        quizzes: own(quizzes).map((q) => ({ id: q.id, title: q.title, done: Boolean(Number(q.done)) })),
      };
    });
    return outline.filter((w) => w.id !== null || w.lessons.length + w.assignments.length + w.quizzes.length > 0);
  });

/** Until when work can be handed in: the end of its week in the batch of the student, or its own date. */
function workTimes(access: ClassAccess | null, classId: number, weekNo: number | null, dueDate: string | null) {
  if (!weekNo) return { dueDate, closed: false };
  if (!access) return { dueDate: null, closed: false };
  const { endsAt, over } = weekTimes(access, classId, weekNo);
  return { dueDate: endsAt, closed: over };
}

/** One week of the outline: "Week 2, Layers and masks", and its topics, one on each line. */
export const saveWeekFn = createServerFn({ method: "POST" })
  .validator((data: { id?: number | null; subjectId: number; weekNo: number; title: string; topics?: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const weekNo = input.whole(data.weekNo, "The week", 1, 104);
    const values = [
      weekNo,
      input.text(data.title, "the module title", 160),
      input.optionalText(data.topics, "The topics", 5000),
    ];
    try {
      if (data.id) {
        const id = (await weekOfSubject(data.id, subjectId))!;
        await dbExec("UPDATE course_weeks SET week_no = ?, title = ?, topics = ? WHERE id = ?", [...values, id]);
        return { ok: true, id };
      }
      const res = await dbExec("INSERT INTO course_weeks (week_no, title, topics, subject_id) VALUES (?, ?, ?, ?)", [
        ...values,
        subjectId,
      ]);
      return { ok: true, id: res.insertId };
    } catch (err) {
      if ((err as { code?: string }).code === "ER_DUP_ENTRY") throw new Error(`Week ${weekNo} already exists.`);
      throw err;
    }
  });

export const deleteWeekFn = createServerFn({ method: "POST" })
  .validator((data: { id: number; subjectId: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const id = (await weekOfSubject(input.id(data.id, "the week"), subjectId))!;
    const res = await dbExec(
      `DELETE FROM course_weeks WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM lessons WHERE week_id = ?)
         AND NOT EXISTS (SELECT 1 FROM assignments WHERE week_id = ?)
         AND NOT EXISTS (SELECT 1 FROM quizzes WHERE week_id = ?)`,
      [id, id, id, id],
    );
    if (res.affectedRows === 0) throw new Error("This week still has lectures, assignments or quizzes.");
    return { ok: true };
  });

export const saveLessonFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      /** Left out for a new lecture. */
      id?: number | null;
      subjectId: number;
      weekId?: number | null;
      /** Only used without a week. */
      chapterTitle?: string;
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
    const weekId = await weekOfSubject(data.weekId, subjectId);
    const chapter = input.optionalText(data.chapterTitle, "The chapter", 160) || "General";
    const title = input.text(data.title, "the lecture title", 200);
    const description = input.optionalText(data.description, "The summary", 5000);
    const videoUrl = input.webLink(data.videoUrl, "The video link");
    if (videoUrl && parseVideoSource(videoUrl).provider === "none") {
      throw new Error("This video link is not supported. Use a YouTube, Vimeo or Google Drive file link.");
    }
    const notesUrl = input.webLink(data.notesUrl, "The notes link");
    const minutes = input.whole(data.durationMinutes || 0, "Duration", 0, 1000);
    if (data.id) {
      const id = input.id(data.id, "the lecture");
      await transaction(async (tx) => {
        await dbExec(
          `UPDATE lessons SET week_id = ?, title = ?, description = ?, video_url = ?, notes_url = ?,
                  duration_minutes = ? WHERE id = ? AND subject_id = ?`,
          [weekId, title, description, videoUrl, notesUrl, minutes, id, subjectId],
          tx,
        );
        // The task of a lecture moves with it. Out of a week it needs a date of its own.
        await dbExec(
          `UPDATE assignments SET week_id = ?, due_date = IF(? IS NULL, COALESCE(due_date, ?), due_date)
           WHERE lesson_id = ? AND subject_id = ?`,
          [weekId, weekId, `${addDaysPK(todayPK(), 7)} 23:59:00`, id, subjectId],
          tx,
        );
      });
      return { ok: true, id };
    }
    const taskTitle = input.optionalText(data.inlineAssignmentTitle, "The assignment title", 200);
    const task = taskTitle && {
      title: taskTitle,
      instructions:
        input.optionalText(data.inlineAssignmentInstructions, "The instructions", 10_000) ||
        "Complete the task explained in this lecture and upload your work below.",
      dueDate: weekId
        ? null
        : data.inlineAssignmentDueDate
        ? input.dateTime(data.inlineAssignmentDueDate, "Due date")
        : `${addDaysPK(todayPK(), 7)} 23:59:00`,
      maxMarks: input.whole(data.inlineAssignmentMaxMarks || 20, "Marks", 1, 1000),
    };

    return transaction(async (tx) => {
      const res = await dbExec(
        `INSERT INTO lessons (subject_id, week_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1, ? FROM lessons WHERE subject_id = ?`,
        [subjectId, weekId, chapter, title, description, videoUrl, notesUrl, minutes, user.id, subjectId],
        tx,
      );
      if (task) {
        await dbExec(
          `INSERT INTO assignments (subject_id, week_id, lesson_id, teacher_id, title, instructions, due_date, max_marks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [subjectId, weekId, res.insertId, user.id, task.title, task.instructions, task.dueDate, task.maxMarks],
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

/** Saves exact playback position (for auto-resume) and real watched seconds (auto-completes at >= 80%). */
export const saveLessonProgressFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      lessonId: number;
      positionSeconds: number;
      deltaSeconds: number;
      durationSeconds: number;
    }) => data,
  )
  .handler(
    async ({
      data,
    }): Promise<{ ok: true; watchPercent: number; completed: boolean; positionSeconds: number }> => {
      const user = await requireRole(["student"]);
      const lessonId = input.id(data.lessonId, "the lecture");
      const [lesson] = await dbQuery<{ subject_id: number; week_id: number | null }>(
        "SELECT subject_id, week_id FROM lessons WHERE id = ?",
        [lessonId],
      );
      if (!lesson) throw new Error("This lecture was not found.");
      await requireOpenSubject(user.id, lesson.subject_id, lesson.week_id);

      const dur = Math.max(0, Math.min(86_400, Math.round(Number(data.durationSeconds) || 0)));
      const rawPos = Math.max(0, Math.min(86_400, Math.round(Number(data.positionSeconds) || 0)));
      const pos = dur > 0 ? Math.min(rawPos, dur) : rawPos;

      const [existing] = await dbQuery<{
        watched_seconds: number;
        duration_seconds: number;
        completed_at: string | null;
        since: number | null;
      }>(
        `SELECT watched_seconds, duration_seconds, completed_at,
                TIMESTAMPDIFF(SECOND, updated_at, NOW()) AS since
         FROM lesson_progress WHERE lesson_id = ? AND student_id = ? LIMIT 1`,
        [lessonId, user.id],
      );

      // Cap credited watch time by real elapsed wall-clock seconds (up to 2x speed + 2s margin)
      const elapsed = existing?.since == null ? 45 : Math.max(0, Number(existing.since));
      const delta = Math.max(0, Math.min(45, Math.round(Number(data.deltaSeconds) || 0), elapsed * 2 + 2));

      const nextDur = dur > 0 ? dur : Number(existing?.duration_seconds ?? 0);
      const rawWatched = Number(existing?.watched_seconds ?? 0) + delta;
      const nextWatched = nextDur > 0 ? Math.min(rawWatched, nextDur) : rawWatched;
      const nextPct = nextDur > 0 ? Math.min(100, Math.round((nextWatched / nextDur) * 100)) : 0;
      const alreadyDone = Boolean(existing?.completed_at);
      const nowDone = alreadyDone || nextPct >= 80;

      await dbExec(
        `INSERT INTO lesson_progress (lesson_id, student_id, watch_percent, position_seconds, watched_seconds, duration_seconds, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ${nowDone ? "NOW()" : "NULL"})
         ON DUPLICATE KEY UPDATE
           watch_percent = GREATEST(watch_percent, VALUES(watch_percent)),
           position_seconds = VALUES(position_seconds),
           watched_seconds = VALUES(watched_seconds),
           duration_seconds = IF(VALUES(duration_seconds) > 0, VALUES(duration_seconds), duration_seconds),
           completed_at = COALESCE(completed_at, VALUES(completed_at))`,
        [lessonId, user.id, nextPct, pos, nextWatched, nextDur],
      );
      return { ok: true, watchPercent: nextPct, completed: nowDone, positionSeconds: pos };
    },
  );

export const toggleLessonCompleteFn = createServerFn({ method: "POST" })
  .validator((data: { lessonId: number; completed: boolean }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const lessonId = input.id(data.lessonId, "the lecture");
    const [lesson] = await dbQuery<{ subject_id: number; week_id: number | null; video_url: string | null }>(
      "SELECT subject_id, week_id, video_url FROM lessons WHERE id = ?",
      [lessonId],
    );
    if (!lesson) throw new Error("This lecture was not found.");
    await requireOpenSubject(user.id, lesson.subject_id, lesson.week_id);
    if (lesson.video_url && lesson.video_url.trim()) {
      throw new Error("Watch at least 80% of this video lesson to complete it.");
    }
    if (data.completed) {
      await dbExec(
        `INSERT INTO lesson_progress (lesson_id, student_id, watch_percent, completed_at) VALUES (?, ?, 100, NOW())
         ON DUPLICATE KEY UPDATE watch_percent = 100, completed_at = COALESCE(completed_at, NOW())`,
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
  const ownIds = await ownStudentIds(user);
  const access = ownIds ? await studentClasses(ownIds) : null;
  const scope = await subjectScope(user, "a.teacher_id", { studentIds: ownIds, access });
  const all = await dbQuery<{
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
    due_date: string | null;
    week_no: number | null;
    max_marks: number;
    submission_count: number;
  }>(
    `SELECT a.id, a.subject_id, a.lesson_id, l.title AS lesson_title,
            s.name AS subject_name, s.class_id, c.name AS class_name,
            a.teacher_id, u.name AS teacher_name, a.title, a.instructions, a.attachment_url,
            a.due_date, w.week_no, a.max_marks,
            (SELECT COUNT(*) FROM assignment_submissions sub WHERE sub.assignment_id = a.id) AS submission_count
     FROM assignments a
     JOIN subjects s ON s.id = a.subject_id
     LEFT JOIN lessons l ON l.id = a.lesson_id
     LEFT JOIN course_weeks w ON w.id = a.week_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = a.teacher_id
     WHERE ${scope.where}
     ORDER BY COALESCE(w.week_no, 0) DESC, a.due_date DESC, a.id DESC`,
    scope.params,
  );

  const rows = access ? all.filter((a) => weekTimes(access, a.class_id, a.week_no).open) : all;
  const studentIds = ownIds ?? [];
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
    weekNo: r.week_no,
    ...workTimes(access, r.class_id, r.week_no, r.due_date),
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
      /** The week in which it is handed in; without one, a due date is needed. */
      weekId?: number | null;
      dueDate?: string;
      maxMarks: number;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const subjectId = input.id(data.subjectId, "the subject");
    await requireOwnSubject(user, subjectId);
    const weekId = await weekOfSubject(data.weekId, subjectId);
    const res = await dbExec(
      `INSERT INTO assignments (subject_id, week_id, teacher_id, title, instructions, attachment_url, due_date, max_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        subjectId,
        weekId,
        user.id,
        input.text(data.title, "the assignment title", 200),
        input.text(data.instructions, "the instructions", 10_000),
        input.webLink(data.attachmentUrl, "The worksheet link"),
        weekId ? null : input.dateTime(data.dueDate, "Due date"),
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
    const [assignment] = await dbQuery<{ subject_id: number; week_id: number | null; due_date: string | null }>(
      "SELECT subject_id, week_id, due_date FROM assignments WHERE id = ?",
      [assignmentId],
    );
    if (!assignment) throw new Error("This assignment was not found.");
    const week = await requireOpenSubject(user.id, assignment.subject_id, assignment.week_id);
    if (week.over) throw new Error("This week is over, so its assignment is closed.");
    if (!assignment.week_id && assignment.due_date && String(assignment.due_date).slice(0, 10) < todayPK()) {
      throw new Error("The deadline for this assignment has passed.");
    }

    const link = input.webLink(data.submissionUrl, "The link");
    const answer = input.optionalText(data.answerText, "The answer", 20_000);
    const file = input.file(data.fileName, data.fileData);
    if (!link && !answer && !file) throw new Error("Please write your answer or choose a file.");

    // What is left empty keeps what was handed in before. Marked work is final.
    await transaction(async (tx) => {
      const fileId = file ? await saveStoredFile(file, tx) : null;
      const [prevSub] = fileId
        ? await dbQuery<{ submission_file_id: number | null }>(
            "SELECT submission_file_id FROM assignment_submissions WHERE assignment_id = ? AND student_id = ? AND status = 'submitted' LIMIT 1",
            [assignmentId, user.id],
            tx,
          )
        : [undefined];
      const res = await dbExec(
        `UPDATE assignment_submissions
         SET submission_url = COALESCE(?, submission_url), answer_text = COALESCE(?, answer_text),
             submission_file_id = COALESCE(?, submission_file_id),
             submission_file_name = COALESCE(?, submission_file_name),
             submission_file_mime = COALESCE(?, submission_file_mime),
             submission_file_data = IF(? IS NOT NULL, NULL, submission_file_data),
             submitted_at = NOW()
         WHERE assignment_id = ? AND student_id = ? AND status = 'submitted'`,
        [link, answer, fileId, file?.name ?? null, file?.mime ?? null, fileId, assignmentId, user.id],
        tx,
      );
      if (res.affectedRows > 0) {
        if (fileId && prevSub?.submission_file_id && prevSub.submission_file_id !== fileId) {
          await dbExec("DELETE FROM stored_files WHERE id = ?", [prevSub.submission_file_id], tx);
        }
        return;
      }
      try {
        await dbExec(
          `INSERT INTO assignment_submissions
             (assignment_id, student_id, submission_url, submission_file_id, submission_file_name, submission_file_mime, submission_file_data, answer_text)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
          [assignmentId, user.id, link, fileId, file?.name ?? null, file?.mime ?? null, answer],
          tx,
        );
      } catch (err) {
        if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
          throw new Error("Your work is already marked, so it cannot be changed.");
        }
        throw err;
      }
    });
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
    const [row] = await dbQuery<{
      assignment_id: number;
      student_id: number;
      file_id: number | null;
      name: string | null;
      data: string | null;
    }>(
      `SELECT assignment_id, student_id, submission_file_id AS file_id, submission_file_name AS name, submission_file_data AS data
       FROM assignment_submissions WHERE id = ?`,
      [input.id(data.submissionId, "the file")],
    );
    if (!row) throw new Error("This file was not found.");
    if (user.role === "student") {
      if (row.student_id !== user.id) throw new Error("FORBIDDEN");
    } else {
      await requireOwnAssignment(user, row.assignment_id);
    }
    if (row.file_id) {
      const stored = await readStoredFile(row.file_id);
      if (stored) return { name: row.name || stored.name, data: stored.data };
    }
    if (!row.data) throw new Error("This file was not found.");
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
  const ownIds = await ownStudentIds(user);
  const access = ownIds ? await studentClasses(ownIds) : null;
  const scope = await subjectScope(user, "q.teacher_id", { studentIds: ownIds, access });
  const all = await dbQuery<{
    id: number;
    subject_id: number;
    week_no: number | null;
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
    `SELECT q.id, q.subject_id, w.week_no, s.name AS subject_name, s.class_id, c.name AS class_name,
            u.name AS teacher_name, q.title, q.description, q.time_limit_minutes, q.is_published,
            (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
            (SELECT COALESCE(SUM(qq.marks), 0) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS total_marks,
            (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count
     FROM quizzes q
     JOIN subjects s ON s.id = q.subject_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = q.teacher_id
     LEFT JOIN course_weeks w ON w.id = q.week_id
     WHERE ${scope.where} ${isStaff ? "" : "AND q.is_published = 1"}
     ORDER BY q.created_at DESC, q.id DESC`,
    scope.params,
  );

  const rows = access ? all.filter((q) => weekTimes(access, q.class_id, q.week_no).open) : all;
  const studentIds = ownIds ?? [];
  const [attempts, starts] = await Promise.all([
    studentIds.length === 0
      ? Promise.resolve([])
      : dbQuery<{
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
        ),
    user.role === "student"
      ? dbQuery<{ quiz_id: number; started_at: string; used: number }>(
          "SELECT quiz_id, started_at, TIMESTAMPDIFF(SECOND, started_at, NOW()) AS used FROM quiz_starts WHERE student_id = ?",
          [user.id],
        )
      : Promise.resolve([]),
  ]);
  const startedMap = new Map(starts.map((s) => [s.quiz_id, s]));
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
    const start = !attempt ? startedMap.get(r.id) : undefined;
    const secondsLeft = start
      ? Math.max(0, Number(r.time_limit_minutes) * 60 - Number(start.used))
      : null;
    return {
      id: r.id,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      classId: r.class_id,
      className: r.class_name,
      teacherName: r.teacher_name,
      title: r.title,
      weekNo: r.week_no,
      description: r.description,
      timeLimitMinutes: Number(r.time_limit_minutes),
      totalMarks: Number(r.total_marks),
      isPublished: Boolean(r.is_published),
      questionCount: Number(r.question_count),
      attemptCount: Number(r.attempt_count),
      startedAt: start?.started_at ?? null,
      secondsLeft,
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
      weekId?: number | null;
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
    const weekId = await weekOfSubject(data.weekId, subjectId);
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
        "INSERT INTO quizzes (subject_id, week_id, teacher_id, title, description, time_limit_minutes, is_published) VALUES (?, ?, ?, ?, ?, ?, 1)",
        [subjectId, weekId, user.id, title, description, minutes],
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
  const [quiz] = await dbQuery<{ subject_id: number; week_id: number | null; time_limit_minutes: number }>(
    "SELECT subject_id, week_id, time_limit_minutes FROM quizzes WHERE id = ? AND is_published = 1",
    [quizId],
  );
  if (!quiz) throw new Error("This quiz was not found.");
  await requireOpenSubject(studentId, quiz.subject_id, quiz.week_id);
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

/** Saves a student's in-progress quiz answers on the server while the clock is still running. */
export const saveQuizProgressFn = createServerFn({ method: "POST" })
  .validator((data: { quizId: number; answers: Record<string, Option> }) => data)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    const quizId = input.id(data.quizId, "the quiz");
    const quiz = await openQuiz(user.id, quizId);
    const used = await secondsUsed(quizId, user.id);
    if (used === null) throw new Error("Please open the quiz first.");
    if (used > Number(quiz.time_limit_minutes) * 60 + GRACE_SECONDS) {
      throw new Error("The time for this quiz is over.");
    }
    const clean: Record<string, Option> = {};
    if (data.answers && typeof data.answers === "object") {
      for (const [k, v] of Object.entries(data.answers)) {
        if (/^\d+$/.test(k) && OPTIONS.includes(v)) clean[k] = v;
      }
    }
    await dbExec(
      "UPDATE quiz_starts SET answers_json = ? WHERE quiz_id = ? AND student_id = ?",
      [JSON.stringify(clean).slice(0, 20_000), quizId, user.id],
    );
    return { ok: true };
  });

/** Opens or resumes the quiz. The clock starts once and keeps running if the page is closed. */
export const startQuizFn = createServerFn({ method: "POST" })
  .validator((data: { quizId: number }) => data)
  .handler(
    async ({
      data,
    }): Promise<
      | { timeOver: true; score: number; totalMarks: number; hadAnswers: boolean }
      | { timeOver: false; secondsLeft: number; questions: QuizQuestion[] }
    > => {
      const user = await requireRole(["student"]);
      const quizId = input.id(data.quizId, "the quiz");
      const quiz = await openQuiz(user.id, quizId);
      await dbExec("INSERT IGNORE INTO quiz_starts (quiz_id, student_id, started_at) VALUES (?, ?, NOW())", [
        quizId,
        user.id,
      ]);
      const secondsLeft = Number(quiz.time_limit_minutes) * 60 - ((await secondsUsed(quizId, user.id)) ?? 0);
      if (secondsLeft <= 0) {
        // Grade only the server-saved copy; ignore anything the browser might send.
        const [start] = await dbQuery<{ answers_json: string | null }>(
          "SELECT answers_json FROM quiz_starts WHERE quiz_id = ? AND student_id = ?",
          [quizId, user.id],
        );
        let serverAnswers: Record<string, Option> = {};
        if (start?.answers_json) {
          try {
            const parsed = JSON.parse(start.answers_json);
            if (parsed && typeof parsed === "object") serverAnswers = parsed as Record<string, Option>;
          } catch {
            serverAnswers = {};
          }
        }
        const saved = await saveAttempt(quizId, user.id, serverAnswers);
        return {
          timeOver: true,
          score: saved.score,
          totalMarks: saved.totalMarks,
          hadAnswers: Object.keys(serverAnswers).length > 0,
        };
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
