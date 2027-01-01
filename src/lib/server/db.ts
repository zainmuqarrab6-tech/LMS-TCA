import fs from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import { hashPassword } from "./password";
import { ACADEMY_COURSES, REMOVED_SCHOOL_CLASSES } from "../academy-courses";
import {
  BASIC_COMPUTER_ANNOUNCEMENTS,
  BASIC_COMPUTER_ASSIGNMENTS,
  BASIC_COMPUTER_LESSONS,
  BASIC_COMPUTER_QUIZZES,
  BASIC_COMPUTER_RESOURCES,
  BASIC_COMPUTER_WEEKS,
} from "./basic-computer-curriculum";
import { log } from "./logger";
import { applySchemaMigrations } from "./migrations";
import schemaSql from "../../../database/schema.sql?raw";

/** A failed query. Browsers get this short text; the details go to the server log only. */
export class DbError extends Error {
  constructor(readonly code: string) {
    super(code === "ER_DUP_ENTRY" ? "This entry already exists." : "SERVER_ERROR");
    this.name = "DbError";
  }
}

type Runner = Pick<mysql.Pool, "execute">;
type Param = string | number | null;

let pool: mysql.Pool | null = null;
let ready: Promise<void> | null = null;
let lastFail = 0;

function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env["DB_HOST"] || "localhost",
      port: Number(process.env["DB_PORT"] || 3306),
      user: process.env["DB_USER"] || "root",
      password: process.env["DB_PASSWORD"] || "",
      database: process.env["DB_NAME"] || "tca_lms",
      waitForConnections: true,
      connectionLimit: Number(process.env["DB_POOL"] || 8),
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10_000,
      maxIdle: 5,
      idleTimeout: 60_000,
      // Dates stay the text that is stored ("2026-12-30 18:00:00"), always Pakistan time.
      dateStrings: true,
    });
    pool.on("connection", (connection) => {
      // mysql2/promise emits the callback-style core connection on "connection"
      (connection as unknown as { query: (sql: string, cb: (err: unknown) => void) => void }).query(
        "SET time_zone = '+05:00'",
        (err) => {
          if (err) log("error", "db.timezone", err);
        },
      );
    });
  }
  return pool;
}

/** Columns added after the first version, for databases that were created with it. */
const ADDED_COLUMNS: [table: string, column: string, definition: string][] = [
  ["classes", "start_date", "DATE NULL"],
  ["classes", "end_date", "DATE NULL"],
  ["batches", "start_time", "TIME NOT NULL DEFAULT '00:00:00'"],
  ["lessons", "week_id", "INT NULL"],
  ["assignments", "week_id", "INT NULL"],
  ["quizzes", "week_id", "INT NULL"],
  ["live_classes", "batch_id", "INT NULL"],
  ["assignments", "lesson_id", "INT NULL"],
  ["assignment_submissions", "submission_file_name", "VARCHAR(255) NULL"],
  ["assignment_submissions", "submission_file_mime", "VARCHAR(120) NULL"],
  ["assignment_submissions", "submission_file_data", "LONGTEXT NULL"],
  ["lesson_progress", "watch_percent", "INT NOT NULL DEFAULT 100"],
  ["users", "father_name", "VARCHAR(120) NULL"],
  ["users", "cnic", "VARCHAR(20) NULL"],
  ["users", "gender", "VARCHAR(20) NULL"],
  ["users", "city", "VARCHAR(80) NULL"],
  ["users", "qualification", "VARCHAR(120) NULL"],
  ["users", "address", "VARCHAR(255) NULL"],
  ["batch_enrollments", "application_no", "VARCHAR(40) NULL"],
  ["batch_enrollments", "preferred_timing", "VARCHAR(80) NULL"],
  ["batch_enrollments", "applicant_notes", "TEXT NULL"],
  ["batch_enrollments", "payment_confirmed", "TINYINT(1) NOT NULL DEFAULT 0"],
  ["announcements", "batch_id", "INT NULL"],
  ["doubt_threads", "lesson_id", "INT NULL"],
  ["certificates", "instructor_name", "VARCHAR(120) NULL"],
  ["batches", "fee_period", "VARCHAR(20) NOT NULL DEFAULT 'total'"],
  ["batch_enrollments", "receipt_no", "VARCHAR(40) NULL"],
  ["batch_enrollments", "receipt_issued_at", "DATETIME NULL"],
  ["batch_enrollments", "receipt_emailed_at", "DATETIME NULL"],
  ["batch_enrollments", "proof_file_id", "INT NULL"],
  ["assignment_submissions", "submission_file_id", "INT NULL"],
];

