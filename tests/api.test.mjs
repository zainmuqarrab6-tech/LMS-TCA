// Runs the real server functions on a real MariaDB. Needs TEST_DB_PORT (user root, no password).
// Only this computer and only the database "lms_test", which is emptied first.
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { after, before, test } from "node:test";
import path from "node:path";
import mysql from "mysql2/promise";
import { createServer } from "vite";

const port = Number(process.env.TEST_DB_PORT || 0);
const options = { skip: port ? false : "TEST_DB_PORT is not set" };
const src = path.resolve("src");

// Stands in for the framework: a server function becomes an ordinary function
const stub = {
  name: "stub-start",
  enforce: "pre",
  resolveId: (id) => (id.startsWith("@tanstack/react-start") ? `\0${id}` : null),
  load(id) {
    if (id === "\0@tanstack/react-start") {
      return `export const createServerFn = () => {
        let check = (d) => d;
        const fn = { validator: (v) => ((check = v), fn), handler: (h) => async (o = {}) => h({ data: check(o.data) }) };
        return fn;
      };`;
    }
    if (id === "\0@tanstack/react-start/server") {
      return `globalThis.jar ??= {};
        export const getCookie = (n) => globalThis.jar[n];
        export const setCookie = (n, v) => { globalThis.jar[n] = v; };
        export const deleteCookie = (n) => { delete globalThis.jar[n]; };
        export const getRequestHeader = () => "10.0.0.1";`;
    }
    return null;
  },
};

let vite, db, fn;
const jars = {};
const ids = {};
const PASS = "Test-pass-1";

/** Runs a function signed in as this person. */
async function as(who, name, data) {
  globalThis.jar = { ...(jars[who] ?? {}) };
  try {
    return await fn[name]({ data });
  } finally {
    if (who) jars[who] = globalThis.jar;
  }
}
const refuse = (who, name, data, message) => assert.rejects(as(who, name, data), message, `${who} ${name}`);
const FORBIDDEN = /^Error: FORBIDDEN$/;
const LOCKED = /^Error: PAYMENT_REQUIRED$/;
const EARLY = /^Error: NOT_STARTED$/;

before(async () => {
  if (!port) return;
  Object.assign(process.env, {
    DB_HOST: "127.0.0.1", DB_PORT: String(port), DB_USER: "root", DB_PASSWORD: "", DB_NAME: "lms_test",
    JWT_SECRET: "test-only", ADMIN_EMAIL: "boss@test.pk", ADMIN_PASSWORD: PASS, ADMIN_NAME: "Boss", NODE_ENV: "test",
  });
  db = await mysql.createConnection({ host: "127.0.0.1", port, user: "root", multipleStatements: true, dateStrings: true });
  await db.query("DROP DATABASE IF EXISTS lms_test; CREATE DATABASE lms_test; USE lms_test; SET time_zone='+05:00'");
  vite = await createServer({
    configFile: false, envFile: false, logLevel: "error", appType: "custom", plugins: [stub],
    server: { middlewareMode: true, hmr: false, ws: false }, resolve: { alias: { "@": src } }, optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: [/^@tanstack\/react-start/] },
  });
  fn = {};
  for (const f of ["auth-fns", "lms-fns", "batch-fns", "portal-fns", "certificate-fns", "resource-fns"]) {
    Object.assign(fn, await vite.ssrLoadModule(`/src/lib/${f}.ts`));
  }

  // Two classes with one teacher and one student each; "paid" has a batch with a fee
  assert.equal((await as("admin", "loginFn", { email: " BOSS@test.pk", password: PASS })).ok, true);
  for (const c of ["free", "paid"]) {
    ids[c] = (await as("admin", "saveClassFn", { name: c, stream: "Science", sessionYear: "2026" })).id;
  }
  const user = async (key, data) => {
    ids[key] = (await as("admin", "saveUserFn", { name: key, email: `${key}@test.pk`, password: PASS, ...data })).id;
    assert.equal((await as(key, "loginFn", { email: `${key}@test.pk`, password: PASS })).ok, true);
  };
  await user("t1", { role: "teacher" });
  await user("t2", { role: "teacher" });
  await user("s1", { role: "student", classId: ids.free });
  await user("s2", { role: "student", classId: ids.paid });
  await user("p1", { role: "parent", childIds: [ids.s1] });
  await user("p0", { role: "parent" });
  ids.bio = (await as("admin", "saveSubjectFn", { classId: ids.free, code: "bio", name: "Biology", teacherId: ids.t1 })).id;
  ids.acc = (await as("admin", "saveSubjectFn", { classId: ids.paid, code: "acc", name: "Accounting", teacherId: ids.t2 })).id;
  ids.batch = (await as("admin", "saveBatchFn", {
    title: "Batch 1", classId: ids.paid, feeAmount: 5000, startDate: "2026-12-01", paymentInstructions: "Bank",
  })).id;
}, { timeout: 60_000 });

after(async () => {
  await vite?.close();
  await db?.end();
  // The connection pool of the LMS has no end of its own
  setTimeout(() => process.exit(), 200).unref();
});

const row = async (sql, params) => (await db.query(sql, params))[0][0];

test("sign-in: wrong password, limit, closed account, new password ends old sign-ins", options, async () => {
  const bad = (email) => as("x", "loginFn", { email, password: "wrong" });
  assert.match((await bad("nobody@test.pk")).error, /Invalid/);
  for (let i = 0; i < 8; i++) assert.match((await bad("t2@test.pk")).error, /Invalid/);
  assert.match((await as("x", "loginFn", { email: "t2@test.pk", password: PASS })).error, /Too many/);

  const { id } = await as("admin", "saveUserFn", { name: "Temp", email: "temp@test.pk", password: PASS, role: "teacher" });
  await as("temp", "loginFn", { email: "temp@test.pk", password: PASS });
  jars.old = { ...jars.temp };
  await refuse("temp", "changeMyPasswordFn", { current: "no", next: "Another-1" }, /not correct/);
  await as("temp", "changeMyPasswordFn", { current: PASS, next: "Another-1" });
  assert.equal((await as("temp", "getCurrentUserFn")).name, "Temp");
  assert.equal(await as("old", "getCurrentUserFn"), null);
  await as("admin", "saveUserFn", { id, name: "Temp", email: "temp@test.pk", role: "teacher", isActive: false });
  assert.equal(await as("temp", "getCurrentUserFn"), null);
  jars.forged = { tca_lms_session: `${Buffer.from(JSON.stringify({ uid: 1, pw: "x", exp: 9e9 })).toString("base64url")}.x` };
  assert.equal(await as("forged", "getCurrentUserFn"), null);
});

test("course types: Computer, Arts or any other the admin writes", options, async () => {
  for (const stream of ["Computer", "Arts", "Languages"]) {
    await as("admin", "saveClassFn", { name: `${stream} course`, stream, sessionYear: "2026" });
  }
  await refuse("admin", "saveClassFn", { name: "x", stream: " ", sessionYear: "2026" }, /course type/);
  const types = (await as("admin", "getClassesFn")).map((c) => c.stream);
  assert.ok(["Computer", "Arts", "Languages"].every((t) => types.includes(t)));
});

test("a short course keeps its exact dates and can be changed", options, async () => {
  const course = { name: "Office", stream: "Computer", startDate: "2026-12-28", endDate: "2027-03-27" };
  const { id } = await as("admin", "saveClassFn", course);
  const get = async () => (await as("admin", "getClassesFn")).find((c) => c.id === id);
  assert.deepEqual([(await get()).startDate, (await get()).endDate, (await get()).sessionYear], ["2026-12-28", "2027-03-27", "Dec 2026 - Mar 2027"]);
  await refuse("admin", "saveClassFn", course, /already exists/);
  await refuse("admin", "saveClassFn", { ...course, name: "B", endDate: "2026-12-01" }, /before the start/);
  await refuse("admin", "saveClassFn", { ...course, name: "B", endDate: "" }, /End date/);
  await refuse("t1", "saveClassFn", { ...course, id }, FORBIDDEN);
  await as("admin", "saveClassFn", { id, name: "Office", stream: "Computer", sessionYear: "2027" });
  assert.deepEqual([(await get()).startDate, (await get()).sessionYear], [null, "2027"]);
});

test("accounts: only the admin, no double e-mail, no role change, admin cannot lock themselves out", options, async () => {
  const data = { name: "X", email: "s1@test.pk", password: PASS, role: "admin" };
  for (const who of ["t1", "s1", "p1"]) {
    await refuse(who, "saveUserFn", data, FORBIDDEN);
    await refuse(who, "getDirectoryUsersFn", undefined, FORBIDDEN);
    await refuse(who, "getBatchEnrollmentsAdminFn", undefined, FORBIDDEN);
  }
  await refuse(null, "getSubjectsFn", undefined, /UNAUTHORIZED/);
  await refuse("admin", "saveUserFn", { ...data, role: "student" }, /already uses/);
  await refuse("admin", "saveUserFn", { ...data, id: ids.s1, role: "admin" }, /role/);
  const [boss] = (await as("admin", "getDirectoryUsersFn")).filter((u) => u.role === "admin");
  await refuse("admin", "saveUserFn", { ...boss, isActive: false }, /own admin/);
  assert.ok(!JSON.stringify(await as("admin", "getDirectoryUsersFn")).includes("scrypt"));
});

