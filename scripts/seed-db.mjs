import crypto from "node:crypto";
import fs from "node:fs";
import mysql from "mysql2/promise";

if (typeof process.loadEnvFile === "function" && fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo data is not for a live LMS. Nothing was changed.");
  }
  // One new password for all demo accounts, shown once below
  const demoPass = crypto.randomBytes(9).toString("base64url");
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "tca_lms",
  });

  try {
    console.log("[TCA-LMS] Seeding demo data...");

    // 1. Classes across Science, Commerce, and Arts
    const classDefs = [
      ["FSc Pre-Medical (Part I)", "Science", "2026-2027"],
      ["FSc Pre-Engineering (Part I)", "Science", "2026-2027"],
      ["ICS Computer Science (Part I)", "Science", "2026-2027"],
      ["I.Com Commerce (Part I)", "Commerce", "2026-2027"],
      ["FA Arts & Humanities (Part I)", "Arts", "2026-2027"],
    ];

    for (const [name, stream, year] of classDefs) {
      await conn.execute(
        "INSERT IGNORE INTO classes (name, stream, session_year) VALUES (?, ?, ?)",
        [name, stream, year],
      );
    }

    const [classRows] = await conn.query("SELECT id, name FROM classes");
    const classMap = new Map(classRows.map((r) => [r.name, r.id]));
    const preMedId = classMap.get("FSc Pre-Medical (Part I)");
    const icomId = classMap.get("I.Com Commerce (Part I)");
    const faId = classMap.get("FA Arts & Humanities (Part I)");

    // 2. Demo users
    const adminEmail = process.env.ADMIN_EMAIL || "admin@thecenturyacademy.com";
    const adminPass = process.env.ADMIN_PASSWORD || demoPass;
    const adminName = process.env.ADMIN_NAME || "Principal TCA";

    const users = [
      [adminName, adminEmail, hashPassword(adminPass), "admin", "0300-0000001", null, null],
      ["Prof. Ayesha Siddiqui", "ayesha@thecenturyacademy.com", hashPassword(demoPass), "teacher", "0300-1112233", null, null],
      ["Prof. Kamran Malik", "kamran@thecenturyacademy.com", hashPassword(demoPass), "teacher", "0300-4445566", null, null],
      ["Ali Raza", "student@thecenturyacademy.com", hashPassword(demoPass), "student", "0321-5551234", "TCA-2026-101", preMedId],
      ["Hira Tariq", "hira@thecenturyacademy.com", hashPassword(demoPass), "student", "0321-5559876", "TCA-2026-201", icomId],
      ["Raza Muhammad (Parent)", "parent@thecenturyacademy.com", hashPassword(demoPass), "parent", "0300-7778899", null, null],
    ];

    for (const u of users) {
      await conn.execute(
        "INSERT IGNORE INTO users (name, email, password_hash, role, phone, roll_no, class_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        u,
      );
    }

    const [userRows] = await conn.query("SELECT id, email FROM users");
    const userMap = new Map(userRows.map((r) => [r.email, r.id]));
    const adminId = userMap.get(adminEmail);
    const teacher1Id = userMap.get("ayesha@thecenturyacademy.com");
    const teacher2Id = userMap.get("kamran@thecenturyacademy.com");
    const studentId = userMap.get("student@thecenturyacademy.com");
    const parentId = userMap.get("parent@thecenturyacademy.com");

    // Link parent -> student (read-only access)
    await conn.execute(
      "INSERT IGNORE INTO parent_students (parent_id, student_id, relationship) VALUES (?, ?, 'Father')",
      [parentId, studentId],
    );

    // 3. Subjects
    const [[existingSub]] = await conn.query("SELECT COUNT(*) AS cnt FROM subjects");
    if (existingSub.cnt === 0) {
      await conn.execute(
        "INSERT INTO subjects (class_id, code, name, teacher_id, description) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?), (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)",
        [
          preMedId, "BIO-101", "Biology", teacher1Id, "Cell biology, biological molecules, enzymes, and bioenergetics.",
          preMedId, "PHY-101", "Physics", teacher2Id, "Measurements, vectors, motion, work, energy, and waves.",
          icomId, "ACC-101", "Principles of Accounting", teacher2Id, "Double-entry bookkeeping, journals, ledgers, and trial balance.",
          faId, "ENG-101", "English Compulsory", teacher1Id, "Grammar, essays, comprehension, and literary analysis.",
        ],
      );
    }

    const [subRows] = await conn.query("SELECT id, code FROM subjects");
    const subMap = new Map(subRows.map((r) => [r.code, r.id]));
    const bioId = subMap.get("BIO-101");
    const phyId = subMap.get("PHY-101");

    // 4. Lessons (Unlisted YouTube / Google Drive notes)
    const [[existingLessons]] = await conn.query("SELECT COUNT(*) AS cnt FROM lessons");
    if (existingLessons.cnt === 0 && bioId && phyId) {
      await conn.execute(
        "INSERT INTO lessons (subject_id, chapter_title, title, description, video_url, notes_url, duration_minutes, sort_order, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          bioId, "Chapter 1: Cell Structure", "Introduction to Prokaryotic & Eukaryotic Cells", "Overview of cell theory, nucleus, and organelles with board exam tips.", "https://www.youtube.com/watch?v=URUJD5NEXC8", "https://drive.google.com/", 32, 1, teacher1Id,
          bioId, "Chapter 1: Cell Structure", "Mitochondria & Energy Production", "Detailed structure of mitochondria and ATP synthesis.", "https://www.youtube.com/watch?v=URUJD5NEXC8", "https://drive.google.com/", 28, 2, teacher1Id,
          phyId, "Chapter 1: Measurements", "SI Units & Significant Figures", "Base units, derived units, and rounding rules for numericals.", "https://www.youtube.com/watch?v=w7vN2h8qW7I", "https://drive.google.com/", 40, 1, teacher2Id,
        ],
      );
    }

    // 5. Assignments
    const [[existingAss]] = await conn.query("SELECT COUNT(*) AS cnt FROM assignments");
    if (existingAss.cnt === 0 && bioId && phyId) {
      await conn.execute(
        "INSERT INTO assignments (subject_id, teacher_id, title, instructions, attachment_url, due_date, max_marks) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 DAY), ?), (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY), ?)",
        [
          bioId, teacher1Id, "Cell Organelles Diagram & Short Notes", "Draw a labelled diagram of an animal cell and summarize the function of 5 key organelles.", "https://drive.google.com/", 20,
          phyId, teacher2Id, "Chapter 1 Numericals Worksheet", "Solve questions 1.1 to 1.8 showing full SI units and steps.", null, 25,
        ],
      );
    }

    // 6. Quiz + MCQs
    const [[existingQuiz]] = await conn.query("SELECT COUNT(*) AS cnt FROM quizzes");
    if (existingQuiz.cnt === 0 && bioId) {
      const [quizRes] = await conn.execute(
        "INSERT INTO quizzes (subject_id, teacher_id, title, description, time_limit_minutes, is_published) VALUES (?, ?, ?, ?, ?, 1)",
        [bioId, teacher1Id, "Chapter 1 Quick MCQ Check", "Timed board-pattern MCQ test covering Cell Structure.", 10],
      );
      const quizId = quizRes.insertId;
      await conn.execute(
        "INSERT INTO quiz_questions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks) VALUES (?, ?, ?, ?, ?, ?, ?, 1), (?, ?, ?, ?, ?, ?, ?, 1), (?, ?, ?, ?, ?, ?, ?, 1)",
        [
          quizId, "Which organelle is known as the powerhouse of the cell?", "Ribosome", "Mitochondria", "Golgi apparatus", "Lysosome", "B",
          quizId, "Prokaryotic cells lack which of the following?", "Plasma membrane", "Cytoplasm", "Membrane-bound nucleus", "Ribosomes", "C",
          quizId, "Protein synthesis primarily takes place in:", "Ribosomes", "Vacuoles", "Lysosomes", "Centrioles", "A",
        ],
      );
    }

    // 7. Attendance, Marks & Fee Voucher for sample student
    const [[existingAtt]] = await conn.query("SELECT COUNT(*) AS cnt FROM attendance_records");
    if (existingAtt.cnt === 0 && studentId && preMedId) {
      const statuses = ["present", "present", "present", "late", "present", "absent", "present"];
      for (let i = 0; i < statuses.length; i++) {
        await conn.execute(
          "INSERT IGNORE INTO attendance_records (student_id, class_id, attendance_date, status, marked_by) VALUES (?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY), ?, ?)",
          [studentId, preMedId, i, statuses[i], teacher1Id],
        );
      }
    }

    const [[existingMarks]] = await conn.query("SELECT COUNT(*) AS cnt FROM exam_marks");
    if (existingMarks.cnt === 0 && studentId && bioId && phyId) {
      await conn.execute(
        "INSERT INTO exam_marks (student_id, subject_id, exam_title, total_marks, obtained_marks, exam_date, remarks, entered_by) VALUES (?, ?, ?, 50, 44, CURDATE(), ?, ?), (?, ?, ?, 50, 41, CURDATE(), ?, ?)",
        [
          studentId, bioId, "Monthly Test - December", "Excellent diagram work", teacher1Id,
          studentId, phyId, "Monthly Test - December", "Good grip on concepts", teacher2Id,
        ],
      );
    }

    const [[existingFees]] = await conn.query("SELECT COUNT(*) AS cnt FROM fee_vouchers");
    if (existingFees.cnt === 0 && studentId) {
      await conn.execute(
        "INSERT IGNORE INTO fee_vouchers (student_id, voucher_month, amount, due_date, status, paid_amount, paid_at) VALUES (?, 'November 2026', 6500, '2026-11-10', 'paid', 6500, '2026-11-08 10:30:00'), (?, 'December 2026', 6500, '2026-12-30', 'unpaid', 0, NULL)",
        [studentId, studentId],
      );
    }

    // 8. Live Class, Announcement & Doubt Thread
    const [[existingLive]] = await conn.query("SELECT COUNT(*) AS cnt FROM live_classes");
    if (existingLive.cnt === 0 && bioId) {
      await conn.execute(
        "INSERT INTO live_classes (subject_id, teacher_id, title, platform, meeting_url, meeting_id, scheduled_at, duration_minutes) VALUES (?, ?, ?, 'Zoom', ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY), 45)",
        [bioId, teacher1Id, "Biology Revision & Q&A Session", "https://zoom.us/j/1234567890", "123 456 7890"],
      );
    }

    const [[existingAnn]] = await conn.query("SELECT COUNT(*) AS cnt FROM announcements");
    if (existingAnn.cnt === 0 && adminId) {
      await conn.execute(
        "INSERT INTO announcements (title, body, audience, is_pinned, author_id) VALUES (?, ?, 'all', 1, ?)",
        [
          "Welcome to The Century Academy LMS!",
          "Students, parents, and faculty can now access video lectures, PDF notes, assignments, timed MCQ quizzes, live classes, attendance, results, and fee status from one place.",
          adminId,
        ],
      );
    }

    const [[existingDoubt]] = await conn.query("SELECT COUNT(*) AS cnt FROM doubt_threads");
    if (existingDoubt.cnt === 0 && bioId && studentId && teacher1Id) {
      const [dtRes] = await conn.execute(
        "INSERT INTO doubt_threads (subject_id, student_id, title, status) VALUES (?, ?, ?, 'open')",
        [bioId, studentId, "Difference between rough ER and smooth ER?"],
      );
      await conn.execute(
        "INSERT INTO doubt_messages (thread_id, sender_id, message) VALUES (?, ?, ?), (?, ?, ?)",
        [
          dtRes.insertId, studentId, "Ma'am, can you quickly clarify which ER synthesizes lipids and which one has ribosomes?",
          dtRes.insertId, teacher1Id, "Great question Ali! Rough ER has ribosomes attached and helps in protein synthesis, while Smooth ER lacks ribosomes and synthesizes lipids.",
        ],
      );
    }

    console.log("[TCA-LMS] Seed complete!");
    console.log(`  Admin:   ${adminEmail} (password: ADMIN_PASSWORD, or the one below if it is empty)`);
    console.log("  Teacher: ayesha@thecenturyacademy.com");
    console.log("  Student: student@thecenturyacademy.com");
    console.log("  Parent:  parent@thecenturyacademy.com");
    console.log(`  Password of new demo accounts: ${demoPass}`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("[TCA-LMS] Seed failed:", err.message);
  process.exit(1);
});
