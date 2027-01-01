import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Merges Tailwind classes cleanly so later classes override earlier ones
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Extract video provider & safe embed URL (no share/related-video clutter)
export function parseVideoSource(rawUrl: string | null | undefined): {
  provider: "youtube" | "vimeo" | "drive" | "none";
  youtubeId: string | null;
  embedUrl: string | null;
} {
  const none = { provider: "none", youtubeId: null, embedUrl: null } as const;
  if (!rawUrl) return none;
  const url = rawUrl.trim();
  if (!url) return none;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");

    if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtube-nocookie.com") {
      const [first = "", second = ""] = parsed.pathname.split("/").filter(Boolean);
      const id =
        host === "youtu.be"
          ? first
          : ["embed", "shorts", "live", "v"].includes(first)
            ? second
            : parsed.searchParams.get("v") || "";
      return /^[\w-]{11}$/.test(id)
        ? { provider: "youtube", youtubeId: id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0` }
        : none;
    }

    if (host === "vimeo.com") {
      const id = parsed.pathname.split("/").filter(Boolean).pop() || null;
      return id
        ? { provider: "vimeo", youtubeId: null, embedUrl: `https://player.vimeo.com/video/${id}?dnt=1&title=0&byline=0&portrait=0` }
        : none;
    }

    if (host === "player.vimeo.com") {
      return { provider: "vimeo", youtubeId: null, embedUrl: url };
    }

    if (host === "drive.google.com") {
      const match = parsed.pathname.match(/\/file\/d\/([\w-]+)/);
      if (match?.[1]) {
        return {
          provider: "drive",
          youtubeId: null,
          embedUrl: `https://drive.google.com/file/d/${match[1]}/preview`,
        };
      }
    }
  } catch {
    return none;
  }

  return none;
}

export function toNotesPreviewUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const url = rawUrl.trim();
  if (!url) return null;
  if (/^\/course-materials\/[A-Za-z0-9/_.-]+$/.test(url) && !url.includes("..")) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "drive.google.com") {
      const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (match?.[1]) return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
    return url;
  } catch {
    return null;
  }
}

const PK = "Asia/Karachi";

/** Dates are stored as Pakistan time without a zone: "2026-12-30" or "2026-12-30 18:00:00". */
export function parsePK(value: string): Date {
  const [day, time = "00:00:00"] = value.trim().split(/[ T]/);
  return new Date(`${day}T${time.slice(0, 8)}+05:00`);
}

export function formatDatePK(value: string | null | undefined): string {
  if (!value) return "—";
  const d = parsePK(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: PK });
}

export function formatDateTimePK(value: string | null | undefined): string {
  if (!value) return "—";
  const d = parsePK(value);
  if (Number.isNaN(d.getTime())) return value;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: PK });
  return `${formatDatePK(value)}, ${time}`;
}

/** Today in Pakistan, "2026-12-30". Between midnight and 5 AM the UTC date is still yesterday. */
export function todayPK(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: PK });
}

export function addDaysPK(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Last day of a course of so many months: 28 Dec + 3 months ends on 27 Mar, 1 Jan on 31 Mar. */
export function sessionEnd(start: string, months: number): string {
  const [year = 0, month = 1, day = 1] = start.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0));
  // 30 Nov + 3 months: February has no 30th, so the course ends with the month
  if (day > lastDay.getUTCDate()) return lastDay.toISOString().slice(0, 10);
  return new Date(Date.UTC(year, month - 1 + months, day - 1)).toISOString().slice(0, 10);
}

/**
 * How long to wait before asking the server again whether something has opened.
 * The server decides; a wrong clock on the phone only costs a few minutes.
 */
export function refreshAt(times: (string | null | undefined)[]): number | false {
  const waits = times.filter(Boolean).map((t) => parsePK(t!).getTime() - Date.now() + 1500);
  if (waits.length === 0) return false;
  return Math.min(Math.max(Math.min(...waits), 15_000), 5 * 60_000);
}