test("lectures, tasks and links open only for the right class", options, async () => {
  const lesson = (subjectId, more) => ({ subjectId, chapterTitle: "1", title: "L", videoUrl: "https://youtu.be/abcdefghij1", ...more });
  const bio = (await as("t1", "saveLessonFn", lesson(ids.bio, { inlineAssignmentTitle: "Task" }))).id;
  const acc = (await as("t2", "saveLessonFn", lesson(ids.acc))).id;
  await refuse("t1", "saveLessonFn", lesson(ids.acc), FORBIDDEN);
  await refuse("t1", "deleteLessonFn", { id: acc }, FORBIDDEN);
  await refuse("t1", "getLessonsFn", { subjectId: ids.acc }, FORBIDDEN);
  await refuse("s1", "saveLessonFn", lesson(ids.bio), FORBIDDEN);
  await refuse("s1", "getLessonsFn", { subjectId: ids.acc }, LOCKED);
  await refuse("s2", "getLessonsFn", { subjectId: ids.acc }, LOCKED);
  await refuse("p0", "getLessonsFn", { subjectId: ids.bio }, LOCKED);
  await refuse("s1", "toggleLessonCompleteFn", { lessonId: acc, completed: true }, FORBIDDEN);
  await as("t1", "saveLessonFn", lesson(ids.bio, { id: bio, title: "Cells" }));
  const [seen] = await as("s1", "getLessonsFn", { subjectId: ids.bio });
  assert.equal(seen.title, "Cells");
  assert.equal(seen.videoUrl, null);
  assert.equal(seen.assignment.title, "Task");
  assert.equal((await as("p1", "getLessonsFn", { subjectId: ids.bio })).length, 1);
  await as("s1", "toggleLessonCompleteFn", { lessonId: bio, completed: true });
  assert.equal((await as("s1", "getSubjectsFn"))[0].completedCount, 1);

  const live = { title: "Live", platform: "Zoom", scheduledAt: "2099-01-01T10:00", durationMinutes: 45 };
  await as("t2", "createLiveClassFn", { ...live, subjectId: ids.acc, meetingUrl: "https://zoom.us/j/secret" });
  await refuse("t2", "createLiveClassFn", { ...live, subjectId: ids.acc, meetingUrl: "javascript:alert(1)" }, /link/);
  await refuse("t1", "createLiveClassFn", { ...live, subjectId: ids.acc, meetingUrl: "https://a.pk" }, FORBIDDEN);
  for (const who of ["s1", "s2", "p1", "t1"]) {
    assert.equal((await as(who, "getLiveClassesFn")).length, 0, who);
    assert.equal((await as(who, "getDashboardSummaryFn")).liveClasses.length, 0, who);
  }
  assert.equal((await as("t2", "getDashboardSummaryFn")).liveClasses[0].scheduledAt, "2099-01-01 10:00:00");
});

test("batch payment: one request, one decision, lectures open after approval", options, async () => {
  const pay = { batchId: ids.batch, paymentMethod: "JazzCash", transactionId: "TX1" };
  await refuse("s2", "requestBatchEnrollmentFn", { ...pay, transactionId: " " }, /transaction ID/);
  assert.equal((await as("s2", "requestBatchEnrollmentFn", {
    ...pay, proofFileName: "r.png", proofFileData: `data:image/png;base64,${Buffer.alloc(4e6, 7).toString("base64")}`,
  })).status, "pending");
  await refuse("s2", "requestBatchEnrollmentFn", pay, /already sent/);
  await refuse("s1", "requestBatchEnrollmentFn", pay, /already used/);
  const [request] = await as("admin", "getBatchEnrollmentsAdminFn");
  assert.equal(request.amountPaid, 5000);
  assert.ok(JSON.stringify(request).length < 1000);
  await refuse("s2", "getPaymentProofFn", { enrollmentId: request.id }, FORBIDDEN);
  assert.ok((await as("admin", "getPaymentProofFn", { enrollmentId: request.id })).data.length > 5e6);
  await refuse("s2", "reviewBatchEnrollmentFn", { enrollmentId: request.id, status: "approved" }, FORBIDDEN);

  await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: request.id, status: "rejected", adminNote: "Wrong ID" });
  await refuse("s2", "getLessonsFn", { subjectId: ids.acc }, LOCKED);
  await as("s2", "requestBatchEnrollmentFn", { ...pay, transactionId: "TX2" });
  const decide = (status) => as("admin", "reviewBatchEnrollmentFn", { enrollmentId: request.id, status });
  const both = await Promise.allSettled([decide("approved"), decide("approved")]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await as("s2", "getLessonsFn", { subjectId: ids.acc })).length, 1);
  assert.equal((await as("s2", "getLiveClassesFn")).length, 1);
  // A closed batch keeps its students
  await as("admin", "setBatchActiveFn", { batchId: ids.batch, isActive: false });
  assert.equal((await as("s2", "getLessonsFn", { subjectId: ids.acc })).length, 1);
  await refuse("s1", "requestBatchEnrollmentFn", { ...pay, transactionId: "TX3" }, /closed/);
  await as("admin", "setBatchActiveFn", { batchId: ids.batch, isActive: true });

  const free = (await as("admin", "saveBatchFn", { title: "F", classId: ids.free, feeAmount: 0, startDate: "2026-12-01" })).id;
  assert.equal((await as("s1", "requestBatchEnrollmentFn", { batchId: free })).status, "approved");
});

test("assignments: hand in, change, mark; marked work is final", options, async () => {
  const id = (await as("t1", "createAssignmentFn", {
    subjectId: ids.bio, title: "A", instructions: "Do", dueDate: "2099-01-01T10:00", maxMarks: 20,
  })).id;
  await refuse("s2", "submitAssignmentFn", { assignmentId: id, answerText: "x" }, FORBIDDEN);
  await refuse("s1", "submitAssignmentFn", { assignmentId: id }, /write your answer/);
  await refuse("s1", "submitAssignmentFn", { assignmentId: id, submissionUrl: "javascript:alert(1)" }, /link/);
  await as("s1", "submitAssignmentFn", { assignmentId: id, answerText: "first" });
  await as("s1", "submitAssignmentFn", { assignmentId: id, fileName: "a.pdf", fileData: "data:x/y;base64,QUJD" });
  const [work] = await as("t1", "getSubmissionsFn", { assignmentId: id });
  assert.equal(work.answerText, "first");
  assert.equal(work.submissionFileName, "a.pdf");
  await refuse("t2", "getSubmissionsFn", { assignmentId: id }, FORBIDDEN);
  await refuse("s2", "getSubmissionFileFn", { submissionId: work.id }, FORBIDDEN);
  await refuse("t2", "getSubmissionFileFn", { submissionId: work.id }, FORBIDDEN);
  assert.equal((await as("s1", "getSubmissionFileFn", { submissionId: work.id })).data, "data:application/pdf;base64,QUJD");
  await refuse("t2", "gradeSubmissionFn", { submissionId: work.id, marksObtained: 5 }, FORBIDDEN);
  await refuse("t1", "gradeSubmissionFn", { submissionId: work.id, marksObtained: 21 }, /between 0 and 20/);
  await as("t1", "gradeSubmissionFn", { submissionId: work.id, marksObtained: 17.5, feedback: "Good" });
  await refuse("s1", "submitAssignmentFn", { assignmentId: id, answerText: "late change" }, /already marked/);
  await refuse("t1", "deleteAssignmentFn", { id }, /cannot be deleted/);
  assert.equal((await as("s1", "getAssignmentsFn")).find((a) => a.id === id).mySubmission.marksObtained, 17.5);
  assert.deepEqual((await as("p1", "getAssignmentsFn")).find((a) => a.id === id).children, [{ studentName: "s1", result: "17.5 marks" }]);
  assert.ok(!(await as("s2", "getAssignmentsFn")).some((a) => a.id === id));
});

test("quiz: clock of the server, one try, no answers given away", options, async () => {
  const q = (correctOption, marks) => ({ questionText: "Q", optionA: "a", optionB: "b", optionC: "c", optionD: "d", correctOption, marks });
  const quiz = { subjectId: ids.bio, title: "Quiz", timeLimitMinutes: 10, questions: [q("A", 2), q("B", 3)] };
  await refuse("t2", "createQuizFn", quiz, FORBIDDEN);
  await refuse("t1", "createQuizFn", { ...quiz, questions: [q("A", 1), { ...q("B", 1), optionC: "" }] }, /option C of question 2/);
  const id = (await as("t1", "createQuizFn", quiz)).id;
  await refuse("s2", "startQuizFn", { quizId: id }, FORBIDDEN);
  await refuse("s1", "submitQuizAttemptFn", { quizId: id, answers: {} }, /open the quiz first/);
  const run = await as("s1", "startQuizFn", { quizId: id });
  assert.ok(run.secondsLeft > 595 && run.secondsLeft <= 600);
  assert.ok(!JSON.stringify(run).includes("correct"));
  await db.query("UPDATE quiz_starts SET started_at = NOW() - INTERVAL 4 MINUTE WHERE quiz_id = ?", [id]);
  const left = (await as("s1", "startQuizFn", { quizId: id })).secondsLeft;
  assert.ok(left > 350 && left <= 360, String(left));
  const answers = { [run.questions[0].id]: "B", [run.questions[1].id]: "B", 999: "A" };
  const sent = await Promise.allSettled([1, 2].map(() => as("s1", "submitQuizAttemptFn", { quizId: id, answers })));
  assert.deepEqual(sent.filter((r) => r.status === "fulfilled").map((r) => r.value), [{ score: 3, totalMarks: 5 }]);
  await refuse("s1", "startQuizFn", { quizId: id }, /already taken/);
  await refuse("t1", "deleteQuizFn", { id }, /cannot be deleted/);
  await refuse("t2", "getQuizAttemptsFn", { quizId: id }, FORBIDDEN);

  await as("t1", "allowQuizAgainFn", { quizId: id, studentId: ids.s1 });
  await as("s1", "startQuizFn", { quizId: id });
  await db.query("UPDATE quiz_starts SET started_at = NOW() - INTERVAL 11 MINUTE WHERE quiz_id = ?", [id]);
  await refuse("s1", "submitQuizAttemptFn", { quizId: id, answers }, /time for this quiz is over/);
  assert.equal((await as("s1", "startQuizFn", { quizId: id })).timeOver, true);
  assert.equal((await as("t1", "getQuizAttemptsFn", { quizId: id }))[0].score, 0);
});

