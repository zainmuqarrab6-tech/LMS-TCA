// Runs the real server functions on a real MariaDB. Needs TEST_DB_PORT (user root, no password).
// Only this computer and only the database "lms_test", which is emptied first.
import assert from "node:assert/strict";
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
  for (const f of ["auth-fns", "lms-fns", "batch-fns", "portal-fns"]) Object.assign(fn, await vite.ssrLoadModule(`/src/lib/${f}.ts`));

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
  ids.batch = (await as("admin", "createBatchFn", {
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

  const free = (await as("admin", "createBatchFn", { title: "F", classId: ids.free, feeAmount: 0, startDate: "2026-12-01" })).id;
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
