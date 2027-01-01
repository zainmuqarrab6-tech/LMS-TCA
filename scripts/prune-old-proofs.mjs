// Retention script: clears payment proof files 12+ months after enrollment approval.
// Run manually or via monthly cron: node scripts/prune-old-proofs.mjs
import fs from "node:fs";
import mysql from "mysql2/promise";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

const dryRun = process.argv.includes("--dry-run");
const months = Number(process.env.PROOF_RETENTION_MONTHS || 12);

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "tca_lms",
  });
  try {
    const [rows] = await conn.execute(
      `SELECT id, proof_file_id FROM batch_enrollments
       WHERE status IN ('approved', 'rejected')
         AND reviewed_at IS NOT NULL
         AND reviewed_at < DATE_SUB(NOW(), INTERVAL ? MONTH)
         AND (proof_file_id IS NOT NULL OR proof_file_data IS NOT NULL)`,
      [months],
    );
    // Monthly fee proofs: 12+ months after the office decided
    const [feeRows] = await conn.execute(
      `SELECT id, proof_file_id FROM fee_vouchers
       WHERE proof_status IN ('approved', 'rejected')
         AND proof_reviewed_at IS NOT NULL
         AND proof_reviewed_at < DATE_SUB(NOW(), INTERVAL ? MONTH)
         AND proof_file_id IS NOT NULL`,
      [months],
    );
    const [orphans] = await conn.execute(
      `SELECT id FROM stored_files sf
       WHERE sf.created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)
         AND NOT EXISTS (SELECT 1 FROM batch_enrollments be WHERE be.proof_file_id = sf.id)
         AND NOT EXISTS (SELECT 1 FROM fee_vouchers fv WHERE fv.proof_file_id = sf.id)
         AND NOT EXISTS (SELECT 1 FROM assignment_submissions sub WHERE sub.submission_file_id = sf.id)
         AND NOT EXISTS (SELECT 1 FROM course_resources cr WHERE cr.file_id = sf.id)`,
    );
    console.log(
      `[TCA-LMS] Found ${rows.length + feeRows.length} old payment proof(s) (older than ${months} months) and ${orphans.length} orphaned stored_files row(s).`,
    );
    if (dryRun) return;

    for (const r of rows) {
      await conn.execute(
        "UPDATE batch_enrollments SET proof_file_id = NULL, proof_file_data = NULL WHERE id = ?",
        [r.id],
      );
      if (r.proof_file_id) {
        await conn.execute("DELETE FROM stored_files WHERE id = ?", [r.proof_file_id]);
      }
    }
    for (const r of feeRows) {
      await conn.execute("UPDATE fee_vouchers SET proof_file_id = NULL WHERE id = ?", [r.id]);
      await conn.execute("DELETE FROM stored_files WHERE id = ?", [r.proof_file_id]);
    }
    for (const o of orphans) {
      await conn.execute("DELETE FROM stored_files WHERE id = ?", [o.id]);
    }
    const [rateRes] = await conn.execute(
      "DELETE FROM rate_limits WHERE window_start < DATE_SUB(NOW(), INTERVAL 1 DAY)",
    );
    console.log(
      `[TCA-LMS] Pruned ${rows.length + feeRows.length} old payment proof(s), ${orphans.length} orphan(s), and ${rateRes.affectedRows ?? 0} expired rate limit(s).`,
    );
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Retention cleanup failed:", err.message);
  process.exit(1);
});
