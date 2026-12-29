import type { CertificateCandidateRow, CertificateRecord, CompletionCriteria } from "../types";
import { todayPK } from "../utils";
import { dbQuery, marks } from "./db";

export function defaultInstructorForCourse(
  stream: string,
  assignedTeacherName?: string | null,
): string {
  if (/art/i.test(stream)) return "Syed Faraz Hassan";
  if (/computer|\bit\b/i.test(stream)) return "Zain Muqarrab";
  return assignedTeacherName?.trim() || "Zain Muqarrab";
}

export function computeDurationLabel(startDate: string, endDate: string | null): string {
  if (!startDate || !endDate) return "12 weeks";
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "12 weeks";
  const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1);
  if (days >= 82 && days <= 96) return "12 weeks";
  if (days >= 172 && days <= 192) return "24 weeks";
  const weeks = Math.max(1, Math.round(days / 7));
  return `${weeks} ${weeks === 1 ? "week" : "weeks"}`;
}

export async function nextCertificateNo(
  tx?: Parameters<typeof dbQuery>[2],
): Promise<string> {
  const year = new Date().getFullYear();
  const [row] = await dbQuery<{ next_id: number }>(
    "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM certificates",
    [],
    tx ?? null,
  );
  const seq = Number(row?.next_id ?? 1);
  return `TCA-CERT-${year}-${String(seq).padStart(4, "0")}`;
}

interface CandidateQueryRow {
  enrollment_id: number;
  application_no: string | null;
  student_id: number;
  student_name: string;
  student_email: string;
  roll_no: string | null;
  class_id: number;
  course_name: string;
  course_stream: string;
  assigned_teacher_name: string | null;
  batch_id: number;
  batch_title: string;
  batch_start_date: string;
  batch_end_date: string | null;
  cert_id: number | null;
  cert_no: string | null;
  cert_enrollment_id: number | null;
  cert_student_name: string | null;
  cert_course_name: string | null;
  cert_instructor_name: string | null;
  cert_start_date: string | null;
  cert_end_date: string | null;
  cert_duration_label: string | null;
  cert_issue_date: string | null;
  cert_status: "issued" | "revoked" | null;
  cert_remarks: string | null;
  cert_issued_by_name: string | null;
  cert_created_at: string | null;
}

