import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Circle, ExternalLink, FileText, Lock, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { ProtectedVideoPlayer } from "@/components/ProtectedVideoPlayer";
import { SubmitWork } from "@/components/SubmitWork";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { deleteLessonFn, getLessonsFn, getSubjectsFn, saveLessonFn, toggleLessonCompleteFn } from "@/lib/lms-fns";
import { cn, formatDateTimePK } from "@/lib/utils";
import type { LessonAssignmentSummary, LessonItem, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/courses")({
  component: CoursesPage,
});

function CoursesPage() {
  const { user } = Route.useRouteContext();
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const subject = subjects.data?.find((s) => s.id === subjectId) ?? subjects.data?.[0];

  return (
    <div className="space-y-6">
      <PageTitle title="Courses & Lectures" note="Choose a subject, then watch its lectures." />
      {!subject ? (
        <div className="lms-card">
          <ListState query={subjects} empty="No subjects yet." />
        </div>
      ) : (
        <>
          <div className="flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
            {subjects.data?.map((s) => {
              const active = s.id === subject.id;
              const total = s.lessonCount ?? 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSubjectId(s.id)}
                  className={cn(
                    "w-56 shrink-0 cursor-pointer rounded-2xl border p-4 text-left sm:w-auto sm:min-w-0",
                    active ? "border-academy-navy bg-academy-navy text-white" : "border-border bg-white hover:border-academy-royal/40",
                  )}
                >
                  <span className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    {s.stream}, {s.code}
                    {!s.hasAccess && <Lock className="size-4" aria-label="Locked" />}
                  </span>
                  <span className="mt-1 block truncate font-display text-base font-bold">{s.name}</span>
                  <span className={cn("block truncate text-xs", active ? "text-blue-100" : "text-muted-foreground")}>
                    {s.className}, {total} {total === 1 ? "lecture" : "lectures"}
                  </span>
                  {user.role === "student" && s.hasAccess && total > 0 && (
                    <span className={cn("mt-1 block text-xs font-semibold", active ? "text-amber-300" : "text-emerald-700")}>
                      {s.completedCount ?? 0} of {total} done
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {subject.hasAccess ? (
            <Lectures key={subject.id} subject={subject} />
          ) : (
            <div className="lms-card space-y-4 p-8 text-center">
              <Lock className="mx-auto size-8 text-amber-600" />
              <h2 className="font-display text-xl font-bold text-academy-navy">These lectures are locked</h2>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                {user.role === "parent"
                  ? "They open when the batch payment is approved. Your child can send the payment details."
                  : "They open when your batch payment is approved."}
              </p>
              <Link to="/batches" className={primaryBtn}>
                Go to batches
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Lectures({ subject }: { subject: SubjectItem }) {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [editing, setEditing] = useState<LessonItem | "new" | null>(null);
  const lessons = useQuery({
    queryKey: ["lessons", subject.id],
    queryFn: () => getLessonsFn({ data: { subjectId: subject.id } }),
  });
  const lesson = lessons.data?.find((l) => l.id === lessonId) ?? lessons.data?.[0];
  const chapters = [...new Set(lessons.data?.map((l) => l.chapterTitle))];
  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ["lessons", subject.id] });
    await queryClient.invalidateQueries({ queryKey: ["subjects"] });
  };

  return (
    <>
      {canManage && (
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add lecture
        </button>
      )}
      {!lesson ? (
        <div className="lms-card">
          <ListState query={lessons} empty="No lectures in this subject yet." />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <Lecture key={lesson.id} lesson={lesson} onChange={reload} />
          </div>
          <div className="lms-card h-fit min-w-0 space-y-4 p-4">
            <h3 className="font-display text-base font-bold text-academy-navy">All lectures ({lessons.data?.length})</h3>
            {chapters.map((chapter) => (
              <div key={chapter} className="space-y-1.5">
                <p className="break-words text-xs font-bold text-slate-600">{chapter}</p>
                {lessons.data
                  ?.filter((l) => l.chapterTitle === chapter)
                  .map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      aria-pressed={l.id === lesson.id}
                      onClick={() => {
                        setLessonId(l.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={cn(
                        "flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left",
                        l.id === lesson.id ? "border-academy-royal bg-blue-50/70" : "border-border hover:bg-slate-50",
                      )}
                    >
                      {l.completed ? (
                        <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Done" />
                      ) : (
                        <PlayCircle className="size-4 shrink-0 text-academy-blue" />
                      )}
                      <span className="min-w-0">
                        <span className="line-clamp-2 break-words text-sm font-semibold text-academy-navy">{l.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[l.durationMinutes > 0 && `${l.durationMinutes} min`, l.assignment && "assignment"].filter(Boolean).join(", ")}
                        </span>
                      </span>
                    </button>
                  ))}
              </div>
            ))}
            {canManage && (
              <div className="flex gap-2 border-t border-border pt-3">
                <button type="button" className={`${plainBtn} flex-1`} onClick={() => setEditing(lesson)}>
                  <Pencil className="size-4" /> Edit
                </button>
                <button
                  type="button"
                  className={`${dangerBtn} flex-1`}
                  onClick={async () => {
                    if (!window.confirm(`Delete the lecture "${lesson.title}"? Its assignment and the work of students stay.`)) return;
                    await save(() => deleteLessonFn({ data: { id: lesson.id } }), "Lecture deleted.", "It could not be deleted.");
                    await reload();
                  }}
                >
                  <Trash2 className="size-4" /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {editing && (
        <LessonDialog
          subject={subject}
          lesson={editing === "new" ? null : editing}
          onDone={reload}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function Lecture({ lesson, onChange }: { lesson: LessonItem; onChange: () => Promise<void> }) {
  const { user } = Route.useRouteContext();
  const [showNotes, setShowNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const watermark = `${user.name} • ${user.rollNo || user.email}`;

  async function setDone(completed: boolean, message: string) {
    setBusy(true);
    await save(
      () => toggleLessonCompleteFn({ data: { lessonId: lesson.id, completed } }),
      message,
      "Your progress could not be saved.",
    );
    await onChange();
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div className="lms-card">
        <div className="overflow-hidden rounded-t-2xl">
          {lesson.videoProvider === "youtube" && lesson.youtubeId ? (
            <ProtectedVideoPlayer
              youtubeId={lesson.youtubeId}
              lessonTitle={lesson.title}
              watermarkText={watermark}
              isCompleted={Boolean(lesson.completed)}
              onComplete={() => {
                if (user.role === "student" && !lesson.completed) void setDone(true, "Lecture finished.");
              }}
            />
          ) : lesson.embedUrl ? (
            <div className="relative aspect-video bg-slate-950">
              <iframe
                src={lesson.embedUrl}
                title={lesson.title}
                className="size-full"
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
              />
              <p className="pointer-events-none absolute right-3 top-3 rounded-md bg-black/40 px-2 py-1 text-[10px] font-semibold text-white/70">
                {watermark}
              </p>
            </div>
          ) : (
            <p className="bg-academy-navy p-8 text-center text-sm text-white">This lecture has no video.</p>
          )}
        </div>
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-xs font-semibold text-academy-royal">{lesson.chapterTitle}</p>
              <h2 className="break-words font-display text-xl font-bold text-academy-navy">{lesson.title}</h2>
              {lesson.description && (
                <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">{lesson.description}</p>
              )}
            </div>
            {user.role === "student" && (
              <button
                type="button"
                disabled={busy}
                aria-pressed={Boolean(lesson.completed)}
                onClick={() => void setDone(!lesson.completed, lesson.completed ? "Marked as not done." : "Marked as done.")}
                className={cn(plainBtn, "shrink-0", lesson.completed && "border-emerald-200 bg-emerald-50 text-emerald-700")}
              >
                {lesson.completed ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
                {lesson.completed ? "Done" : "Mark as done"}
              </button>
            )}
          </div>
          {lesson.notesPreviewUrl && (
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-expanded={showNotes} onClick={() => setShowNotes((v) => !v)} className={plainBtn}>
                  <FileText className="size-4" /> {showNotes ? "Hide notes" : "Show notes"}
                </button>
                <a href={lesson.notesPreviewUrl} target="_blank" rel="noreferrer" className={plainBtn}>
                  Open notes <ExternalLink className="size-4" />
                </a>
              </div>
              {showNotes && (
                <iframe
                  src={lesson.notesPreviewUrl}
                  title="Lecture notes"
                  className="h-[70dvh] w-full rounded-xl border border-border bg-slate-50"
                />
              )}
            </div>
          )}
        </div>
      </div>
      {lesson.assignment && <LectureTask task={lesson.assignment} onChange={onChange} />}
    </div>
  );
}

function LectureTask({ task, onChange }: { task: LessonAssignmentSummary; onChange: () => Promise<void> }) {
  const { user } = Route.useRouteContext();
  const done = task.mySubmission;
  return (
    <section className="lms-card space-y-4 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-academy-royal">Assignment of this lecture</p>
          <h3 className="break-words font-display text-lg font-bold text-academy-navy">{task.title}</h3>
          <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{task.instructions}</p>
          <p className="mt-1 text-xs text-slate-600">Due: {formatDateTimePK(task.dueDate)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{task.maxMarks} marks</span>
      </div>
      {done && (
        <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-bold">
            {done.status === "graded" ? `Marks: ${done.marksObtained} / ${task.maxMarks}` : "Handed in, waiting for marks"}
          </p>
          <p className="text-xs">{formatDateTimePK(done.submittedAt)}</p>
          {done.feedback && <p className="break-words">Teacher: {done.feedback}</p>}
        </div>
      )}
      {user.role === "student" && done?.status !== "graded" && (
        <SubmitWork key={done?.submittedAt ?? "new"} assignmentId={task.id} submission={done} onDone={onChange} />
      )}
    </section>
  );
}

function LessonDialog({
  subject,
  lesson,
  onDone,
  onClose,
}: {
  subject: SubjectItem;
  lesson: LessonItem | null;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    chapterTitle: lesson?.chapterTitle ?? "",
    title: lesson?.title ?? "",
    description: lesson?.description ?? "",
    videoUrl: lesson?.videoUrl ?? "",
    notesUrl: lesson?.notesPreviewUrl ?? "",
    durationMinutes: lesson?.durationMinutes ? String(lesson.durationMinutes) : "",
    inlineAssignmentTitle: "",
    inlineAssignmentInstructions: "",
    inlineAssignmentDueDate: "",
    inlineAssignmentMaxMarks: "20",
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={lesson ? "Edit lecture" : `New lecture: ${subject.name}`} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!form.videoUrl.trim() && !form.notesUrl.trim()) {
            toast.error("Add a video link or a notes link.");
            return;
          }
          setBusy(true);
          const ok = await save(
            () =>
              saveLessonFn({
                data: {
                  ...form,
                  id: lesson?.id,
                  subjectId: subject.id,
                  durationMinutes: Number(form.durationMinutes),
                  inlineAssignmentMaxMarks: Number(form.inlineAssignmentMaxMarks),
                },
              }),
            "Lecture saved.",
            "The lecture could not be saved.",
          );
          if (ok) await onDone();
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Chapter">
          <input required maxLength={160} className={inputCls} value={form.chapterTitle} onChange={(e) => set("chapterTitle", e.target.value)} />
        </Field>
        <Field label="Lecture title">
          <input required maxLength={200} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Video link (YouTube, Vimeo or Google Drive)">
          <input inputMode="url" className={inputCls} value={form.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} />
        </Field>
        <Field label="Notes link (Google Drive or PDF)">
          <input inputMode="url" className={inputCls} value={form.notesUrl} onChange={(e) => set("notesUrl", e.target.value)} />
        </Field>
        <Field label="Minutes (optional)">
          <input type="number" min={0} max={1000} className={inputCls} value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
        </Field>
        <Field label="Short summary (optional)">
          <input className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        {!lesson && (
          <fieldset className="grid min-w-0 gap-4 border-t border-border pt-4 sm:col-span-2 sm:grid-cols-2">
            <legend className="sr-only">Assignment of this lecture</legend>
            <Field label="Assignment title (only if this lecture has one)" className="sm:col-span-2">
              <input maxLength={200} className={inputCls} value={form.inlineAssignmentTitle} onChange={(e) => set("inlineAssignmentTitle", e.target.value)} />
            </Field>
            {form.inlineAssignmentTitle.trim() && (
              <>
                <Field label="Instructions" className="sm:col-span-2">
                  <textarea rows={2} className={areaCls} value={form.inlineAssignmentInstructions} onChange={(e) => set("inlineAssignmentInstructions", e.target.value)} />
                </Field>
                <Field label="Due date (empty: in 7 days)">
                  <input type="datetime-local" className={inputCls} value={form.inlineAssignmentDueDate} onChange={(e) => set("inlineAssignmentDueDate", e.target.value)} />
                </Field>
                <Field label="Marks">
                  <input type="number" min={1} max={1000} className={inputCls} value={form.inlineAssignmentMaxMarks} onChange={(e) => set("inlineAssignmentMaxMarks", e.target.value)} />
                </Field>
              </>
            )}
          </fieldset>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save lecture"}
        </button>
      </form>
    </Modal>
  );
}
