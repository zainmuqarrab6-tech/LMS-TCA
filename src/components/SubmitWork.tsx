import { useState } from "react";
import { Upload } from "lucide-react";
import { Field, areaCls, inputCls, primaryBtn, save } from "@/components/ui";
import { submitAssignmentFn } from "@/lib/lms-fns";
import { formatFileSize, readFile, validateUploadFile } from "@/lib/utils";
import type { AssignmentSubmission } from "@/lib/types";

const ALLOWED_SUBMISSION_EXTS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "zip",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
] as const;

/** The form with which a student hands in work, or changes it until it is marked. */
export function SubmitWork({
  assignmentId,
  submission,
  onDone,
}: {
  assignmentId: number;
  submission: AssignmentSubmission | null;
  onDone: () => Promise<void>;
}) {
  const [answer, setAnswer] = useState(submission?.answerText ?? "");
  const [link, setLink] = useState(submission?.submissionUrl ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      setFileError(null);
      return;
    }
    const err = validateUploadFile(picked, ALLOWED_SUBMISSION_EXTS);
    if (err) {
      setFile(null);
      setFileError(err);
      e.target.value = "";
      return;
    }
    setFileError(null);
    setFile(picked);
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (fileError) return;
        setBusy(true);
        const ok = await save(
          async () => {
            const uploaded = file ? await readFile(file) : null;
            return submitAssignmentFn({
              data: {
                assignmentId,
                answerText: answer,
                submissionUrl: link,
                fileName: uploaded?.name ?? null,
                fileData: uploaded?.data ?? null,
              },
            });
          },
          "Your work is handed in.",
          "Your work could not be sent. Please try again.",
        );
        if (ok) await onDone();
        setBusy(false);
      }}
    >
      <Field label="Your answer">
        <textarea rows={4} className={areaCls} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      </Field>
      <div className="space-y-1.5">
        <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-border bg-slate-50 px-4 py-2 text-sm font-semibold text-academy-navy focus-within:border-academy-royal">
          <Upload className="size-4 shrink-0 text-academy-blue" />
          <span className="min-w-0 break-all">
            {file
              ? `${file.name} (${formatFileSize(file.size)})`
              : submission?.submissionFileName
                ? `Sent: ${submission.submissionFileName}`
                : "Choose a file, ZIP or photo (at most 4 MB; photos auto-compressed)"}
          </span>
          <input
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,image/*"
            className="sr-only"
            aria-invalid={Boolean(fileError)}
            onChange={handleFileChange}
          />
        </label>
        {fileError && (
          <p role="alert" className="text-xs font-semibold text-rose-700">
            {fileError}
          </p>
        )}
      </div>
      <Field label="Link, for example Google Drive (optional)">
        <input inputMode="url" className={inputCls} value={link} onChange={(e) => setLink(e.target.value)} />
      </Field>
      <button type="submit" disabled={busy || Boolean(fileError)} className={`${primaryBtn} w-full sm:w-auto`}>
        {busy ? "Sending…" : submission ? "Save changes" : "Hand in"}
      </button>
    </form>
  );
}
