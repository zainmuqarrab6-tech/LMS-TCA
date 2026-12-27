import mysql from "mysql2/promise";
import { hashPassword } from "./password";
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
];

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
