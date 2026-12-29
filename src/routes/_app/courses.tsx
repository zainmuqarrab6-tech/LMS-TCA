import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Circle, ClipboardList, ExternalLink, FileText, Lock, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { LessonDiscussion } from "@/components/LessonDiscussion";
import { ProtectedVideoPlayer } from "@/components/ProtectedVideoPlayer";
import { SubmitWork } from "@/components/SubmitWork";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { deleteLessonFn, deleteWeekFn, getLessonsFn, getOutlineFn, getSubjectsFn, saveLessonFn, saveWeekFn, toggleLessonCompleteFn } from "@/lib/lms-fns";
import { cn, formatDateTimePK, refreshAt } from "@/lib/utils";
import type { CourseWeek, LessonAssignmentSummary, LessonItem, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/courses")({
  component: CoursesPage,
});

function CoursesPage() {
  const { user } = Route.useRouteContext();
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const subjects = useQuery({
    queryKey: ["subjects"], queryFn: () => getSubjectsFn(),
    // Locked subjects open by themselves at the start of the batch
    refetchInterval: (q) => refreshAt((q.state.data ?? []).map((s) => s.opensAt)),
  });
  const subject = subjects.data?.find((s) => s.id === subjectId) ?? subjects.data?.[0];

  return (
    <div className="space-y-6">
      <PageTitle title="Courses & Lectures" note="A new week opens every 7 days from the start of your batch." />
      {!subject ? (
        <div className="lms-card space-y-4 p-6 text-center">
          <ListState
            query={subjects}
            empty={
              user.role === "student"
                ? "You are not enrolled in any course yet. Apply for a batch to view your course lectures."
                : "No courses yet."
            }
          />
          {user.role === "student" && !subjects.isLoading && (
            <Link to="/apply" className={primaryBtn}>
              Enroll in a Course
            </Link>
          )}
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
                    {s.className === s.name ? "" : `${s.className}, `}
                    {total} {total === 1 ? "lecture" : "lectures"}
                  </span>
                  <span className={cn("mt-0.5 block truncate text-[11px]", active ? "text-blue-200" : "text-slate-500")}>
                    Instructor: {s.teacherName || "Not assigned yet"}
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
          ) : subject.paymentConfirmed && subject.opensAt ? (
            <>
              <div className="lms-card space-y-4 p-5 text-center sm:p-8">
                <Lock className="mx-auto size-8 text-emerald-600" />
                <h2 className="font-display text-xl font-bold text-academy-navy">
                  Payment Confirmed — Batch Opens on {formatDateTimePK(subject.opensAt)}
                </h2>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">
                  Your fee payment is confirmed and your seat is reserved. Week 1 lectures unlock automatically at the
                  batch start time.
                </p>
                <Link to="/live-classes" className={primaryBtn}>
                  View Live Class Schedule
                </Link>
              </div>
              <Outline key={subject.id} subject={subject} />
            </>
          ) : (
            <div className="lms-card space-y-4 border-amber-200 bg-amber-50/40 p-6 text-center sm:p-10">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Lock className="size-7" />
              </div>
              <h2 className="font-display text-xl font-bold text-academy-navy">
                Account Active — Waiting for Payment Confirmation
              </h2>
              <p className="mx-auto max-w-lg text-sm leading-relaxed text-slate-600">
                {user.role === "parent"
                  ? "This course outline, lectures, assignments, and quizzes stay strictly locked until the batch fee payment is confirmed by The Century Academy office."
                  : "Your LMS account is active, but this batch's curriculum, lectures, notes, assignments, and quizzes stay locked until the academy office confirms your fee payment."}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <Link to="/batches" className={primaryBtn}>
                  Submit / Check Payment
                </Link>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Weeks and topics of a course. Locked ones show when they open; the server sends no links for them. */
function Outline({
  subject,
  lessonId,
  onOpen,
  onEdit,
}: {
  subject: SubjectItem;
  lessonId?: number;
  onOpen?: (lessonId: number) => void;
  onEdit?: (week: CourseWeek) => void;
}) {
  const outline = useOutline(subject.id);
  if (!outline.data) return null;
  return (
    <div className="space-y-4">
      {outline.data.map((week) => (
        <section key={week.id ?? 0} className="lms-card min-w-0 space-y-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {week.weekNo && <p className="text-xs font-bold text-academy-royal">Week {week.weekNo}</p>}
              <h3 className="break-words font-display text-base font-bold text-academy-navy">{week.title}</h3>
              {!week.open && (
                <p className="mt-0.5 text-xs font-semibold text-amber-800">
                  {week.opensAt ? `Opens on ${formatDateTimePK(week.opensAt)}` : "Locked"}
                </p>
              )}
            </div>
            {!week.open ? (
              <Lock className="size-4 shrink-0 text-amber-600" aria-label="Locked" />
            ) : (
              onEdit &&
              week.id !== null && (
                <button type="button" className={cn(plainBtn, "shrink-0")} aria-label={`Edit week ${week.weekNo}`} onClick={() => onEdit(week)}>
                  <Pencil className="size-4" />
                </button>
              )
            )}
          </div>
          {week.topics && (
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-600">
              {week.topics
                .split("\n")
                .filter((t) => t.trim())
                .map((topic, i) => (
                  <li key={i} className="break-words">
                    {topic.trim()}
                  </li>
                ))}
            </ul>
          )}
          {week.lessons.map((l) =>
            week.open && onOpen ? (
              <button
                key={l.id}
                type="button"
                aria-pressed={l.id === lessonId}
                onClick={() => {
                  onOpen(l.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left",
                  l.id === lessonId ? "border-academy-royal bg-blue-50/70" : "border-border hover:bg-slate-50",
                )}
              >
                {l.completed ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Done" />
                ) : (
                  <PlayCircle className="size-4 shrink-0 text-academy-blue" />
                )}
                <ItemName title={l.title} note={l.durationMinutes > 0 ? `${l.durationMinutes} min` : ""} />
              </button>
            ) : (
              <LockedItem key={l.id} title={l.title} note={l.durationMinutes > 0 ? `${l.durationMinutes} min` : ""} />
            ),
          )}
          {week.assignments.map((a) => (
            <WeekLink
              key={`a${a.id}`}
              to="/assignments"
              open={week.open}
              title={a.title}
              note={
                a.done
                  ? "Assignment, handed in"
                  : a.closed
                    ? "Assignment, closed"
                    : week.open && week.endsAt
                      ? `Assignment, hand in before ${formatDateTimePK(week.endsAt)}`
                      : "Assignment, for this week"
              }
            />
          ))}
          {week.quizzes.map((q) => (
            <WeekLink key={`q${q.id}`} to="/quizzes" open={week.open} title={q.title} note={q.done ? "Quiz, taken" : "Quiz"} />
          ))}
        </section>
      ))}
    </div>
  );
}

function useOutline(subjectId: number) {
  return useQuery({
    queryKey: ["outline", subjectId],
    queryFn: () => getOutlineFn({ data: { subjectId } }),
    // The next week opens by itself
    refetchInterval: (q) => refreshAt((q.state.data ?? []).filter((w) => !w.open).map((w) => w.opensAt)),
  });
}

function ItemName({ title, note }: { title: string; note: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block break-words text-sm font-semibold text-academy-navy">{title}</span>
      {note && <span className="block text-xs text-muted-foreground">{note}</span>}
    </span>
  );
}

function LockedItem({ title, note }: { title: string; note: string }) {
  return (
    <p className="flex min-h-11 items-center gap-3 rounded-xl bg-slate-50 px-3 py-2">
      <Lock className="size-4 shrink-0 text-amber-600" aria-label="Locked" />
      <ItemName title={title} note={note} />
    </p>
  );
}

function WeekLink({ to, open, title, note }: { to: "/assignments" | "/quizzes"; open: boolean; title: string; note: string }) {
  if (!open) return <LockedItem title={title} note={note} />;
  return (
    <Link to={to} className="flex min-h-12 items-center gap-2.5 rounded-xl border border-border px-3 py-2 hover:bg-slate-50">
      <ClipboardList className="size-4 shrink-0 text-academy-gold" />
      <ItemName title={title} note={note} />
    </Link>
  );
}

function WeekDialog({
  subject,
  week,
  nextNo,
  onDone,
  onClose,
}: {
  subject: SubjectItem;
  week: CourseWeek | null;
  nextNo: number;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    weekNo: String(week?.weekNo ?? nextNo),
    title: week?.title ?? "",
    topics: week?.topics ?? "",
  });
  const [busy, setBusy] = useState(false);
  async function run(work: () => Promise<unknown>, done: string, failed: string) {
    setBusy(true);
    const ok = await save(work, done, failed);
    if (ok) await onDone();
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={week ? `Edit week ${week.weekNo}` : `New week: ${subject.name}`} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => saveWeekFn({ data: { ...form, weekNo: Number(form.weekNo), id: week?.id, subjectId: subject.id } }),
            "Week saved.",
            "The week could not be saved.",
          );
        }}
      >
        <Field label="Week number">
          <input required type="number" min={1} max={104} className={inputCls} value={form.weekNo} onChange={(e) => setForm({ ...form, weekNo: e.target.value })} />
        </Field>
        <Field label="Module title">
          <input required maxLength={160} className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Topics, one on each line (optional)">
          <textarea rows={6} maxLength={5000} className={areaCls} value={form.topics} onChange={(e) => setForm({ ...form, topics: e.target.value })} />
        </Field>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Saving…" : "Save week"}
        </button>
        {week?.id && (
          <button
            type="button"
            disabled={busy}
            className={dangerBtn}
            onClick={() => {
              if (!window.confirm(`Delete week ${week.weekNo}?`)) return;
              void run(() => deleteWeekFn({ data: { id: week.id!, subjectId: subject.id } }), "Week deleted.", "The week could not be deleted.");
            }}
          >
            <Trash2 className="size-4" /> Delete week
          </button>
        )}
      </form>
    </Modal>
  );
}

