import { createServerFn } from "@tanstack/react-start";
import type {
  AcademicStream,
  AssignmentItem,
  AssignmentSubmission,
  ClassGroup,
  LessonAssignmentSummary,
  LessonItem,
  QuizItem,
  QuizQuestion,
  SubjectItem,
} from "./types";
import { dbExec, dbQuery } from "./server/db";
import { getLinkedStudentIds, requireRole, requireUser } from "./server/auth";
import { parseVideoSource, toNotesPreviewUrl } from "./utils";

// Helper: check whether a student has paid/approved batch access for a class
async function checkStudentClassAccess(studentId: number, classId: number): Promise<{ hasAccess: boolean; reason: string | null }> {
  // Check if any active paid batch governs this class
  const batchRows = await dbQuery<{ id: number; fee_amount: number }>(
    "SELECT id, fee_amount FROM batches WHERE class_id = ? AND is_active = 1 AND fee_amount > 0",
    [classId],
  );
  if (batchRows.length === 0) {
    return { hasAccess: true, reason: null };
  }

  const approvedRows = await dbQuery<{ id: number }>(
    `SELECT be.id
     FROM batch_enrollments be
     JOIN batches b ON b.id = be.batch_id
     WHERE be.student_id = ? AND b.class_id = ? AND be.status = 'approved'
     LIMIT 1`,
    [studentId, classId],
  );

  if (approvedRows.length > 0) {
    return { hasAccess: true, reason: null };
  }

  return {
    hasAccess: false,
    reason: "Enroll in an active batch and complete payment verification to unlock lectures.",
  };
}

// -------- Classes & Subjects (Courses) --------

export const getClassesFn = createServerFn({ method: "GET" }).handler(async (): Promise<ClassGroup[]> => {
  await requireUser();
  const rows = await dbQuery<{
    id: number;
    name: string;
    stream: AcademicStream;
    session_year: string;
    student_count: number;
  }>(
    `SELECT c.id, c.name, c.stream, c.session_year,
            COUNT(u.id) AS student_count
     FROM classes c
     LEFT JOIN users u ON u.class_id = c.id AND u.role = 'student' AND u.is_active = 1
     GROUP BY c.id
     ORDER BY c.stream ASC, c.name ASC`,
  );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    stream: r.stream,
    sessionYear: r.session_year,
    studentCount: Number(r.student_count),
  }));
});

export const createClassFn = createServerFn({ method: "POST" })
  .validator((input: { name: string; stream: AcademicStream; sessionYear: string }) => input)
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const res = await dbExec(
      "INSERT INTO classes (name, stream, session_year) VALUES (?, ?, ?)",
      [data.name.trim(), data.stream, data.sessionYear.trim() || "2026-2027"],
    );
    return { ok: true, id: res.insertId };
  });

