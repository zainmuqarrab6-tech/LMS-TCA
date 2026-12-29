import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Mail, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { ListState, Modal, plainBtn, primaryBtn } from "@/components/ui";
import { getOfficialReceiptFn, resendReceiptEmailFn } from "@/lib/batch-fns";
import type { OfficialFeeReceipt } from "@/lib/types";
import { formatDatePK, formatDateTimePK, formatFeePKR } from "@/lib/utils";

const RIBBON_COLORS = ["#1C9AD6", "#E65D36", "#3D9D68", "#6D4BBF", "#D63384", "#F2A93B"];
const LOGO_PATH = "/century-mark-v4.png";
const CAMPUS_ADDRESS = "P54 Usman Colony, Near Maqsooda Zia Hospital, Sargodha Road, Faisalabad";
const ACADEMY_WHATSAPP = "+92 313 8272600";

let cachedLogoDataUrl: string | null = null;

async function getLogoDataUrl(): Promise<string> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  const res = await fetch(LOGO_PATH);
  if (!res.ok) throw new Error("Logo asset could not be loaded.");
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read logo."));
    reader.readAsDataURL(blob);
  });
  cachedLogoDataUrl = dataUrl;
  return dataUrl;
}

function formatWaPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length >= 12) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `92${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("3")) return `92${digits}`;
  return digits;
}

function clip(value: string | null | undefined, max = 46): string {
  const s = (value || "—").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function OfficialReceiptModal({
  enrollmentId,
  isAdmin = false,
  onClose,
}: {
  enrollmentId: number;
  isAdmin?: boolean;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["official-receipt", enrollmentId],
    queryFn: () => getOfficialReceiptFn({ data: { enrollmentId } }),
  });

  return (
    <Modal
      title={query.data ? `Official Fee Receipt — ${query.data.receiptNo}` : "Official Fee Receipt"}
      onClose={onClose}
    >
      <div className="max-h-[82dvh] overflow-y-auto pr-1">
        {!query.data ? (
          <ListState query={query} empty="Receipt could not be loaded." />
        ) : (
          <FeeReceiptView receipt={query.data} isAdmin={isAdmin} />
        )}
      </div>
    </Modal>
  );
}

export function FeeReceiptView({
  receipt: r,
  isAdmin = false,
}: {
  receipt: OfficialFeeReceipt;
  isAdmin?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [resending, setResending] = useState(false);

  const amountLabel = formatFeePKR(r.amountPaid > 0 ? r.amountPaid : r.feeAmount, r.feePeriod);
  const periodLabel = `${formatDatePK(r.startDate)}${r.endDate ? ` to ${formatDatePK(r.endDate)}` : ""}`;
  const studentDisplay = r.fatherName ? `${r.studentName} S/D/O ${r.fatherName}` : r.studentName;

  const rows: [label: string, value: string][] = [
    ["Student Name", clip(studentDisplay, 48)],
    ...(r.cnic ? ([["CNIC / B-Form", r.cnic]] as [string, string][]) : []),
    ...(r.studentPhone ? ([["Phone / WhatsApp", r.studentPhone]] as [string, string][]) : []),
    ["Email", clip(r.studentEmail, 44)],
    ["Course", clip(r.courseName, 44)],
    ["Batch", clip(r.batchTitle, 44)],
    ["Course Period", periodLabel],
    ...(r.instructorName ? ([["Instructor", clip(r.instructorName, 40)]] as [string, string][]) : []),
    ["Payment Method", r.paymentMethod],
    ...(r.transactionId ? ([["Transaction ID", clip(r.transactionId, 40)]] as [string, string][]) : []),
    ...(r.verifiedByName ? ([["Verified By", clip(r.verifiedByName, 40)]] as [string, string][]) : []),
    ...(r.adminNote ? ([["Office Note", clip(r.adminNote, 48)]] as [string, string][]) : []),
  ];

  async function serializeWithLogo(): Promise<string> {
    if (!svgRef.current) throw new Error("Receipt graphic not ready.");
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "900");
    clone.setAttribute("height", "1140");
    const imgEl = clone.querySelector("image");
    if (imgEl) {
      const dataUrl = await getLogoDataUrl();
      imgEl.setAttribute("href", dataUrl);
      imgEl.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
    }
    return new XMLSerializer().serializeToString(clone);
  }

  async function downloadPng() {
    setExporting(true);
    try {
      const serialized = await serializeWithLogo();
      const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not render receipt image."));
          img.src = blobUrl;
        });
        const width = 1800;
        const height = 2280;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png", 1),
        );
        if (!pngBlob) throw new Error("Could not generate receipt PNG.");
        const dlUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement("a");
        a.href = dlUrl;
        a.download = `${r.receiptNo.toLowerCase()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
        toast.success("Official Fee Receipt PNG downloaded!");
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export receipt PNG.");
    } finally {
      setExporting(false);
    }
  }

  async function printPdf() {
    setExporting(true);
    try {
      const serialized = await serializeWithLogo();
      const win = window.open("", "_blank", "width=850,height=1050");
      if (!win) {
        toast.error("Please allow popups to print or save as PDF.");
        return;
      }
      win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${r.receiptNo}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #ffffff; display: flex; justify-content: center; padding: 12px; }
  svg { width: 100%; max-width: 720px; height: auto; display: block; }
  @media print { body { padding: 0; } svg { max-width: 100%; } }
</style>
</head>
<body>
${serialized}
<script>
  window.addEventListener("load", function () {
    setTimeout(function () { window.focus(); window.print(); }, 250);
  });
</script>
</body>
</html>`);
      win.document.close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open print preview.");
    } finally {
      setExporting(false);
    }
  }

  async function handleResendEmail() {
    setResending(true);
    try {
      const res = await resendReceiptEmailFn({ data: { enrollmentId: r.enrollmentId } });
      if (res.emailSent) {
        toast.success(`Official receipt emailed to ${r.studentEmail}!`);
      } else if (res.reason === "SMTP_NOT_CONFIGURED") {
        toast.error("SMTP is not configured on the server yet. Share the receipt PNG or WhatsApp link instead.");
      } else {
        toast.error("Email could not be sent right now. Please try again.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Email could not be sent.");
    } finally {
      setResending(false);
    }
  }

  function handleWhatsApp() {
    const waPhone = formatWaPhone(r.studentPhone);
    const lines = [
      "*THE CENTURY ACADEMY OF SCIENCE, COMMERCE & ARTS*",
      "*OFFICIAL FEE PAYMENT RECEIPT — PAID & VERIFIED*",
      "",
      `Receipt No: ${r.receiptNo}`,
      r.applicationNo ? `Application No: ${r.applicationNo}` : null,
      `Date: ${formatDateTimePK(r.issuedAt)}`,
      `Student: ${studentDisplay}`,
      `Course: ${r.courseName}`,
      `Batch: ${r.batchTitle}`,
      `Amount Paid: ${amountLabel}`,
      `Method: ${r.paymentMethod}${r.transactionId ? ` (TX: ${r.transactionId})` : ""}`,
      "",
      "Your LMS batch access is confirmed. Sign in at: https://lms.thecenturyacademy.com/batches",
      `Campus: ${CAMPUS_ADDRESS}`,
    ]
      .filter(Boolean)
      .join("\n");
    const target = waPhone ? `https://wa.me/${waPhone}` : "https://wa.me/";
    window.open(`${target}?text=${encodeURIComponent(lines)}`, "_blank", "noopener,noreferrer");
  }

  const rowStartY = 435;
  const rowHeight = 42;
  const tableBottomY = rowStartY + rows.length * rowHeight;

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-xl overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <svg
          ref={svgRef}
          viewBox="0 0 900 1140"
          xmlns="http://www.w3.org/2000/svg"
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`Official Fee Receipt ${r.receiptNo} for ${r.studentName}`}
        >
          <rect x="0" y="0" width="900" height="1140" fill="#FFFFFF" />
          <rect x="24" y="24" width="852" height="1092" rx="16" fill="#FFFFFF" stroke="#0D1B3E" strokeWidth="4" />

          {/* Header Band */}
          <rect x="24" y="24" width="852" height="186" rx="14" fill="#0B2545" />
          <rect x="24" y="180" width="852" height="30" fill="#0B2545" />

          {/* 6-color ribbon bar */}
          {RIBBON_COLORS.map((color, idx) => (
            <rect key={color} x={24 + idx * (852 / 6)} y="210" width={852 / 6 + 0.5} height="10" fill={color} />
          ))}

          {/* Crest in white badge */}
          <circle cx="118" cy="118" r="56" fill="#FFFFFF" />
          <image href={LOGO_PATH} x="72" y="72" width="92" height="92" preserveAspectRatio="xMidYMid meet" />

          {/* Academy heading */}
          <text
            x="198"
            y="102"
            fill="#FFFFFF"
            fontFamily='Georgia, "Times New Roman", serif'
            fontSize="36"
            fontWeight="700"
          >
            The Century Academy
          </text>
          <text
            x="198"
            y="132"
            fill="#FCD34D"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="13.5"
            fontWeight="700"
            letterSpacing="3.2"
          >
            OF SCIENCE, COMMERCE &amp; ARTS
          </text>
          <text
            x="198"
            y="162"
            fill="#CBD5E1"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="13"
          >
            lms.thecenturyacademy.com • thecenturyacademy.com
          </text>

          {/* Title & PAID stamp */}
          <text
            x="56"
            y="268"
            fill="#0B2545"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="24"
            fontWeight="800"
            letterSpacing="1"
          >
            OFFICIAL FEE PAYMENT RECEIPT
          </text>
          <g transform="translate(656, 240)">
            <rect x="0" y="0" width="188" height="42" rx="21" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" />
            <text
              x="94"
              y="26"
              textAnchor="middle"
              fill="#047857"
              fontFamily="Arial, Helvetica, sans-serif"
              fontSize="14.5"
              fontWeight="800"
              letterSpacing="1.2"
            >
              PAID &amp; VERIFIED
            </text>
          </g>

          {/* Reference strip */}
          <rect x="56" y="300" width="788" height="72" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="80" y="325" fill="#64748B" fontFamily="Arial, Helvetica, sans-serif" fontSize="11.5" fontWeight="700">
            RECEIPT NO
          </text>
          <text x="80" y="352" fill="#0B2545" fontFamily="monospace" fontSize="19" fontWeight="800">
            {r.receiptNo}
          </text>

          <text x="350" y="325" fill="#64748B" fontFamily="Arial, Helvetica, sans-serif" fontSize="11.5" fontWeight="700">
            APPLICATION NO
          </text>
          <text x="350" y="352" fill="#0B2545" fontFamily="monospace" fontSize="17" fontWeight="700">
            {r.applicationNo || "—"}
          </text>

          <text x="580" y="325" fill="#64748B" fontFamily="Arial, Helvetica, sans-serif" fontSize="11.5" fontWeight="700">
            CONFIRMED ON
          </text>
          <text x="580" y="352" fill="#0B2545" fontFamily="Arial, Helvetica, sans-serif" fontSize="15.5" fontWeight="700">
            {formatDateTimePK(r.issuedAt)}
          </text>

          {/* Amount highlight box */}
          <rect x="56" y="388" width="230" height="34" rx="6" fill="#0B2545" />
          <text
            x="171"
            y="410"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="12.5"
            fontWeight="700"
            letterSpacing="1"
          >
            PAYMENT &amp; STUDENT DETAILS
          </text>

          {/* Details Table */}
          <rect x="56" y={rowStartY} width="788" height={rows.length * rowHeight} rx="8" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
          {rows.map(([label, value], i) => {
            const y = rowStartY + i * rowHeight;
            return (
              <g key={label}>
                {i > 0 && <line x1="56" y1={y} x2="844" y2={y} stroke="#E2E8F0" strokeWidth="1" />}
                <text x="76" y={y + 26} fill="#475569" fontFamily="Arial, Helvetica, sans-serif" fontSize="14.5" fontWeight="600">
                  {label}
                </text>
                <text x="310" y={y + 26} fill="#0B2545" fontFamily="Arial, Helvetica, sans-serif" fontSize="14.5" fontWeight="700">
                  {value}
                </text>
              </g>
            );
          })}

          {/* Total Paid Banner */}
          <rect x="56" y={tableBottomY + 18} width="788" height="62" rx="10" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1.5" />
          <text x="80" y={tableBottomY + 55} fill="#1E3A8A" fontFamily="Arial, Helvetica, sans-serif" fontSize="16" fontWeight="700">
            TOTAL AMOUNT RECEIVED
          </text>
          <text
            x="820"
            y={tableBottomY + 56}
            textAnchor="end"
            fill="#0B2545"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="24"
            fontWeight="800"
          >
            {amountLabel}
          </text>

          {/* Signatory */}
          <line x1="585" y1="1018" x2="835" y2="1018" stroke="#0B2545" strokeWidth="2" />
          <text
            x="710"
            y="1040"
            textAnchor="middle"
            fill="#0B2545"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="13.5"
            fontWeight="700"
          >
            Accounts Office
          </text>
          <text
            x="710"
            y="1058"
            textAnchor="middle"
            fill="#64748B"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="11.5"
          >
            The Century Academy (Auto-Verified Receipt)
          </text>

          {/* Footer info */}
          <text x="56" y="1028" fill="#475569" fontFamily="Arial, Helvetica, sans-serif" fontSize="11.5" fontWeight="600">
            Campus: {CAMPUS_ADDRESS}
          </text>
          <text x="56" y="1048" fill="#059669" fontFamily="Arial, Helvetica, sans-serif" fontSize="12" fontWeight="700">
            WhatsApp Support: {ACADEMY_WHATSAPP}
          </text>
          <text x="56" y="1084" fill="#94A3B8" fontFamily="Arial, Helvetica, sans-serif" fontSize="11">
            This is an official computer-generated receipt issued by The Century Academy upon fee verification.
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" disabled={exporting} className={primaryBtn} onClick={() => void downloadPng()}>
          <Download className="size-4" />
          {exporting ? "Preparing…" : "Download PNG"}
        </button>
        <button type="button" disabled={exporting} className={plainBtn} onClick={() => void printPdf()}>
          <Printer className="size-4" />
          Print / Save PDF
        </button>
        {isAdmin && (
          <>
            <button type="button" disabled={resending} className={plainBtn} onClick={() => void handleResendEmail()}>
              <Mail className="size-4" />
              {resending ? "Sending…" : "Resend Email"}
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              onClick={handleWhatsApp}
            >
              <MessageCircle className="size-4" />
              Send on WhatsApp
            </button>
          </>
        )}
      </div>
    </div>
  );
}