/** Ensures only the 10 skill courses (3 Months / 6 Months) exist in classes + subjects, and removes unused school classes. */
export async function syncAcademyCourses(runner?: Runner): Promise<{
  addedCourses: number;
  addedSubjects: number;
  removedSchoolClasses: number;
  total: number;
}> {
  const exec = runner ?? getPool();
  let addedCourses = 0;
  let addedSubjects = 0;
  let removedSchoolClasses = 0;

  // Safely remove school/academic programs that belong to the campus portal, not this Courses LMS.
  for (const name of REMOVED_SCHOOL_CLASSES) {
    const [res] = await exec.execute(
      `DELETE FROM classes
       WHERE LOWER(name) = LOWER(?)
         AND NOT EXISTS (SELECT 1 FROM batches WHERE class_id = classes.id)
         AND NOT EXISTS (SELECT 1 FROM users WHERE class_id = classes.id)`,
      [name],
    );
    removedSchoolClasses += Number((res as mysql.ResultSetHeader).affectedRows || 0);
  }

  for (const course of ACADEMY_COURSES) {
    const [existing] = await exec.execute(
      "SELECT id, session_year, start_date FROM classes WHERE LOWER(name) = LOWER(?) LIMIT 1",
      [course.title],
    );
    const existingRows = existing as mysql.RowDataPacket[];
    let classId: number;
    if (existingRows.length > 0) {
      classId = Number(existingRows[0]!["id"]);
      if (!existingRows[0]!["start_date"] && existingRows[0]!["session_year"] === "2026-2027") {
        await exec.execute("UPDATE classes SET session_year = ? WHERE id = ?", [course.duration, classId]);
      }
    } else {
      const [inserted] = await exec.execute(
        "INSERT INTO classes (name, stream, session_year) VALUES (?, ?, ?)",
        [course.title, course.stream, course.duration],
      );
      classId = Number((inserted as mysql.ResultSetHeader).insertId);
      addedCourses++;
    }
    const [subRows] = await exec.execute(
      "SELECT id FROM subjects WHERE class_id = ? LIMIT 1",
      [classId],
    );
    if ((subRows as mysql.RowDataPacket[]).length === 0) {
      await exec.execute(
        "INSERT INTO subjects (class_id, code, name, description) VALUES (?, ?, ?, ?)",
        [classId, course.code, course.title, course.summary],
      );
      addedSubjects++;
    }
  }
  return { addedCourses, addedSubjects, removedSchoolClasses, total: ACADEMY_COURSES.length };
}

const BASIC_IT_TITLE = "Basic Computer Course";
const JAN15_START_DATE = "2027-01-15";
const JAN15_START_TIME = "16:00:00";
const JAN15_END_DATE = "2027-04-14";
const JAN15_DEFAULT_FEE = 1500;
const JAN15_PAYMENT_INSTRUCTIONS =
  "Pay at Campus Office (P54 Usman Colony, Near Maqsooda Zia Hospital, Sargodha Road, Faisalabad) or contact WhatsApp +92 313 8272600 for JazzCash / EasyPaisa / Bank Account details. Your batch lectures will unlock as soon as the office confirms your fee payment.";

const BASIC_IT_WEEKS: [weekNo: number, title: string, topics: string][] = BASIC_COMPUTER_WEEKS.map((w) => [
  w.weekNo,
  w.title,
  w.topics,
]);

/** One-time rename so existing DB rows switch cleanly to "Basic Computer Course" without creating duplicates. */
async function renameBasicComputerCourse(connection: mysql.PoolConnection): Promise<void> {
  const [alreadyNew] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id FROM classes WHERE LOWER(name) = LOWER('Basic Computer Course') LIMIT 1",
  );
  if (alreadyNew.length === 0) {
    await connection.execute(
      "UPDATE classes SET name = 'Basic Computer Course' WHERE LOWER(name) = LOWER('Basic IT & Computer Courses')",
    );
  }
  await connection.execute(
    "UPDATE subjects SET name = 'Basic Computer Course' WHERE LOWER(name) = LOWER('Basic IT & Computer Courses')",
  );
  await connection.execute(
    `UPDATE batches
     SET title = 'Batch 1 — Basic Computer Course (3 Months)',
         description = REPLACE(COALESCE(description, ''), 'Computer Basic Course', 'Basic Computer Course')
     WHERE title = 'Batch 1 — Computer Basic Course (3 Months)'`,
  );
}

