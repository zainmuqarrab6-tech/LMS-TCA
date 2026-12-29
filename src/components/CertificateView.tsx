import { useRef, useState } from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { formatDatePK } from "@/lib/utils";
import { plainBtn, primaryBtn } from "@/components/ui";

export interface CertificateViewProps {
  studentName: string;
  courseName: string;
  startDate: string;
  endDate: string;
  durationLabel: string;
  certificateNo: string;
  issueDate: string;
  showActions?: boolean;
  compact?: boolean;
}

const RIBBON_COLORS = ["#1C9AD6", "#E65D36", "#3D9D68", "#6D4BBF", "#D63384", "#F2A93B"];
const LOGO_PATH = "/century-mark-v4.png";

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

function slugifyFilePart(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "student"
  );
}

/** Graceful multi-stroke calligraphic signature for Zain Muqarrab */
function ZainMuqarrabSignature() {
  return (
    <g
      transform="translate(182, 744) scale(1.02)"
      fill="none"
      stroke="#10224D"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Expressive Capital Z */}
      <path d="M 10 28 C 24 14, 52 10, 62 18 C 68 23, 56 34, 42 46 C 28 58, 12 72, 8 79 C 18 76, 40 72, 62 71" strokeWidth="3.0" />
      {/* Diagonal crossbar flourish inside Z */}
      <path d="M 22 46 C 34 43, 46 41, 56 41" strokeWidth="2.1" opacity="0.9" />
      {/* Cursive "ain" flowing stroke */}
      <path
        d="M 60 66 C 55 60, 48 64, 50 71 C 52 76, 61 73, 64 65 C 65 69, 68 74, 74 71 C 79 68, 82 61, 83 56 C 82 63, 83 71, 89 70 C 95 69, 98 61, 102 58 C 103 63, 103 70, 108 69 C 113 68, 117 59, 121 57 C 122 63, 125 71, 134 68"
        strokeWidth="2.2"
      />
      {/* Dot over 'i' */}
      <path d="M 85 45 C 86 44, 87.5 44, 88 45.5" strokeWidth="2.8" />
      {/* Sweeping Capital M */}
      <path
        d="M 142 74 C 145 50, 152 24, 158 17 C 162 13, 165 36, 168 54 C 174 38, 184 19, 191 18 C 197 17, 196 48, 198 68 C 199 74, 205 74, 211 66"
        strokeWidth="2.8"
      />
      {/* Cursive "uqarrab" ending in a clean executive tail */}
      <path
        d="M 210 61 C 210 69, 217 72, 223 64 C 226 60, 228 57, 229 66 C 231 73, 238 69, 241 62 C 238 60, 235 66, 239 71 C 243 74, 249 69, 250 61 C 249 68, 246 82, 244 90 C 248 79, 253 66, 260 60 C 263 58, 266 64, 271 61 C 276 58, 279 56, 282 63 C 285 69, 292 67, 296 58 C 294 61, 292 66, 296 68 C 301 70, 309 62, 315 51 C 319 42, 321 34, 320 34 C 316 40, 312 56, 315 65 C 318 71, 327 65, 332 58"
        strokeWidth="2.1"
      />
      {/* Dynamic underline flourish */}
      <path
        d="M 24 89 C 98 81, 208 77, 324 79 C 334 79, 338 80, 330 82"
        strokeWidth="2.0"
        opacity="0.88"
      />
    </g>
  );
}

/** Graceful multi-stroke calligraphic signature for Principal Faraz Hassan */
function FarazHassanSignature() {
  return (
    <g
      transform="translate(928, 744) scale(1.02)"
      fill="none"
      stroke="#10224D"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Sweeping Capital F */}
      <path
        d="M 22 25 C 40 13, 74 9, 86 15 C 90 17, 78 21, 60 24"
        strokeWidth="2.9"
      />
      <path
        d="M 52 21 C 44 40, 34 64, 27 81 C 24 87, 17 85, 21 77"
        strokeWidth="2.9"
      />
      <path d="M 32 50 C 44 46, 62 43, 72 44" strokeWidth="2.3" />
      {/* Cursive "araz" flowing stroke */}
      <path
        d="M 62 66 C 57 60, 50 66, 54 72 C 58 76, 66 71, 69 63 C 71 69, 76 72, 82 64 C 86 58, 90 56, 93 63 C 96 69, 103 68, 108 61 C 105 60, 102 66, 107 71 C 111 73, 118 66, 121 60 C 127 58, 134 57, 137 60 C 138 63, 128 70, 123 76 C 120 79, 128 78, 139 74"
        strokeWidth="2.15"
      />
      {/* Refined Capital H */}
      <path
        d="M 164 21 C 160 40, 155 60, 152 78"
        strokeWidth="2.9"
      />
      <path
        d="M 192 18 C 189 37, 184 59, 181 77 C 182 72, 188 64, 194 64"
        strokeWidth="2.8"
      />
      <path
        d="M 148 51 C 164 46, 186 43, 206 42"
        strokeWidth="2.3"
      />
      {/* Cursive "assan" ending in an upward executive flourish */}
      <path
        d="M 199 63 C 195 59, 189 65, 193 71 C 197 75, 204 69, 207 62 C 209 68, 215 72, 222 65 C 226 60, 229 56, 232 63 C 235 70, 241 69, 245 61 C 248 57, 252 60, 256 64 C 260 69, 267 66, 271 58 C 268 59, 265 65, 269 69 C 274 72, 281 64, 286 58 C 287 64, 289 70, 294 67 C 300 63, 304 56, 309 57 C 312 58, 314 66, 323 64 C 330 62, 336 55, 342 49"
        strokeWidth="2.1"
      />
      {/* Subtle signature underline sweep */}
      <path
        d="M 48 89 C 122 81, 226 78, 336 77 C 344 77, 347 78, 340 80"
        strokeWidth="1.95"
        opacity="0.88"
      />
    </g>
  );
}

