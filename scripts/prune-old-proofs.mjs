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
       WHERE status = 'approved'
         AND reviewed_at IS NOT NULL
         AND reviewed_at < DATE_SUB(NOW(), INTERVAL ? MONTH)
         AND (proof_file_id IS NOT NULL OR proof_file_data IS NOT NULL)`,
      [months],
    );
    console.log(`[TCA-LMS] Found ${rows.length} payment proof(s) older than ${months} months.`);
    if (dryRun || rows.length === 0) return;

    for (const r of rows) {
      await conn.execute(
        "UPDATE batch_enrollments SET proof_file_id = NULL, proof_file_data = NULL WHERE id = ?",
        [r.id],
      );
      if (r.proof_file_id) {
        await conn.execute("DELETE FROM stored_files WHERE id = ?", [r.proof_file_id]);
      }
    }
    console.log(`[TCA-LMS] Pruned ${rows.length} old payment proof(s).`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Retention cleanup failed:", err.message);
  process.exit(1);
});
