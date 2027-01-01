import type mysql from "mysql2/promise";
import { log } from "./logger";

async function hasIndex(conn: mysql.PoolConnection, table: string, indexName: string): Promise<boolean> {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [table, indexName],
  );
  return rows.length > 0;
}

async function hasColumn(conn: mysql.PoolConnection, table: string, columnName: string): Promise<boolean> {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, columnName],
  );
  return rows.length > 0;
}

async function hasForeignKey(conn: mysql.PoolConnection, table: string, fkName: string): Promise<boolean> {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY' LIMIT 1`,
    [table, fkName],
  );
  return rows.length > 0;
}

async function isApplied(conn: mysql.PoolConnection, name: string): Promise<boolean> {
  const [rows] = await conn.execute<mysql.RowDataPacket[]>(
    "SELECT 1 FROM app_migrations WHERE name = ? LIMIT 1",
    [name],
  );
  return rows.length > 0;
}

async function markApplied(conn: mysql.PoolConnection, name: string): Promise<void> {
  await conn.execute("INSERT IGNORE INTO app_migrations (name) VALUES (?)", [name]);
}

async function deduplicateColumn(
  conn: mysql.PoolConnection,
  table: string,
  col: string,
  prefix: string,
): Promise<void> {
  const [dups] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT ${col} AS val, COUNT(*) AS cnt FROM ${table} WHERE ${col} IS NOT NULL GROUP BY ${col} HAVING cnt > 1`,
  );
  for (const d of dups) {
    const val = String(d["val"]);
    const [rows] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT id FROM ${table} WHERE ${col} = ? ORDER BY id ASC`,
      [val],
    );
    // Keep the earliest row; renumber subsequent duplicates from their unique primary key id
    for (let i = 1; i < rows.length; i += 1) {
      const id = Number(rows[i]!["id"]);
      const [candidateRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT CONCAT(?, '-', YEAR(COALESCE(created_at, NOW())), '-', LPAD(id, 4, '0')) AS candidate FROM ${table} WHERE id = ?`,
        [prefix, id],
      );
      const base = String(candidateRows[0]?.["candidate"] ?? `${prefix}-${id}`);
      const [taken] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT 1 FROM ${table} WHERE ${col} = ? AND id <> ? LIMIT 1`,
        [base, id],
      );
      const nextVal = taken.length > 0 ? `${base}-D${id}` : base;
      await conn.execute(`UPDATE ${table} SET ${col} = ? WHERE id = ?`, [nextVal, id]);
      log("warn", "migration.dedup", `Renumbered duplicate ${table}.${col}`, { id, oldValue: val, newValue: nextVal });
    }
  }
}

/**
 * Applies idempotent numbered schema migrations (001–009) in order.
 * Safe on both fresh databases and existing production databases (MySQL 8 & MariaDB 11).
 */