export const getSubjectsFn = createServerFn({ method: "GET" }).handler(async (): Promise<SubjectItem[]> => {
  const user = await requireUser();

  let whereClause = "";
  const params: unknown[] = [];

  if (user.role === "teacher") {
    whereClause = "WHERE s.teacher_id = ?";
    params.push(user.id);
  } else if (user.role === "student") {
    whereClause = `WHERE s.class_id = ? OR s.class_id IN (
      SELECT b.class_id FROM batch_enrollments be
      JOIN batches b ON b.id = be.batch_id
      WHERE be.student_id = ? AND be.status = 'approved'
    )`;
    params.push(user.classId ?? -1, user.id);
  } else if (user.role === "parent") {
    const childIds = await getLinkedStudentIds(user.id);
    if (childIds.length === 0) return [];
    whereClause = `WHERE s.class_id IN (SELECT class_id FROM users WHERE id IN (${childIds.map(() => "?").join(",")}) AND class_id IS NOT NULL)`;
    params.push(...childIds);
  }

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
            COUNT(l.id) AS lesson_count
     FROM subjects s
     JOIN classes c ON c.id = s.class_id
     LEFT JOIN users u ON u.id = s.teacher_id
     LEFT JOIN lessons l ON l.subject_id = s.id
     ${whereClause}
     GROUP BY s.id
     ORDER BY c.stream ASC, c.name ASC, s.name ASC`,
    params,
  );

  let completedMap = new Map<number, number>();
  const accessCache = new Map<number, { hasAccess: boolean; reason: string | null }>();

  if (user.role === "student") {
    const compRows = await dbQuery<{ subject_id: number; cnt: number }>(
      `SELECT l.subject_id, COUNT(*) AS cnt
       FROM lesson_progress lp
       JOIN lessons l ON l.id = lp.lesson_id
       WHERE lp.student_id = ?
       GROUP BY l.subject_id`,
      [user.id],
    );
    completedMap = new Map(compRows.map((r) => [r.subject_id, Number(r.cnt)]));

    for (const r of rows) {
      if (!accessCache.has(r.class_id)) {
        accessCache.set(r.class_id, await checkStudentClassAccess(user.id, r.class_id));
      }
    }
  }

  return rows.map((r) => {
    const access = user.role === "student"
      ? accessCache.get(r.class_id) ?? { hasAccess: true, reason: null }
      : { hasAccess: true, reason: null };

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
      completedCount: completedMap.get(r.id) ?? 0,
      hasAccess: access.hasAccess,
      accessReason: access.reason,
    };
  });
});

export const createSubjectFn = createServerFn({ method: "POST" })
  .validator(
    (input: { classId: number; code: string; name: string; teacherId?: number | null; description?: string }) =>
      input,
  )
  .handler(async ({ data }) => {
    await requireRole(["admin"]);
    const res = await dbExec(
      "INSERT INTO subjects (class_id, code, name, teacher_id, description) VALUES (?, ?, ?, ?, ?)",
      [data.classId, data.code.trim().toUpperCase(), data.name.trim(), data.teacherId || null, data.description?.trim() || null],
    );
    return { ok: true, id: res.insertId };
  });

export const getLessonsFn = createServerFn({ method: "GET" })
  .validator((input: { subjectId: number }) => input)
  .handler(async ({ data }): Promise<LessonItem[]> => {
    const user = await requireUser();
    const isStaff = user.role === "admin" || user.role === "teacher";

    // Strict access control: verify subject exists & student has batch access
    const subRows = await dbQuery<{ id: number; class_id: number; teacher_id: number | null }>(
      "SELECT id, class_id, teacher_id FROM subjects WHERE id = ? LIMIT 1",
      [data.subjectId],
    );
    const subject = subRows[0];
    if (!subject) return [];

    if (user.role === "student") {
      const access = await checkStudentClassAccess(user.id, subject.class_id);
      if (!access.hasAccess) {
        throw new Error("PAYMENT_REQUIRED");
      }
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
       FROM lessons
       WHERE subject_id = ?
       ORDER BY chapter_title ASC, sort_order ASC, id ASC`,
      [data.subjectId],
    );

    const progressMap = new Map<number, number>();
    const assignmentMap = new Map<number, LessonAssignmentSummary>();

    if (user.role === "student") {
      const pRows = await dbQuery<{ lesson_id: number; watch_percent: number }>(
        "SELECT lesson_id, watch_percent FROM lesson_progress WHERE student_id = ?",
        [user.id],
      );
      for (const r of pRows) progressMap.set(r.lesson_id, Number(r.watch_percent ?? 100));
    }

    // Load inline assignments linked to lessons in this subject (shown right below the video!)
    const assRows = await dbQuery<{
      id: number;
      lesson_id: number;
      title: string;
      instructions: string;
      due_date: string;
      max_marks: number;
    }>(
      "SELECT id, lesson_id, title, instructions, due_date, max_marks FROM assignments WHERE subject_id = ? AND lesson_id IS NOT NULL ORDER BY id DESC",
      [data.subjectId],
    );

    const mySubMap = new Map<number, AssignmentSubmission>();
    if (user.role === "student" && assRows.length > 0) {
      const ids = assRows.map((a) => a.id);
      const subData = await dbQuery<{
        id: number;
        assignment_id: number;
        student_id: number;
        submission_url: string | null;
        submission_file_name: string | null;
        submission_file_mime: string | null;
        answer_text: string | null;
        submitted_at: string;
        marks_obtained: number | null;
        feedback: string | null;
        status: "submitted" | "graded";
      }>(
        `SELECT id, assignment_id, student_id, submission_url, submission_file_name, submission_file_mime,
                answer_text, submitted_at, marks_obtained, feedback, status
         FROM assignment_submissions
         WHERE student_id = ? AND assignment_id IN (${ids.map(() => "?").join(",")})`,
        [user.id, ...ids],
      );
      for (const s of subData) {
        mySubMap.set(s.assignment_id, {
          id: s.id,
          assignmentId: s.assignment_id,
          studentId: s.student_id,
          submissionUrl: s.submission_url,
          submissionFileName: s.submission_file_name,
          submissionFileMime: s.submission_file_mime,
          answerText: s.answer_text,
          submittedAt: s.submitted_at,
          marksObtained: s.marks_obtained !== null ? Number(s.marks_obtained) : null,
          feedback: s.feedback,
          status: s.status,
        });
      }
    }

    for (const a of assRows) {
      if (!assignmentMap.has(a.lesson_id)) {
        assignmentMap.set(a.lesson_id, {
          id: a.id,
          title: a.title,
          instructions: a.instructions,
          dueDate: a.due_date,
          maxMarks: Number(a.max_marks),
          mySubmission: mySubMap.get(a.id) ?? null,
        });
      }
    }

    return rows.map((r) => {
      const video = parseVideoSource(r.video_url);
      const watchPct = progressMap.get(r.id) ?? 0;

      return {
        id: r.id,
        subjectId: r.subject_id,
        chapterTitle: r.chapter_title,
        title: r.title,
        description: r.description,
        // ANTI-LEAK: Never expose raw YouTube URL to students or parents!
        videoUrl: isStaff ? r.video_url : null,
        videoProvider: video.provider,
        youtubeId: video.youtubeId,
        embedUrl: video.embedUrl,
        notesPreviewUrl: toNotesPreviewUrl(r.notes_url),
        durationMinutes: Number(r.duration_minutes),
        sortOrder: Number(r.sort_order),
        completed: progressMap.has(r.id),
        watchPercent: watchPct,
        assignment: assignmentMap.get(r.id) ?? null,
        createdAt: r.created_at,
      };
    });
  });

