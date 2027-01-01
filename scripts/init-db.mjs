import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

if (fs.existsSync(".env")) {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(".env");
  } else {
    console.warn("[TCA-LMS] Warning: Node version does not support process.loadEnvFile; export .env vars manually.");
  }
}

const schemaPath = path.resolve("database", "schema.sql");
const sql = fs.readFileSync(schemaPath, "utf8");

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "tca_lms",
    multipleStatements: true,
  });

  try {
    console.log("[TCA-LMS] Applying database schema...");
    await conn.query(sql);

    // Ensure added columns exist on older databases before applying migrations
    const [cols] = await conn.query(
      "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
    );
    const existing = new Set(cols.map((r) => `${r.t}.${r.c}`.toLowerCase()));
    const added = [
      ["batch_enrollments", "proof_file_id", "INT NULL"],
      ["batch_enrollments", "receipt_emailed_at", "DATETIME NULL"],
      ["assignment_submissions", "submission_file_id", "INT NULL"],
    ];
    for (const [table, col, def] of added) {
      if (!existing.has(`${table}.${col}`)) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
      }
    }

    // Apply the same idempotent migration checks used at runtime
    const hasIndex = async (table, name) => {
      const [r] = await conn.query(
        "SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1",
        [table, name],
      );
      return r.length > 0;
    };
    const isApplied = async (name) => {
      const [r] = await conn.query("SELECT 1 FROM app_migrations WHERE name = ? LIMIT 1", [name]);
      return r.length > 0;
    };
    const mark = (name) => conn.execute("INSERT IGNORE INTO app_migrations (name) VALUES (?)", [name]);

    if (!(await isApplied("001_attendance_unique_per_class"))) {
      if (!(await hasIndex("attendance_records", "uq_student_class_date"))) {
        await conn.query(
          "ALTER TABLE attendance_records ADD UNIQUE KEY uq_student_class_date (student_id, class_id, attendance_date)",
        );
      }
      if (await hasIndex("attendance_records", "uq_student_date")) {
        await conn.query("ALTER TABLE attendance_records DROP INDEX uq_student_date");
      }
      await mark("001_attendance_unique_per_class");
    }

    if (!(await isApplied("002_enrollment_unique_and_email"))) {
      if (!(await hasIndex("batch_enrollments", "uq_be_app_no"))) {
        await conn.query("ALTER TABLE batch_enrollments ADD UNIQUE KEY uq_be_app_no (application_no)");
      }
      if (!(await hasIndex("batch_enrollments", "uq_be_receipt_no"))) {
        await conn.query("ALTER TABLE batch_enrollments ADD UNIQUE KEY uq_be_receipt_no (receipt_no)");
      }
      await mark("002_enrollment_unique_and_email");
    }

    console.log("[TCA-LMS] Schema and migrations applied successfully.");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Failed to initialize database:", err.message);
  process.exit(1);
});