/** One-time launch setup: Batch 1 of Basic Computer Course opens 15 Jan 2027; all other courses are Coming Soon. */
async function seedJan15LaunchBatches(connection: mysql.PoolConnection): Promise<void> {
  // A. Close legacy Digital Skills batch so only Computer Basic Course (15 Jan) is open.
  await connection.execute(
    `UPDATE batches b JOIN classes c ON c.id = b.class_id
     SET b.is_active = 0
     WHERE LOWER(c.name) = LOWER('Digital Skills & Online Business Course')`,
  );

  // B. Launch Computer Basic Course (Basic IT & Computer Courses) — Batch 1 OPEN on 15 Jan 2027.
  const [basicRows] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id FROM classes WHERE LOWER(name) = LOWER(?) LIMIT 1",
    [BASIC_IT_TITLE],
  );
  const basicItClassId = basicRows[0] ? Number(basicRows[0]["id"]) : 0;

  if (basicItClassId > 0) {
    await connection.execute(
      "UPDATE classes SET start_date = ?, end_date = ?, session_year = 'Jan 2027 - Apr 2027' WHERE id = ?",
      [JAN15_START_DATE, JAN15_END_DATE, basicItClassId],
    );

    const [existingBasicBatch] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT id FROM batches WHERE class_id = ? LIMIT 1",
      [basicItClassId],
    );
    if (existingBasicBatch.length === 0) {
      await connection.execute(
        `INSERT INTO batches (title, class_id, fee_amount, fee_period, start_date, start_time, end_date, description, payment_instructions, is_active)
         VALUES (?, ?, 1500, 'monthly', ?, ?, ?, ?, ?, 1)`,
        [
          "Batch 1 — Basic Computer Course (3 Months)",
          basicItClassId,
          JAN15_START_DATE,
          JAN15_START_TIME,
          JAN15_END_DATE,
          "First official 3-Month Basic Computer Course batch starting 15 Jan 2027. Covers Windows OS, Touch Typing, MS Word, MS Excel, MS PowerPoint, Internet Safety & Google Workspace.",
          JAN15_PAYMENT_INSTRUCTIONS,
        ],
      );
    }

    const [basicSubs] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT id FROM subjects WHERE class_id = ? LIMIT 1",
      [basicItClassId],
    );
    const basicSubjectId = basicSubs[0] ? Number(basicSubs[0]["id"]) : 0;
    if (basicSubjectId > 0) {
      const [weekCountRows] = await connection.execute<mysql.RowDataPacket[]>(
        "SELECT COUNT(*) AS cnt FROM course_weeks WHERE subject_id = ?",
        [basicSubjectId],
      );
      if (Number(weekCountRows[0]?.["cnt"] ?? 0) === 0) {
        for (const [weekNo, title, topics] of BASIC_IT_WEEKS) {
          await connection.execute(
            "INSERT IGNORE INTO course_weeks (subject_id, week_no, title, topics) VALUES (?, ?, ?, ?)",
            [basicSubjectId, weekNo, title, topics],
          );
        }
      }
    }
  }

  // C. Create Coming Soon Batch 1 (is_active = 0) for every other course without a batch.
  const [otherClasses] = await connection.execute<mysql.RowDataPacket[]>(
    `SELECT c.id FROM classes c
     WHERE c.id != ?
       AND NOT EXISTS (SELECT 1 FROM batches b WHERE b.class_id = c.id)`,
    [basicItClassId],
  );
  for (const row of otherClasses) {
    await connection.execute(
      `INSERT INTO batches (title, class_id, fee_amount, fee_period, start_date, start_time, end_date, description, payment_instructions, is_active)
       VALUES (?, ?, ?, 'monthly', ?, ?, ?, ?, ?, 0)`,
      [
        "Batch 1 — Coming Soon",
        Number(row["id"]),
        JAN15_DEFAULT_FEE,
        JAN15_START_DATE,
        JAN15_START_TIME,
        JAN15_END_DATE,
        "Upcoming 3-Month batch — enrollment opening soon.",
        JAN15_PAYMENT_INSTRUCTIONS,
      ],
    );
  }
}