/** What to tell the person when a request failed. Codes in capitals are for the program. */
export function errorText(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  if (message === "UNAUTHORIZED") return "Please sign in again.";
  if (message === "FORBIDDEN") return "You are not allowed to do this.";
  if (message === "NOT_STARTED") return "This opens when your batch starts.";
  if (message === "PAYMENT_REQUIRED") return "This opens after your batch payment is approved.";
  if (message === "FEE_DUE") return "This week opens after your monthly fee is paid. Open Fee Status to send your payment.";
  if (message === "DB_NOT_READY") return "The server is still starting up. Please try again in a few seconds.";
  const isTransport =
    err instanceof TypeError ||
    /^(Failed to fetch|NetworkError|Load failed|Unexpected token)/i.test(message);
  if (!message || message === "SERVER_ERROR" || message.length > 160 || isTransport) {
    return fallback;
  }
  return message;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Validates extension and size before submission. Large images can be shrunk up to 15 MB raw. */
export function validateUploadFile(file: File, allowedExts: readonly string[]): string | null {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!allowedExts.includes(ext)) {
    return `File type ".${ext || "unknown"}" is not allowed. Accepted: ${allowedExts.join(", ").toUpperCase()}.`;
  }
  const isShrinkableImage = file.type.startsWith("image/") && !/heic|heif/i.test(file.type) && ext !== "heic";
  const maxRaw = isShrinkableImage ? 15 * 1024 * 1024 : 4 * 1024 * 1024;
  if (file.size > maxRaw) {
    return isShrinkableImage
      ? `Image is too large (${formatFileSize(file.size)}). Max 15 MB before compression.`
      : `File is too large (${formatFileSize(file.size)}). The limit is 4 MB.`;
  }
  return null;
}

/** Shrinks large camera photos client-side before upload so slow connections succeed quickly. */
export async function shrinkImage(file: File, maxDim = 1600): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 500_000 || typeof createImageBitmap !== "function") {
    return file;
  }
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    let blob: Blob | null = null;
    if (typeof OffscreenCanvas !== "undefined") {
      const c = new OffscreenCanvas(w, h);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, w, h);
        blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.8 });
      }
    } else if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, w, h);
        blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.8));
      }
    }
    bmp.close?.();
    if (!blob || blob.size >= file.size) return file;
    const nextName = file.name.replace(/\.[^.]+$/, ".jpg");
    return new File([blob], nextName === file.name ? `${file.name}.jpg` : nextName, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Reads a chosen file for upload, shrinking large images automatically. Returns the actual name (e.g. .jpg after shrinking). */
export async function readFile(file: File): Promise<{ name: string; data: string }> {
  const ready = await shrinkImage(file);
  if (ready.size > 4 * 1024 * 1024) {
    throw new Error(`The file is too large (${formatFileSize(ready.size)}). The limit is 4 MB.`);
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(ready);
  });
  return { name: ready.name, data };
}

/** Saves a file that came from the server on this device. */
export async function saveFile(file: { name: string; data: string }) {
  const [head = "", body = ""] = file.data.split(",");
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  const type = /^data:([^;]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function formatCurrencyPKR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `Rs. ${num.toLocaleString("en-PK")}`;
}

export function formatFeePKR(
  amount: number | string | null | undefined,
  period?: "monthly" | "total" | string | null,
): string {
  const num = Number(amount ?? 0);
  if (num <= 0) return "Free";
  return period === "monthly" ? `${formatCurrencyPKR(num)} / month` : formatCurrencyPKR(num);
}

export function initials(name: string | null | undefined): string {
  if (!name) return "TC";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** "Graphic Design", or "Photoshop, Graphic Design" when a course has more than one subject. */
export function courseName(subject: string, course: string): string {
  return subject === course ? course : `${subject}, ${course}`;
}