export async function applySchemaMigrations(conn: mysql.PoolConnection): Promise<void> {
  // 001: Attendance unique key per (student_id, class_id, attendance_date)
  if (!(await isApplied(conn, "001_attendance_unique_per_class"))) {
    if (!(await hasIndex(conn, "attendance_records", "uq_student_class_date"))) {
      await conn.query(
        "ALTER TABLE attendance_records ADD UNIQUE KEY uq_student_class_date (student_id, class_id, attendance_date)",
      );
    }
    if (await hasIndex(conn, "attendance_records", "uq_student_date")) {
      await conn.query("ALTER TABLE attendance_records DROP INDEX uq_student_date");
    }
    await markApplied(conn, "001_attendance_unique_per_class");
  }

  // 002: Unique keys for application_no and receipt_no (dedup first if needed)
  if (!(await isApplied(conn, "002_enrollment_unique_and_email"))) {
    try {
      if (!(await hasIndex(conn, "batch_enrollments", "uq_be_app_no"))) {
        await deduplicateColumn(conn, "batch_enrollments", "application_no", "TCA");
        await conn.query("ALTER TABLE batch_enrollments ADD UNIQUE KEY uq_be_app_no (application_no)");
      }
      if (!(await hasIndex(conn, "batch_enrollments", "uq_be_receipt_no"))) {
        await deduplicateColumn(conn, "batch_enrollments", "receipt_no", "TCA-RCP");
        await conn.query("ALTER TABLE batch_enrollments ADD UNIQUE KEY uq_be_receipt_no (receipt_no)");
      }
      await markApplied(conn, "002_enrollment_unique_and_email");
    } catch (err) {
      log("error", "migration.002_failed", "Could not apply unique keys in 002; leaving unmarked for retry", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 003: Missing indexes and foreign keys
  if (!(await isApplied(conn, "003_indexes_and_fks"))) {
    const indexes: [table: string, name: string, ddl: string][] = [
      ["batch_enrollments", "idx_be_tx_method", "ADD INDEX idx_be_tx_method (transaction_id, payment_method)"],
      ["lessons", "idx_lessons_week", "ADD INDEX idx_lessons_week (week_id)"],
      ["assignments", "idx_assignments_week", "ADD INDEX idx_assignments_week (week_id)"],
      ["assignments", "idx_assignments_lesson", "ADD INDEX idx_assignments_lesson (lesson_id)"],
      ["quizzes", "idx_quizzes_week", "ADD INDEX idx_quizzes_week (week_id)"],
      ["live_classes", "idx_lc_batch", "ADD INDEX idx_lc_batch (batch_id)"],
      ["course_resources", "idx_cr_subject_week", "ADD INDEX idx_cr_subject_week (subject_id, week_id)"],
      ["certificates", "uq_cert_batch_student", "ADD UNIQUE KEY uq_cert_batch_student (batch_id, student_id)"],
    ];
    for (const [table, name, ddl] of indexes) {
      if (!(await hasIndex(conn, table, name))) {
        await conn.query(`ALTER TABLE ${table} ${ddl}`);
      }
    }

    // Clean any dangling nullable references before adding foreign keys
    await conn.query(
      "UPDATE lessons SET week_id = NULL WHERE week_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM course_weeks w WHERE w.id = lessons.week_id)",
    );
    await conn.query(
      "UPDATE live_classes SET batch_id = NULL WHERE batch_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM batches b WHERE b.id = live_classes.batch_id)",
    );
    await conn.query(
      "UPDATE announcements SET batch_id = NULL WHERE batch_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM batches b WHERE b.id = announcements.batch_id)",
    );
    await conn.query(
      "UPDATE doubt_threads SET lesson_id = NULL WHERE lesson_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lessons l WHERE l.id = doubt_threads.lesson_id)",
    );

    const fks: [table: string, name: string, ddl: string][] = [
      ["lessons", "fk_lessons_week", "ADD CONSTRAINT fk_lessons_week FOREIGN KEY (week_id) REFERENCES course_weeks(id) ON DELETE SET NULL"],
      ["live_classes", "fk_lc_batch", "ADD CONSTRAINT fk_lc_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL"],
      ["announcements", "fk_ann_batch", "ADD CONSTRAINT fk_ann_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL"],
      ["doubt_threads", "fk_dt_lesson", "ADD CONSTRAINT fk_dt_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL"],
    ];
    for (const [table, name, ddl] of fks) {
      if (!(await hasForeignKey(conn, table, name))) {
        await conn.query(`ALTER TABLE ${table} ${ddl}`);
      }
    }

    await markApplied(conn, "003_indexes_and_fks");
  }

  // 004: Binary file storage table
  if (!(await isApplied(conn, "004_stored_files"))) {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS stored_files (
        id INT AUTO_INCREMENT PRIMARY KEY,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(120) NOT NULL,
        size_bytes INT NOT NULL,
        content LONGBLOB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await markApplied(conn, "004_stored_files");
  }

  // 005: Server-side in-progress quiz answers (prevents timer bypass via client savedAnswers)
  if (!(await isApplied(conn, "005_quiz_starts_answers"))) {
    if (!(await hasColumn(conn, "quiz_starts", "answers_json"))) {
      await conn.query("ALTER TABLE quiz_starts ADD COLUMN answers_json TEXT NULL");
    }
    await markApplied(conn, "005_quiz_starts_answers");
  }

  // 006: MySQL-backed rate limits table
  if (!(await isApplied(conn, "006_rate_limits"))) {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        rate_key VARCHAR(220) PRIMARY KEY,
        hit_count INT NOT NULL DEFAULT 1,
        window_start DATETIME NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await markApplied(conn, "006_rate_limits");
  }

  // 007: Reliable lesson progress & resume + self-service password resets
  if (!(await isApplied(conn, "007_progress_and_resets"))) {
    const lpCols: [string, string][] = [
      ["position_seconds", "INT NOT NULL DEFAULT 0"],
      ["watched_seconds", "INT NOT NULL DEFAULT 0"],
      ["duration_seconds", "INT NOT NULL DEFAULT 0"],
      ["updated_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],
    ];
    for (const [col, def] of lpCols) {
      if (!(await hasColumn(conn, "lesson_progress", col))) {
        await conn.query(`ALTER TABLE lesson_progress ADD COLUMN ${col} ${def}`);
      }
    }
    await conn.query("ALTER TABLE lesson_progress MODIFY COLUMN watch_percent INT NOT NULL DEFAULT 0");
    await conn.query("ALTER TABLE lesson_progress MODIFY COLUMN completed_at DATETIME NULL");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        code_hash VARCHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        tries INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY idx_pr_user (user_id),
        CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await markApplied(conn, "007_progress_and_resets");
  }

  // 008: Store course resource PDFs/ZIPs in MySQL stored_files instead of the git repo
  if (!(await isApplied(conn, "008_resource_files_in_db"))) {
    if (!(await hasColumn(conn, "course_resources", "file_id"))) {
      await conn.query("ALTER TABLE course_resources ADD COLUMN file_id INT NULL");
    }
    await markApplied(conn, "008_resource_files_in_db");
  }

  // 009: Monthly fee vouchers made by the LMS for months 2, 3, ... and payment proof sent by the student
  if (!(await isApplied(conn, "009_monthly_fee_vouchers"))) {
    const fvCols: [string, string][] = [
      ["enrollment_id", "INT NULL"],
      ["period_no", "INT NULL"],
      ["proof_status", "VARCHAR(20) NOT NULL DEFAULT 'none'"],
      ["proof_method", "VARCHAR(60) NULL"],
      ["proof_transaction_id", "VARCHAR(120) NULL"],
      ["proof_file_id", "INT NULL"],
      ["proof_file_name", "VARCHAR(255) NULL"],
      ["proof_note", "VARCHAR(255) NULL"],
      ["proof_submitted_at", "DATETIME NULL"],
      ["proof_reviewed_at", "DATETIME NULL"],
    ];
    for (const [col, def] of fvCols) {
      if (!(await hasColumn(conn, "fee_vouchers", col))) {
        await conn.query(`ALTER TABLE fee_vouchers ADD COLUMN ${col} ${def}`);
      }
    }
    if (!(await hasIndex(conn, "fee_vouchers", "uq_fv_enrollment_period"))) {
      await conn.query("ALTER TABLE fee_vouchers ADD UNIQUE KEY uq_fv_enrollment_period (enrollment_id, period_no)");
    }
    if (!(await hasIndex(conn, "fee_vouchers", "idx_fv_proof"))) {
      await conn.query("ALTER TABLE fee_vouchers ADD INDEX idx_fv_proof (proof_status, proof_transaction_id)");
    }
    await conn.query(
      "UPDATE fee_vouchers SET enrollment_id = NULL WHERE enrollment_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM batch_enrollments be WHERE be.id = fee_vouchers.enrollment_id)",
    );
    if (!(await hasForeignKey(conn, "fee_vouchers", "fk_fv_enrollment"))) {
      await conn.query(
        "ALTER TABLE fee_vouchers ADD CONSTRAINT fk_fv_enrollment FOREIGN KEY (enrollment_id) REFERENCES batch_enrollments(id) ON DELETE SET NULL",
      );
    }
    await markApplied(conn, "009_monthly_fee_vouchers");
  }
}