export const createLessonFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      subjectId: number;
      chapterTitle: string;
      title: string;
      description?: string;
      videoUrl?: string;
      notesUrl?: string;
      durationMinutes?: number;
      sortOrder?: number;
      inlineAssignmentTitle?: string;
      inlineAssignmentInstructions?: string;
      inlineAssignmentDueDate?: string;
      inlineAssignmentMaxMarks?: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const res = await dbExec(
      `INSERT INTO lessons (subject_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.subjectId,
        data.chapterTitle.trim(),
        data.title.trim(),
        data.description?.trim() || null,
        data.videoUrl?.trim() || null,
        data.notesUrl?.trim() || null,
        Number(data.durationMinutes || 0),
        Number(data.sortOrder || 1),
        user.id,
      ],
    );

    // Optional: attach an assignment directly below this video lesson
    if (data.inlineAssignmentTitle?.trim()) {
      await dbExec(
        `INSERT INTO assignments (subject_id, lesson_id, teacher_id, title, instructions, due_date, max_marks)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          data.subjectId,
          res.insertId,
          user.id,
          data.inlineAssignmentTitle.trim(),
          (data.inlineAssignmentInstructions || "Complete the task explained in this lecture and upload your work below.").trim(),
          data.inlineAssignmentDueDate || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 16),
          Number(data.inlineAssignmentMaxMarks || 20),
        ],
      );
    }

    return { ok: true, id: res.insertId };
  });

export const deleteLessonFn = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    if (user.role === "teacher") {
      const check = await dbQuery<{ id: number }>(
        `SELECT l.id FROM lessons l JOIN subjects s ON s.id = l.subject_id WHERE l.id = ? AND s.teacher_id = ? LIMIT 1`,
        [data.id, user.id],
      );
      if (check.length === 0) throw new Error("FORBIDDEN");
    }
    await dbExec("DELETE FROM lessons WHERE id = ?", [data.id]);
    return { ok: true };
  });

export const toggleLessonCompleteFn = createServerFn({ method: "POST" })
  .validator((input: { lessonId: number; completed: boolean; watchPercent?: number }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);
    if (data.completed) {
      await dbExec(
        `INSERT INTO lesson_progress (lesson_id, student_id, watch_percent)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE watch_percent = GREATEST(watch_percent, VALUES(watch_percent)), completed_at = CURRENT_TIMESTAMP`,
        [data.lessonId, user.id, Math.min(100, Math.max(0, Number(data.watchPercent ?? 100)))],
      );
    } else {
      await dbExec("DELETE FROM lesson_progress WHERE lesson_id = ? AND student_id = ?", [
        data.lessonId,
        user.id,
      ]);
    }
    return { ok: true };
  });