/** One-time update: Basic Computer Course fee is Rs. 1,500 per month. */
async function setBasicComputerMonthlyFee(connection: mysql.PoolConnection): Promise<void> {
  await connection.execute(
    `UPDATE batches b JOIN classes c ON c.id = b.class_id
     SET b.fee_amount = 1500, b.fee_period = 'monthly'
     WHERE LOWER(c.name) = LOWER('Basic Computer Course')`,
  );
}

/** One-time curriculum seed: 12 weeks, 202 short video slots (links added later), and 12 assignments. */
async function seedBasicComputerCurriculum(connection: mysql.PoolConnection): Promise<void> {
  const [subjectRows] = await connection.execute<mysql.RowDataPacket[]>(
    `SELECT s.id, s.teacher_id
     FROM subjects s
     JOIN classes c ON c.id = s.class_id
     WHERE LOWER(c.name) = LOWER(?)
     ORDER BY s.id ASC
     LIMIT 1`,
    [BASIC_IT_TITLE],
  );
  const subject = subjectRows[0];
  if (!subject) return;

  const subjectId = Number(subject["id"]);
  const assignedTeacherId = subject["teacher_id"] ? Number(subject["teacher_id"]) : 0;

  let staffId = assignedTeacherId;
  if (!staffId) {
    const [staffRows] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT id FROM users WHERE role IN ('admin', 'teacher') ORDER BY FIELD(role, 'admin', 'teacher'), id ASC LIMIT 1",
    );
    staffId = Number(staffRows[0]?.["id"] ?? 0);
  }

  // 1. Upsert all 12 course_weeks with exact PDF module titles & summaries
  const weekIdByNo = new Map<number, number>();
  for (const w of BASIC_COMPUTER_WEEKS) {
    await connection.execute(
      `INSERT INTO course_weeks (subject_id, week_no, title, topics)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), topics = VALUES(topics)`,
      [subjectId, w.weekNo, w.title, w.topics],
    );
  }
  const [weekRows] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id, week_no FROM course_weeks WHERE subject_id = ?",
    [subjectId],
  );
  for (const r of weekRows) {
    weekIdByNo.set(Number(r["week_no"]), Number(r["id"]));
  }

  // 2. Insert all 202 lectures (Video 0 to Video 201) if not already present
  const [existingLessons] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id, title FROM lessons WHERE subject_id = ?",
    [subjectId],
  );
  const lessonIdByTitle = new Map<string, number>();
  for (const r of existingLessons) {
    lessonIdByTitle.set(String(r["title"]).trim().toLowerCase(), Number(r["id"]));
  }

  const lessonIdByVideoNo = new Map<number, number>();
  for (const l of BASIC_COMPUTER_LESSONS) {
    const key = l.title.trim().toLowerCase();
    const existingId = lessonIdByTitle.get(key);
    if (existingId) {
      lessonIdByVideoNo.set(l.videoNo, existingId);
      continue;
    }
    const weekId = weekIdByNo.get(l.weekNo) ?? null;
    const [res] = await connection.execute(
      `INSERT INTO lessons (subject_id, week_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
      [
        subjectId,
        weekId,
        l.dayLabel,
        l.title,
        l.description,
        l.durationMinutes,
        l.videoNo + 1,
        staffId || null,
      ],
    );
    const insertedId = Number((res as mysql.ResultSetHeader).insertId);
    lessonIdByTitle.set(key, insertedId);
    lessonIdByVideoNo.set(l.videoNo, insertedId);
  }

  // 3. Insert all 12 assignments (Weeks 1–11 weekly + Week 12 Final Project)
  if (staffId > 0) {
    const [existingAssignments] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT title FROM assignments WHERE subject_id = ?",
      [subjectId],
    );
    const existingAssignmentTitles = new Set(
      existingAssignments.map((r) => String(r["title"]).trim().toLowerCase()),
    );
    for (const a of BASIC_COMPUTER_ASSIGNMENTS) {
      if (existingAssignmentTitles.has(a.title.trim().toLowerCase())) continue;
      const weekId = weekIdByNo.get(a.weekNo) ?? null;
      const lessonId = lessonIdByVideoNo.get(a.lessonVideoNo) ?? null;
      await connection.execute(
        `INSERT INTO assignments (subject_id, week_id, lesson_id, teacher_id, title, instructions, due_date, max_marks)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
        [subjectId, weekId, lessonId, staffId, a.title, a.instructions, a.maxMarks],
      );
    }
  }

  // 4. Update Batch 1 description to reflect the 202-video curriculum
  await connection.execute(
    `UPDATE batches b JOIN classes c ON c.id = b.class_id
     SET b.description = ?
     WHERE LOWER(c.name) = LOWER(?) AND b.title LIKE 'Batch 1%'`,
    [
      "12 weeks · 202 short topic-by-topic videos · 11 weekly assignments, 4 module quizzes & Final Project (Mera Computer Portfolio).",
      BASIC_IT_TITLE,
    ],
  );
}

