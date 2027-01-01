import fs from "node:fs/promises";
import path from "node:path";
import { SESSION_COOKIE, getSessionUserFromToken } from "./auth";
import { dbQuery } from "./db";
import { ownStudentIds, studentClasses, taughtClassIds, weekTimes } from "./access";

const MATERIALS_ROOT = path.resolve(
  process.env["MATERIALS_DIR"] || path.join(process.cwd(), "private"),
  "course-materials",
);

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain; charset=utf-8",
};

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Serves files from private/course-materials/ only to signed-in users authorized
 * to access the corresponding course resource (payment confirmed + week unlocked).
 */
export async function handleCourseMaterial(request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const token = readCookie(request, SESSION_COOKIE);
  if (!token) {
    return new Response("Sign in required to access course materials.", { status: 401 });
  }
  const user = await getSessionUserFromToken(token);
  if (!user) {
    return new Response("Sign in required to access course materials.", { status: 401 });
  }

  let urlPath: string;
  try {
    urlPath = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return new Response("Invalid file path.", { status: 400 });
  }
  const rel = urlPath.replace(/^\/course-materials\//, "");
  if (!rel || rel.includes("..") || rel.includes("\\") || !/^[A-Za-z0-9/_.-]+$/.test(rel)) {
    return new Response("Invalid file path.", { status: 400 });
  }

  const resolved = path.resolve(MATERIALS_ROOT, rel);
  if (!resolved.startsWith(MATERIALS_ROOT + path.sep)) {
    return new Response("Forbidden.", { status: 403 });
  }

  const dbUrl = `/course-materials/${rel}`;
  const [resource] = await dbQuery<{ class_id: number; week_no: number | null; file_id: number | null }>(
    `SELECT s.class_id, w.week_no, r.file_id
     FROM course_resources r
     JOIN subjects s ON s.id = r.subject_id
     LEFT JOIN course_weeks w ON w.id = r.week_id
     WHERE r.file_url = ?
     LIMIT 1`,
    [dbUrl],
  );

  if (user.role !== "admin") {
    if (!resource) {
      return new Response("Resource not found.", { status: 404 });
    }
    if (user.role === "teacher") {
      const taught = (await taughtClassIds(user)) ?? [];
      if (!taught.includes(resource.class_id)) {
        return new Response("Forbidden.", { status: 403 });
      }
    } else {
      const studentIds = (await ownStudentIds(user)) ?? [];
      const access = await studentClasses(studentIds);
      const timing = weekTimes(access, resource.class_id, resource.week_no);
      if (!timing.open) {
        if (timing.feeLocked) {
          return new Response("This material opens after your monthly fee is paid. See Fee Status in the LMS.", {
            status: 403,
          });
        }
        return new Response("This material is locked until your payment is confirmed and the week opens.", {
          status: 403,
        });
      }
    }
  }

  // Primary: serve directly from MySQL stored_files (so PDFs do not need to live in git/public repo)
  if (resource?.file_id) {
    const [stored] = await dbQuery<{ file_name: string; mime_type: string; content: Buffer }>(
      "SELECT file_name, mime_type, content FROM stored_files WHERE id = ? LIMIT 1",
      [resource.file_id],
    );
    if (stored) {
      return new Response(request.method === "HEAD" ? null : new Uint8Array(stored.content), {
        status: 200,
        headers: {
          "Content-Type": stored.mime_type || "application/octet-stream",
          "Content-Length": String(stored.content.byteLength),
          "Content-Disposition": `inline; filename="${stored.file_name.replace(/"/g, "")}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }
  }

  // Fallback during transition: read from private/course-materials on disk
  let data: Buffer;
  try {
    data = await fs.readFile(resolved);
  } catch {
    return new Response("File not found.", { status: 404 });
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
  const fileName = path.basename(resolved);
  return new Response(request.method === "HEAD" ? null : new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `inline; filename="${fileName.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
