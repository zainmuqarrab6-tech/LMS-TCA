import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

if (typeof process.loadEnvFile === "function" && fs.existsSync(".env")) {
  process.loadEnvFile(".env");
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
    console.log("[TCA-LMS] Schema applied successfully.");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Failed to initialize database:", err.message);
  process.exit(1);
});