async function importCourseMaterialsToDb(connection: mysql.PoolConnection): Promise<void> {
  const root = path.resolve(
    process.env["MATERIALS_DIR"] || path.join(process.cwd(), "private"),
    "course-materials",
  );
  const [rows] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id, file_url FROM course_resources WHERE file_url LIKE '/course-materials/%' AND file_id IS NULL",
  );
  let imported = 0;
  const missing: string[] = [];
  for (const r of rows) {
    const id = Number(r["id"]);
    const rel = String(r["file_url"]).replace(/^\/course-materials\//, "");
    if (!rel || rel.includes("..") || rel.includes("\\")) continue;
    const full = path.resolve(root, rel);
    if (!full.startsWith(root + path.sep)) continue;
    let content: Buffer;
    try {
      content = await fs.readFile(full);
    } catch {
      missing.push(rel);
      continue;
    }
    const ext = path.extname(full).toLowerCase();
    const mime =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".zip"
          ? "application/zip"
          : "application/octet-stream";
    const fileName = path.basename(full);
    const [res] = await connection.execute<mysql.ResultSetHeader>(
      "INSERT INTO stored_files (file_name, mime_type, size_bytes, content) VALUES (?, ?, ?, ?)",
      [fileName, mime, content.byteLength, content],
    );
    await connection.execute("UPDATE course_resources SET file_id = ? WHERE id = ?", [res.insertId, id]);
    imported += 1;
  }
  if (missing.length > 0) {
    throw new Error(`Course materials missing on disk: ${missing.length} file(s), first: ${missing[0]}`);
  }
  log("info", "db.importMaterials", "Imported course materials into MySQL stored_files", {
    totalCandidates: rows.length,
    imported,
  });
}

