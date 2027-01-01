import { useEffect, useRef, useState } from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { formatDatePK } from "@/lib/utils";
import { plainBtn, primaryBtn } from "@/components/ui";

export interface CertificateViewProps {
  studentName: string;
  courseName: string;
  instructorName?: string;
  startDate: string;
  endDate: string;
  durationLabel: string;
  certificateNo: string;
  issueDate: string;
  showActions?: boolean;
  compact?: boolean;
}

export const CERTIFICATE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Alex+Brush&family=Great+Vibes&family=Outfit:wght@500;600;700;800&family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";

const RIBBON_COLORS = ["#1C9AD6", "#E65D36", "#3D9D68", "#6D4BBF", "#D63384", "#F2A93B"];
const LOGO_PATH = "/century-mark-v4.png";

let cachedLogoDataUrl: string | null = null;
let cachedFontsCss: string | null = null;

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read asset."));
    reader.readAsDataURL(blob);
  });
}

async function getLogoDataUrl(): Promise<string> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  const res = await fetch(LOGO_PATH);
  if (!res.ok) throw new Error("Logo asset could not be loaded.");
  cachedLogoDataUrl = await blobToDataUrl(await res.blob());
  return cachedLogoDataUrl;
}

/** Fetches Google Fonts CSS and inlines all woff2 URLs as base64 data URIs so PNG/SVG export renders exact script fonts. */
async function getEmbeddedFontsCss(): Promise<string> {
  if (cachedFontsCss !== null) return cachedFontsCss;
  try {
    const cssRes = await fetch(CERTIFICATE_FONTS_URL);
    if (!cssRes.ok) return "";
    let css = await cssRes.text();
    const matches = [...new Set(Array.from(css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g), (m) => m[1]!))];
    await Promise.all(
      matches.map(async (url) => {
        const fontRes = await fetch(url);
        if (!fontRes.ok) return;
        const dataUrl = await blobToDataUrl(await fontRes.blob());
        css = css.split(url).join(dataUrl);
      }),
    );
    cachedFontsCss = css;
    return css;
  } catch {
    return "";
  }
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

/** Dynamic stylish left signature based on course instructor (Zain Muqarrab / Syed Faraz Hassan) */
function InstructorSignature({ name }: { name: string }) {
  const isFaraz = /faraz/i.test(name);
  if (isFaraz) {
    return (
      <g transform="rotate(-2.5 330 812)">
        <text
          x="330"
          y="818"
          textAnchor="middle"
          fill="#0F2357"
          fontFamily='"Alex Brush", cursive'
          fontSize={name.length > 16 ? 48 : 54}
          fontWeight="400"
        >
          {name}
        </text>
        <path d="M 205 831 Q 330 824 455 826 Q 330 829 205 833 Z" fill="#0F2357" opacity="0.82" />
      </g>
    );
  }
  return (
    <g transform="rotate(-3.5 330 812)">
      <text
        x="330"
        y="818"
        textAnchor="middle"
        fill="#0E2152"
        fontFamily='"Great Vibes", cursive'
        fontSize={name.length > 16 ? 48 : 58}
        fontWeight="400"
      >
        {name}
      </text>
      <path d="M 205 832 Q 330 822 458 828 Q 330 827 205 834 Z" fill="#0E2152" opacity="0.82" />
      <path d="M 248 836 Q 312 832 372 833 Q 312 835 248 838 Z" fill="#0E2152" opacity="0.45" />
    </g>
  );
}

/** Stylish executive calligraphic signature for Principal Syed Faraz Hassan */
function PrincipalSignature() {
  return (
    <g transform="rotate(-2.5 1070 812)">
      <text
        x="1070"
        y="818"
        textAnchor="middle"
        fill="#0F2357"
        fontFamily='"Alex Brush", cursive'
        fontSize="48"
        fontWeight="400"
      >
        Syed Faraz Hassan
      </text>
      <path d="M 945 831 Q 1068 824 1195 826 Q 1068 829 945 833 Z" fill="#0F2357" opacity="0.82" />
    </g>
  );
}

export function CertificateView({
  studentName,
  courseName,
  instructorName,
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

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.querySelector('link[data-cert-fonts="1"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CERTIFICATE_FONTS_URL;
    link.setAttribute("data-cert-fonts", "1");
    document.head.appendChild(link);
  }, []);

  const safeName = studentName.trim() || "Student Name";
  const safeCourse = courseName.trim() || "Basic Computer Course";
  const safeInstructor = instructorName?.trim() || "Zain Muqarrab";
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
    try {
      await document.fonts?.ready;
    } catch {
      // ignore if fonts API unavailable
    }
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "1400");
    clone.setAttribute("height", "990");
    const [dataUrl, fontsCss] = await Promise.all([getLogoDataUrl(), getEmbeddedFontsCss()]);
    if (fontsCss) {
      const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
      const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
      style.textContent = fontsCss;
      defs.appendChild(style);
      clone.insertBefore(defs, clone.firstChild);
    }
    const imgEl = clone.querySelector("image");
    if (imgEl) {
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
<link rel="stylesheet" href="${CERTIFICATE_FONTS_URL}" />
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
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () {
      setTimeout(function () { window.focus(); window.print(); }, 250);
    });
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

          {/* Left Signature: Dynamic Course Instructor */}
          <InstructorSignature name={safeInstructor} />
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
            {safeInstructor}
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
            Instructor
          </text>

          {/* Right Signature: Principal Syed Faraz Hassan */}
          <PrincipalSignature />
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
            Syed Faraz Hassan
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
