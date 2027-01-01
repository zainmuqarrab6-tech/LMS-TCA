import type mysql from "mysql2/promise";
import type { UploadedFile } from "../input";
import { dbExec, dbQuery } from "./db";

type TxRunner = Pick<mysql.Pool, "execute"> | null;

/** Saves a validated uploaded file as binary LONGBLOB in stored_files and returns its id. */
export async function saveStoredFile(file: UploadedFile, tx: TxRunner = null): Promise<number> {
  const comma = file.data.indexOf(",");
  const base64 = comma >= 0 ? file.data.slice(comma + 1) : file.data;
  const content = Buffer.from(base64, "base64");
  const res = await dbExec(
    "INSERT INTO stored_files (file_name, mime_type, size_bytes, content) VALUES (?, ?, ?, ?)",
    [file.name, file.mime, content.length, content as unknown as string],
    tx,
  );
  return res.insertId;
}

/** Reads a stored binary file as a data URL suitable for browser download. */
export async function readStoredFile(
  fileId: number,
): Promise<{ name: string; data: string } | null> {
  const [row] = await dbQuery<{
    file_name: string;
    mime_type: string;
    content: Buffer | Uint8Array | string;
  }>("SELECT file_name, mime_type, content FROM stored_files WHERE id = ? LIMIT 1", [fileId]);
  if (!row) return null;
  const buf = Buffer.isBuffer(row.content)
    ? row.content
    : row.content instanceof Uint8Array
      ? Buffer.from(row.content)
      : Buffer.from(String(row.content), "latin1");
  return {
    name: row.file_name || "file",
    data: `data:${row.mime_type || "application/octet-stream"};base64,${buf.toString("base64")}`,
  };
}

/** Deletes a stored file row if present. */
export async function deleteStoredFile(fileId: number, tx: TxRunner = null): Promise<void> {
  await dbExec("DELETE FROM stored_files WHERE id = ?", [fileId], tx);
}