// -------- Assignments & Grading --------

export const getAssignmentsFn = createServerFn({ method: "GET" }).handler(async (): Promise<AssignmentItem[]> => {
  const user = await requireUser();

  let whereClause = "";
  const params: unknown[] = [];

  if (user.role === "teacher") {
    whereClause = "WHERE a.teacher_id = ? OR s.teacher_id = ?";
    params.push(user.id, user.id);
  } else if (user.role === "student") {
    whereClause = `WHERE s.class_id = ? OR s.class_id IN (
      SELECT b.class_id FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
      WHERE be.student_id = ? AND be.status = 'approved'
    )`;
    params.push(user.classId ?? -1, user.id);
  } else if (user.role === "parent") {
    const childIds = await getLinkedStudentIds(user.id);
    if (childIds.length === 0) return [];
    whereClause = `WHERE s.class_id IN (SELECT class_id FROM users WHERE id IN (${childIds.map(() => "?").join(",")}) AND class_id IS NOT NULL)`;
    params.push(...childIds);
  }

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
            a.due_date, a.max_marks, COUNT(sub.id) AS submission_count
     FROM assignments a
     JOIN subjects s ON s.id = a.subject_id
     LEFT JOIN lessons l ON l.id = a.lesson_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = a.teacher_id
     LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id
     ${whereClause}
     GROUP BY a.id
     ORDER BY a.due_date DESC`,
    params,
  );

  const mySubMap = new Map<number, AssignmentSubmission>();
  if (user.role === "student") {
    const mySubs = await dbQuery<{
      id: number;
      assignment_id: number;
      student_id: number;
      submission_url: string | null;
      submission_file_name: string | null;
      submission_file_mime: string | null;
      answer_text: string | null;
      submitted_at: string;
      marks_obtained: number | null;
      feedback: string | null;
      status: "submitted" | "graded";
    }>(
      `SELECT id, assignment_id, student_id, submission_url, submission_file_name, submission_file_mime,
              answer_text, submitted_at, marks_obtained, feedback, status
       FROM assignment_submissions WHERE student_id = ?`,
      [user.id],
    );

    for (const s of mySubs) {
      mySubMap.set(s.assignment_id, {
        id: s.id,
        assignmentId: s.assignment_id,
        studentId: s.student_id,
        submissionUrl: s.submission_url,
        submissionFileName: s.submission_file_name,
        submissionFileMime: s.submission_file_mime,
        answerText: s.answer_text,
        submittedAt: s.submitted_at,
        marksObtained: s.marks_obtained !== null ? Number(s.marks_obtained) : null,
        feedback: s.feedback,
        status: s.status,
      });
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
    mySubmission: mySubMap.get(r.id) ?? null,
  }));
});

export const createAssignmentFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      subjectId: number;
      lessonId?: number | null;
      title: string;
      instructions: string;
      attachmentUrl?: string;
      dueDate: string;
      maxMarks: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const res = await dbExec(
      `INSERT INTO assignments (subject_id, lesson_id, teacher_id, title, instructions, attachment_url, due_date, max_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.subjectId,
        data.lessonId || null,
        user.id,
        data.title.trim(),
        data.instructions.trim(),
        data.attachmentUrl?.trim() || null,
        data.dueDate,
        Number(data.maxMarks || 10),
      ],
    );
    return { ok: true, id: res.insertId };
  });

export const submitAssignmentFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      assignmentId: number;
      submissionUrl?: string;
      answerText?: string;
      fileName?: string | null;
      fileMime?: string | null;
      fileData?: string | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);

    if (data.fileData && data.fileData.length > 5_600_000) {
      throw new Error("File is too large. Please upload a file under 4 MB.");
    }

    await dbExec(
      `INSERT INTO assignment_submissions
         (assignment_id, student_id, submission_url, submission_file_name, submission_file_mime, submission_file_data, answer_text, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted')
       ON DUPLICATE KEY UPDATE
         submission_url = VALUES(submission_url),
         submission_file_name = COALESCE(VALUES(submission_file_name), submission_file_name),
         submission_file_mime = COALESCE(VALUES(submission_file_mime), submission_file_mime),
         submission_file_data = COALESCE(VALUES(submission_file_data), submission_file_data),
         answer_text = VALUES(answer_text),
         submitted_at = CURRENT_TIMESTAMP`,
      [
        data.assignmentId,
        user.id,
        data.submissionUrl?.trim() || null,
        data.fileName?.trim() || null,
        data.fileMime?.trim() || null,
        data.fileData || null,
        data.answerText?.trim() || null,
      ],
    );
    return { ok: true };
  });

