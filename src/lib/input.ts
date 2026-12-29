/** Checks on what a form sends. Each throws a sentence the person can read. */

const fail = (message: string): never => {
  throw new Error(message);
};

export function text(value: unknown, label: string, max: number): string {
  const s = String(value ?? "").trim();
  if (!s) fail(`Please write ${label}.`);
  if (s.length > max) fail(`${label} is too long (at most ${max} letters).`);
  return s;
}

export function optionalText(value: unknown, label: string, max: number): string | null {
  return String(value ?? "").trim() ? text(value, label, max) : null;
}

export function id(value: unknown, label: string): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fail(`Please choose ${label}.`);
}

export function number(value: unknown, label: string, min: number, max: number): number {
  const n = value === "" || value === null || value === undefined ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    fail(`${label} must be between ${min} and ${max}.`);
  }
  return n;
}

export function whole(value: unknown, label: string, min: number, max: number): number {
  const n = number(value, label, min, max);
  return Number.isInteger(n) ? n : fail(`${label} must be a whole number.`);
}

export function oneOf<T extends string>(value: unknown, label: string, allowed: readonly T[]): T {
  return allowed.includes(value as T) ? (value as T) : fail(`Please choose ${label}.`);
}

/** "2026-12-30" */
export function date(value: unknown, label: string): string {
  const s = String(value ?? "");
  const d = new Date(`${s}T00:00:00Z`);
  const ok =
    /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  return ok ? s : fail(`${label} is not a correct date.`);
}

/** "16:30" */
export function time(value: unknown, label: string): string {
  const s = String(value ?? "").slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fail(`${label} is not a correct time.`);
}

/** "2026-12-30T18:00" from the browser to "2026-12-30 18:00:00" */
export function dateTime(value: unknown, label: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(
    String(value ?? ""),
  );
  if (!match) return fail(`${label} is not a correct date and time.`);
  return `${date(match[1], label)} ${match[2]}:${match[3]}:00`;
}

export function email(value: unknown): string {
  const s = text(value, "the e-mail address", 160).toLowerCase();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s) ? s : fail("The e-mail address is not correct.");
}

/** Passwords that were printed in the first version of this project: anybody could know them. */
export const PUBLISHED_PASSWORDS = ["Academy123!", "Teacher123!", "Student123!", "Parent123!", "ChangeMe123!"];

export function password(value: unknown): string {
  const s = String(value ?? "");
  if (s.length < 8) fail("The password must have at least 8 letters.");
  if (s.length > 200) fail("The password is too long.");
  if (PUBLISHED_PASSWORDS.includes(s)) fail("Please choose another password.");
  return s;
}

/** Only ordinary web links: "javascript:" and the like would run in the reader's browser. */
export function webLink(value: unknown, label: string): string | null {
  let s = String(value ?? "").trim();
  if (!s) return null;
  if (/^\/course-materials\/[A-Za-z0-9/_.-]+$/.test(s) && !s.includes("..")) {
    if (s.length > 500) fail(`${label} is too long.`);
    return s;
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return fail(`${label} is not a correct link.`);
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) {
    fail(`${label} is not a correct link.`);
  }
  if (s.length > 500) fail(`${label} is too long.`);
  return s;
}

const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  txt: "text/plain",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
};
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export interface UploadedFile {
  name: string;
  mime: string;
  data: string;
}

/** An uploaded file as a data URL. Its type comes from the file name, never from the sender. */
export function file(name: unknown, dataUrl: unknown): UploadedFile | null {
  if (!dataUrl) return null;
  const cleanName = text(name, "the file name", 255).replace(/[\\/\r\n]/g, "_");
  const mime = FILE_TYPES[cleanName.split(".").pop()!.toLowerCase()];
  if (!mime) return fail("This file type is not allowed. Use PDF, Word, Excel, PowerPoint, ZIP, text or a photo.");
  const match = /^data:[^,]*;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl));
  if (!match) return fail("The file could not be read. Please choose it again.");
  if ((match[1]!.length * 3) / 4 > MAX_FILE_BYTES + 2) fail("The file is too large. The limit is 4 MB.");
  return { name: cleanName, mime, data: `data:${mime};base64,${match[1]}` };
}