test("attendance: only what was marked, only own class, no future day", options, async () => {
  const mark = (who, more) => as(who, "markAttendanceFn", {
    classId: ids.free, date: "2026-12-01", entries: [{ studentId: ids.s1, status: "late" }], ...more,
  });
  await assert.rejects(mark("t2"), FORBIDDEN);
  await assert.rejects(mark("t1", { date: "2099-01-01" }), /coming day/);
  await assert.rejects(mark("t1", { entries: [{ studentId: ids.s2, status: "present" }] }), /not in this class/);
  await assert.rejects(mark("t1", { entries: [{ studentId: ids.s1, status: "" }] }), /status/);
  await mark("t1");
  await mark("t1", { entries: [{ studentId: ids.s1, status: "absent" }] });
  assert.equal((await row("SELECT COUNT(*) AS n FROM attendance_records")).n, 1);
  assert.deepEqual((await as("p1", "getAttendanceFn", {})).map((r) => [r.attendanceDate, r.status]), [["2026-12-01", "absent"]]);
  assert.equal((await as("s2", "getAttendanceFn", { classId: ids.free, date: "2026-12-01" })).length, 0);
  assert.equal((await as("p0", "getAttendanceFn", {})).length, 0);
  await refuse("t2", "getAttendanceFn", { classId: ids.free, date: "2026-12-01" }, FORBIDDEN);
  await refuse("t2", "getClassStudentsFn", { classId: ids.free }, FORBIDDEN);
});

test("marks: never above the total, entered twice means corrected", options, async () => {
  const exam = (obtainedMarks, more) => ({
    subjectId: ids.bio, examTitle: "Monthly", totalMarks: 50, examDate: "2026-12-01", entries: [{ studentId: ids.s1, obtainedMarks }], ...more,
  });
  await refuse("t1", "saveExamMarksFn", exam(51), /between 0 and 50/);
  await refuse("t2", "saveExamMarksFn", exam(5), FORBIDDEN);
  await refuse("t1", "saveExamMarksFn", exam(5, { entries: [{ studentId: ids.s2, obtainedMarks: 5 }] }), /not in this class/);
  await as("t1", "saveExamMarksFn", exam(40));
  await as("t1", "saveExamMarksFn", exam(41.5));
  assert.deepEqual((await as("s1", "getExamMarksFn")).map((m) => m.obtainedMarks), [41.5]);
  assert.equal((await as("s2", "getExamMarksFn")).length, 0);
  assert.equal((await as("t2", "getExamMarksFn")).length, 0);
});

test("fees: exact to the paisa, never more than due, no voucher overwritten", options, async () => {
  const voucher = (amount, voucherMonth = "2026-12") => as("admin", "createFeeVoucherFn", { studentId: ids.s1, voucherMonth, amount, dueDate: "2026-12-10" });
  await voucher(1000.3);
  await assert.rejects(voucher(1), /already has a voucher for December 2026/);
  const [v] = await as("s1", "getFeeVouchersFn");
  assert.equal(v.voucherMonth, "December 2026");
  const receive = (amount) => as("admin", "receiveFeeFn", { voucherId: v.id, amount });
  await refuse("s1", "receiveFeeFn", { voucherId: v.id, amount: 5 }, FORBIDDEN);
  await refuse("t1", "getFeeVouchersFn", undefined, FORBIDDEN);
  await assert.rejects(receive(-5));
  await assert.rejects(receive(1000.31), /more than the remaining/);
  await receive(333.1);
  assert.equal((await as("p1", "getFeeVouchersFn"))[0].status, "partial");
  assert.equal((await as("p1", "getDashboardSummaryFn")).stats.unpaidFeeTotal, 667.2);
  await receive(333.1);
  // Two clerks take the last payment at the same moment
  const both = await Promise.allSettled([receive(334.1), receive(334.1)]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual(await row("SELECT status, paid_amount FROM fee_vouchers WHERE id = ?", [v.id]), { status: "paid", paid_amount: "1000.30" });
  assert.equal((await as("s2", "getFeeVouchersFn")).length, 0);
});

test("announcements reach only their readers", options, async () => {
  const post = (who, audience, classId) => as(who, "createAnnouncementFn", { title: `${audience}${classId ?? ""}`, body: "b", audience, classId });
  await post("admin", "all");
  await post("admin", "teachers");
  await post("admin", "parents");
  await post("t1", "class", ids.free);
  await assert.rejects(post("t1", "class", ids.paid), FORBIDDEN);
  await assert.rejects(post("s1", "all"), FORBIDDEN);
  const titles = async (who) => (await as(who, "getAnnouncementsFn")).map((a) => a.title).sort();
  assert.deepEqual(await titles("s1"), ["all", `class${ids.free}`]);
  assert.deepEqual(await titles("s2"), ["all"]);
  assert.deepEqual(await titles("p1"), ["all", `class${ids.free}`, "parents"]);
  assert.deepEqual(await titles("t2"), ["all", "teachers"]);
  const [first] = (await as("t1", "getAnnouncementsFn")).filter((a) => a.title === "all");
  await refuse("t1", "deleteAnnouncementFn", { id: first.id }, FORBIDDEN);
});

test("questions stay inside the class", options, async () => {
  await refuse("s1", "createDoubtThreadFn", { subjectId: ids.acc, title: "t", message: "m" }, LOCKED);
  const { id } = await as("s1", "createDoubtThreadFn", { subjectId: ids.bio, title: "t", message: "m" });
  for (const who of ["s2", "t2", "p0"]) {
    await refuse(who, "getDoubtMessagesFn", { threadId: id }, FORBIDDEN);
    assert.equal((await as(who, "getDoubtThreadsFn")).length, 0);
  }
  await refuse("p1", "replyDoubtThreadFn", { threadId: id, message: "x" }, FORBIDDEN);
  await as("t1", "replyDoubtThreadFn", { threadId: id, message: "answer", resolve: true });
  assert.equal((await as("p1", "getDoubtThreadsFn"))[0].status, "resolved");
  await as("s1", "replyDoubtThreadFn", { threadId: id, message: "still unclear" });
  assert.equal((await as("t1", "getDoubtThreadsFn"))[0].status, "open");
  assert.equal((await as("t1", "getDashboardSummaryFn")).stats.openDoubts, 1);
});

test("website application: own account, batch content locked until its start, then open", options, async () => {
  const classId = (await as("admin", "saveClassFn", { name: "Design", stream: "Computer", sessionYear: "2026" })).id;
  const subjectId = (await as("admin", "saveSubjectFn", { classId, code: "gd", name: "Graphics", teacherId: ids.t1 })).id;
  await as("t1", "saveLessonFn", { subjectId, chapterTitle: "1", title: "Colours", videoUrl: "https://youtu.be/abcdefghij1", inlineAssignmentTitle: "Poster" });
  const batch = (title, feeAmount, more) => as("admin", "saveBatchFn", {
    title, classId, feeAmount, startDate: "2098-01-05", startTime: "16:00", endDate: "2098-04-04", paymentInstructions: "Bank", ...more,
  });
  const free = (await batch("Free", 0)).id;
  const fee = (await batch("Fee", 3000)).id;
  const over = (await batch("Over", 0, { startDate: "2020-01-01", endDate: "2020-02-01" })).id;
  await refuse("admin", "saveBatchFn", { title: "x", classId, feeAmount: 0, startDate: "2098-01-05", startTime: "25:00" }, /Start time/);
  await refuse("t1", "saveBatchFn", { id: free, title: "x", classId, feeAmount: 0, startDate: "2098-01-05" }, FORBIDDEN);

  const open = await as(null, "getOpenBatchesFn");
  assert.ok(open.some((b) => b.id === free && b.startsAt === "2098-01-05 16:00:00"));
  assert.ok(!open.some((b) => b.id === over));
  assert.ok(!JSON.stringify(open).includes("Bank"));

  const form = (key, batchId, more) => ({ batchId, name: key, email: `${key}@web.pk`, phone: "0300 1234567", password: PASS, ...more });
  await refuse("w0", "applyFn", form("w0", over), /does not take students/);
  await refuse("w0", "applyFn", form("w0", free, { phone: "123" }), /not complete/);
  await refuse("w0", "applyFn", form("w0", free, { website: "spam" }), /could not be sent/);
  await refuse("w0", "applyFn", form("w0", free, { password: "Student123!" }), /another password/);
  await refuse("w0", "applyFn", form("w0", free, { email: "boss@test.pk" }), /already has an account/);
  assert.equal((await row("SELECT COUNT(*) AS n FROM users WHERE email LIKE '%web.pk'")).n, 0);
  assert.equal(await as("w0", "getCurrentUserFn"), null);

  assert.equal((await as("w1", "applyFn", form("w1", free))).mustPay, false);
  assert.equal((await as("w2", "applyFn", form("w2", fee, { role: "admin" }))).mustPay, true);
  assert.equal((await as("w2", "getCurrentUserFn")).role, "student");
  const subject = async (who) => (await as(who, "getSubjectsFn")).find((s) => s.id === subjectId);
  assert.deepEqual([(await subject("w1")).hasAccess, (await subject("w1")).opensAt], [false, "2098-01-05 16:00:00"]);
  assert.deepEqual([(await subject("w2")).hasAccess, (await subject("w2")).opensAt], [false, null]);

  // Before the start: names only
  const waiting = await as("w1", "getOutlineFn", { subjectId });
  assert.deepEqual([waiting[0].open, waiting[0].lessons[0].title, waiting[0].assignments[0].title], [false, "Colours", "Poster"]);
  assert.ok(!JSON.stringify(waiting).includes("abcdefghij1"));
  await refuse("s1", "getOutlineFn", { subjectId }, FORBIDDEN);
  await refuse("w1", "getLessonsFn", { subjectId }, EARLY);
  await refuse("w2", "getLessonsFn", { subjectId }, LOCKED);
  await refuse("w1", "createDoubtThreadFn", { subjectId, title: "t", message: "m" }, EARLY);
  assert.equal((await as("w1", "getAssignmentsFn")).length, 0);

  // Weekly live classes of one batch: Mon and Wed, 5 to 14 January 2098 (the 5th is a Sunday)
  const live = { subjectId, platform: "Zoom", meetingUrl: "https://zoom.us/j/secret", meetingId: "pass-9", durationMinutes: 60 };
  const weekly = { ...live, title: "Weekly", batchId: free, scheduledAt: "2098-01-05T16:00", repeatDays: [1, 3], repeatUntil: "2098-01-14" };
  assert.equal((await as("t1", "createLiveClassFn", weekly)).count, 4);
  await refuse("t1", "createLiveClassFn", { ...weekly, repeatUntil: "2098-01-01" }, /before the first/);
  await refuse("t1", "createLiveClassFn", { ...weekly, batchId: ids.batch }, /another class/);
  const seen = await as("w1", "getLiveClassesFn");
  assert.deepEqual(seen.map((l) => l.scheduledAt.slice(0, 10)), ["2098-01-05", "2098-01-06", "2098-01-08", "2098-01-13"]);
  assert.ok(!/secret|pass-9/.test(JSON.stringify(seen)));
  assert.ok(!JSON.stringify(await as("w1", "getDashboardSummaryFn")).includes("secret"));
  assert.equal((await as("w2", "getLiveClassesFn")).length, 0);

  // A class of an earlier batch is on now: not for a student who still waits
  const now = (await row("SELECT DATE_FORMAT(NOW() + INTERVAL 5 MINUTE, '%Y-%m-%dT%H:%i') AS t")).t;
  await as("t1", "createLiveClassFn", { ...live, title: "Now", scheduledAt: now });
  assert.ok(!(await as("w1", "getLiveClassesFn")).some((l) => l.title === "Now"));

  // The start moment passes
  await db.query("UPDATE batches SET start_date = CURDATE(), start_time = CURTIME() WHERE id = ?", [free]);
  assert.equal((await subject("w1")).hasAccess, true);
  assert.equal((await as("w1", "getLessonsFn", { subjectId })).length, 1);
  assert.equal((await as("w1", "getAssignmentsFn")).length, 1);
  const [first] = await as("w1", "getLiveClassesFn");
  assert.deepEqual([first.title, first.meetingUrl], ["Now", "https://zoom.us/j/secret"]);

  // Paid at the office: approved by hand, still waits for its own batch
  const request = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.studentName === "w2");
  assert.deepEqual([request.amountPaid, request.studentPhone], [0, "0300 1234567"]);
  await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: request.id, status: "approved" });
  assert.deepEqual(await row("SELECT payment_method, amount_paid FROM batch_enrollments WHERE id = ?", [request.id]), { payment_method: "Cash at office", amount_paid: "3000.00" });
  await refuse("w2", "getLessonsFn", { subjectId }, EARLY);
  await as("admin", "saveBatchFn", { id: fee, title: "Fee", classId, feeAmount: 3000, startDate: "2026-01-01", startTime: "16:00", paymentInstructions: "Bank" });
  assert.equal((await as("w2", "getLessonsFn", { subjectId })).length, 1);

  // Applied online, payment sent afterwards
  await as("w3", "applyFn", form("w3", fee));
  const pay = { batchId: fee, paymentMethod: "JazzCash", transactionId: "WEB3" };
  assert.equal((await as("w3", "requestBatchEnrollmentFn", pay)).status, "pending");
  await refuse("w3", "requestBatchEnrollmentFn", { ...pay, transactionId: "WEB4" }, /already sent/);
  await refuse("w3", "getLessonsFn", { subjectId }, LOCKED);

  const all = await as("t1", "getLiveClassesFn");
  const second = all.filter((l) => l.title === "Weekly")[1];
  await refuse("t2", "deleteLiveClassFn", { id: second.id, andLater: true }, FORBIDDEN);
  await as("t1", "deleteLiveClassFn", { id: second.id, andLater: true });
  assert.equal((await as("t1", "getLiveClassesFn")).length, all.length - 3);
});

