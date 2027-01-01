// Explicit script to seed Basic Computer Course curriculum from database/seeds/basic-computer.json
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

const seedPath = path.resolve("database", "seeds", "basic-computer.json");
const data = JSON.parse(fs.readFileSync(seedPath, "utf8"));

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "tca_lms",
  });
  try {
    const [subjects] = await conn.execute(
      `SELECT s.id, s.teacher_id FROM subjects s
       JOIN classes c ON c.id = s.class_id
       WHERE LOWER(c.name) = LOWER('Basic Computer Course')
       ORDER BY s.id ASC LIMIT 1`,
    );
    if (!subjects.length) {
      throw new Error("Basic Computer Course subject not found. Start the app or sync courses first.");
    }
    const subjectId = Number(subjects[0].id);
    let staffId = Number(subjects[0].teacher_id || 0);
    if (!staffId) {
      const [staff] = await conn.execute(
        "SELECT id FROM users WHERE role IN ('admin','teacher') ORDER BY FIELD(role,'admin','teacher'), id ASC LIMIT 1",
      );
      staffId = Number(staff[0]?.id || 0);
    }

    for (const w of data.weeks) {
      await conn.execute(
        `INSERT INTO course_weeks (subject_id, week_no, title, topics)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), topics = VALUES(topics)`,
        [subjectId, w.weekNo, w.title, w.topics],
      );
    }
    const [weekRows] = await conn.execute("SELECT id, week_no FROM course_weeks WHERE subject_id = ?", [subjectId]);
    const weekIdByNo = new Map(weekRows.map((r) => [Number(r.week_no), Number(r.id)]));

    const [existingLessons] = await conn.execute("SELECT id, title FROM lessons WHERE subject_id = ?", [subjectId]);
    const lessonTitles = new Set(existingLessons.map((r) => String(r.title).trim().toLowerCase()));
    let addedLessons = 0;
    for (const l of data.lessons) {
      if (lessonTitles.has(l.title.trim().toLowerCase())) continue;
      await conn.execute(
        `INSERT INTO lessons (subject_id, week_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
        [subjectId, weekIdByNo.get(l.weekNo) ?? null, l.dayLabel, l.title, l.description, l.durationMinutes, l.videoNo + 1, staffId || null],
      );
      addedLessons += 1;
    }

    console.log(`[TCA-LMS] Seed complete: ${data.weeks.length} weeks synced, ${addedLessons} new lessons added.`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Curriculum seed failed:", err.message);
  process.exit(1);
});
