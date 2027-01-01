import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardList,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Lock,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { LessonDiscussion } from "@/components/LessonDiscussion";
import { ProtectedVideoPlayer } from "@/components/ProtectedVideoPlayer";
import { SubmitWork } from "@/components/SubmitWork";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { deleteLessonFn, deleteWeekFn, getLessonsFn, getOutlineFn, getSubjectsFn, saveLessonFn, saveLessonProgressFn, saveWeekFn, toggleLessonCompleteFn } from "@/lib/lms-fns";
import { cn, formatDateTimePK, refreshAt } from "@/lib/utils";
import type { CourseWeek, LessonAssignmentSummary, LessonItem, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/courses")({
  validateSearch: (search: Record<string, unknown>): { subject?: number; lesson?: number } => {
    const out: { subject?: number; lesson?: number } = {};
    if (Number(search["subject"]) > 0) out.subject = Number(search["subject"]);
    if (Number(search["lesson"]) > 0) out.lesson = Number(search["lesson"]);
    return out;
  },
  component: CoursesPage,
});

function CoursesPage() {
  const { user } = Route.useRouteContext();
  const { subject: initialSubject, lesson: initialLesson } = Route.useSearch();
  const [subjectId, setSubjectId] = useState<number | null>(initialSubject ?? null);
  useEffect(() => {
    if (initialSubject) setSubjectId(initialSubject);
  }, [initialSubject]);
  const subjects = useQuery({
    queryKey: ["subjects"], queryFn: () => getSubjectsFn(),
    // Locked subjects open by themselves at the start of the batch
    refetchInterval: (q) => refreshAt((q.state.data ?? []).map((s) => s.opensAt)),
  });
  const subject = subjects.data?.find((s) => s.id === subjectId) ?? subjects.data?.[0];

  return (
    <div className="space-y-6">
      <PageTitle title="Courses & Lectures" note="A new week opens every 7 days from the start of your batch.">
        <Link to="/resources" className={plainBtn}>
          <FolderOpen className="size-4 text-academy-gold" /> Resources (Notes, Slides &amp; Practice)
        </Link>
      </PageTitle>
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
            <Lectures key={subject.id} subject={subject} initialLessonId={initialLesson} />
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
  canManage,
  onOpen,
  onEdit,
}: {
  subject: SubjectItem;
  lessonId?: number;
  canManage?: boolean;
  onOpen?: (lessonId: number) => void;
  onEdit?: (week: CourseWeek) => void;
}) {
  const outline = useOutline(subject.id);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    const weeks = outline.data;
    if (!weeks || weeks.length === 0) return;
    if (!initialized) {
      const target =
        weeks.find((w) => w.lessons.some((l) => l.id === lessonId)) ??
        weeks.find((w) => w.open) ??
        weeks[0];
      if (target) setExpanded(new Set([String(target.id ?? 0)]));
      setInitialized(true);
      return;
    }
    if (lessonId) {
      const owner = weeks.find((w) => w.lessons.some((l) => l.id === lessonId));
      if (owner) {
        const key = String(owner.id ?? 0);
        setExpanded((prev) => {
          if (prev.has(key)) return prev;
          const next = new Set(prev);
          next.add(key);
          return next;
        });
      }
    }
  }, [outline.data, lessonId, initialized]);

  if (!outline.data) return null;

  const toggleWeek = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      {outline.data.map((week) => {
        const key = String(week.id ?? 0);
        const isOpen = expanded.has(key);
        const totalVideos = week.lessons.length;
        const totalMinutes = week.lessons.reduce((sum, l) => sum + (l.durationMinutes || 0), 0);
        const linkedCount = week.lessons.filter((l) => l.hasVideo).length;
        const allLinked = totalVideos > 0 && linkedCount === totalVideos;

        // Group lessons consecutively by dayLabel so Start / Day 1..5 stay in exact sequence
        const dayGroups: { label: string; items: CourseWeek["lessons"] }[] = [];
        for (const l of week.lessons) {
          const label = l.dayLabel && l.dayLabel.trim() && l.dayLabel !== "General" ? l.dayLabel.trim() : "";
          const last = dayGroups.at(-1);
          if (last && last.label === label) last.items.push(l);
          else dayGroups.push({ label, items: [l] });
        }

        return (
          <section key={key} className="lms-card min-w-0 overflow-hidden">
            <div className="flex items-start justify-between gap-2 p-3.5 sm:p-4">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleWeek(key)}
                className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-left"
              >
                {isOpen ? (
                  <ChevronDown className="mt-0.5 size-4 shrink-0 text-academy-royal" />
                ) : (
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-slate-400" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {week.weekNo && <span className="text-xs font-bold text-academy-royal">Week {week.weekNo}</span>}
                    {totalVideos > 0 && (
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {totalVideos} {totalVideos === 1 ? "video" : "videos"}
                        {totalMinutes > 0 ? ` · ${totalMinutes} min` : ""}
                      </span>
                    )}
                    {canManage && totalVideos > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          allLinked ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
                        )}
                      >
                        {linkedCount}/{totalVideos} linked
                      </span>
                    )}
                  </div>
                  <h3 className="break-words font-display text-sm font-bold text-academy-navy sm:text-base">{week.title}</h3>
                  {!week.open && (
                    <p className="mt-0.5 text-xs font-semibold text-amber-800">
                      {week.feeLocked
                        ? "Opens after your monthly fee is paid (see Fee Status)"
                        : week.opensAt
                          ? `Opens on ${formatDateTimePK(week.opensAt)}`
                          : "Locked"}
                    </p>
                  )}
                </div>
              </button>
              {!week.open ? (
                <Lock className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="Locked" />
              ) : (
                onEdit &&
                week.id !== null && (
                  <button
                    type="button"
                    className={cn(plainBtn, "shrink-0")}
                    aria-label={`Edit week ${week.weekNo}`}
                    onClick={() => onEdit(week)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )
              )}
            </div>

            {isOpen && (
              <div className="space-y-2 border-t border-border bg-slate-50/40 p-3.5 sm:p-4">
                {week.topics && (
                  <ul className="mb-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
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

                {dayGroups.map((group, gi) => (
                  <div key={`${gi}-${group.label}`} className="space-y-1.5">
                    {group.label && (
                      <p className="pt-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {group.label}
                      </p>
                    )}
                    {group.items.map((l) =>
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
                            "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 py-2 text-left transition",
                            l.id === lessonId
                              ? "border-academy-royal bg-blue-50/80"
                              : "border-border hover:bg-slate-50",
                          )}
                        >
                          {l.completed ? (
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Done" />
                          ) : canManage ? (
                            l.hasVideo ? (
                              <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-label="Video linked" />
                            ) : (
                              <Link2 className="size-3.5 shrink-0 text-amber-600" aria-label="No link yet" />
                            )
                          ) : (
                            <PlayCircle className="size-4 shrink-0 text-academy-blue" />
                          )}
                          <ItemName title={l.title} note={l.durationMinutes > 0 ? `${l.durationMinutes} min` : ""} />
                          {canManage && !l.hasVideo && (
                            <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Add link
                            </span>
                          )}
                        </button>
                      ) : (
                        <LockedItem
                          key={l.id}
                          title={l.title}
                          note={l.durationMinutes > 0 ? `${l.durationMinutes} min` : ""}
                        />
                      ),
                    )}
                  </div>
                ))}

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
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function useOutline(subjectId: number) {
  return useQuery({
    queryKey: ["outline", subjectId],
    queryFn: () => getOutlineFn({ data: { subjectId } }),
    // The next week opens by itself
    refetchInterval: (q) => refreshAt((q.state.data ?? []).filter((w) => !w.open && !w.feeLocked).map((w) => w.opensAt)),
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

function Lectures({ subject, initialLessonId }: { subject: SubjectItem; initialLessonId?: number }) {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [lessonId, setLessonId] = useState<number | null>(initialLessonId ?? null);
  useEffect(() => {
    if (initialLessonId) setLessonId(initialLessonId);
  }, [initialLessonId]);
  const [editing, setEditing] = useState<LessonItem | "new" | null>(null);
  const [week, setWeek] = useState<CourseWeek | "new" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const outline = useOutline(subject.id);
  const openWeeks = outline.data?.filter((w) => w.open).length ?? 0;
  const lessons = useQuery({
    // A newly opened week brings its lectures
    queryKey: ["lessons", subject.id, openWeeks],
    queryFn: () => getLessonsFn({ data: { subjectId: subject.id } }),
    enabled: outline.isSuccess,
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
  const allLessons = lessons.data ?? [];
  const totalCount = allLessons.length;
  const linkedCount = allLessons.filter((l) => l.videoProvider !== "none").length;
  const linkedPct = totalCount > 0 ? Math.round((linkedCount / totalCount) * 100) : 0;
  const currentIdx = lesson ? allLessons.findIndex((l) => l.id === lesson.id) : -1;
  const nextLesson = currentIdx >= 0 && currentIdx + 1 < allLessons.length ? allLessons[currentIdx + 1]! : null;
  const editingIdx = editing && editing !== "new" ? allLessons.findIndex((l) => l.id === editing.id) : -1;
  const nextEditingLesson =
    editingIdx >= 0 && editingIdx + 1 < allLessons.length ? allLessons[editingIdx + 1]! : null;
  const firstUnlinked = allLessons.find((l) => l.videoProvider === "none") ?? null;

  return (
    <>
      {canManage && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={primaryBtn} onClick={() => setWeek("new")}>
              <Plus className="size-4" /> Add week
            </button>
            <button type="button" className={plainBtn} onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add lecture
            </button>
            {firstUnlinked && (
              <button
                type="button"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                onClick={() => {
                  setLessonId(firstUnlinked.id);
                  setEditing(firstUnlinked);
                }}
              >
                <Link2 className="size-4" /> Next unlinked video
              </button>
            )}
          </div>
          {totalCount > 0 && (
            <div className="lms-card flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="min-w-0">
                <p className="text-xs font-bold text-academy-navy">
                  {weeks.length} {weeks.length === 1 ? "week" : "weeks"} · {linkedCount} / {totalCount} videos linked ({linkedPct}%)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {linkedCount === totalCount
                    ? "All lecture videos have links attached."
                    : "Click any lecture with 'Add link' or use 'Next unlinked video' to paste YouTube/Vimeo/Drive links in sequence."}
                </p>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 sm:w-56">
                <div
                  className={cn("h-full rounded-full transition-all", linkedCount === totalCount ? "bg-emerald-500" : "bg-academy-gold")}
                  style={{ width: `${linkedPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {lesson ? (
            <>
              <Lecture
                key={lesson.id}
                lesson={lesson}
                onChange={reload}
                onAttachLink={canManage ? () => setEditing(lesson) : undefined}
              />
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${plainBtn} flex-1`} onClick={() => setEditing(lesson)}>
                    <Pencil className="size-4" /> {lesson.videoProvider === "none" ? "Attach video / Edit" : "Edit"}
                  </button>
                  {nextLesson && (
                    <button type="button" className={`${plainBtn} flex-1`} onClick={() => setLessonId(nextLesson.id)}>
                      Next lecture
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={deleting}
                    className={`${dangerBtn} flex-1`}
                    onClick={async () => {
                      if (!window.confirm(`Delete the lecture "${lesson.title}"? Its assignment and the work of students stay.`)) return;
                      setDeleting(true);
                      await save(() => deleteLessonFn({ data: { id: lesson.id } }), "Lecture deleted.", "It could not be deleted.");
                      await reload();
                      setDeleting(false);
                    }}
                  >
                    <Trash2 className="size-4" /> {deleting ? "Deleting…" : "Delete"}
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
        <Outline subject={subject} lessonId={lesson?.id} canManage={canManage} onOpen={setLessonId} onEdit={canManage ? setWeek : undefined} />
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
          key={editing === "new" ? "new" : editing.id}
          subject={subject}
          weeks={weeks}
          defaultWeekId={lesson?.weekId ?? weeks[0]?.id ?? null}
          lesson={editing === "new" ? null : editing}
          nextLesson={nextEditingLesson}
          onSaveAndNext={
            nextEditingLesson
              ? () => {
                  setLessonId(nextEditingLesson.id);
                  setEditing(nextEditingLesson);
                }
              : undefined
          }
          onDone={reload}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function Lecture({
  lesson,
  onChange,
  onAttachLink,
}: {
  lesson: LessonItem;
  onChange: () => Promise<void>;
  onAttachLink?: () => void;
}) {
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

  const showDay = lesson.dayLabel && lesson.dayLabel.trim() && lesson.dayLabel !== "General";

  return (
    <div className="space-y-5">
      <div className="lms-card">
        <div className="overflow-hidden rounded-t-2xl">
          {lesson.videoProvider === "youtube" && lesson.youtubeId ? (
            <ProtectedVideoPlayer
              key={`yt-${lesson.id}-${lesson.youtubeId}`}
              youtubeId={lesson.youtubeId}
              lessonTitle={lesson.title}
              watermarkText={watermark}
              isCompleted={Boolean(lesson.completed)}
              initialPositionSeconds={user.role === "student" ? (lesson.positionSeconds ?? 0) : 0}
              onSaveProgress={
                user.role === "student"
                  ? (p) => {
                      void saveLessonProgressFn({
                        data: { lessonId: lesson.id, ...p },
                      })
                        .then((res) => {
                          if (res.completed && !lesson.completed) {
                            toast.success("Lesson completed!");
                            void onChange();
                          }
                        })
                        .catch(() => {});
                    }
                  : undefined
              }
              onComplete={() => {
                if (user.role === "student" && !lesson.completed) {
                  void onChange();
                }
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
            <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-academy-navy p-6 text-center text-white">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-white/10">
                <Link2 className="size-6 text-academy-gold" />
              </div>
              {onAttachLink ? (
                <>
                  <div className="max-w-md space-y-1">
                    <p className="font-display text-lg font-bold">Video link not attached yet</p>
                    <p className="text-xs text-blue-100">
                      Paste a YouTube (Unlisted), Vimeo, or Google Drive link to publish this lecture video.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onAttachLink}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-academy-gold px-4 text-sm font-bold text-academy-navy hover:brightness-95"
                  >
                    <Link2 className="size-4" /> Attach Video Link
                  </button>
                </>
              ) : (
                <div className="max-w-md space-y-1">
                  <p className="font-display text-lg font-bold">Video coming soon</p>
                  <p className="text-xs text-blue-100">Check back shortly once your instructor attaches this video.</p>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-xs font-semibold text-academy-royal">
                {lesson.chapterTitle}
                {showDay ? ` · ${lesson.dayLabel}` : ""}
                {lesson.durationMinutes > 0 ? ` · ${lesson.durationMinutes} min` : ""}
              </p>
              <h2 className="break-words font-display text-xl font-bold text-academy-navy">{lesson.title}</h2>
              {lesson.description && (
                <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">{lesson.description}</p>
              )}
            </div>
            {user.role === "student" &&
              (lesson.videoProvider === "youtube" && lesson.youtubeId ? (
                <span
                  className={cn(
                    "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold",
                    lesson.completed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-border bg-slate-50 text-slate-600",
                  )}
                >
                  {lesson.completed ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
                  {lesson.completed ? "Completed" : `Watched ${lesson.watchPercent ?? 0}% (80% to complete)`}
                </span>
              ) : (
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
              ))}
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
  defaultWeekId,
  lesson,
  nextLesson,
  onSaveAndNext,
  onDone,
  onClose,
}: {
  subject: SubjectItem;
  weeks: CourseWeek[];
  defaultWeekId?: number | null;
  lesson: LessonItem | null;
  nextLesson?: LessonItem | null;
  onSaveAndNext?: () => void;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    // Default new lectures to active lecture's week or Week 1 instead of Week 12
    weekId: String((lesson ? lesson.weekId : defaultWeekId ?? weeks[0]?.id) ?? ""),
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

  async function submitLesson(advance: boolean) {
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
      advance ? "Saved — moved to next lecture." : "Lecture saved.",
      "The lecture could not be saved.",
    );
    if (ok) await onDone();
    setBusy(false);
    if (!ok) return;
    if (advance && onSaveAndNext) onSaveAndNext();
    else onClose();
  }

  return (
    <Modal title={lesson ? `Edit lecture` : `New lecture: ${subject.name}`} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submitLesson(false);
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
          <input
            autoFocus={Boolean(lesson)}
            inputMode="url"
            placeholder="https://youtu.be/..."
            className={inputCls}
            value={form.videoUrl}
            onChange={(e) => set("videoUrl", e.target.value)}
          />
        </Field>
        <Field label="Notes link (Google Drive or PDF)">
          <input inputMode="url" placeholder="https://drive.google.com/..." className={inputCls} value={form.notesUrl} onChange={(e) => set("notesUrl", e.target.value)} />
        </Field>
        <Field label="Minutes (optional)">
          <input type="number" min={0} max={1000} className={inputCls} value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
        </Field>
        <Field label="Short summary / student task (optional)">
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
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" disabled={busy} className={`${primaryBtn} flex-1`}>
            {busy ? "Saving…" : "Save lecture"}
          </button>
          {lesson && nextLesson && onSaveAndNext && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitLesson(true)}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-academy-gold px-4 text-sm font-bold text-academy-navy hover:brightness-95 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save & Next"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
