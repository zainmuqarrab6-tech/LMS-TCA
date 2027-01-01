import { createServerFn } from "@tanstack/react-start";
import * as input from "./input";
import type { CertificateCandidateRow } from "./types";
import { ownStudentIds } from "./server/access";
import { requireRole } from "./server/auth";
import { buildCompletionCandidates, defaultInstructorForCourse, nextCertificateNo } from "./server/certificates";
import { dbExec, dbQuery, transaction } from "./server/db";

/** Admin view: all payment-confirmed students, their completion criteria, and issued/revoked certificates. */
export const getCertificatesAdminFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ rows: CertificateCandidateRow[]; nextCertNo: string }> => {
    await requireRole(["admin"]);
    const [rows, nextCertNo] = await Promise.all([
      buildCompletionCandidates({ includeUnissuedCerts: true }),
      nextCertificateNo(),
    ]);
    return { rows, nextCertNo };
  },
);

/** Admin issues (or updates/re-issues) a Course Completion Certificate for a student in a confirmed batch. */
export const issueCertificateFn = createServerFn({ method: "POST" })
  .validator(
    (data: {
      enrollmentId?: number | null;
      studentId: number;
      batchId: number;
      studentName: string;
      courseName: string;
      instructorName?: string | null;
      startDate: string;
      endDate: string;
      durationLabel: string;
      certificateNo: string;
      issueDate: string;
      remarks?: string | null;
    }) => data,
  )
  .handler(async ({ data }): Promise<{ ok: true; certificateNo: string }> => {
    const admin = await requireRole(["admin"]);
    const studentId = input.id(data.studentId, "the student");
    const batchId = input.id(data.batchId, "the batch");
    const enrollmentId = data.enrollmentId ? input.id(data.enrollmentId, "the enrollment") : null;
    const studentName = input.text(data.studentName, "student name", 120);
    const courseName = input.text(data.courseName, "course name", 160);
    const startDate = input.date(data.startDate, "Start date");
    const endDate = input.date(data.endDate, "End date");
    if (endDate < startDate) throw new Error("End date cannot be before start date.");
    const durationLabel = input.text(data.durationLabel, "duration label", 80);
    const certificateNo = input.text(data.certificateNo, "certificate number", 60).toUpperCase();
    const issueDate = input.date(data.issueDate, "Issue date");
    const remarks = input.optionalText(data.remarks, "Remarks", 255);

    const [enr] = await dbQuery<{
      id: number;
      class_id: number;
      course_stream: string;
      assigned_teacher_name: string | null;
    }>(
      `SELECT be.id, b.class_id, c.stream AS course_stream,
              (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
               WHERE s2.class_id = c.id AND s2.teacher_id IS NOT NULL
               ORDER BY s2.id ASC LIMIT 1) AS assigned_teacher_name
       FROM batch_enrollments be
       JOIN batches b ON b.id = be.batch_id
       JOIN classes c ON c.id = b.class_id
       WHERE be.batch_id = ? AND be.student_id = ? AND be.status = 'approved' AND be.payment_confirmed = 1
       LIMIT 1`,
      [batchId, studentId],
    );
    if (!enr) {
      throw new Error("Certificate can only be issued for a payment-confirmed enrolled student.");
    }
    const instructorName =
      input.optionalText(data.instructorName, "Instructor name", 120) ||
      defaultInstructorForCourse(enr.course_stream, enr.assigned_teacher_name);

    try {
      await transaction(async (tx) => {
        const [dup] = await dbQuery<{ id: number }>(
          `SELECT id FROM certificates
           WHERE UPPER(certificate_no) = ? AND NOT (batch_id = ? AND student_id = ?)
           LIMIT 1`,
          [certificateNo, batchId, studentId],
          tx,
        );
        if (dup) {
          throw new Error("This certificate number is already assigned to another student.");
        }

        const [existing] = await dbQuery<{ id: number }>(
          "SELECT id FROM certificates WHERE batch_id = ? AND student_id = ? LIMIT 1 FOR UPDATE",
          [batchId, studentId],
          tx,
        );
        if (existing) {
          await dbExec(
            `UPDATE certificates
             SET certificate_no = ?, enrollment_id = ?, class_id = ?,
                 student_name = ?, course_name = ?, instructor_name = ?,
                 start_date = ?, end_date = ?, duration_label = ?,
                 issue_date = ?, issued_by = ?, status = 'issued', remarks = ?
             WHERE id = ?`,
            [
              certificateNo,
              enrollmentId ?? enr.id,
              enr.class_id,
              studentName,
              courseName,
              instructorName,
              startDate,
              endDate,
              durationLabel,
              issueDate,
              admin.id,
              remarks,
              existing.id,
            ],
            tx,
          );
        } else {
          await dbExec(
            `INSERT INTO certificates (
               certificate_no, enrollment_id, student_id, class_id, batch_id,
               student_name, course_name, instructor_name, start_date, end_date, duration_label,
               issue_date, issued_by, status, remarks
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'issued', ?)`,
            [
              certificateNo,
              enrollmentId ?? enr.id,
              studentId,
              enr.class_id,
              batchId,
              studentName,
              courseName,
              instructorName,
              startDate,
              endDate,
              durationLabel,
              issueDate,
              admin.id,
              remarks,
            ],
            tx,
          );
        }
      });
    } catch (err) {
      const sqlErr = err as { code?: string; sqlMessage?: string };
      if (sqlErr.code === "ER_DUP_ENTRY") {
        if (/uq_cert_batch_student/i.test(sqlErr.sqlMessage || "")) {
          throw new Error("A certificate has already been issued to this student for this batch.");
        }
        throw new Error("This certificate number is already assigned to another student.");
      }
      throw err;
    }

    return { ok: true, certificateNo };
  });

/** Admin revokes an issued certificate so it is immediately hidden from the student portal. */
export const revokeCertificateFn = createServerFn({ method: "POST" })
  .validator((data: { certificateId: number }) => data)
  .handler(async ({ data }): Promise<{ ok: true }> => {
    await requireRole(["admin"]);
    const certificateId = input.id(data.certificateId, "the certificate");
    const res = await dbExec("UPDATE certificates SET status = 'revoked' WHERE id = ?", [certificateId]);
    if (res.affectedRows === 0) throw new Error("Certificate not found.");
    return { ok: true };
  });

/** Student / Parent view: shows criteria breakdown; certificate object is null until admin issues it. */
export const getMyCertificatesFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<CertificateCandidateRow[]> => {
    const user = await requireRole(["student", "parent"]);
    const studentIds = (await ownStudentIds(user)) ?? [];
    if (studentIds.length === 0) return [];
    return buildCompletionCandidates({ studentIds, includeUnissuedCerts: false });
  },
);