test("live classes inside the LMS: only for the class, only at its time", options, async () => {
  const when = async (minutes) => (await row("SELECT DATE_FORMAT(NOW() + INTERVAL ? MINUTE, '%Y-%m-%dT%H:%i') AS t", [minutes])).t;
  const create = async (title, platform, minutes, meetingUrl = "") => {
    await as("t1", "createLiveClassFn", { subjectId: ids.bio, title, platform, meetingUrl, scheduledAt: await when(minutes), durationMinutes: 30 });
    return (await as("t1", "getLiveClassesFn")).find((l) => l.title === title).id;
  };
  await assert.rejects(create("X", "LMS video room", 5), /not set up/);
  await assert.rejects(create("X", "YouTube Live", 5, "https://zoom.us/j/1"), /YouTube/);
  assert.deepEqual(await as("t1", "getLiveOptionsFn"), { room: false });

  const yt = await create("Tube", "YouTube Live", 5, "https://www.youtube.com/live/abcdefghij1");
  const later = await create("Later", "YouTube Live", 60, "https://youtu.be/abcdefghij1");
  const over = await create("Gone", "YouTube Live", -60, "https://youtu.be/abcdefghij1");
  const zoom = await create("Zoom one", "Zoom", 5, "https://zoom.us/j/1");
  assert.ok(!JSON.stringify(await as("s1", "getLiveClassesFn")).includes("abcdefghij1"));
  assert.ok(!JSON.stringify(await as("s1", "getDashboardSummaryFn")).includes("abcdefghij1"));
  assert.equal((await as("s1", "joinLiveClassFn", { id: yt })).youtubeId, "abcdefghij1");
  assert.equal((await as("p1", "joinLiveClassFn", { id: yt })).youtubeId, "abcdefghij1");
  assert.equal((await as("t1", "joinLiveClassFn", { id: later })).youtubeId, "abcdefghij1");
  await refuse("s1", "joinLiveClassFn", { id: later }, /15 minutes/);
  await refuse("s1", "joinLiveClassFn", { id: over }, /over/);
  await refuse("s1", "joinLiveClassFn", { id: zoom }, FORBIDDEN);
  for (const who of ["s2", "t2", "p0"]) {
    await refuse(who, "joinLiveClassFn", { id: yt }, FORBIDDEN);
    await refuse(who, "getLiveMessagesFn", { id: yt }, FORBIDDEN);
  }
  await as("s1", "sendLiveMessageFn", { id: yt, message: "Why?" });
  await as("t1", "sendLiveMessageFn", { id: yt, message: "Because." });
  await refuse("p1", "sendLiveMessageFn", { id: yt, message: "x" }, FORBIDDEN);
  await refuse("s2", "sendLiveMessageFn", { id: yt, message: "x" }, FORBIDDEN);
  assert.deepEqual((await as("s1", "getLiveMessagesFn", { id: yt })).map((m) => [m.message, m.isTeacher, m.isMine]), [["Why?", false, true], ["Because.", true, false]]);

  // The room, with the key written on one line as hosting panels do
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  for (const type of ["pkcs8", "pkcs1"]) {
    process.env.LIVE_KEY_ID = "vpaas-magic-cookie-test/abc123";
    process.env.LIVE_PRIVATE_KEY = privateKey.export({ type, format: "pem" }).replace(/\n/g, type === "pkcs8" ? "\\n" : " ");
    assert.deepEqual(await as("t1", "getLiveOptionsFn"), { room: true });
  }
  const room = await create("Room", "LMS video room", 5);
  const pass = async (who) => {
    const { room: r } = await as(who, "joinLiveClassFn", { id: room });
    const [head, body, sign] = r.jwt.split(".");
    assert.ok(createVerify("RSA-SHA256").update(`${head}.${body}`).verify(publicKey, sign, "base64url"));
    assert.ok(!Buffer.from(body, "base64url").toString().includes("@"));
    return { ...r, head: JSON.parse(Buffer.from(head, "base64url")), body: JSON.parse(Buffer.from(body, "base64url")) };
  };
  const [teacher, student] = [await pass("t1"), await pass("s1")];
  assert.equal(teacher.head.kid, "vpaas-magic-cookie-test/abc123");
  assert.deepEqual([teacher.body.context.user.moderator, student.body.context.user.moderator], ["true", "false"]);
  assert.deepEqual([student.body.room, student.body.sub, student.room], [teacher.room, "vpaas-magic-cookie-test", teacher.room]);
  await refuse("s2", "joinLiveClassFn", { id: room }, FORBIDDEN);
});