export const getSubmissionsFn = createServerFn({ method: "GET" })
  .validator((input: { assignmentId: number }) => input)
  .handler(async ({ data }): Promise<AssignmentSubmission[]> => {
    const user = await requireRole(["admin", "teacher"]);
    if (user.role === "teacher") {
      const check = await dbQuery<{ id: number }>(
        `SELECT a.id FROM assignments a JOIN subjects s ON s.id = a.subject_id
         WHERE a.id = ? AND (a.teacher_id = ? OR s.teacher_id = ?) LIMIT 1`,
        [data.assignmentId, user.id, user.id],
      );
      if (check.length === 0) throw new Error("FORBIDDEN");
    }

    const rows = await dbQuery<{
      id: number;
      assignment_id: number;
      student_id: number;
      student_name: string;
      roll_no: string | null;
      submission_url: string | null;
      submission_file_name: string | null;
      submission_file_mime: string | null;
      submission_file_data: string | null;
      answer_text: string | null;
      submitted_at: string;
      marks_obtained: number | null;
      feedback: string | null;
      status: "submitted" | "graded";
    }>(
      `SELECT sub.*, u.name AS student_name, u.roll_no
       FROM assignment_submissions sub
       JOIN users u ON u.id = sub.student_id
       WHERE sub.assignment_id = ?
       ORDER BY sub.submitted_at DESC`,
      [data.assignmentId],
    );

    return rows.map((r) => ({
      id: r.id,
      assignmentId: r.assignment_id,
      studentId: r.student_id,
      studentName: r.student_name,
      rollNo: r.roll_no,
      submissionUrl: r.submission_url,
      submissionFileName: r.submission_file_name,
      submissionFileMime: r.submission_file_mime,
      submissionFileData: r.submission_file_data,
      answerText: r.answer_text,
      submittedAt: r.submitted_at,
      marksObtained: r.marks_obtained !== null ? Number(r.marks_obtained) : null,
      feedback: r.feedback,
      status: r.status,
    }));
  });

export const gradeSubmissionFn = createServerFn({ method: "POST" })
  .validator((input: { submissionId: number; marksObtained: number; feedback?: string }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    await dbExec(
      `UPDATE assignment_submissions
       SET marks_obtained = ?, feedback = ?, status = 'graded', graded_by = ?, graded_at = NOW()
       WHERE id = ?`,
      [Number(data.marksObtained), data.feedback?.trim() || null, user.id, data.submissionId],
    );
    return { ok: true };
  });

// -------- Quizzes & MCQs --------

export const getQuizzesFn = createServerFn({ method: "GET" }).handler(async (): Promise<QuizItem[]> => {
  const user = await requireUser();

  let whereClause = "";
  const params: unknown[] = [];

  if (user.role === "teacher") {
    whereClause = "WHERE q.teacher_id = ? OR s.teacher_id = ?";
    params.push(user.id, user.id);
  } else if (user.role === "student") {
    whereClause = `WHERE (s.class_id = ? OR s.class_id IN (
      SELECT b.class_id FROM batch_enrollments be JOIN batches b ON b.id = be.batch_id
      WHERE be.student_id = ? AND be.status = 'approved'
    )) AND q.is_published = 1`;
    params.push(user.classId ?? -1, user.id);
  } else if (user.role === "parent") {
    const childIds = await getLinkedStudentIds(user.id);
    if (childIds.length === 0) return [];
    whereClause = `WHERE s.class_id IN (SELECT class_id FROM users WHERE id IN (${childIds.map(() => "?").join(",")}) AND class_id IS NOT NULL) AND q.is_published = 1`;
    params.push(...childIds);
  }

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
    total_marks: number;
  }>(
    `SELECT q.id, q.subject_id, s.name AS subject_name, s.class_id, c.name AS class_name,
            u.name AS teacher_name, q.title, q.description, q.time_limit_minutes, q.is_published,
            COUNT(qq.id) AS question_count, COALESCE(SUM(qq.marks), 0) AS total_marks
     FROM quizzes q
     JOIN subjects s ON s.id = q.subject_id
     JOIN classes c ON c.id = s.class_id
     JOIN users u ON u.id = q.teacher_id
     LEFT JOIN quiz_questions qq ON qq.quiz_id = q.id
     ${whereClause}
     GROUP BY q.id
     ORDER BY q.created_at DESC`,
    params,
  );

  const attemptMap = new Map<number, { id: number; score: number; totalMarks: number; submittedAt: string }>();
  if (user.role === "student") {
    const attempts = await dbQuery<{
      id: number;
      quiz_id: number;
      score: number;
      total_marks: number;
      submitted_at: string;
    }>("SELECT id, quiz_id, score, total_marks, submitted_at FROM quiz_attempts WHERE student_id = ?", [user.id]);
    for (const a of attempts) {
      attemptMap.set(a.quiz_id, {
        id: a.id,
        score: Number(a.score),
        totalMarks: Number(a.total_marks),
        submittedAt: a.submitted_at,
      });
    }
  }

  return rows.map((r) => ({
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
    myAttempt: attemptMap.get(r.id) ?? null,
  }));
});

