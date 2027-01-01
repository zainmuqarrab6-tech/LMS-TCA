import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FolderOpen, GraduationCap, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { SessionDates } from "@/components/SessionDates";
import { Field, ListState, Modal, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { setCourseStatusFn } from "@/lib/batch-fns";
import { deleteClassFn, getClassesFn, saveClassFn, syncAcademyCoursesFn } from "@/lib/lms-fns";
import { getDirectoryUsersFn } from "@/lib/portal-fns";
import { COURSE_TYPES, type ClassGroup, type CourseLaunchStatus } from "@/lib/types";
import { cn, formatDatePK, formatFeePKR, sessionEnd, todayPK } from "@/lib/utils";
import { STATUS_META } from "./statusMeta";

export function CoursesTab() {
  const queryClient = useQueryClient();
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const [editing, setEditing] = useState<ClassGroup | "new" | null>(null);
  const [filter, setFilter] = useState<"all" | CourseLaunchStatus>("all");
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const invalidateCourseQueries = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["classes"] }),
      queryClient.invalidateQueries({ queryKey: ["batches"] }),
      queryClient.invalidateQueries({ queryKey: ["subjects"] }),
      queryClient.invalidateQueries({ queryKey: ["open-batches"] }),
      queryClient.invalidateQueries({ queryKey: ["coming-soon-courses"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["outline"] }),
      queryClient.invalidateQueries({ queryKey: ["lessons"] }),
    ]);

  const all = classes.data ?? [];
  const shown = all.filter((c) => (filter === "all" ? true : (c.courseStatus ?? "coming_soon") === filter));

  async function handleSync() {
    setSyncing(true);
    await save(
      async () => {
        const res = await syncAcademyCoursesFn();
        await invalidateCourseQueries();
        return res;
      },
      "All skill courses (3 & 6 months) are synced with the LMS.",
      "Could not sync website courses.",
    );
    setSyncing(false);
  }

  async function handleStatus(c: ClassGroup, nextStatus: CourseLaunchStatus) {
    if ((c.courseStatus ?? "coming_soon") === nextStatus) return;
    if (
      !window.confirm(
        `Set course "${c.name}" to ${STATUS_META[nextStatus].label}?\n\nStudents enrolled: ${c.studentCount ?? 0}${c.startDate ? `\nCurrent start date: ${formatDatePK(c.startDate)}` : ""}`,
      )
    ) {
      return;
    }
    setBusyId(c.id);
    const ok = await save(
      () => setCourseStatusFn({ data: { classId: c.id, status: nextStatus } }),
      nextStatus === "open_now"
        ? `"${c.name}" is now OPEN NOW (Live immediately)!`
        : nextStatus === "enrollment_open"
          ? `"${c.name}" is set to Enrollment Open (scheduled start).`
          : `"${c.name}" marked Coming Soon (closed).`,
      "Could not update course status.",
    );
    setBusyId(null);
    if (ok) await invalidateCourseQueries();
  }

  async function handleDelete(c: ClassGroup) {
    if (!window.confirm(`Delete course "${c.name}"? This only works if it has no batches or students.`)) return;
    setBusyId(c.id);
    const ok = await save(
      () => deleteClassFn({ data: { id: c.id } }),
      "Course deleted.",
      "Could not delete this course.",
    );
    setBusyId(null);
    if (ok) await invalidateCourseQueries();
  }

  return (
    <div className="lms-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", `All (${all.length})`],
              ["open_now", `Open Now (${all.filter((c) => c.courseStatus === "open_now").length})`],
              ["enrollment_open", `Enrollment Open (${all.filter((c) => c.courseStatus === "enrollment_open").length})`],
              [
                "coming_soon",
                `Coming Soon (${all.filter((c) => (c.courseStatus ?? "coming_soon") === "coming_soon").length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={cn(
                "min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition",
                filter === id
                  ? "bg-academy-navy text-white"
                  : "border border-border bg-white text-slate-700 hover:bg-slate-50",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New course
          </button>
          <button type="button" disabled={syncing} className={plainBtn} onClick={() => void handleSync()}>
            <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing…" : "Sync Website Courses"}
          </button>
        </div>
      </div>

      {!shown.length ? (
        <ListState query={classes} empty="No courses match this filter." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((c) => {
            const st: CourseLaunchStatus = c.courseStatus ?? "coming_soon";
            const meta = STATUS_META[st];
            const canDelete = (c.totalBatchCount ?? 0) === 0 && (c.studentCount ?? 0) === 0;
            const totalLessons = c.lessonCount ?? 0;
            const linkedVideos = c.linkedVideoCount ?? 0;
            return (
              <li key={c.id} className="space-y-3 px-4 py-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-base font-bold text-academy-navy">{c.name}</p>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {c.stream}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                      {c.feeAmount !== null && c.feeAmount !== undefined && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-academy-navy">
                          {formatFeePKR(c.feeAmount, c.feePeriod)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {c.startDate ? `${formatDatePK(c.startDate)} to ${formatDatePK(c.endDate)}` : c.sessionYear} •{" "}
                      {c.totalBatchCount ?? 0} {(c.totalBatchCount ?? 0) === 1 ? "batch" : "batches"} •{" "}
                      {c.studentCount ?? 0} {(c.studentCount ?? 0) === 1 ? "student" : "students"}
                      {totalLessons > 0 && ` • ${c.weekCount ?? 0} wks • ${linkedVideos}/${totalLessons} videos linked`}
                      {(c.resourceCount ?? 0) > 0 && ` • ${c.resourceCount} resources`}
                      {(c.quizCount ?? 0) > 0 && ` • ${c.quizCount} quizzes`}
                    </p>
                    <div className="pt-0.5">
                      {c.teacherName ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-academy-royal">
                          <GraduationCap className="size-3.5" /> Teacher: {c.teacherName}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          No teacher assigned — click Edit to assign
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.subjectId && (
                      <>
                        <Link
                          to="/courses"
                          search={{ subject: c.subjectId }}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
                        >
                          <BookOpen className="size-3.5" /> Lectures
                        </Link>
                        <Link
                          to="/resources"
                          search={{ subject: c.subjectId }}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
                        >
                          <FolderOpen className="size-3.5" /> Resources
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      className={plainBtn}
                      aria-label={`Edit ${c.name}`}
                      onClick={() => setEditing(c)}
                    >
                      <Pencil className="size-4" /> Edit / Teacher
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        className={dangerBtn}
                        aria-label={`Delete ${c.name}`}
                        onClick={() => void handleDelete(c)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-slate-50/70 p-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Course Status:</span>
                  {(["open_now", "enrollment_open", "coming_soon"] as const).map((opt) => {
                    const active = st === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={active}
                        aria-label={`Set ${c.name} to ${STATUS_META[opt].label}`}
                        disabled={active || busyId === c.id}
                        onClick={() => void handleStatus(c, opt)}
                        className={cn(
                          "min-h-11 cursor-pointer rounded-lg border px-3 text-xs font-bold transition disabled:cursor-default",
                          active
                            ? STATUS_META[opt].activeCls
                            : "border-border bg-white text-slate-600 hover:bg-slate-100",
                        )}
                      >
                        {STATUS_META[opt].short}
                      </button>
                    );
                  })}
                  <span className="text-[11px] text-muted-foreground">
                    {st === "open_now"
                      ? "Live now — website shows Open Now & students can start immediately after fee confirmation."
                      : st === "enrollment_open"
                        ? "Taking enrollments for upcoming start date."
                        : "Hidden from open enrollment — shown as Coming Soon."}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <ClassDialog
          group={editing === "new" ? null : editing}
          types={[...new Set([...COURSE_TYPES, ...(classes.data ?? []).map((c) => c.stream)])]}
          onClose={() => setEditing(null)}
          onSaved={invalidateCourseQueries}
        />
      )}
    </div>
  );
}

function ClassDialog({
  group,
  types,
  onClose,
  onSaved,
}: {
  group: ClassGroup | null;
  types: string[];
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const initialStart = group?.startDate ?? todayPK();
  const [form, setForm] = useState({
    name: group?.name ?? "",
    stream: group?.stream ?? COURSE_TYPES[0]!,
    startDate: initialStart,
    endDate: group?.endDate ?? sessionEnd(initialStart, 3),
  });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const [teacherId, setTeacherId] = useState(group?.teacherId ? String(group.teacherId) : "");
  const [createBatchNow, setCreateBatchNow] = useState(false);
  const [batchTitle, setBatchTitle] = useState("");
  const [batchFee, setBatchFee] = useState("1500");
  const [batchFeePeriod, setBatchFeePeriod] = useState<"monthly" | "total">("monthly");
  const [batchStartTime, setBatchStartTime] = useState("16:00");
  const [batchLaunchStatus, setBatchLaunchStatus] = useState<CourseLaunchStatus>("enrollment_open");

  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const [busy, setBusy] = useState(false);
  const categoryOptions = [...new Set([...COURSE_TYPES, ...(group?.stream ? [group.stream] : []), ...types])].filter(
    (t) => t !== "Academics" || t === group?.stream,
  );
  return (
    <Modal title={group ? `Edit ${group.name}` : "New course (3 or 6 Months)"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const today = todayPK();
          const finalStart = batchLaunchStatus === "open_now" ? today : form.startDate;
          const finalEnd =
            batchLaunchStatus === "open_now" && (!form.endDate || form.endDate <= today)
              ? sessionEnd(today, 3)
              : form.endDate;
          const ok = await save(
            () =>
              saveClassFn({
                data: {
                  ...form,
                  id: group?.id,
                  startDate: createBatchNow ? finalStart : form.startDate,
                  endDate: createBatchNow ? finalEnd : form.endDate,
                  withSubject: !group,
                  teacherId: Number(teacherId) || null,
                  createBatch:
                    !group && createBatchNow
                      ? {
                          title: batchTitle || undefined,
                          feeAmount: Number(batchFee) || 0,
                          feePeriod: batchFeePeriod,
                          startTime: batchLaunchStatus === "open_now" ? "00:00" : batchStartTime,
                          isActive: batchLaunchStatus !== "coming_soon",
                        }
                      : null,
                },
              }),
            group
              ? "Course & teacher assignment saved."
              : createBatchNow
                ? "Course, teacher & Batch 1 created."
                : "Course saved.",
            "The course could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await onSaved();
          onClose();
        }}
      >
        <Field label="Course name">
          <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Course category">
          <select required className={inputCls} value={form.stream} onChange={(e) => set({ stream: e.target.value })}>
            {categoryOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assigned Teacher (manages students & questions)" className="sm:col-span-2">
          <select className={inputCls} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">No teacher assigned yet</option>
            {users.data
              ?.filter((u) => u.role === "teacher" && (u.isActive || String(u.id) === teacherId))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.email})
                </option>
              ))}
          </select>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Students who enroll in this course are automatically routed to this teacher for lectures, assignments, quizzes &amp; Q&amp;A.
          </p>
        </Field>
        <SessionDates
          endRequired
          start={form.startDate}
          end={form.endDate}
          onChange={(startDate, endDate) => set({ startDate, endDate })}
        />

        {!group && (
          <div className="space-y-3 rounded-xl border border-border bg-slate-50/70 p-3.5 sm:col-span-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-academy-navy">
              <input
                type="checkbox"
                className="size-4 shrink-0"
                checked={createBatchNow}
                onChange={(e) => setCreateBatchNow(e.target.checked)}
              />
              Create Batch 1 immediately for this course
            </label>
            {createBatchNow && (
              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <Field label="Batch 1 title (optional)">
                  <input
                    maxLength={160}
                    placeholder={`Batch 1 — ${form.name || "Course"}`}
                    className={inputCls}
                    value={batchTitle}
                    onChange={(e) => setBatchTitle(e.target.value)}
                  />
                </Field>
                <Field label="Fee in PKR (0 = Free)">
                  <input
                    type="number"
                    min={0}
                    className={inputCls}
                    value={batchFee}
                    onChange={(e) => setBatchFee(e.target.value)}
                  />
                </Field>
                <Field label="Fee Billing">
                  <select
                    className={inputCls}
                    value={batchFeePeriod}
                    onChange={(e) => setBatchFeePeriod(e.target.value === "monthly" ? "monthly" : "total")}
                  >
                    <option value="monthly">Per Month</option>
                    <option value="total">Full Course</option>
                  </select>
                </Field>
                <Field label="Start time">
                  <input
                    type="time"
                    className={inputCls}
                    value={batchStartTime}
                    onChange={(e) => setBatchStartTime(e.target.value)}
                  />
                </Field>
                <Field label="Initial status" className="sm:col-span-2">
                  <select
                    className={inputCls}
                    value={batchLaunchStatus}
                    onChange={(e) => {
                      const next = e.target.value as CourseLaunchStatus;
                      setBatchLaunchStatus(next);
                      if (next === "open_now") {
                        const today = todayPK();
                        set({ startDate: today, endDate: sessionEnd(today, 3) });
                        setBatchStartTime("00:00");
                      }
                    }}
                  >
                    <option value="open_now">Open Now (Live Immediately)</option>
                    <option value="enrollment_open">Enrollment Open (Scheduled Start)</option>
                    <option value="coming_soon">Coming Soon (Closed)</option>
                  </select>
                </Field>
              </div>
            )}
          </div>
        )}

        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save course"}
        </button>
      </form>
    </Modal>
  );
}
