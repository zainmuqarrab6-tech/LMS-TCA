import mysql from "mysql2/promise";
import { hashPassword } from "./password";
import { ACADEMY_COURSES, REMOVED_SCHOOL_CLASSES } from "../academy-courses";
import schemaSql from "../../../database/schema.sql?raw";

/** A failed query. Browsers get this short text; the details go to the server log only. */
export class DbError extends Error {
  constructor(readonly code: string) {
    super(code === "ER_DUP_ENTRY" ? "This entry already exists." : "SERVER_ERROR");
  }
}

type Runner = Pick<mysql.Pool, "execute">;
type Param = string | number | null;

let pool: mysql.Pool | null = null;
let ready: Promise<void> | null = null;

function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env["DB_HOST"] || "localhost",
      port: Number(process.env["DB_PORT"] || 3306),
      user: process.env["DB_USER"] || "root",
      password: process.env["DB_PASSWORD"] || "",
      database: process.env["DB_NAME"] || "tca_lms",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      // Dates stay the text that is stored ("2026-12-30 18:00:00"), always Pakistan time.
      dateStrings: true,
    });
    pool.on("connection", (connection) => {
      connection.query("SET time_zone = '+05:00'");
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

async function prepareDatabase(): Promise<void> {
  const connection = await getPool().getConnection();
  try {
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

    // Backfill payment_confirmed for previously approved enrollments
    await connection.query(
      "UPDATE batch_enrollments SET payment_confirmed = 1 WHERE status = 'approved' AND payment_confirmed = 0",
    );

    if (process.env["NODE_ENV"] !== "test") {
      await syncAcademyCourses(connection);
    }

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
          "UPDATE users SET password_hash = ?, is_active = 1 WHERE LOWER(email) = ? AND role = 'admin'",
          [hashPassword(password), email],
        );
      }
    }
  } finally {
    connection.release();
  }
}

/** Tables are created and updated by the portal itself, once per start. */
async function whenReady(): Promise<void> {
  ready ??= prepareDatabase();
  try {
    await ready;
  } catch (err) {
    ready = null;
    throw err;
  }
}

async function run(runner: Runner | null, sql: string, params: Param[]) {
  try {
    if (!runner) await whenReady();
    const [result] = await (runner ?? getPool()).execute(sql, params);
    return result;
  } catch (err) {
    const code = (err as { code?: string }).code || "UNKNOWN";
    if (code !== "ER_DUP_ENTRY") console.error("[lms database]", err);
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
    console.error("[lms database]", err);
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