function Lectures({ subject }: { subject: SubjectItem }) {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [editing, setEditing] = useState<LessonItem | "new" | null>(null);
  const [week, setWeek] = useState<CourseWeek | "new" | null>(null);
  const outline = useOutline(subject.id);
  const openWeeks = outline.data?.filter((w) => w.open).length ?? 0;
  const lessons = useQuery({
    // A newly opened week brings its lectures
    queryKey: ["lessons", subject.id, openWeeks],
    queryFn: () => getLessonsFn({ data: { subjectId: subject.id } }),
    placeholderData: keepPreviousData,
  });
  // Without a choice: the first lecture that is not finished, so a student goes on where they stopped
  const lesson =
    lessons.data?.find((l) => l.id === lessonId) ??
    (user.role === "student" ? lessons.data?.find((l) => !l.completed) : undefined) ??
    lessons.data?.[0];
  const shown = lesson?.id;
  // Finishing a lecture must not jump to the next one by itself
  useEffect(() => {
    if (shown && lessonId === null) setLessonId(shown);
  }, [shown, lessonId]);
  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ["lessons", subject.id] });
    await queryClient.invalidateQueries({ queryKey: ["outline", subject.id] });
    await queryClient.invalidateQueries({ queryKey: ["subjects"] });
  };
  const weeks = outline.data?.filter((w) => w.id !== null) ?? [];

  return (
    <>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryBtn} onClick={() => setWeek("new")}>
            <Plus className="size-4" /> Add week
          </button>
          <button type="button" className={plainBtn} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Add lecture
          </button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {lesson ? (
            <>
              <Lecture key={lesson.id} lesson={lesson} onChange={reload} />
              {canManage && (
                <div className="flex gap-2">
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
            </>
          ) : (
            <div className="lms-card">
              <ListState
                query={lessons}
                empty={canManage ? "No lectures yet. Add the weeks of the course first, then the lectures." : "No lecture is open yet."}
              />
            </div>
          )}
        </div>
        <Outline subject={subject} lessonId={lesson?.id} onOpen={setLessonId} onEdit={canManage ? setWeek : undefined} />
      </div>
      {week && (
        <WeekDialog
          subject={subject}
          week={week === "new" ? null : week}
          nextNo={Math.max(0, ...weeks.map((w) => w.weekNo ?? 0)) + 1}
          onDone={reload}
          onClose={() => setWeek(null)}
        />
      )}
      {editing && (
        <LessonDialog
          subject={subject}
          weeks={weeks}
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
      <LessonDiscussion key={`disc-${lesson.id}`} lessonId={lesson.id} subjectId={lesson.subjectId} user={user} />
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
          <p className="mt-1 text-xs text-slate-600">{task.dueDate ? `Hand in before ${formatDateTimePK(task.dueDate)}` : "Handed in during its week"}</p>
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
      {user.role === "student" && !done && task.closed && (
        <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">This week is over, the assignment is closed.</p>
      )}
      {user.role === "student" && !task.closed && done?.status !== "graded" && (
        <SubmitWork key={done?.submittedAt ?? "new"} assignmentId={task.id} submission={done} onDone={onChange} />
      )}
    </section>
  );
}

function LessonDialog({
  subject,
  weeks,
  lesson,
  onDone,
  onClose,
}: {
  subject: SubjectItem;
  weeks: CourseWeek[];
  lesson: LessonItem | null;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    // A new lecture usually belongs to the newest week
    weekId: String((lesson ? lesson.weekId : weeks.at(-1)?.id) ?? ""),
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
                  weekId: Number(form.weekId) || null,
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
        <Field label="Week">
          <select className={inputCls} value={form.weekId} onChange={(e) => set("weekId", e.target.value)}>
            <option value="">No week, open from the start</option>
            {weeks.map((w) => (
              <option key={w.id} value={w.id!}>
                Week {w.weekNo}: {w.title}
              </option>
            ))}
          </select>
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
                {form.weekId ? (
                  <p className="text-xs text-muted-foreground">Students hand it in during this week. When the week ends, it closes.</p>
                ) : (
                  <Field label="Due date (empty: in 7 days)">
                    <input type="datetime-local" className={inputCls} value={form.inlineAssignmentDueDate} onChange={(e) => set("inlineAssignmentDueDate", e.target.value)} />
                  </Field>
                )}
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