test("weekly course: a week opens every 7 days, its assignment closes with the week", options, async () => {
  const classId = (await as("admin", "saveClassFn", { name: "WordPress", stream: "Computer", sessionYear: "2026", withSubject: true, teacherId: ids.t1 })).id;
  const subject = (await as("t1", "getSubjectsFn")).find((s) => s.classId === classId);
  assert.deepEqual([subject.name, subject.code], ["WordPress", `WOR-${classId}`]);
  const subjectId = subject.id;
  const week = async (weekNo, more) => (await as("t1", "saveWeekFn", { subjectId, weekNo, title: `Module ${weekNo}`, topics: "Themes\nPlugins", ...more })).id;
  const [w1, w2, w3] = [await week(1), await week(2), await week(3)];
  await assert.rejects(week(2), /Week 2 already exists/);
  await refuse("t2", "saveWeekFn", { subjectId, weekNo: 9, title: "x" }, FORBIDDEN);
  await refuse("s1", "saveWeekFn", { subjectId, weekNo: 9, title: "x" }, FORBIDDEN);
  await refuse("t1", "saveLessonFn", { subjectId: ids.bio, weekId: w1, title: "L", videoUrl: "https://youtu.be/abcdefghij1" }, /another subject/);

  const lessonIds = [];
  const videos = ["abcdefghij1", "abcdefghij2", "abcdefghij3"];
  for (const [i, weekId] of [w1, w2, w3].entries()) {
    lessonIds.push((await as("t1", "saveLessonFn", { subjectId, weekId, title: `L${i + 1}`, videoUrl: `https://youtu.be/${videos[i]}`, inlineAssignmentTitle: `Task ${i + 1}` })).id);
  }
  const q = { questionText: "Q", optionA: "a", optionB: "b", optionC: "c", optionD: "d", correctOption: "A" };
  const quiz = (await as("t1", "createQuizFn", { subjectId, weekId: w3, title: "Quiz 3", timeLimitMinutes: 5, questions: [q] })).id;
  const extra = (await as("t1", "createAssignmentFn", { subjectId, weekId: w2, title: "Extra", instructions: "Do", maxMarks: 10 })).id;
  await refuse("t1", "createAssignmentFn", { subjectId, title: "No date", instructions: "Do", maxMarks: 10 }, /Due date/);
  await refuse("t1", "deleteWeekFn", { id: w3, subjectId }, /still has/);

  const batch = (await as("admin", "saveBatchFn", { title: "W", classId, feeAmount: 0, startDate: "2098-01-01", startTime: "16:00" })).id;
  await as("k1", "applyFn", { batchId: batch, name: "k1", email: "k1@web.pk", phone: "03001234567", password: PASS });
  const states = async () => (await as("k1", "getOutlineFn", { subjectId })).map((w) => w.open);
  const before = await as("k1", "getOutlineFn", { subjectId });
  assert.deepEqual(before.map((w) => [w.weekNo, w.open, w.opensAt]), [
    [1, false, "2098-01-01 16:00:00"], [2, false, "2098-01-08 16:00:00"], [3, false, "2098-01-15 16:00:00"],
  ]);
  assert.ok(!JSON.stringify(before).includes("abcdefghij"));

  // The batch started 8 days ago: week 1 is over, week 2 runs, week 3 is closed
  const ago = (days, more = "") => db.query(`UPDATE batches SET start_date = DATE(NOW() - INTERVAL ? DAY ${more}), start_time = TIME(NOW() - INTERVAL ? DAY ${more}) WHERE id = ?`, [days, days, batch]);
  await ago(8);
  assert.deepEqual(await states(), [true, true, false]);
  const lessons = await as("k1", "getLessonsFn", { subjectId });
  assert.deepEqual(lessons.map((l) => [l.title, l.chapterTitle, l.assignment.closed]), [["L1", "Module 1", true], ["L2", "Module 2", false]]);
  assert.ok(!JSON.stringify(lessons).includes("abcdefghij3"));
  await as("k1", "toggleLessonCompleteFn", { lessonId: lessonIds[1], completed: true });
  await refuse("k1", "toggleLessonCompleteFn", { lessonId: lessonIds[2], completed: true }, /not open yet/);

  const work = await as("k1", "getAssignmentsFn");
  assert.deepEqual(work.map((a) => [a.title, a.weekNo, a.closed]), [["Extra", 2, false], ["Task 2", 2, false], ["Task 1", 1, true]]);
  assert.equal((await as("k1", "getDashboardSummaryFn")).stats.pendingAssignments, 2);
  await refuse("k1", "submitAssignmentFn", { assignmentId: work[2].id, answerText: "late" }, /week is over/);
  await as("k1", "submitAssignmentFn", { assignmentId: extra, answerText: "in time" });
  const third = (await as("t1", "getAssignmentsFn")).find((a) => a.title === "Task 3");
  assert.deepEqual([third.weekNo, third.dueDate], [3, null]);
  await refuse("k1", "submitAssignmentFn", { assignmentId: third.id, answerText: "early" }, /not open yet/);
  assert.equal((await as("k1", "getQuizzesFn")).length, 0);
  await refuse("k1", "startQuizFn", { quizId: quiz }, /not open yet/);

  // Exactly at the border of week 3: one minute before, and at the moment itself
  await ago(14, "+ INTERVAL 1 MINUTE");
  assert.deepEqual(await states(), [true, true, false]);
  await as("k1", "submitAssignmentFn", { assignmentId: extra, answerText: "changed in the last minute" });
  await ago(14);
  assert.deepEqual(await states(), [true, true, true]);
  await refuse("k1", "submitAssignmentFn", { assignmentId: extra, answerText: "too late" }, /week is over/);
  assert.equal((await as("k1", "startQuizFn", { quizId: quiz })).timeOver, false);

  // Another batch of the same course has its own weeks
  const next = (await as("admin", "saveBatchFn", { title: "W2", classId, feeAmount: 0, startDate: "2098-01-01", startTime: "16:00" })).id;
  await as("k2", "applyFn", { batchId: next, name: "k2", email: "k2@web.pk", phone: "03001234567", password: PASS });
  assert.deepEqual((await as("k2", "getOutlineFn", { subjectId })).map((w) => w.open), [false, false, false]);

  // Moving a lecture out of its week gives its task a date
  await as("t1", "saveLessonFn", { id: lessonIds[2], subjectId, title: "L3", videoUrl: "https://youtu.be/abcdefghij3" });
  const moved = (await as("t1", "getAssignmentsFn")).find((a) => a.title === "Task 3");
  assert.equal(moved.weekNo, null);
  assert.match(moved.dueDate, /23:59:00$/);
});

test("the office adds students, with or without the fee", options, async () => {
  const batchId = (await as("admin", "saveBatchFn", { title: "Office", classId: ids.paid, feeAmount: 2500, startDate: "2026-01-01", paymentInstructions: "Bank" })).id;
  const data = (key, more) => ({ name: key, email: `${key}@office.pk`, password: PASS, batchId, ...more });
  for (const who of ["t1", "s1", "p1"]) await refuse(who, "addStudentFn", data("x"), FORBIDDEN);
  await refuse("admin", "addStudentFn", data("x", { password: "short" }), /at least 8/);
  await refuse("admin", "addStudentFn", data("x", { email: "s1@test.pk" }), /already uses/);
  await refuse("admin", "addStudentFn", data("x", { batchId: 9999 }), /not found/);
  assert.equal((await row("SELECT COUNT(*) AS n FROM users WHERE email LIKE '%office.pk'")).n, 0);

  const paid = await as("admin", "addStudentFn", data("o1", { feeReceived: true }));
  const waiting = await as("admin", "addStudentFn", data("o2"));
  const alone = await as("admin", "addStudentFn", data("o3", { batchId: null }));
  assert.deepEqual([paid.waits, waiting.waits, alone.waits], [false, true, false]);
  const saved = (id) => row("SELECT status, payment_method, amount_paid FROM batch_enrollments WHERE student_id = ?", [id]);
  assert.deepEqual(await saved(paid.id), { status: "approved", payment_method: "Cash at office", amount_paid: "2500.00" });
  assert.deepEqual(await saved(waiting.id), { status: "pending", payment_method: "Not paid yet", amount_paid: "0.00" });
  for (const key of ["o1", "o2"]) await as(key, "loginFn", { email: `${key}@office.pk`, password: PASS });
  assert.ok((await as("o1", "getLessonsFn", { subjectId: ids.acc })).length > 0);
  await refuse("o2", "getLessonsFn", { subjectId: ids.acc }, LOCKED);
  await refuse("admin", "addStudentFn", { studentId: paid.id, batchId, feeReceived: true }, /already applied/);
  await refuse("admin", "addStudentFn", { studentId: ids.t1, batchId }, /not found/);
  await as("admin", "addStudentFn", { studentId: alone.id, batchId, feeReceived: true });
  assert.equal((await saved(alone.id)).status, "approved");
});

