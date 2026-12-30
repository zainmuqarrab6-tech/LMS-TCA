import { findAcademyCourseByTitle } from "../academy-courses";
import { OPEN_FOR_NEW, SET_CLASS, generateApplicationNo, generateReceiptNo } from "./enrollment";
import * as input from "../input";
import { NOT_PAID } from "../types";
import { hashPassword } from "./password";
import { dbExec, dbQuery, transaction } from "./db";
import { countOnce, tooOften } from "./limits";
import { formatPaymentInstructions, getPaymentSettings } from "./payment-settings";

const ALLOWED_ORIGINS = new Set([
  "https://thecenturyacademy.com",
  "https://www.thecenturyacademy.com",
  "https://lms.thecenturyacademy.com",
]);

function corsHeaders(request: Request): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  });
  const origin = request.headers.get("origin") || "";
  const extra = (process.env["PUBLIC_WEBSITE_URL"] || "").replace(/\/+$/, "");
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (ALLOWED_ORIGINS.has(origin) || (extra && origin === extra) || isLocal) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  return headers;
}

function jsonResponse(request: Request, body: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

function clientIp(request: Request): string {
  return (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown")
    .split(",")[0]!
    .trim();
}

const MAX_BODY_BYTES = 6 * 1024 * 1024;

export async function handlePublicApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  try {
    if (path === "/api/public/catalog" && request.method === "GET") {
      const [classRows, batchRows, comingSoonRows, paymentSettings] = await Promise.all([
        dbQuery<{ id: number; name: string; stream: string; session_year: string }>(
          "SELECT id, name, stream, session_year FROM classes ORDER BY stream ASC, name ASC",
        ),
        dbQuery<{
          id: number;
          title: string;
          class_id: number;
          class_name: string;
          stream: string;
          teacher_name: string | null;
          fee_amount: string;
          fee_period: string;
          start_date: string;
          start_time: string;
          starts_at: string;
          has_started: number;
          end_date: string | null;
          description: string | null;
          payment_instructions: string | null;
        }>(
          `SELECT b.id, b.title, b.class_id, c.name AS class_name, c.stream,
                  (SELECT u2.name FROM subjects s2 JOIN users u2 ON u2.id = s2.teacher_id
                   WHERE s2.class_id = b.class_id AND s2.teacher_id IS NOT NULL
                   ORDER BY s2.id ASC LIMIT 1) AS teacher_name,
                  b.fee_amount, b.fee_period,
                  b.start_date, b.start_time, TIMESTAMP(b.start_date, b.start_time) AS starts_at,
                  TIMESTAMP(b.start_date, b.start_time) <= NOW() AS has_started,
                  b.end_date, b.description, b.payment_instructions
           FROM batches b JOIN classes c ON c.id = b.class_id
           WHERE ${OPEN_FOR_NEW}
           ORDER BY starts_at ASC, b.id ASC`,
        ),
        dbQuery<{ id: number; name: string; stream: string }>(
          `SELECT c.id, c.name, c.stream
           FROM classes c
           WHERE NOT EXISTS (SELECT 1 FROM batches b WHERE b.class_id = c.id AND ${OPEN_FOR_NEW})
           ORDER BY c.stream ASC, c.name ASC`,
        ),
        getPaymentSettings(),
      ]);

      const defaultInstructions = formatPaymentInstructions(paymentSettings);

      return jsonResponse(request, {
        ok: true,
        courses: classRows.map((c) => {
          const meta = findAcademyCourseByTitle(c.name);
          return {
            id: c.id,
            name: c.name,
            stream: c.stream,
            sessionYear: c.session_year,
            slug: meta?.slug ?? null,
            duration: meta?.duration ?? null,
            summary: meta?.summary ?? null,
            certification: meta?.certification ?? null,
          };
        }),
        batches: batchRows.map((b) => {
          const hasStarted = Boolean(Number(b.has_started));
          return {
            id: b.id,
            title: b.title,
            classId: b.class_id,
            className: b.class_name,
            stream: b.stream,
            teacherName: b.teacher_name,
            feeAmount: Number(b.fee_amount),
            feePeriod: b.fee_period === "monthly" ? "monthly" : "total",
            startDate: b.start_date,
            startTime: b.start_time.slice(0, 5),
            startsAt: b.starts_at,
            hasStarted,
            status: hasStarted ? "open_now" : "enrollment_open",
            endDate: b.end_date,
            description: b.description,
            paymentInstructions: b.payment_instructions || defaultInstructions,
          };
        }),
        comingSoonCourses: comingSoonRows.map((c) => ({
          id: c.id,
          name: c.name,
          stream: c.stream,
        })),
        paymentSettings,
      });
    }

    if (path === "/api/public/enroll" && request.method === "POST") {
      const length = Number(request.headers.get("content-length") || 0);
      if (length > MAX_BODY_BYTES) {
        return jsonResponse(request, { ok: false, error: "Request payload is too large (max 4 MB file)." }, 413);
      }
      const rawText = await request.text();
      if (rawText.length > MAX_BODY_BYTES) {
        return jsonResponse(request, { ok: false, error: "Request payload is too large (max 4 MB file)." }, 413);
      }

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        return jsonResponse(request, { ok: false, error: "Invalid JSON payload." }, 400);
      }

      if (data["website"]) {
        return jsonResponse(request, { ok: false, error: "The application could not be sent." }, 400);
      }

      const key = `pub-enroll|${clientIp(request)}`;
      if (tooOften(key, 30)) {
        return jsonResponse(
          request,
          { ok: false, error: "Too many applications from this device. Please try again in 15 minutes." },
          429,
        );
      }
      countOnce(key);

      const batchId = input.id(data["batchId"], "a batch");
      const name = input.text(data["name"], "student full name", 120);
      const fatherName = input.text(data["fatherName"], "father / guardian name", 120);
      const cnic = input.text(data["cnic"], "CNIC / B-Form number", 20);
      if (cnic.replace(/\D/g, "").length !== 13) {
        return jsonResponse(
          request,
          { ok: false, error: "CNIC / B-Form must be 13 digits (e.g. 33100-1234567-1)." },
          400,
        );
      }
      const gender = input.oneOf(String(data["gender"] || ""), "gender", ["Male", "Female", "Other"] as const);
      const phone = input.text(data["phone"], "mobile / WhatsApp number", 40);
      if (phone.replace(/\D/g, "").length < 10) {
        return jsonResponse(request, { ok: false, error: "Please enter a complete mobile / WhatsApp number." }, 400);
      }
      const city = input.text(data["city"], "city", 80);
      const qualification = input.text(data["qualification"], "highest qualification", 120);
      const email = input.email(data["email"]);
      const password = input.password(data["password"]);
      const address = input.optionalText(data["address"], "Home address", 255);
      const preferredTiming = input.optionalText(data["preferredTiming"], "Preferred timing", 80);
      const applicantNotes = input.optionalText(data["applicantNotes"], "Notes", 2000);

      const [batch] = await dbQuery<{
        id: number;
        title: string;
        class_name: string;
        fee_amount: string;
        fee_period: string;
        starts_at: string;
      }>(
        `SELECT b.id, b.title, c.name AS class_name, b.fee_amount, b.fee_period, TIMESTAMP(b.start_date, b.start_time) AS starts_at
         FROM batches b JOIN classes c ON c.id = b.class_id
         WHERE b.id = ? AND ${OPEN_FOR_NEW}`,
        [batchId],
      );
      if (!batch) {
        return jsonResponse(
          request,
          { ok: false, error: "This batch is closed or unavailable. Please choose another batch." },
          400,
        );
      }

      const feeAmount = Number(batch.fee_amount);
      const mustPay = feeAmount > 0;
      const payNow = Boolean(mustPay && data["payNow"]);
      const paymentMethod = !mustPay
        ? "Free"
        : payNow
          ? input.oneOf(String(data["paymentMethod"] || ""), "payment method", [
              "JazzCash",
              "EasyPaisa",
              "Bank Transfer",
            ] as const)
          : NOT_PAID;
      const transactionId = payNow ? input.text(data["transactionId"], "the transaction ID", 120) : null;
      const proof = payNow ? input.file(data["proofFileName"], data["proofFileData"]) : null;

      if (transactionId) {
        const [used] = await dbQuery(
          "SELECT id FROM batch_enrollments WHERE transaction_id = ? AND payment_method = ? AND status != 'rejected'",
          [transactionId, paymentMethod],
        );
        if (used) {
          return jsonResponse(
            request,
            { ok: false, error: "This transaction ID has already been submitted. Please verify it." },
            409,
          );
        }
      }

      const hash = hashPassword(password);
      let applicationNo = "";
      try {
        applicationNo = await transaction(async (tx) => {
          const userRes = await dbExec(
            `INSERT INTO users (name, email, password_hash, role, phone, father_name, cnic, gender, city, qualification, address, is_active)
             VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?, 1)`,
            [name, email, hash, phone, fatherName, cnic, gender, city, qualification, address],
            tx,
          );
          const studentId = userRes.insertId;
          const appNo = await generateApplicationNo(tx);
          const enrIns = await dbExec(
            `INSERT INTO batch_enrollments
               (application_no, batch_id, student_id, preferred_timing, applicant_notes, payment_method, transaction_id, amount_paid, payment_confirmed, proof_file_name, proof_file_data, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              appNo,
              batchId,
              studentId,
              preferredTiming,
              applicantNotes,
              paymentMethod,
              transactionId,
              payNow ? feeAmount : 0,
              mustPay ? 0 : 1,
              proof?.name ?? null,
              proof?.data ?? null,
              mustPay ? "pending" : "approved",
            ],
            tx,
          );
          if (!mustPay) {
            await dbExec(
              "UPDATE batch_enrollments SET receipt_no = ?, receipt_issued_at = NOW() WHERE id = ?",
              [generateReceiptNo(enrIns.insertId), enrIns.insertId],
              tx,
            );
            await dbExec(SET_CLASS, [batchId, studentId], tx);
          }
          return appNo;
        });
      } catch (err) {
        if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
          return jsonResponse(
            request,
            {
              ok: false,
              error: "This email already has an LMS account. Please sign in on LMS to enroll in another batch.",
            },
            409,
          );
        }
        throw err;
      }

      const lmsUrl = (process.env["PUBLIC_APP_URL"] || "https://lms.thecenturyacademy.com").replace(/\/+$/, "");
      return jsonResponse(
        request,
        {
          ok: true,
          applicationNo,
          studentName: name,
          email,
          courseName: batch.class_name,
          batchId: batch.id,
          batchTitle: batch.title,
          feeAmount,
          feePeriod: batch.fee_period === "monthly" ? "monthly" : "total",
          startsAt: batch.starts_at,
          mustPay,
          paymentSubmitted: payNow,
          accountStatus: "active",
          batchStatus: mustPay ? "locked_pending_payment" : "approved",
          lmsUrl,
        },
        201,
      );
    }

    if (path === "/api/public/application-status" && request.method === "GET") {
      const key = `pub-status|${clientIp(request)}`;
      if (tooOften(key, 60)) {
        return jsonResponse(request, { ok: false, error: "Too many checks. Please wait a few minutes." }, 429);
      }
      countOnce(key);

      const appNo = (url.searchParams.get("appNo") || "").trim().toUpperCase();
      const contact = (url.searchParams.get("contact") || "").trim().toLowerCase();
      if (!appNo || !contact) {
        return jsonResponse(request, { ok: false, error: "Enter both Application No and Email/Phone." }, 400);
      }

      const contactDigits = contact.replace(/\D/g, "").slice(-10);
      const [row] = await dbQuery<{
        application_no: string;
        student_name: string;
        student_email: string;
        student_phone: string | null;
        account_active: number;
        course_name: string;
        batch_title: string;
        fee_amount: string;
        fee_period: string;
        starts_at: string;
        has_started: number;
        enrollment_status: "pending" | "approved" | "rejected";
        payment_confirmed: number;
        payment_method: string;
        admin_note: string | null;
        submitted_at: string;
      }>(
        `SELECT be.application_no, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
                u.is_active AS account_active, c.name AS course_name, b.title AS batch_title,
                b.fee_amount, b.fee_period, TIMESTAMP(b.start_date, b.start_time) AS starts_at,
                TIMESTAMP(b.start_date, b.start_time) <= NOW() AS has_started,
                be.status AS enrollment_status, be.payment_confirmed, be.payment_method,
                be.admin_note, be.created_at AS submitted_at
         FROM batch_enrollments be
         JOIN users u ON u.id = be.student_id
         JOIN batches b ON b.id = be.batch_id
         JOIN classes c ON c.id = b.class_id
         WHERE UPPER(be.application_no) = ?
         LIMIT 1`,
        [appNo],
      );

      if (!row) {
        return jsonResponse(request, { ok: false, error: "No application found with that Application No." }, 404);
      }
      const phoneDigits = (row.student_phone || "").replace(/\D/g, "").slice(-10);
      const emailMatch = row.student_email.toLowerCase() === contact;
      const phoneMatch = contactDigits.length >= 10 && phoneDigits === contactDigits;
      if (!emailMatch && !phoneMatch) {
        return jsonResponse(
          request,
          { ok: false, error: "Application No and Email/Phone do not match our record." },
          404,
        );
      }

      return jsonResponse(request, {
        ok: true,
        applicationNo: row.application_no,
        studentName: row.student_name,
        courseName: row.course_name,
        batchTitle: row.batch_title,
        feeAmount: Number(row.fee_amount),
        feePeriod: row.fee_period === "monthly" ? "monthly" : "total",
        startsAt: row.starts_at,
        hasStarted: Boolean(Number(row.has_started)),
        accountActive: Boolean(Number(row.account_active)),
        enrollmentStatus: row.enrollment_status,
        paymentConfirmed: Boolean(Number(row.payment_confirmed)),
        paymentMethod: row.payment_method,
        adminNote: row.admin_note,
        submittedAt: row.submitted_at,
      });
    }

    return jsonResponse(request, { ok: false, error: "Endpoint not found." }, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message && message !== "SERVER_ERROR" && message.length < 180) {
      return jsonResponse(request, { ok: false, error: message }, 400);
    }
    console.error("[lms public-api]", err);
    return jsonResponse(request, { ok: false, error: "Could not process request. Please try again." }, 500);
  }
}