/** One-time seed: Resources (notes/slides/practice), 4 quizzes (40 MCQs), lesson notes links, assignment attachments & 3 announcements. */
async function seedBasicComputerMaterials(connection: mysql.PoolConnection): Promise<void> {
  const [subjectRows] = await connection.execute<mysql.RowDataPacket[]>(
    `SELECT s.id, s.class_id, s.teacher_id
     FROM subjects s
     JOIN classes c ON c.id = s.class_id
     WHERE LOWER(c.name) = LOWER(?)
     ORDER BY s.id ASC
     LIMIT 1`,
    [BASIC_IT_TITLE],
  );
  const subject = subjectRows[0];
  if (!subject) return;

  const subjectId = Number(subject["id"]);
  const classId = Number(subject["class_id"]);
  let staffId = subject["teacher_id"] ? Number(subject["teacher_id"]) : 0;
  if (!staffId) {
    const [staffRows] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT id FROM users WHERE role IN ('admin', 'teacher') ORDER BY FIELD(role, 'admin', 'teacher'), id ASC LIMIT 1",
    );
    staffId = Number(staffRows[0]?.["id"] ?? 0);
  }

  const [batchRows] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id FROM batches WHERE class_id = ? ORDER BY is_active DESC, id ASC LIMIT 1",
    [classId],
  );
  const batchId = batchRows[0] ? Number(batchRows[0]["id"]) : null;

  const [weekRows] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT id, week_no FROM course_weeks WHERE subject_id = ?",
    [subjectId],
  );
  const weekIdByNo = new Map<number, number>();
  for (const r of weekRows) {
    weekIdByNo.set(Number(r["week_no"]), Number(r["id"]));
  }

  // 1. Seed 26 course_resources (12 notes PDFs + 12 slides PDFs + 2 practice files)
  const [existingRes] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT title FROM course_resources WHERE subject_id = ?",
    [subjectId],
  );
  const resTitles = new Set(existingRes.map((r) => String(r["title"]).trim().toLowerCase()));
  for (const res of BASIC_COMPUTER_RESOURCES) {
    if (resTitles.has(res.title.trim().toLowerCase())) continue;
    await connection.execute(
      `INSERT INTO course_resources (subject_id, week_id, title, category, description, file_url, file_type, sort_order, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        subjectId,
        weekIdByNo.get(res.weekNo) ?? null,
        res.title,
        res.category,
        res.description,
        res.fileUrl,
        res.fileType,
        res.sortOrder,
        staffId || null,
      ],
    );
  }

  // 2. Backfill weekly student notes PDF onto every lecture missing notes_url
  for (let weekNo = 1; weekNo <= 12; weekNo++) {
    const weekId = weekIdByNo.get(weekNo);
    if (!weekId) continue;
    const notesUrl = `/course-materials/basic-computer/notes/Week-${String(weekNo).padStart(2, "0")}-Notes.pdf`;
    await connection.execute(
      `UPDATE lessons SET notes_url = ?
       WHERE subject_id = ? AND week_id = ? AND (notes_url IS NULL OR TRIM(notes_url) = '')`,
      [notesUrl, subjectId, weekId],
    );
  }

  // 3. Backfill practice attachments on Assignment 5 and Assignment 7
  await connection.execute(
    `UPDATE assignments SET attachment_url = ?
     WHERE subject_id = ? AND title LIKE 'Assignment 5:%' AND (attachment_url IS NULL OR TRIM(attachment_url) = '')`,
    ["/course-materials/basic-computer/practice/Keyboard-Shortcuts-Sheet.pdf", subjectId],
  );
  await connection.execute(
    `UPDATE assignments SET attachment_url = ?
     WHERE subject_id = ? AND title LIKE 'Assignment 7:%' AND (attachment_url IS NULL OR TRIM(attachment_url) = '')`,
    ["/course-materials/basic-computer/practice/Messy-Folder.zip", subjectId],
  );

  // 4. Seed all 4 quizzes + 40 MCQ questions
  if (staffId > 0) {
    const [existingQuizzes] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT title FROM quizzes WHERE subject_id = ?",
      [subjectId],
    );
    const quizTitles = new Set(existingQuizzes.map((r) => String(r["title"]).trim().toLowerCase()));
    for (const q of BASIC_COMPUTER_QUIZZES) {
      if (quizTitles.has(q.title.trim().toLowerCase())) continue;
      const [inserted] = await connection.execute(
        `INSERT INTO quizzes (subject_id, week_id, teacher_id, title, description, time_limit_minutes, is_published)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [subjectId, weekIdByNo.get(q.weekNo) ?? null, staffId, q.title, q.description, q.timeLimitMinutes],
      );
      const quizId = Number((inserted as mysql.ResultSetHeader).insertId);
      for (const item of q.questions) {
        await connection.execute(
          `INSERT INTO quiz_questions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [quizId, item.questionText, item.optionA, item.optionB, item.optionC, item.optionD, item.correctOption, item.marks],
        );
      }
    }

    // 5. Seed 3 starter course announcements scoped strictly to Basic Computer Course Batch 1
    const [existingAnn] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT title FROM announcements WHERE class_id = ?",
      [classId],
    );
    const annTitles = new Set(existingAnn.map((r) => String(r["title"]).trim().toLowerCase()));
    for (const a of BASIC_COMPUTER_ANNOUNCEMENTS) {
      if (annTitles.has(a.title.trim().toLowerCase())) continue;
      await connection.execute(
        `INSERT INTO announcements (title, body, audience, class_id, batch_id, is_pinned, author_id)
         VALUES (?, ?, 'class', ?, ?, ?, ?)`,
        [a.title, a.body, classId, batchId, a.isPinned ? 1 : 0, staffId],
      );
    }
  }
}

/** Runs a data migration or content seed once inside a transaction, recorded in app_migrations. */
export async function runOnce(
  connection: mysql.PoolConnection,
  name: string,
  work: (conn: mysql.PoolConnection) => Promise<void>,
): Promise<boolean> {
  const [done] = await connection.execute<mysql.RowDataPacket[]>(
    "SELECT 1 FROM app_migrations WHERE name = ? LIMIT 1",
    [name],
  );
  if (done.length > 0) return false;
  await connection.beginTransaction();
  try {
    await work(connection);
    await connection.execute("INSERT IGNORE INTO app_migrations (name) VALUES (?)", [name]);
    await connection.commit();
    return true;
  } catch (err) {
    await connection.rollback();
    throw err;
  }
}

async function prepareDatabase(): Promise<void> {
  const connection = await getPool().getConnection();
  let lockHeld = false;
  try {
    const [lockRows] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT GET_LOCK('tca_lms_prepare', 30) AS acquired",
    );
    lockHeld = Number(lockRows[0]?.["acquired"] ?? 0) === 1;
    if (!lockHeld) {
      throw new Error("Database startup lock could not be acquired within 30 seconds.");
    }

    // 1. Fatal schema steps (tables, added columns, enum fixes, numbered schema migrations)
    const statements = schemaSql
      .replace(/^\s*--.*$/gm, "")
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.startsWith("CREATE TABLE"));
    for (const statement of statements) await connection.query(statement);

    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
    );
    const existing = new Set(rows.map((r) => `${r["t"]}.${r["c"]}`.toLowerCase()));
    for (const [table, column, definition] of ADDED_COLUMNS) {
      if (!existing.has(`${table}.${column}`)) {
        await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }

    // The first version knew only three course types
    const [stream] = await connection.query<mysql.RowDataPacket[]>("SHOW COLUMNS FROM classes LIKE 'stream'");
    if (String(stream[0]?.["Type"]).startsWith("enum")) {
      await connection.query("ALTER TABLE classes MODIFY stream VARCHAR(40) NOT NULL DEFAULT 'Science'");
    }

    // Work of a week has no fixed date: it closes when that week of the batch ends
    const [due] = await connection.query<mysql.RowDataPacket[]>("SHOW COLUMNS FROM assignments LIKE 'due_date'");
    if (due[0]?.["Null"] === "NO") await connection.query("ALTER TABLE assignments MODIFY due_date DATETIME NULL");

    // The first version knew only links to other apps
    const [platform] = await connection.query<mysql.RowDataPacket[]>("SHOW COLUMNS FROM live_classes LIKE 'platform'");
    if (String(platform[0]?.["Type"]).startsWith("enum")) {
      await connection.query("ALTER TABLE live_classes MODIFY platform VARCHAR(40) NOT NULL DEFAULT 'Zoom'");
    }

    await applySchemaMigrations(connection);

    // 2. One-time backfills (tracked in app_migrations — never re-run on every restart)
    const oneTimeBackfills: Array<{ name: string; fn: (c: mysql.PoolConnection) => Promise<void> }> = [
      {
        name: "backfill_payment_confirmed_v1",
        fn: async (c) => {
          await c.query(
            "UPDATE batch_enrollments SET payment_confirmed = 1 WHERE status = 'approved' AND payment_confirmed = 0",
          );
        },
      },
      {
        name: "backfill_receipt_numbers_v1",
        fn: async (c) => {
          await c.query(
            `UPDATE batch_enrollments
             SET receipt_no = CONCAT('TCA-RCP-', YEAR(COALESCE(reviewed_at, created_at)), '-', LPAD(id, 4, '0')),
                 receipt_issued_at = COALESCE(reviewed_at, created_at)
             WHERE status = 'approved' AND payment_confirmed = 1 AND receipt_no IS NULL`,
          );
        },
      },
    ];
    for (const bf of oneTimeBackfills) {
      try {
        await runOnce(connection, bf.name, bf.fn);
      } catch (err) {
        log("error", "db.backfill", err, { migration: bf.name });
      }
    }

    // Seed default global payment settings row (editable from Admin Dashboard -> Payment Accounts)
    await connection.execute(
      "INSERT IGNORE INTO payment_settings (id, campus_note, whatsapp_number) VALUES (1, ?, ?)",
      [JAN15_PAYMENT_INSTRUCTIONS, "+92 313 8272600"],
    );

    const email = (process.env["ADMIN_EMAIL"] || "").trim().toLowerCase();
    const password = process.env["ADMIN_PASSWORD"] || "";
    if (email && password) {
      const [admins] = await connection.query<mysql.RowDataPacket[]>(
        "SELECT id FROM users WHERE role = 'admin' LIMIT 1",
      );
      if (admins.length === 0) {
        await connection.execute(
          "INSERT IGNORE INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
          [process.env["ADMIN_NAME"] || "Administrator", email, hashPassword(password)],
        );
      } else if (process.env["ADMIN_PASSWORD_RESET_ON_BOOT"] === "true") {
        await connection.execute(
          "UPDATE users SET password_hash = ?, is_active = 1 WHERE email = ? AND role = 'admin'",
          [hashPassword(password), email],
        );
      }
    }

    // 3. One-time content seeds (non-fatal: log and continue so a seed error never takes down the site)
    if (process.env["NODE_ENV"] !== "test") {
      const seeds: Array<{ name: string; fn: (c: mysql.PoolConnection) => Promise<void> }> = [
        { name: "rename_basic_computer_course_v1", fn: renameBasicComputerCourse },
        {
          name: "sync_academy_courses_v1",
          fn: async (c) => {
            await syncAcademyCourses(c);
          },
        },
        { name: "seed_jan15_launch_batches_v1", fn: seedJan15LaunchBatches },
        { name: "set_basic_computer_monthly_fee_v1", fn: setBasicComputerMonthlyFee },
        { name: "seed_basic_computer_curriculum_v1", fn: seedBasicComputerCurriculum },
        { name: "seed_basic_computer_materials_v1", fn: seedBasicComputerMaterials },
        { name: "import_course_materials_to_db_v1", fn: importCourseMaterialsToDb },
      ];
      for (const s of seeds) {
        try {
          await runOnce(connection, s.name, s.fn);
        } catch (err) {
          log("error", "db.seed", err, { seed: s.name });
        }
      }
    }
  } finally {
    if (lockHeld) {
      await connection.query("SELECT RELEASE_LOCK('tca_lms_prepare')").catch(() => {});
    }
    connection.release();
  }
}

/** Tables are created and updated by the portal itself, once per start with retry back-off. */
async function whenReady(): Promise<void> {
  if (!ready && Date.now() - lastFail < 10_000) {
    throw new DbError("DB_NOT_READY");
  }
  ready ??= prepareDatabase().catch((err) => {
    ready = null;
    lastFail = Date.now();
    log("error", "db.boot", err);
    throw err;
  });
  await ready;
}

/** Warms up database schema and seeds right at server start so first visitor doesn't wait. */
export function warmDatabase(): void {
  whenReady().catch(() => {});
}

/** Resets startup latch for automated tests verifying repeated prepareDatabase() idempotency. */
export function resetDatabaseReadyForTest(): void {
  ready = null;
  lastFail = 0;
}

async function run(runner: Runner | null, sql: string, params: Param[]) {
  try {
    if (!runner) await whenReady();
    const [result] = await (runner ?? getPool()).execute(sql, params);
    return result;
  } catch (err) {
    const code = (err as { code?: string }).code || "UNKNOWN";
    if (code !== "ER_DUP_ENTRY" && code !== "DB_NOT_READY") {
      log("error", "db.query", err, { code });
    }
    throw new DbError(code);
  }
}

export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: Param[] = [],
  tx: Runner | null = null,
): Promise<T[]> {
  return (await run(tx, sql, params)) as T[];
}

export async function dbExec(
  sql: string,
  params: Param[] = [],
  tx: Runner | null = null,
): Promise<mysql.ResultSetHeader> {
  return (await run(tx, sql, params)) as mysql.ResultSetHeader;
}

/** Everything inside is saved together or not at all. */
export async function transaction<T>(work: (tx: Runner) => Promise<T>): Promise<T> {
  try {
    await whenReady();
  } catch (err) {
    log("error", "db.tx.boot", err);
    throw new DbError("UNKNOWN");
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/** "?, ?, ?" for an IN (...) list. */
export const marks = (list: readonly unknown[]) => list.map(() => "?").join(", ");
