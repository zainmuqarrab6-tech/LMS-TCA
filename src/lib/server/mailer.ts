import nodemailer, { type Transporter } from "nodemailer";
import type { OfficialFeeReceipt } from "../types";
import { formatDatePK, formatDateTimePK, formatFeePKR } from "../utils";

const CAMPUS_ADDRESS = "P54 Usman Colony, Near Maqsooda Zia Hospital, Sargodha Road, Faisalabad";
const ACADEMY_WHATSAPP = "+92 313 8272600";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function maskCnic(cnic: string | null | undefined): string | null {
  if (!cnic) return null;
  const digits = cnic.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `*****-****${digits.slice(-4, -1)}-${digits.slice(-1)}`;
}

export function isSmtpConfigured(): boolean {
  if (process.env["NODE_ENV"] === "test") return false;
  return Boolean(process.env["SMTP_USER"]?.trim() && process.env["SMTP_PASS"]?.trim());
}

export function buildReceiptEmailText(r: OfficialFeeReceipt): string {
  const appUrl = (process.env["PUBLIC_APP_URL"] || "https://lms.thecenturyacademy.com").replace(/\/+$/, "");
  const amountLabel = formatFeePKR(r.amountPaid > 0 ? r.amountPaid : r.feeAmount, r.feePeriod);
  return [
    "THE CENTURY ACADEMY OF SCIENCE, COMMERCE & ARTS",
    "OFFICIAL FEE PAYMENT RECEIPT — PAID & VERIFIED",
    "--------------------------------------------------",
    `Receipt No: ${r.receiptNo}`,
    r.applicationNo ? `Application No: ${r.applicationNo}` : null,
    `Confirmed On: ${formatDateTimePK(r.issuedAt)}`,
    "",
    `Student Name: ${r.studentName}${r.fatherName ? ` S/D/O ${r.fatherName}` : ""}`,
    r.cnic ? `CNIC / B-Form: ${maskCnic(r.cnic)}` : null,
    r.studentPhone ? `Phone / WhatsApp: ${r.studentPhone}` : null,
    `Email: ${r.studentEmail}`,
    "",
    `Course: ${r.courseName}`,
    `Batch: ${r.batchTitle}`,
    `Duration: ${formatDatePK(r.startDate)}${r.endDate ? ` to ${formatDatePK(r.endDate)}` : ""}`,
    r.instructorName ? `Instructor: ${r.instructorName}` : null,
    "",
    `Amount Paid: ${amountLabel}`,
    `Payment Method: ${r.paymentMethod}`,
    r.transactionId ? `Transaction ID: ${r.transactionId}` : null,
    r.verifiedByName ? `Verified By: ${r.verifiedByName}` : null,
    r.adminNote ? `Office Note: ${r.adminNote}` : null,
    "--------------------------------------------------",
    `Open Student Portal & Download Receipt: ${appUrl}/batches`,
    "",
    `Campus: ${CAMPUS_ADDRESS}`,
    `WhatsApp Support: ${ACADEMY_WHATSAPP}`,
    "Website: https://thecenturyacademy.com",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function buildReceiptEmailHtml(r: OfficialFeeReceipt): string {
  const appUrl = (process.env["PUBLIC_APP_URL"] || "https://lms.thecenturyacademy.com").replace(/\/+$/, "");
  const amountLabel = formatFeePKR(r.amountPaid > 0 ? r.amountPaid : r.feeAmount, r.feePeriod);
  const row = (label: string, value: string | null | undefined) =>
    value
      ? `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;width:42%;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0b2545;font-size:13px;font-weight:600;">${escapeHtml(value)}</td>
        </tr>`
      : "";

  return `<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#0c182f;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #dbe4f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#0b2545;padding:24px 28px;text-align:center;color:#ffffff;">
        <div style="font-size:22px;font-weight:700;letter-spacing:0.3px;">The Century Academy</div>
        <div style="font-size:11px;letter-spacing:2.5px;color:#fcd34d;margin-top:4px;text-transform:uppercase;">Of Science, Commerce &amp; Arts</div>
        <div style="display:inline-block;margin-top:14px;padding:6px 14px;background:#059669;color:#ffffff;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:1px;">
          PAID &amp; VERIFIED
        </div>
      </td>
    </tr>
    <tr>
      <td style="height:6px;background:linear-gradient(90deg,#1C9AD6,#E65D36,#3D9D68,#6D4BBF,#D63384,#F2A93B);"></td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <h2 style="margin:0 0 6px;font-size:18px;color:#0b2545;">Official Fee Payment Receipt</h2>
        <p style="margin:0 0 18px;font-size:13px;color:#475569;line-height:1.5;">
          Assalam-o-Alaikum <strong>${escapeHtml(r.studentName)}</strong>, thank you! Your fee payment has been verified and confirmed by The Century Academy. Your LMS batch access is now confirmed.
        </p>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden;">
          ${row("Receipt No", r.receiptNo)}
          ${row("Application No", r.applicationNo)}
          ${row("Confirmed On", formatDateTimePK(r.issuedAt))}
          ${row("Student Name", r.fatherName ? `${r.studentName} S/D/O ${r.fatherName}` : r.studentName)}
          ${row("CNIC / B-Form", maskCnic(r.cnic))}
          ${row("Phone / WhatsApp", r.studentPhone)}
          ${row("Course", r.courseName)}
          ${row("Batch", r.batchTitle)}
          ${row("Batch Dates", `${formatDatePK(r.startDate)}${r.endDate ? ` to ${formatDatePK(r.endDate)}` : ""}`)}
          ${row("Instructor", r.instructorName)}
          ${row("Amount Paid", amountLabel)}
          ${row("Payment Method", r.paymentMethod)}
          ${row("Transaction ID", r.transactionId)}
          ${row("Verified By", r.verifiedByName)}
          ${row("Office Note", r.adminNote)}
        </table>

        <div style="text-align:center;margin:24px 0 8px;">
          <a href="${escapeHtml(appUrl)}/batches" style="display:inline-block;background:#0b2545;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 24px;border-radius:10px;">
            Open Student Portal &amp; Download Receipt
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;text-align:center;line-height:1.6;">
        <strong>The Century Academy of Science, Commerce &amp; Arts</strong><br />
        ${escapeHtml(CAMPUS_ADDRESS)}<br />
        WhatsApp Support: ${escapeHtml(ACADEMY_WHATSAPP)} &bull; <a href="https://thecenturyacademy.com" style="color:#1d4ed8;text-decoration:none;">thecenturyacademy.com</a>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

import { log } from "./logger";

export async function sendFeeReceiptEmail(
  receipt: OfficialFeeReceipt,
): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" };
  }
  const host = process.env["SMTP_HOST"]?.trim() || "smtp.hostinger.com";
  const port = Number(process.env["SMTP_PORT"] || 465);
  const secure = process.env["SMTP_SECURE"] ? process.env["SMTP_SECURE"] === "true" : port === 465;
  const user = process.env["SMTP_USER"]!.trim();
  const pass = process.env["SMTP_PASS"]!.trim();
  const from =
    process.env["SMTP_FROM"]?.trim() || `The Century Academy <${user}>`;

  try {
    const transporter = getTransporter({ host, port, secure, user, pass });
    const bcc = user.toLowerCase() !== receipt.studentEmail.toLowerCase() ? user : undefined;
    await transporter.sendMail({
      from,
      to: receipt.studentEmail,
      ...(bcc ? { bcc } : {}),
      subject: `Official Fee Receipt ${receipt.receiptNo} — The Century Academy`,
      text: buildReceiptEmailText(receipt),
      html: buildReceiptEmailHtml(receipt),
    });
    return { sent: true };
  } catch (err) {
    log("error", "mailer.receipt", err, {
      receiptNo: receipt.receiptNo,
      enrollmentId: receipt.enrollmentId,
    });
    return { sent: false, reason: "SEND_FAILED" };
  }
}

let cachedTransporter: Transporter | null = null;
let cachedTransportKey = "";

export async function sendPasswordResetCodeEmail(
  toEmail: string,
  name: string,
  code: string,
): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" };
  }
  const host = process.env["SMTP_HOST"]?.trim() || "smtp.hostinger.com";
  const port = Number(process.env["SMTP_PORT"] || 465);
  const secure = process.env["SMTP_SECURE"] ? process.env["SMTP_SECURE"] === "true" : port === 465;
  const user = process.env["SMTP_USER"]!.trim();
  const pass = process.env["SMTP_PASS"]!.trim();
  const from = process.env["SMTP_FROM"]?.trim() || `The Century Academy <${user}>`;
  try {
    const transporter = getTransporter({ host, port, secure, user, pass });
    await transporter.sendMail({
      from,
      to: toEmail,
      subject: "Your Century Academy LMS password reset code",
      text: [
        `Assalam-o-Alaikum ${name},`,
        "",
        `Your Century Academy LMS password reset code is: ${code}`,
        "",
        "This code is valid for 15 minutes. If you did not request a reset, you can safely ignore this email.",
        "",
        `WhatsApp Support: ${ACADEMY_WHATSAPP}`,
      ].join("\n"),
      html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#0b2545;">Password Reset Code</h2>
        <p style="font-size:14px;color:#334155;">Assalam-o-Alaikum <strong>${escapeHtml(name)}</strong>,</p>
        <p style="font-size:14px;color:#334155;">Use this 6-digit code to reset your Century Academy LMS password:</p>
        <p style="margin:20px 0;padding:14px 20px;background:#f1f5f9;border-radius:10px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#0b2545;">${escapeHtml(code)}</p>
        <p style="font-size:12px;color:#64748b;">This code expires in <strong>15 minutes</strong>. If you did not ask for this, ignore this email.</p>
      </div>`,
    });
    return { sent: true };
  } catch (err) {
    log("error", "mailer.passwordReset", err);
    return { sent: false, reason: "SEND_FAILED" };
  }
}

function getTransporter(cfg: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}): Transporter {
  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass}`;
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    cachedTransportKey = key;
  }
  return cachedTransporter;
}