test("strict course/batch isolation, payment confirmation gate, and DigiSkills apply fields", options, async () => {
  const c1 = (await as("admin", "saveClassFn", { name: "Calligraphy Course", stream: "Fine Arts", sessionYear: "2026", withSubject: true, teacherId: ids.t1 })).id;
  const c2 = (await as("admin", "saveClassFn", { name: "Video Editing Course", stream: "Computer & IT", sessionYear: "2026", withSubject: true, teacherId: ids.t2 })).id;
  const s1Id = (await as("t1", "getSubjectsFn")).find((s) => s.classId === c1).id;
  const s2Id = (await as("t2", "getSubjectsFn")).find((s) => s.classId === c2).id;
  await as("t1", "saveLessonFn", { subjectId: s1Id, title: "Qalam Intro", videoUrl: "https://youtu.be/abcdefghij1" });
  await as("t2", "saveLessonFn", { subjectId: s2Id, title: "Timeline Cut", videoUrl: "https://youtu.be/abcdefghij2" });

  const b1 = (await as("admin", "saveBatchFn", { title: "Calligraphy Batch A", classId: c1, feeAmount: 4000, startDate: "2026-01-01", paymentInstructions: "JazzCash 0300-0000000" })).id;
  const b2 = (await as("admin", "saveBatchFn", { title: "Video Editing Batch A", classId: c2, feeAmount: 6000, startDate: "2026-01-01", paymentInstructions: "Bank 1234" })).id;
  const b3 = (await as("admin", "saveBatchFn", { title: "Calligraphy Batch B", classId: c1, feeAmount: 4000, startDate: "2026-01-01", paymentInstructions: "JazzCash 0300-0000000" })).id;

  const applied = await as("dg1", "applyFn", {
    batchId: b1,
    name: "Ayesha Noor",
    fatherName: "Tariq Noor",
    cnic: "33100-1234567-2",
    gender: "Female",
    city: "Faisalabad",
    qualification: "Intermediate / A-Level",
    phone: "03001234567",
    email: "dg1@test.pk",
    password: PASS,
  });
  assert.match(applied.applicationNo, /^TCA-\d{4}-\d{4}$/);
  assert.equal(applied.mustPay, true);

  // Student sees ONLY b1 — never b2 (other course) or b3 (other batch)
  const myBatches = await as("dg1", "getBatchesFn");
  assert.deepEqual(myBatches.map((b) => b.id), [b1]);
  assert.equal(myBatches[0].myEnrollment.paymentConfirmed, false);

  // Account is active, but outline + lectures are locked until payment confirmation
  assert.equal((await as("dg1", "getCurrentUserFn")).isActive, true);
  await refuse("dg1", "getOutlineFn", { subjectId: s1Id }, LOCKED);
  await refuse("dg1", "getLessonsFn", { subjectId: s1Id }, LOCKED);
  await refuse("dg1", "getLessonsFn", { subjectId: s2Id }, LOCKED);

  // Confirm payment -> unlocks b1 / c1 ONLY, never c2
  const req = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.studentEmail === "dg1@test.pk");
  assert.equal(req.fatherName, "Tariq Noor");
  assert.equal(req.cnic, "33100-1234567-2");
  assert.equal(req.paymentConfirmed, false);
  await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: req.id, status: "approved" });

  assert.equal((await as("dg1", "getBatchesFn"))[0].myEnrollment.paymentConfirmed, true);
  assert.equal((await as("dg1", "getOutlineFn", { subjectId: s1Id })).length, 1);
  assert.equal((await as("dg1", "getLessonsFn", { subjectId: s1Id })).length, 1);
  await refuse("dg1", "getLessonsFn", { subjectId: s2Id }, LOCKED);

  // Existing student enrolls in second batch -> sees b1 & b2, never b3
  const second = await as("dg1", "enrollExistingStudentFn", { batchId: b2, city: "Lahore" });
  assert.match(second.applicationNo, /^TCA-\d{4}-\d{4}$/);
  assert.deepEqual((await as("dg1", "getBatchesFn")).map((b) => b.id).sort((a, b) => a - b), [b1, b2].sort((a, b) => a - b));
  await refuse("dg1", "getLessonsFn", { subjectId: s2Id }, LOCKED);
  assert.ok(!(await as("dg1", "getBatchesFn")).some((b) => b.id === b3));
});

test("video discussion: students ask, classmates and teachers answer, isolated to the course", options, async () => {
  const cId = (await as("admin", "saveClassFn", { name: "Photoshop Course", stream: "Computer & IT", sessionYear: "3 Months / 6 Months", withSubject: true, teacherId: ids.t1 })).id;
  const subId = (await as("t1", "getSubjectsFn")).find((s) => s.classId === cId).id;
  const lecId = (await as("t1", "saveLessonFn", { subjectId: subId, title: "Layers Basics", videoUrl: "https://youtu.be/abcdefghij9" })).id;
  const bId = (await as("admin", "saveBatchFn", { title: "PS Batch 1", classId: cId, feeAmount: 0, startDate: "2026-01-01" })).id;
  const paidBatch = (await as("admin", "saveBatchFn", { title: "PS Paid Batch", classId: cId, feeAmount: 3000, startDate: "2026-01-01", paymentInstructions: "JazzCash" })).id;

  await as("peer1", "applyFn", { batchId: bId, name: "Peer One", email: "peer1@test.pk", phone: "03001112223", password: PASS });
  await as("peer2", "applyFn", { batchId: bId, name: "Peer Two", email: "peer2@test.pk", phone: "03001112224", password: PASS });
  await as("unpaid", "applyFn", { batchId: paidBatch, name: "Unpaid User", email: "unpaid@test.pk", phone: "03001112225", password: PASS });

  const q = await as("peer1", "createDoubtThreadFn", {
    subjectId: subId,
    lessonId: lecId,
    title: "How to unlock Background layer?",
    message: "Double click did not work for me.",
  });

  // Unpaid student and student from another course are blocked
  await refuse("unpaid", "getLessonDiscussionsFn", { lessonId: lecId }, LOCKED);
  await refuse("s2", "getLessonDiscussionsFn", { lessonId: lecId }, LOCKED);
  await refuse("s2", "replyDoubtThreadFn", { threadId: q.id, message: "Wrong course" }, FORBIDDEN);

  // Fellow student in the same open course reads and replies
  const before = await as("peer2", "getLessonDiscussionsFn", { lessonId: lecId });
  assert.equal(before.length, 1);
  assert.equal(before[0].title, "How to unlock Background layer?");
  await as("peer2", "replyDoubtThreadFn", { threadId: q.id, message: "Click the lock icon on the layer panel." });
  const afterPeer = await as("peer1", "getLessonDiscussionsFn", { lessonId: lecId });
  assert.equal(afterPeer[0].status, "open");
  assert.equal(afterPeer[0].messages.length, 2);

  // Teacher reads and posts official answer (resolved)
  await as("t1", "replyDoubtThreadFn", { threadId: q.id, message: "Correct! Clicking the padlock converts it to Layer 0.", resolve: true });
  const afterTeacher = await as("peer1", "getLessonDiscussionsFn", { lessonId: lecId });
  assert.equal(afterTeacher[0].status, "resolved");
  assert.equal(afterTeacher[0].messages.length, 3);
  assert.equal(afterTeacher[0].messages[2].senderRole, "teacher");
});

test("admin payment settings and automatic course-to-teacher student routing", options, async () => {
  // Only admin can update global payment accounts (JazzCash / EasyPaisa / Bank)
  await refuse("t1", "savePaymentSettingsFn", { jazzcashNumber: "0300-1111111" }, FORBIDDEN);
  await refuse("s1", "savePaymentSettingsFn", { jazzcashNumber: "0300-1111111" }, FORBIDDEN);

  const saved = await as("admin", "savePaymentSettingsFn", {
    jazzcashEnabled: true,
    jazzcashTitle: "TCA JazzCash",
    jazzcashNumber: "0300-9998887",
    easypaisaEnabled: false,
    easypaisaTitle: "TCA EasyPaisa",
    easypaisaNumber: "0345-1112223",
    bankEnabled: true,
    bankName: "Meezan Bank",
    bankTitle: "The Century Academy",
    bankAccount: "010203040506",
    bankIban: "PK00MEZN00010203040506",
    campusNote: "Bring slip to office",
    whatsappNumber: "+92 313 8272600",
  });
  assert.equal(saved.jazzcashNumber, "0300-9998887");
  assert.equal(saved.easypaisaEnabled, false);
  assert.equal(saved.bankName, "Meezan Bank");

  const readBack = await as("s1", "getPaymentSettingsFn");
  assert.equal(readBack.jazzcashTitle, "TCA JazzCash");
  assert.equal(readBack.bankAccount, "010203040506");

  // Create course without teacher, then assign t1 via saveClassFn edit
  const cId = (await as("admin", "saveClassFn", {
    name: "UI UX Course",
    stream: "Computer & IT",
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    withSubject: true,
    createBatch: { title: "UIUX Batch 1", feeAmount: 5000, startTime: "16:00", isActive: true },
  })).id;
  await as("admin", "saveClassFn", {
    id: cId,
    name: "UI UX Course",
    stream: "Computer & IT",
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    teacherId: ids.t1,
  });

  const clsRow = (await as("admin", "getClassesFn")).find((c) => c.id === cId);
  assert.equal(clsRow.teacherId, ids.t1);
  const batch = (await as("admin", "getBatchesFn")).find((b) => b.classId === cId);
  assert.ok(batch);
  assert.equal(batch.teacherName, "t1");

  // Student enrolls -> automatically routed to t1 and blocked from t2
  await as("ux1", "applyFn", {
    batchId: batch.id,
    name: "UX Student",
    email: "ux1@test.pk",
    phone: "03009990001",
    password: PASS,
  });
  const req = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.studentEmail === "ux1@test.pk");
  assert.equal(req.classId, cId);
  assert.equal(req.teacherName, "t1");
  await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: req.id, status: "approved" });

  const t1Students = await as("t1", "getTeacherStudentsFn");
  const t2Students = await as("t2", "getTeacherStudentsFn");
  assert.ok(t1Students.some((s) => s.studentEmail === "ux1@test.pk" && s.paymentConfirmed));
  assert.ok(!t2Students.some((s) => s.studentEmail === "ux1@test.pk"));

  // Student asks a question -> t1 sees it, t2 cannot
  const sub = (await as("t1", "getSubjectsFn")).find((s) => s.classId === cId);
  const q = await as("ux1", "createDoubtThreadFn", {
    subjectId: sub.id,
    title: "Figma auto-layout help",
    message: "How do I center items?",
  });
  await refuse("t2", "replyDoubtThreadFn", { threadId: q.id, message: "Not my student" }, FORBIDDEN);
  await as("t1", "replyDoubtThreadFn", { threadId: q.id, message: "Use Align Center in Auto Layout.", resolve: true });
  assert.equal((await as("ux1", "getDoubtThreadsFn"))[0].status, "resolved");

  // Batch with enrollment cannot be deleted
  await refuse("admin", "deleteBatchFn", { batchId: batch.id }, /already has student applications/);
});

