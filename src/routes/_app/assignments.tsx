import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Download, ExternalLink, Plus, Send, Trash2 } from "lucide-react";
import { WeekSelect } from "@/components/WeekSelect";
import { SubmitWork } from "@/components/SubmitWork";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import {
  createAssignmentFn,
  deleteAssignmentFn,
  getAssignmentsFn,
  getSubjectsFn,
  getSubmissionFileFn,
  getSubmissionsFn,
  gradeSubmissionFn,
} from "@/lib/lms-fns";
import { courseName, formatDateTimePK, saveFile } from "@/lib/utils";
import type { AssignmentItem, AssignmentSubmission } from "@/lib/types";

export const Route = createFileRoute("/_app/assignments")({
  component: AssignmentsPage,
});

function AssignmentsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<AssignmentItem | null>(null);
  const list = useQuery({ queryKey: ["assignments"], queryFn: () => getAssignmentsFn() });

  return (
    <div className="space-y-6">
      <PageTitle title="Assignments & Homework" note="Hand in work here and see marks and feedback.">
        {canManage && !creating && (
          <button type="button" className={primaryBtn} onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New assignment
          </button>
        )}
      </PageTitle>
      {creating && <AssignmentForm onClose={() => setCreating(false)} />}

      {!list.data?.length ? (
        <div className="lms-card">
          <ListState query={list} empty="No assignments yet." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.data.map((a) => (
            <article key={a.id} className="lms-card min-w-0 space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                    {courseName(a.subjectName, a.className)}
                  </p>
                  <h3 className="mt-0.5 break-words font-display text-lg font-bold text-academy-navy">{a.title}</h3>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                  {a.maxMarks} marks
                </span>
              </div>
              <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{a.instructions}</p>
              <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-xs text-slate-600">
                <span>
                  {a.weekNo ? `Week ${a.weekNo}` : ""}
                  {a.weekNo && a.dueDate ? ", " : ""}
                  {a.dueDate ? `${a.weekNo ? "hand in before" : "Due:"} ${formatDateTimePK(a.dueDate)}` : ""}
                </span>
                <span>By {a.teacherName}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {a.attachmentUrl && (
                  <a href={a.attachmentUrl} target="_blank" rel="noreferrer" className={plainBtn}>
                    Worksheet <ExternalLink className="size-4" />
                  </a>
                )}
                {canManage && (
                  <button type="button" className={primaryBtn} onClick={() => setSelected(a)}>
                    <ClipboardList className="size-4" /> Handed in ({a.submissionCount ?? 0})
                  </button>
                )}
                {canManage && !a.submissionCount && (
                  <button
                    type="button"
                    className={dangerBtn}
                    aria-label={`Delete ${a.title}`}
                    onClick={async () => {
                      if (!window.confirm(`Delete the assignment "${a.title}"?`)) return;
                      await save(() => deleteAssignmentFn({ data: { id: a.id } }), "Assignment deleted.", "It could not be deleted.");
                      await queryClient.invalidateQueries({ queryKey: ["assignments"] });
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
                {user.role === "student" && a.mySubmission && (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="size-4" />
                    {a.mySubmission.status === "graded" ? `Marks: ${a.mySubmission.marksObtained} / ${a.maxMarks}` : "Handed in"}
                  </span>
                )}
                {user.role === "student" && a.closed && !a.mySubmission && (
                  <span className="inline-flex min-h-11 items-center rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700">
                    This week is over, closed
                  </span>
                )}
                {user.role === "student" && !a.closed && a.mySubmission?.status !== "graded" && (
                  <button type="button" className={a.mySubmission ? plainBtn : primaryBtn} onClick={() => setSelected(a)}>
                    <Send className="size-4" /> {a.mySubmission ? "Change" : "Hand in"}
                  </button>
                )}
                {user.role === "parent" && (
                  <p className="text-xs font-semibold text-slate-700">
                    {a.children?.length
                      ? a.children.map((c) => `${c.studentName}: ${c.result}`).join(", ")
                      : "Not handed in yet"}
                  </p>
                )}
              </div>
              {a.mySubmission?.feedback && (
                <p className="break-words rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                  <strong>Teacher:</strong> {a.mySubmission.feedback}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          {canManage ? (
            <Submissions assignment={selected} />
          ) : (
            <SubmitWork
              assignmentId={selected.id}
              submission={selected.mySubmission ?? null}
              onDone={async () => {
                await queryClient.invalidateQueries({ queryKey: ["assignments"] });
                setSelected(null);
              }}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function Submissions({ assignment }: { assignment: AssignmentItem }) {
  const list = useQuery({
    queryKey: ["submissions", assignment.id],
    queryFn: () => getSubmissionsFn({ data: { assignmentId: assignment.id } }),
  });
  if (!list.data?.length) return <ListState query={list} empty="Nobody has handed in work yet." />;
  return (
    <ul className="space-y-3">
      {list.data.map((s) => (
        <SubmissionCard key={s.id} submission={s} assignment={assignment} />
      ))}
    </ul>
  );
}

function SubmissionCard({ submission: s, assignment }: { submission: AssignmentSubmission; assignment: AssignmentItem }) {
  const queryClient = useQueryClient();
  const [marks, setMarks] = useState(s.marksObtained === null ? "" : String(s.marksObtained));
  const [feedback, setFeedback] = useState(s.feedback ?? "");
  const [busy, setBusy] = useState(false);
  const late = assignment.dueDate !== null && s.submittedAt > assignment.dueDate;
  return (
    <li className="space-y-3 rounded-xl border border-border p-3">
      <div>
        <p className="break-words text-sm font-semibold text-academy-navy">
          {s.studentName} {s.rollNo ? `(${s.rollNo})` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDateTimePK(s.submittedAt)}
          {late && <strong className="text-rose-700"> (late)</strong>}
          {s.status === "graded" && <strong className="text-emerald-700"> (marked)</strong>}
        </p>
      </div>
      {s.answerText && <p className="whitespace-pre-line break-words text-sm text-slate-700">{s.answerText}</p>}
      <div className="flex flex-wrap gap-2">
        {s.submissionFileName && (
          <button
            type="button"
            className={`${plainBtn} max-w-full`}
            onClick={() =>
              save(
                async () => saveFile(await getSubmissionFileFn({ data: { submissionId: s.id } })),
                null,
                "The file could not be loaded.",
              )
            }
          >
            <Download className="size-4 shrink-0" /> <span className="truncate">{s.submissionFileName}</span>
          </button>
        )}
        {s.submissionUrl && (
          <a href={s.submissionUrl} target="_blank" rel="noreferrer" className={plainBtn}>
            Open link <ExternalLink className="size-4" />
          </a>
        )}
      </div>
      <form
        className="grid gap-2 sm:grid-cols-[7rem_1fr_auto] sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await save(
            () => gradeSubmissionFn({ data: { submissionId: s.id, marksObtained: Number(marks), feedback } }),
            "Marks saved.",
            "The marks could not be saved.",
          );
          await queryClient.invalidateQueries({ queryKey: ["submissions", assignment.id] });
          setBusy(false);
        }}
      >
        <Field label={`Marks of ${assignment.maxMarks}`}>
          <input required type="number" min={0} max={assignment.maxMarks} step="0.5" className={inputCls} value={marks} onChange={(e) => setMarks(e.target.value)} />
        </Field>
        <Field label="Feedback">
          <input className={inputCls} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </Field>
        <button type="submit" disabled={busy} className={primaryBtn}>
          Save
        </button>
      </form>
    </li>
  );
}

function AssignmentForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ subjectId: "", weekId: "", title: "", instructions: "", attachmentUrl: "", dueDate: "", maxMarks: "20" });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  return (
    <form
      className="lms-card grid gap-4 p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () => createAssignmentFn({ data: { ...form, subjectId: Number(form.subjectId), weekId: Number(form.weekId) || null, maxMarks: Number(form.maxMarks) } }),
          "Assignment published.",
          "The assignment could not be saved.",
        );
        await queryClient.invalidateQueries({ queryKey: ["assignments"] });
        setBusy(false);
        if (ok) onClose();
      }}
    >
      <Field label="Subject">
        <select required className={inputCls} value={form.subjectId} onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value, weekId: "" }))}>
          <option value="">Choose a subject</option>
          {subjects.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.className})
            </option>
          ))}
        </select>
      </Field>
      <WeekSelect subjectId={Number(form.subjectId)} value={form.weekId} onChange={(v) => set("weekId", v)} />
      <Field label="Title">
        <input required maxLength={200} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      {!form.weekId && (
      <Field label="Due date and time">
        <input required type="datetime-local" className={inputCls} value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
      </Field>
      )}
      <Field label="Marks">
        <input required type="number" min={1} max={1000} className={inputCls} value={form.maxMarks} onChange={(e) => set("maxMarks", e.target.value)} />
      </Field>
      <Field label="Worksheet link (optional)" className="sm:col-span-2">
        <input inputMode="url" className={inputCls} value={form.attachmentUrl} onChange={(e) => set("attachmentUrl", e.target.value)} />
      </Field>
      <Field label="Instructions" className="sm:col-span-2">
        <textarea required rows={3} className={areaCls} value={form.instructions} onChange={(e) => set("instructions", e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" className={plainBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Saving…" : "Publish"}
        </button>
      </div>
    </form>
  );
}