export const createQuizFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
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
        correctOption: "A" | "B" | "C" | "D";
        marks?: number;
      }>;
    }) => input,
  )
  .handler(async ({ data }) => {
    const user = await requireRole(["admin", "teacher"]);
    const quizRes = await dbExec(
      `INSERT INTO quizzes (subject_id, teacher_id, title, description, time_limit_minutes, is_published)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [
        data.subjectId,
        user.id,
        data.title.trim(),
        data.description?.trim() || null,
        Number(data.timeLimitMinutes || 15),
      ],
    );

    for (const q of data.questions) {
      await dbExec(
        `INSERT INTO quiz_questions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quizRes.insertId,
          q.questionText.trim(),
          q.optionA.trim(),
          q.optionB.trim(),
          q.optionC.trim(),
          q.optionD.trim(),
          q.correctOption,
          Number(q.marks || 1),
        ],
      );
    }

    return { ok: true, id: quizRes.insertId };
  });

export const getQuizQuestionsFn = createServerFn({ method: "GET" })
  .validator((input: { quizId: number }) => input)
  .handler(async ({ data }): Promise<QuizQuestion[]> => {
    const user = await requireUser();
    const includeCorrect = user.role === "admin" || user.role === "teacher";

    const rows = await dbQuery<{
      id: number;
      quiz_id: number;
      question_text: string;
      option_a: string;
      option_b: string;
      option_c: string;
      option_d: string;
      correct_option: "A" | "B" | "C" | "D";
      marks: number;
    }>("SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY id ASC", [data.quizId]);

    return rows.map((r) => ({
      id: r.id,
      quizId: r.quiz_id,
      questionText: r.question_text,
      optionA: r.option_a,
      optionB: r.option_b,
      optionC: r.option_c,
      optionD: r.option_d,
      ...(includeCorrect ? { correctOption: r.correct_option } : {}),
      marks: Number(r.marks),
    }));
  });

export const submitQuizAttemptFn = createServerFn({ method: "POST" })
  .validator((input: { quizId: number; answers: Record<string, "A" | "B" | "C" | "D"> }) => input)
  .handler(async ({ data }) => {
    const user = await requireRole(["student"]);

    const questions = await dbQuery<{
      id: number;
      correct_option: "A" | "B" | "C" | "D";
      marks: number;
    }>("SELECT id, correct_option, marks FROM quiz_questions WHERE quiz_id = ?", [data.quizId]);

    let score = 0;
    let totalMarks = 0;

    for (const q of questions) {
      totalMarks += Number(q.marks);
      const chosen = data.answers[String(q.id)];
      if (chosen && chosen === q.correct_option) {
        score += Number(q.marks);
      }
    }

    await dbExec(
      `INSERT INTO quiz_attempts (quiz_id, student_id, answers_json, score, total_marks)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         answers_json = VALUES(answers_json),
         score = VALUES(score),
         total_marks = VALUES(total_marks),
         submitted_at = CURRENT_TIMESTAMP`,
      [data.quizId, user.id, JSON.stringify(data.answers), score, totalMarks],
    );

    return { ok: true, score, totalMarks };
  });