test("course completion certificates: criteria calculated, student gated until admin issues, revoke hides again", options, async () => {
  const cId = (await as("admin", "saveClassFn", {
    name: "Computer Basics Cert",
    stream: "Computer & IT",
    startDate: "2027-01-15",
    endDate: "2027-04-14",
    withSubject: true,
    teacherId: ids.t1,
  })).id;
  const sub = (await as("t1", "getSubjectsFn")).find((s) => s.classId === cId);
  const lecId = (await as("t1", "saveLessonFn", { subjectId: sub.id, title: "Intro", videoUrl: "https://youtu.be/abcdefghij5" })).id;
  const batch = (await as("admin", "saveBatchFn", {
    title: "Cert Batch 1",
    classId: cId,
    feeAmount: 0,
    startDate: "2026-01-01",
    endDate: "2026-03-31",
  })).id;

  await as("cert1", "applyFn", { batchId: batch, name: "Ali Raza", email: "cert1@test.pk", phone: "03001119901", password: PASS });
  await as("cert2", "applyFn", { batchId: batch, name: "Sara Khan", email: "cert2@test.pk", phone: "03001119902", password: PASS });
  await as("cert1", "toggleLessonCompleteFn", { lessonId: lecId, completed: true });

  // Non-admin cannot issue or revoke certificates
  const adminData = await as("admin", "getCertificatesAdminFn");
  const r1 = adminData.rows.find((r) => r.studentEmail === "cert1@test.pk");
  const r2 = adminData.rows.find((r) => r.studentEmail === "cert2@test.pk");
  assert.ok(r1 && r2);
  assert.equal(r1.criteria.completedLessons, 1);
  assert.equal(r1.criteria.criteriaMet, true);
  assert.equal(r1.suggestedInstructorName, "Zain Muqarrab");

  // Fine Arts course defaults instructor signature to Syed Faraz Hassan
  const artClassId = (await as("admin", "saveClassFn", {
    name: "Calligraphy Cert",
    stream: "Fine Arts",
    startDate: "2027-01-15",
    endDate: "2027-04-14",
    withSubject: true,
    teacherId: ids.t2,
  })).id;
  const artBatch = (await as("admin", "saveBatchFn", {
    title: "Art Cert Batch 1",
    classId: artClassId,
    feeAmount: 0,
    startDate: "2026-01-01",
    endDate: "2026-03-31",
  })).id;
  await as("certart", "applyFn", { batchId: artBatch, name: "Hina Art", email: "certart@test.pk", phone: "03001119903", password: PASS });
  const artRow = (await as("admin", "getCertificatesAdminFn")).rows.find((r) => r.studentEmail === "certart@test.pk");
  assert.equal(artRow.suggestedInstructorName, "Syed Faraz Hassan");

  await refuse("t1", "issueCertificateFn", {
    enrollmentId: r1.enrollmentId,
    studentId: r1.studentId,
    batchId: batch,
    studentName: "Ali Raza",
    courseName: "Computer Basics",
    startDate: "2027-01-15",
    endDate: "2027-04-14",
    durationLabel: "12 weeks",
    certificateNo: "TCA-CERT-2027-0001",
    issueDate: "2027-04-15",
  }, FORBIDDEN);

  // Student sees criteria, but certificate is strictly null before admin issues
  const beforeIssue = await as("cert1", "getMyCertificatesFn");
  assert.equal(beforeIssue.length, 1);
  assert.equal(beforeIssue[0].certificate, null);

  // Admin issues certificate
  await as("admin", "issueCertificateFn", {
    enrollmentId: r1.enrollmentId,
    studentId: r1.studentId,
    batchId: batch,
    studentName: "Ali Raza",
    courseName: "Computer Basics",
    startDate: "2027-01-15",
    endDate: "2027-04-14",
    durationLabel: "12 weeks",
    certificateNo: "TCA-CERT-2027-0100",
    issueDate: "2027-04-15",
  });

  // Student now receives exact certificate fields
  const afterIssue = await as("cert1", "getMyCertificatesFn");
  assert.equal(afterIssue[0].certificate.certificateNo, "TCA-CERT-2027-0100");
  assert.equal(afterIssue[0].certificate.courseName, "Computer Basics");
  assert.equal(afterIssue[0].certificate.issueDate, "2027-04-15");

  // Duplicate certificate number rejected on another student
  await refuse("admin", "issueCertificateFn", {
    enrollmentId: r2.enrollmentId,
    studentId: r2.studentId,
    batchId: batch,
    studentName: "Sara Khan",
    courseName: "Computer Basics",
    startDate: "2027-01-15",
    endDate: "2027-04-14",
    durationLabel: "12 weeks",
    certificateNo: "TCA-CERT-2027-0100",
    issueDate: "2027-04-15",
  }, /already assigned/);

  // Admin revokes certificate -> hidden from student again
  await refuse("s1", "revokeCertificateFn", { certificateId: afterIssue[0].certificate.id }, FORBIDDEN);
  await as("admin", "revokeCertificateFn", { certificateId: afterIssue[0].certificate.id });
  const afterRevoke = await as("cert1", "getMyCertificatesFn");
  assert.equal(afterRevoke[0].certificate, null);
});

test("official fee payment receipt issued on payment confirmation and strictly scoped", options, async () => {
  const bId = (await as("admin", "saveBatchFn", {
    title: "Receipt Batch 1",
    classId: ids.paid,
    feeAmount: 1500,
    feePeriod: "monthly",
    startDate: "2027-01-15",
    paymentInstructions: "JazzCash",
  })).id;
  await as("rcp1", "applyFn", {
    batchId: bId,
    name: "Hamza Tariq",
    email: "rcp1@test.pk",
    phone: "03001118801",
    password: PASS,
  });
  const req = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.studentEmail === "rcp1@test.pk");
  await refuse("rcp1", "getOfficialReceiptFn", { enrollmentId: req.id }, /not been confirmed|FORBIDDEN/);

  const approved = await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: req.id, status: "approved" });
  assert.match(approved.receiptNo, /^TCA-RCP-\d{4}-\d{4}$/);

  const studentReceipt = await as("rcp1", "getOfficialReceiptFn", { enrollmentId: req.id });
  assert.equal(studentReceipt.receiptNo, approved.receiptNo);
  assert.equal(studentReceipt.feePeriod, "monthly");
  assert.equal(studentReceipt.amountPaid, 1500);

  const adminReceipt = await as("admin", "getOfficialReceiptFn", { enrollmentId: req.id });
  assert.equal(adminReceipt.studentEmail, "rcp1@test.pk");

  await refuse("s2", "getOfficialReceiptFn", { enrollmentId: req.id }, FORBIDDEN);
});

test("H1: quiz resume exposes startedAt/secondsLeft and saves recovered answers if time expired", options, async () => {
  const qRes = await as("admin", "createQuizFn", {
    subjectId: ids.bio,
    title: "Resume Quiz",
    timeLimitMinutes: 5,
    questions: [
      { questionText: "2+2?", optionA: "3", optionB: "4", optionC: "5", optionD: "6", correctOption: "B", marks: 2 },
    ],
  });
  const quizId = qRes.id;
  const started = await as("s1", "startQuizFn", { quizId });
  assert.equal(started.timeOver, false);
  const questionId = String(started.questions[0].id);

  const listMid = await as("s1", "getQuizzesFn");
  const item = listMid.find((q) => q.id === quizId);
  assert.ok(item.startedAt);
  assert.ok(item.secondsLeft > 0);

  // Save answers on the server while the clock is still running
  await as("s1", "saveQuizProgressFn", { quizId, answers: { [questionId]: "B" } });

  // Backdate quiz_starts so time has expired; any browser-sent savedAnswers must be ignored
  await db.execute(
    "UPDATE quiz_starts SET started_at = DATE_SUB(NOW(), INTERVAL 10 MINUTE) WHERE quiz_id = ? AND student_id = ?",
    [quizId, ids.s1],
  );
  const expired = await as("s1", "startQuizFn", {
    quizId,
    savedAnswers: { [questionId]: "A" },
  });
  assert.equal(expired.timeOver, true);
  assert.equal(expired.hadAnswers, true);
  assert.equal(expired.score, 2);
  assert.equal(expired.totalMarks, 2);
});

test("H3: marking attendance in two courses on the same day keeps both records", options, async () => {
  const secondClass = (await as("admin", "saveClassFn", { name: "Extra Att Course", stream: "Computer & IT", sessionYear: "2027" })).id;
  const b2 = (await as("admin", "saveBatchFn", {
    title: "Extra Att Batch",
    classId: secondClass,
    feeAmount: 0,
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  })).id;
  await as("s1", "requestBatchEnrollmentFn", { batchId: b2 });

  const day = "2026-12-28";
  await as("admin", "markAttendanceFn", {
    classId: ids.free,
    date: day,
    entries: [{ studentId: ids.s1, status: "present" }],
  });
  await as("admin", "markAttendanceFn", {
    classId: secondClass,
    date: day,
    entries: [{ studentId: ids.s1, status: "absent" }],
  });
  const [rows] = await db.execute(
    "SELECT class_id, status FROM attendance_records WHERE student_id = ? AND attendance_date = ?",
    [ids.s1, day],
  );
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => Number(r.class_id) === ids.free)?.status, "present");
  assert.equal(rows.find((r) => Number(r.class_id) === secondClass)?.status, "absent");
});

test("M10: paid student sees locked course resources with fileUrl null before batch start", options, async () => {
  const futureClass = (await as("admin", "saveClassFn", { name: "Locked Res Course", stream: "Computer & IT", sessionYear: "2027" })).id;
  const futureSubj = (await as("admin", "saveSubjectFn", { classId: futureClass, code: "LR-1", name: "Locked Res", teacherId: ids.t1 })).id;
  const futureBatch = (await as("admin", "saveBatchFn", {
    title: "Future Res Batch",
    classId: futureClass,
    feeAmount: 0,
    startDate: "2099-01-15",
    endDate: "2099-04-14",
  })).id;
  await as("admin", "saveCourseResourceFn", {
    subjectId: futureSubj,
    title: "Locked Notes PDF",
    category: "notes",
    fileUrl: "https://example.com/notes.pdf",
    fileType: "PDF",
  });
  await as("s1", "requestBatchEnrollmentFn", { batchId: futureBatch });
  const resources = await as("s1", "getCourseResourcesFn", { subjectId: futureSubj });
  assert.equal(resources.length, 1);
  assert.equal(resources[0].fileUrl, null);
  assert.equal(resources[0].open, false);
});