export function CertificateView({
  studentName,
  courseName,
  startDate,
  endDate,
  durationLabel,
  certificateNo,
  issueDate,
  showActions = false,
  compact = false,
}: CertificateViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const safeName = studentName.trim() || "Student Name";
  const safeCourse = courseName.trim() || "Computer Basics";
  const safeCertNo = certificateNo.trim() || "TCA-CERT-2027-0001";
  const safeDuration = durationLabel.trim() || "12 weeks";
  const formattedStart = startDate ? formatDatePK(startDate) : "—";
  const formattedEnd = endDate ? formatDatePK(endDate) : "—";
  const formattedIssue = issueDate ? formatDatePK(issueDate) : "—";

  const nameFontSize = safeName.length > 32 ? 32 : safeName.length > 26 ? 36 : safeName.length > 20 ? 40 : 44;
  const courseLineText =
    startDate && endDate && startDate !== endDate
      ? `(${safeDuration} • ${formattedStart} to ${formattedEnd}, online at lms.thecenturyacademy.com).`
      : `(${safeDuration}, online at lms.thecenturyacademy.com).`;

  async function serializeWithEmbeddedLogo(): Promise<string> {
    if (!svgRef.current) throw new Error("Certificate graphic not ready.");
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "1400");
    clone.setAttribute("height", "990");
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
      const serialized = await serializeWithEmbeddedLogo();
      const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        const img = new Image();
        img.decoding = "async";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not render certificate image."));
          img.src = blobUrl;
        });
        const width = 2400;
        const height = 1697;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");
        ctx.fillStyle = "#FAF7F0";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png", 1),
        );
        if (!pngBlob) throw new Error("Could not generate PNG.");
        const dlUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement("a");
        a.href = dlUrl;
        a.download = `${slugifyFilePart(safeCertNo)}-${slugifyFilePart(safeName)}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
        toast.success("Certificate PNG downloaded!");
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export PNG.");
    } finally {
      setExporting(false);
    }
  }

  async function printPdf() {
    setExporting(true);
    try {
      const serialized = await serializeWithEmbeddedLogo();
      const win = window.open("", "_blank", "width=1200,height=850");
      if (!win) {
        toast.error("Please allow popups to print or save as PDF.");
        return;
      }
      const title = `${safeCertNo} — ${safeName}`;
      win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title.replace(/[<>&"]/g, "")}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; background: #FAF7F0; display: flex; align-items: center; justify-content: center; }
  svg { width: 100vw; height: 100vh; max-width: 100%; max-height: 100%; display: block; }
  @media print {
    html, body { width: 297mm; height: 210mm; }
    svg { width: 297mm; height: 210mm; }
  }
</style>
</head>
<body>
${serialized}
<script>
  window.addEventListener("load", function () {
    setTimeout(function () { window.focus(); window.print(); }, 450);
  });
</script>
</body>
</html>`);
      win.document.close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open PDF print view.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        className={`w-full overflow-hidden rounded-xl border border-border bg-[#FAF7F0] shadow-md ${
          compact ? "" : "mx-auto max-w-5xl"
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1400 990"
          xmlns="http://www.w3.org/2000/svg"
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`Certificate of Completion for ${safeName} — ${safeCourse}`}
        >
          {/* Warm cream paper canvas */}
          <rect x="0" y="0" width="1400" height="990" fill="#FAF7F0" />

          {/* Outer dark navy frame */}
          <rect
            x="42"
            y="42"
            width="1316"
            height="906"
            fill="none"
            stroke="#0D1B3E"
            strokeWidth="6"
          />

          {/* Top 6-segment color ribbon bar */}
          {RIBBON_COLORS.map((color, idx) => (
            <rect
              key={color}
              x={39 + idx * (1322 / 6)}
              y="32"
              width={1322 / 6 + 0.5}
              height="16"
              fill={color}
            />
          ))}

          {/* Fine inner gold border */}
          <rect
            x="54"
            y="52"
            width="1292"
            height="886"
            fill="none"
            stroke="#E5A93B"
            strokeWidth="2.2"
          />

          {/* Academy crest emblem */}
          <image
            href={LOGO_PATH}
            x="625"
            y="92"
            width="150"
            height="150"
            preserveAspectRatio="xMidYMid meet"
          />

          {/* Academy Title */}
          <text
            x="700"
            y="296"
            textAnchor="middle"
            fill="#162244"
            fontFamily='"Playfair Display", Georgia, "Times New Roman", serif'
            fontSize="44"
            fontWeight="500"
          >
            The Century Academy
          </text>

          {/* Subtitle */}
          <text
            x="700"
            y="342"
            textAnchor="middle"
            fill="#2C364E"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="15"
            fontWeight="600"
            letterSpacing="6.5"
          >
            OF SCIENCE COMMERCE &amp; ARTS
          </text>

          {/* Main Heading */}
          <text
            x="700"
            y="424"
            textAnchor="middle"
            fill="#131F40"
            fontFamily='"Outfit", "Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="52"
            fontWeight="800"
            letterSpacing="2.5"
          >
            CERTIFICATE OF COMPLETION
          </text>

          {/* Intro line */}
          <text
            x="700"
            y="494"
            textAnchor="middle"
            fill="#25304A"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="22"
            fontWeight="400"
          >
            This is to certify that
          </text>

          {/* Student Name */}
          <text
            x="700"
            y="568"
            textAnchor="middle"
            fill="#0D1B3E"
            fontFamily='"Playfair Display", Georgia, "Times New Roman", serif'
            fontSize={nameFontSize}
            fontWeight="700"
          >
            {safeName}
          </text>
          <line x1="340" y1="586" x2="1060" y2="586" stroke="#162244" strokeWidth="2.2" />

          {/* Course completion sentence */}
          <text
            x="700"
            y="638"
            textAnchor="middle"
            fill="#1F2A44"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="22"
            fontWeight="400"
          >
            has successfully completed the{" "}
            <tspan fill="#3A5BB8" fontWeight="700">
              {safeCourse}
            </tspan>{" "}
            course
          </text>

          {/* Duration & Date range line */}
          <text
            x="700"
            y="672"
            textAnchor="middle"
            fill="#2E3A54"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="19"
            fontWeight="400"
          >
            {courseLineText}
          </text>

          {/* Certificate No & Issue Date */}
          <text
            x="700"
            y="728"
            textAnchor="middle"
            fill="#222E4A"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="17.5"
            fontWeight="500"
          >
            <tspan>Certificate No: </tspan>
            <tspan fill="#0D1B3E" fontWeight="700" textDecoration="underline">
              {safeCertNo}
            </tspan>
            <tspan dx="38">Date: </tspan>
            <tspan fill="#0D1B3E" fontWeight="700" textDecoration="underline">
              {formattedIssue}
            </tspan>
          </text>

          {/* Left Signature: Zain Muqarrab */}
          <ZainMuqarrabSignature />
          <line x1="160" y1="844" x2="500" y2="844" stroke="#162244" strokeWidth="2" />
          <text
            x="330"
            y="873"
            textAnchor="middle"
            fill="#0D1B3E"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="17"
            fontWeight="700"
          >
            Zain Muqarrab
          </text>
          <text
            x="330"
            y="895"
            textAnchor="middle"
            fill="#334155"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="14"
            fontWeight="500"
          >
            Director / Instructor
          </text>

          {/* Right Signature: Faraz Hassan */}
          <FarazHassanSignature />
          <line x1="900" y1="844" x2="1240" y2="844" stroke="#162244" strokeWidth="2" />
          <text
            x="1070"
            y="873"
            textAnchor="middle"
            fill="#0D1B3E"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="17"
            fontWeight="700"
          >
            Faraz Hassan
          </text>
          <text
            x="1070"
            y="895"
            textAnchor="middle"
            fill="#334155"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="14"
            fontWeight="500"
          >
            Principal
          </text>

          {/* Bottom website URL */}
          <text
            x="700"
            y="916"
            textAnchor="middle"
            fill="#475569"
            fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
            fontSize="15"
            fontWeight="500"
          >
            thecenturyacademy.com
          </text>
        </svg>
      </div>

      {showActions && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button type="button" disabled={exporting} className={primaryBtn} onClick={() => void downloadPng()}>
            <Download className="size-4" />
            {exporting ? "Preparing…" : "Download PNG (High-Res)"}
          </button>
          <button type="button" disabled={exporting} className={plainBtn} onClick={() => void printPdf()}>
            <Printer className="size-4" />
            Print / Save as PDF (A4)
          </button>
        </div>
      )}
    </div>
  );
}