export async function buildCompletionCandidates(filter: {
  studentIds?: number[];
  includeUnissuedCerts: boolean;
}): Promise<CertificateCandidateRow[]> {
  if (filter.studentIds && filter.studentIds.length === 0) return [];

  const whereStudent = filter.studentIds ? `AND be.student_id IN (${marks(filter.studentIds)})` : "";
  const params: (string | number)[] = filter.studentIds ? [...filter.studentIds] : [];

  const [rows, baseCertNo] = await Promise.all([
    dbQuery<CandidateQueryRow>(
      `SELECT be.id AS enrollment_id, be.application_no,
              be.student_id, u.name AS student_name, u.email AS student_email, u.roll_no,
              b.class_id, c.name AS course_name, c.stream AS course_stream,
              (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
               WHERE s2.class_id = c.id AND s2.teacher_id IS NOT NULL
               ORDER BY s2.id ASC LIMIT 1) AS assigned_teacher_name,
              b.id AS batch_id, b.title AS batch_title,
              b.start_date AS batch_start_date, b.end_date AS batch_end_date,
              cert.id AS cert_id, cert.certificate_no AS cert_no, cert.enrollment_id AS cert_enrollment_id,
              cert.student_name AS cert_student_name, cert.course_name AS cert_course_name,
              cert.instructor_name AS cert_instructor_name,
              cert.start_date AS cert_start_date, cert.end_date AS cert_end_date,
              cert.duration_label AS cert_duration_label, cert.issue_date AS cert_issue_date,
              cert.status AS cert_status, cert.remarks AS cert_remarks,
              issuer.name AS cert_issued_by_name, cert.created_at AS cert_created_at
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       JOIN users u ON u.id = be.student_id
       LEFT JOIN certificates cert ON cert.batch_id = be.batch_id AND cert.student_id = be.student_id
       LEFT JOIN users issuer ON issuer.id = cert.issued_by
       WHERE be.status = 'approved' AND be.payment_confirmed = 1
         ${whereStudent}
       ORDER BY FIELD(COALESCE(cert.status, 'none'), 'issued', 'none', 'revoked'),
                b.start_date DESC, u.name ASC, be.id DESC`,
      params,
    ),
    nextCertificateNo(),
  ]);

  if (rows.length === 0) return [];

  const classIds = [...new Set(rows.map((r) => r.class_id))];
  const studentIds = [...new Set(rows.map((r) => r.student_id))];

  const [
    lessonTotals,
    lessonDone,
    assignTotals,
    assignDone,
    quizTotals,
    quizDone,
  ] = await Promise.all([
    dbQuery<{ class_id: number; cnt: number }>(
      `SELECT s.class_id, COUNT(l.id) AS cnt
       FROM lessons l JOIN subjects s ON s.id = l.subject_id
       WHERE s.class_id IN (${marks(classIds)})
       GROUP BY s.class_id`,
      classIds,
    ),
    dbQuery<{ student_id: number; class_id: number; cnt: number }>(
      `SELECT lp.student_id, s.class_id, COUNT(DISTINCT lp.lesson_id) AS cnt
       FROM lesson_progress lp
       JOIN lessons l ON l.id = lp.lesson_id
       JOIN subjects s ON s.id = l.subject_id
       WHERE lp.student_id IN (${marks(studentIds)}) AND s.class_id IN (${marks(classIds)})
       GROUP BY lp.student_id, s.class_id`,
      [...studentIds, ...classIds],
    ),
    dbQuery<{ class_id: number; cnt: number }>(
      `SELECT s.class_id, COUNT(a.id) AS cnt
       FROM assignments a JOIN subjects s ON s.id = a.subject_id
       WHERE s.class_id IN (${marks(classIds)})
       GROUP BY s.class_id`,
      classIds,
    ),
    dbQuery<{
      student_id: number;
      class_id: number;
      submitted: number;
      graded: number;
      obtained: string;
      max_marks: string;
    }>(
      `SELECT sub.student_id, s.class_id,
              COUNT(DISTINCT sub.assignment_id) AS submitted,
              COALESCE(SUM(sub.status = 'graded'), 0) AS graded,
              COALESCE(SUM(IF(sub.status = 'graded', sub.marks_obtained, 0)), 0) AS obtained,
              COALESCE(SUM(IF(sub.status = 'graded', a.max_marks, 0)), 0) AS max_marks
       FROM assignment_submissions sub
       JOIN assignments a ON a.id = sub.assignment_id
       JOIN subjects s ON s.id = a.subject_id
       WHERE sub.student_id IN (${marks(studentIds)}) AND s.class_id IN (${marks(classIds)})
       GROUP BY sub.student_id, s.class_id`,
      [...studentIds, ...classIds],
    ),
    dbQuery<{ class_id: number; cnt: number }>(
      `SELECT s.class_id, COUNT(q.id) AS cnt
       FROM quizzes q JOIN subjects s ON s.id = q.subject_id
       WHERE q.is_published = 1 AND s.class_id IN (${marks(classIds)})
       GROUP BY s.class_id`,
      classIds,
    ),
    dbQuery<{
      student_id: number;
      class_id: number;
      attempted: number;
      score: string;
      total_marks: string;
    }>(
      `SELECT qa.student_id, s.class_id,
              COUNT(DISTINCT qa.quiz_id) AS attempted,
              COALESCE(SUM(qa.score), 0) AS score,
              COALESCE(SUM(qa.total_marks), 0) AS total_marks
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       WHERE q.is_published = 1
         AND qa.student_id IN (${marks(studentIds)}) AND s.class_id IN (${marks(classIds)})
       GROUP BY qa.student_id, s.class_id`,
      [...studentIds, ...classIds],
    ),
  ]);

  const totalLessonsByClass = new Map(lessonTotals.map((r) => [r.class_id, Number(r.cnt)]));
  const doneLessonsMap = new Map(lessonDone.map((r) => [`${r.student_id}:${r.class_id}`, Number(r.cnt)]));
  const totalAssignByClass = new Map(assignTotals.map((r) => [r.class_id, Number(r.cnt)]));
  const doneAssignMap = new Map(assignDone.map((r) => [`${r.student_id}:${r.class_id}`, r]));
  const totalQuizByClass = new Map(quizTotals.map((r) => [r.class_id, Number(r.cnt)]));
  const doneQuizMap = new Map(quizDone.map((r) => [`${r.student_id}:${r.class_id}`, r]));

  const today = todayPK();
  const baseMatch = /^(TCA-CERT-\d{4}-)(\d+)$/.exec(baseCertNo);
  let seqOffset = 0;

  return rows.map((r) => {
    const key = `${r.student_id}:${r.class_id}`;
    const totalLessons = totalLessonsByClass.get(r.class_id) ?? 0;
    const completedLessons = doneLessonsMap.get(key) ?? 0;
    const lecturePercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 100;

    const totalAssignments = totalAssignByClass.get(r.class_id) ?? 0;
    const assignRow = doneAssignMap.get(key);
    const submittedAssignments = Number(assignRow?.submitted ?? 0);
    const gradedAssignments = Number(assignRow?.graded ?? 0);
    const assignmentMarksObtained = Number(assignRow?.obtained ?? 0);
    const assignmentMaxMarks = Number(assignRow?.max_marks ?? 0);

    const totalQuizzes = totalQuizByClass.get(r.class_id) ?? 0;
    const quizRow = doneQuizMap.get(key);
    const attemptedQuizzes = Number(quizRow?.attempted ?? 0);
    const quizScore = Number(quizRow?.score ?? 0);
    const quizTotalMarks = Number(quizRow?.total_marks ?? 0);

    const parts: number[] = [];
    if (totalLessons > 0) parts.push(Math.min(100, Math.round((completedLessons / totalLessons) * 100)));
    if (totalAssignments > 0) parts.push(Math.min(100, Math.round((submittedAssignments / totalAssignments) * 100)));
    if (totalQuizzes > 0) parts.push(Math.min(100, Math.round((attemptedQuizzes / totalQuizzes) * 100)));
    const overallPercent =
      parts.length > 0 ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 100;

    const endDate = r.batch_end_date ?? r.batch_start_date;
    const batchCompleted = Boolean(r.batch_end_date && r.batch_end_date <= today);
    const paymentConfirmed = true;
    const criteriaMet =
      paymentConfirmed &&
      (totalLessons === 0 || lecturePercent >= 75) &&
      (totalAssignments === 0 || submittedAssignments >= Math.ceil(totalAssignments * 0.5)) &&
      (totalQuizzes === 0 || attemptedQuizzes >= Math.ceil(totalQuizzes * 0.5));

    const criteria: CompletionCriteria = {
      paymentConfirmed,
      totalLessons,
      completedLessons,
      lecturePercent,
      totalAssignments,
      submittedAssignments,
      gradedAssignments,
      assignmentMarksObtained,
      assignmentMaxMarks,
      totalQuizzes,
      attemptedQuizzes,
      quizScore,
      quizTotalMarks,
      batchCompleted,
      overallPercent,
      criteriaMet,
    };

    const suggestedInstructorName = defaultInstructorForCourse(r.course_stream, r.assigned_teacher_name);

    let certificate: CertificateRecord | null = null;
    if (r.cert_id && r.cert_no && r.cert_status) {
      if (filter.includeUnissuedCerts || r.cert_status === "issued") {
        certificate = {
          id: r.cert_id,
          certificateNo: r.cert_no,
          enrollmentId: r.cert_enrollment_id,
          studentId: r.student_id,
          classId: r.class_id,
          batchId: r.batch_id,
          studentName: r.cert_student_name ?? r.student_name,
          courseName: r.cert_course_name ?? r.course_name,
          instructorName: r.cert_instructor_name || suggestedInstructorName,
          startDate: r.cert_start_date ?? r.batch_start_date,
          endDate: r.cert_end_date ?? endDate,
          durationLabel: r.cert_duration_label ?? computeDurationLabel(r.batch_start_date, endDate),
          issueDate: r.cert_issue_date ?? today,
          status: r.cert_status,
          remarks: r.cert_remarks,
          issuedByName: r.cert_issued_by_name,
          createdAt: r.cert_created_at ?? today,
        };
      }
    }

    let suggestedCertNo = baseCertNo;
    if (!certificate && baseMatch) {
      const nextNum = Number(baseMatch[2]) + seqOffset++;
      suggestedCertNo = `${baseMatch[1]}${String(nextNum).padStart(4, "0")}`;
    }

    return {
      enrollmentId: r.enrollment_id,
      applicationNo: r.application_no,
      studentId: r.student_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      rollNo: r.roll_no,
      classId: r.class_id,
      courseName: r.course_name,
      courseStream: r.course_stream,
      suggestedInstructorName,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      startDate: r.batch_start_date,
      endDate,
      suggestedDuration: computeDurationLabel(r.batch_start_date, endDate),
      suggestedCertNo,
      criteria,
      certificate,
    };
  });
}