test("Low #10: reverseBatchEnrollmentFn locks an approved enrollment back to pending", options, async () => {
  const revBatch = (await as("admin", "saveBatchFn", {
    title: "Reverse Test Batch",
    classId: ids.paid,
    feeAmount: 1500,
    feePeriod: "monthly",
    startDate: "2026-12-01",
    endDate: "2027-03-01",
  })).id;
  await as("rev1", "applyFn", {
    batchId: revBatch,
    name: "Reverse User",
    email: "rev1@test.pk",
    phone: "03001117701",
    password: PASS,
  });
  const req = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.studentEmail === "rev1@test.pk");
  await as("admin", "reviewBatchEnrollmentFn", { enrollmentId: req.id, status: "approved" });
  await as("admin", "reverseBatchEnrollmentFn", { enrollmentId: req.id, status: "pending" });
  const after = (await as("admin", "getBatchEnrollmentsAdminFn")).find((r) => r.id === req.id);
  assert.equal(after.status, "pending");
  assert.equal(after.paymentConfirmed, false);
});

test("H4/M6: public API health, enroll, and application-status work end-to-end", options, async () => {
  const { handlePublicApi } = await vite.ssrLoadModule("/src/lib/server/public-api.ts");
  const health = await handlePublicApi(new Request("http://localhost/api/public/health"));
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  const openBatch = (await as("admin", "saveBatchFn", {
    title: "Public API Batch",
    classId: ids.free,
    feeAmount: 0,
    startDate: "2026-12-01",
    endDate: "2027-05-01",
  })).id;
  const enrollRes = await handlePublicApi(
    new Request("http://localhost/api/public/enroll", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        batchId: openBatch,
        name: "Public Student",
        fatherName: "Father Name",
        cnic: "33100-1234567-1",
        gender: "Male",
        phone: "03001234567",
        city: "Faisalabad",
        qualification: "Matric",
        email: "pubstudent@test.pk",
        password: PASS,
      }),
    }),
  );
  assert.equal(enrollRes.status, 201);
  const enrolled = await enrollRes.json();
  assert.match(enrolled.applicationNo, /^TCA-\d{4}-\d{4}$/);

  const statusRes = await handlePublicApi(
    new Request(
      `http://localhost/api/public/application-status?appNo=${encodeURIComponent(enrolled.applicationNo)}&contact=pubstudent@test.pk`,
    ),
  );
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.ok, true);
  assert.equal(statusData.enrollmentStatus, "approved");
});

test("H4: production startup seeds idempotently with Basic Computer Course at Rs. 1500 monthly", options, async () => {
  const { resetDatabaseReadyForTest, dbQuery } = await vite.ssrLoadModule("/src/lib/server/db.ts");
  const prevEnv = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  try {
    resetDatabaseReadyForTest();
    await dbQuery("SELECT 1");
    const [c1] = await dbQuery("SELECT COUNT(*) AS cnt FROM lessons");
    const [b1] = await dbQuery(
      `SELECT b.fee_amount, b.fee_period FROM batches b JOIN classes c ON c.id = b.class_id
       WHERE LOWER(c.name) = LOWER('Basic Computer Course') LIMIT 1`,
    );
    assert.equal(Number(b1?.fee_amount), 1500);
    assert.equal(b1?.fee_period, "monthly");

    resetDatabaseReadyForTest();
    await dbQuery("SELECT 1");
    const [c2] = await dbQuery("SELECT COUNT(*) AS cnt FROM lessons");
    assert.equal(Number(c2?.cnt), Number(c1?.cnt));
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test("monthly fee: months 2+ are made by the LMS, paid with proof, and a late month closes new weeks", options, async () => {
  const classId = (await as("admin", "saveClassFn", { name: "Monthly", stream: "Computer", sessionYear: "2026", withSubject: true, teacherId: ids.t1 })).id;
  const subjectId = (await as("t1", "getSubjectsFn")).find((s) => s.classId === classId).id;
  const lessonIds = [];
  for (let weekNo = 1; weekNo <= 8; weekNo += 1) {
    const weekId = (await as("t1", "saveWeekFn", { subjectId, weekNo, title: `Module ${weekNo}` })).id;
    lessonIds.push((await as("t1", "saveLessonFn", { subjectId, weekId, title: `M${weekNo}`, videoUrl: `https://youtu.be/monthly${String(weekNo).padStart(4, "0")}` })).id);
  }
  const batchId = (await as("admin", "saveBatchFn", { title: "Monthly batch", classId, feeAmount: 1500, feePeriod: "monthly", startDate: "2098-01-01" })).id;
  // The batch started 40 days ago and runs 3 months: month 2 is about 10 days late, month 3 is not due yet
  await db.query(
    "UPDATE batches SET start_date = DATE(NOW() - INTERVAL 40 DAY), start_time = '00:00:00', end_date = DATE(NOW() + INTERVAL 50 DAY) WHERE id = ?",
    [batchId],
  );
  const add = async (key) => {
    const id = (await as("admin", "addStudentFn", { name: key, email: `${key}@monthly.pk`, password: PASS, batchId, feeReceived: true })).id;
    await as(key, "loginFn", { email: `${key}@monthly.pk`, password: PASS });
    return id;
  };
  await add("m1");

  const mine = async () => (await as("m1", "getFeeVouchersFn")).filter((v) => v.periodNo !== null);
  const [v] = await mine();
  assert.deepEqual([v.periodNo, v.amount, v.status, v.locksWeeks, v.proofStatus], [2, 1500, "unpaid", true, "none"]);
  assert.equal((await mine()).length, 1, "made once, however often it is asked");

  // Weeks that opened on or after the due date of month 2 are closed; earlier weeks stay open
  const weeksOpen = async () => {
    const outline = (await as("m1", "getOutlineFn", { subjectId })).filter((w) => w.weekNo);
    return outline.filter((w) => w.opensAt && new Date(`${w.opensAt.replace(" ", "T")}+05:00`) <= new Date());
  };
  const started = await weeksOpen();
  assert.ok(started.some((w) => w.feeLocked) && started.some((w) => !w.feeLocked));
  for (const w of started) assert.equal(w.open, w.opensAt.slice(0, 10) < v.dueDate, `week ${w.weekNo}`);
  await refuse("m1", "toggleLessonCompleteFn", { lessonId: lessonIds[5], completed: true }, /^Error: FEE_DUE$/);
  assert.ok(!(await as("m1", "getLessonsFn", { subjectId })).some((l) => l.title === "M6"));
  assert.equal((await as("m1", "getDashboardSummaryFn")).feeNotice.locked, true);

  // Sending the payment: own voucher only, one transaction pays one fee, one proof at a time
  const pay = { voucherId: v.id, paymentMethod: "JazzCash", transactionId: "M2-1" };
  await refuse("s1", "submitFeeProofFn", pay, FORBIDDEN);
  await refuse("t1", "submitFeeProofFn", pay, FORBIDDEN);
  await refuse("m1", "submitFeeProofFn", { ...pay, transactionId: "TX2" }, /already used/);
  await as("m1", "submitFeeProofFn", { ...pay, proofFileName: "r.png", proofFileData: `data:image/png;base64,${Buffer.alloc(1000, 7).toString("base64")}` });
  await refuse("m1", "submitFeeProofFn", { ...pay, transactionId: "M2-2" }, /already with the office/);
  // While the office checks, the weeks are open again
  assert.ok((await weeksOpen()).every((w) => w.open && !w.feeLocked));
  await refuse("m1", "getFeeProofFn", { voucherId: v.id }, FORBIDDEN);
  assert.ok((await as("admin", "getFeeProofFn", { voucherId: v.id })).data.startsWith("data:image/png;base64,"));

  // Returned with a reason: locked again, the student sees why and sends it again
  await refuse("m1", "reviewFeeProofFn", { voucherId: v.id, decision: "approved" }, FORBIDDEN);
  await refuse("admin", "reviewFeeProofFn", { voucherId: v.id, decision: "rejected" }, /why/);
  await as("admin", "reviewFeeProofFn", { voucherId: v.id, decision: "rejected", note: "Wrong ID" });
  const [back] = await mine();
  assert.deepEqual([back.proofStatus, back.proofNote, back.locksWeeks], ["rejected", "Wrong ID", true]);
  const oldFile = (await row("SELECT proof_file_id AS id FROM fee_vouchers WHERE id = ?", [v.id])).id;
  assert.ok(oldFile);
  await as("m1", "submitFeeProofFn", { ...pay, transactionId: "M2-3" });
  assert.equal((await row("SELECT COUNT(*) AS n FROM stored_files WHERE id = ?", [oldFile])).n, 0, "the returned receipt is removed");

  // Two admins accept at the same moment: one decision, the voucher is paid in full
  const accept = () => as("admin", "reviewFeeProofFn", { voucherId: v.id, decision: "approved" });
  const both = await Promise.allSettled([accept(), accept()]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual(await row("SELECT status, paid_amount, proof_status FROM fee_vouchers WHERE id = ?", [v.id]), {
    status: "paid", paid_amount: "1500.00", proof_status: "approved",
  });
  assert.ok((await weeksOpen()).every((w) => w.open));
  await refuse("m1", "submitFeeProofFn", { ...pay, transactionId: "M2-4" }, /already paid/);

  // A voucher the admin already made by hand for that month is taken over, not billed twice
  const m2 = await add("m2");
  await as("admin", "createFeeVoucherFn", { studentId: m2, voucherMonth: v.dueDate.slice(0, 7), amount: 1200, dueDate: v.dueDate });
  const m2Vouchers = await as("m2", "getFeeVouchersFn");
  assert.deepEqual(m2Vouchers.map((x) => [x.periodNo, x.amount]), [[2, 1200]]);
});
