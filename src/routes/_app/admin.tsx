import { useEffect, useState } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Timer,
  Trash2,
  Users as UsersIcon,
  Video,
} from "lucide-react";
import { AccountDialog, ROLES } from "@/components/AccountDialog";
import { AdminCertificatesPanel } from "@/components/AdminCertificatesPanel";
import { PaymentAccountsCard } from "@/components/PaymentAccountsCard";
import { SessionDates } from "@/components/SessionDates";
import { Requests as EnrollmentsRequests } from "@/routes/_app/batches";
import {
  Field,
  ListState,
  Modal,
  PageTitle,
  areaCls,
  dangerBtn,
  inputCls,
  plainBtn,
  primaryBtn,
  save,
} from "@/components/ui";
import {
  deleteBatchFn,
  getBatchEnrollmentsAdminFn,
  getBatchesFn,
  getPaymentSettingsFn,
  saveBatchFn,
  savePaymentSettingsFn,
  setBatchStatusFn,
  setCourseStatusFn,
} from "@/lib/batch-fns";
import {
  deleteClassFn,
  getClassesFn,
  getSubjectsFn,
  saveClassFn,
  saveSubjectFn,
  syncAcademyCoursesFn,
} from "@/lib/lms-fns";
import { getDirectoryUsersFn, type DirectoryUser } from "@/lib/portal-fns";
import { getDashboardSummaryFn } from "@/lib/auth-fns";
import { addDaysPK, cn, formatDatePK, formatDateTimePK, formatFeePKR, sessionEnd, todayPK } from "@/lib/utils";
import {
  COURSE_TYPES,
  type BatchItem,
  type ClassGroup,
  type CourseLaunchStatus,
  type PaymentSettings,
  type SubjectItem,
  type UserRole,
} from "@/lib/types";

type AdminTab =
  | "courses"
  | "batches"
  | "enrollments"
  | "payments"
  | "content"
  | "certificates"
  | "users"
  | "subjects";
const ADMIN_TABS: AdminTab[] = [
  "courses",
  "batches",
  "enrollments",
  "payments",
  "content",
  "certificates",
  "users",
  "subjects",
];

const STATUS_META: Record<CourseLaunchStatus, { label: string; short: string; badgeCls: string; activeCls: string }> = {
  open_now: {
    label: "Open Now (Live)",
    short: "Open Now",
    badgeCls: "bg-emerald-100 text-emerald-800 border border-emerald-200",
    activeCls: "border-emerald-600 bg-emerald-600 text-white",
  },
  enrollment_open: {
    label: "Enrollment Open",
    short: "Enrollment Open",
    badgeCls: "bg-blue-100 text-academy-royal border border-blue-200",
    activeCls: "border-academy-royal bg-academy-royal text-white",
  },
  coming_soon: {
    label: "Coming Soon",
    short: "Coming Soon",
    badgeCls: "bg-amber-100 text-amber-800 border border-amber-200",
    activeCls: "border-amber-500 bg-amber-500 text-white",
  },
};

export const Route = createFileRoute("/_app/admin")({
  validateSearch: (search: Record<string, unknown>): { tab?: AdminTab } => {
    const t = String(search["tab"] ?? "");
    return ADMIN_TABS.includes(t as AdminTab) ? { tab: t as AdminTab } : {};
  },
  beforeLoad: ({ context }) => {
    if (context.user.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  component: AdminPage,
});

function AdminPage() {
  const { tab: searchTab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: AdminTab = searchTab ?? "courses";
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const enrollments = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
  });
  const summary = useQuery({ queryKey: ["dashboard-summary"], queryFn: () => getDashboardSummaryFn() });

  const allClasses = classes.data ?? [];
  const openNowCount = allClasses.filter((c) => c.courseStatus === "open_now").length;
  const enrollOpenCount = allClasses.filter((c) => c.courseStatus === "enrollment_open").length;
  const comingSoonCount = allClasses.filter((c) => (c.courseStatus ?? "coming_soon") === "coming_soon").length;
  const pendingPayments = (enrollments.data ?? []).filter((r) => r.status === "pending").length;
  const totalStudents = allClasses.reduce((s, c) => s + (c.studentCount ?? 0), 0);
  const issuedCertificates = summary.data?.adminStats?.issuedCertificates ?? 0;

  function setTab(next: AdminTab) {
    void navigate({ search: { tab: next }, replace: true });
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Admin Control Center"
        note="Manage the entire LMS from one place: Open Now / Enrollment Open / Coming Soon controls, batches, fee approvals, payment accounts, content, certificates & accounts."
      />

      {/* Live Overview Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-left transition hover:bg-emerald-50"
        >
          <p className="text-[11px] font-bold text-emerald-800">Open Now (Live)</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-900">{openNowCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-blue-200 bg-blue-50/80 p-3.5 text-left transition hover:bg-blue-50"
        >
          <p className="text-[11px] font-bold text-academy-royal">Enrollment Open</p>
          <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{enrollOpenCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-left transition hover:bg-amber-50"
        >
          <p className="text-[11px] font-bold text-amber-800">Coming Soon</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-900">{comingSoonCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("enrollments")}
          className="cursor-pointer rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 text-left transition hover:bg-rose-50"
        >
          <p className="text-[11px] font-bold text-rose-800">Pending Payments</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-900">{pendingPayments}</p>
        </button>
        <Link
          to="/students"
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:bg-slate-50"
        >
          <p className="text-[11px] font-bold text-slate-600">Confirmed Students</p>
          <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{totalStudents}</p>
        </Link>
        <button
          type="button"
          onClick={() => setTab("certificates")}
          className="cursor-pointer rounded-2xl border border-purple-200 bg-purple-50/80 p-3.5 text-left transition hover:bg-purple-50"
        >
          <p className="text-[11px] font-bold text-purple-800">Certificates</p>
          <p className="mt-1 font-display text-2xl font-bold text-purple-900">{issuedCertificates}</p>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["courses", "Courses & Control"],
            ["batches", "Batches, Dates & Fees"],
            ["enrollments", pendingPayments > 0 ? `Enrollments (${pendingPayments})` : "Enrollments & Receipts"],
            ["payments", "Payment Accounts"],
            ["content", "Content Hub"],
            ["certificates", "Certificates"],
            ["users", "Accounts"],
            ["subjects", "Subjects"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={tab === value ? primaryBtn : plainBtn}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "courses" ? (
        <Classes />
      ) : tab === "batches" ? (
        <BatchesAdmin />
      ) : tab === "enrollments" ? (
        <EnrollmentsRequests />
      ) : tab === "payments" ? (
        <PaymentSettingsTab />
      ) : tab === "content" ? (
        <ContentHubTab />
      ) : tab === "certificates" ? (
        <AdminCertificatesPanel />
      ) : tab === "users" ? (
        <Users />
      ) : (
        <Subjects />
      )}
    </div>
  );
}

// -------- Tab 1: Courses, 3-State Control & Teacher Assignment --------

function Classes() {
  const queryClient = useQueryClient();
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const [editing, setEditing] = useState<ClassGroup | "new" | null>(null);
  const [filter, setFilter] = useState<"all" | CourseLaunchStatus>("all");
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const all = classes.data ?? [];
  const shown = all.filter((c) => {
    if (filter === "all") return true;
    return (c.courseStatus ?? "coming_soon") === filter;
  });

  async function handleSync() {
    setSyncing(true);
    await save(
      async () => {
        const res = await syncAcademyCoursesFn();
        await queryClient.invalidateQueries();
        return res;
      },
      "All skill courses (3 & 6 months) are synced with the LMS.",
      "Could not sync website courses.",
    );
    setSyncing(false);
  }

  async function handleStatus(c: ClassGroup, nextStatus: CourseLaunchStatus) {
    if ((c.courseStatus ?? "coming_soon") === nextStatus) return;
    setBusyId(c.id);
    const ok = await save(
      () =>
        setCourseStatusFn({
          data: {
            classId: c.id,
            status: nextStatus,
          },
        }),
      nextStatus === "open_now"
        ? `"${c.name}" is now OPEN NOW (Live immediately)!`
        : nextStatus === "enrollment_open"
          ? `"${c.name}" is set to Enrollment Open (scheduled start).`
          : `"${c.name}" marked Coming Soon (closed).`,
      "Could not update course status.",
    );
    setBusyId(null);
    if (ok) await queryClient.invalidateQueries();
  }

  async function handleDelete(c: ClassGroup) {
    if (!window.confirm(`Delete course "${c.name}"? This only works if it has no batches or students.`)) return;
    const ok = await save(
      () => deleteClassFn({ data: { id: c.id } }),
      "Course deleted.",
      "Could not delete this course.",
    );
    if (ok) await queryClient.invalidateQueries();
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
              ["coming_soon", `Coming Soon (${all.filter((c) => (c.courseStatus ?? "coming_soon") === "coming_soon").length})`],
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

                  {/* Quick Links & Edit */}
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
                        className={dangerBtn}
                        aria-label={`Delete ${c.name}`}
                        onClick={() => void handleDelete(c)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Direct 1-Click 3-State Course Launch Control */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-slate-50/70 p-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Course Status:</span>
                  {(["open_now", "enrollment_open", "coming_soon"] as const).map((opt) => {
                    const active = st === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={active || busyId === c.id}
                        onClick={() => void handleStatus(c, opt)}
                        className={cn(
                          "min-h-8 cursor-pointer rounded-lg border px-3 text-xs font-bold transition disabled:cursor-default",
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
        />
      )}
    </div>
  );
}

function ClassDialog({ group, types, onClose }: { group: ClassGroup | null; types: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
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
          await queryClient.invalidateQueries();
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

// -------- Tab 2: Batches, Start Dates & Fees --------

function batchLaunchState(b: BatchItem): CourseLaunchStatus {
  if (!b.isActive) return "coming_soon";
  return b.hasStarted ? "open_now" : "enrollment_open";
}

function BatchesAdmin() {
  const queryClient = useQueryClient();
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });
  const [filter, setFilter] = useState<"all" | CourseLaunchStatus>("all");
  const [editing, setEditing] = useState<BatchItem | "new" | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const all = batches.data ?? [];
  const shown = all.filter((b) => {
    if (filter === "all") return true;
    return batchLaunchState(b) === filter;
  });

  async function handleStatus(b: BatchItem, next: CourseLaunchStatus) {
    if (batchLaunchState(b) === next) return;
    setBusyId(b.id);
    const ok = await save(
      () => setBatchStatusFn({ data: { batchId: b.id, status: next } }),
      next === "open_now"
        ? `"${b.title}" is now OPEN NOW (Live immediately)!`
        : next === "enrollment_open"
          ? `"${b.title}" set to Enrollment Open (scheduled start).`
          : `"${b.title}" marked Coming Soon (closed).`,
      "The batch status could not be updated.",
    );
    setBusyId(null);
    if (ok) await queryClient.invalidateQueries();
  }

  async function handleDelete(b: BatchItem) {
    if (!window.confirm(`Delete batch "${b.title}"? Only empty batches with 0 applications can be deleted.`)) return;
    const ok = await save(
      () => deleteBatchFn({ data: { batchId: b.id } }),
      "Batch deleted.",
      "Could not delete this batch.",
    );
    if (ok) await queryClient.invalidateQueries();
  }

  return (
    <div className="lms-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", `All (${all.length})`],
              ["open_now", `Open Now (${all.filter((b) => batchLaunchState(b) === "open_now").length})`],
              ["enrollment_open", `Enrollment Open (${all.filter((b) => batchLaunchState(b) === "enrollment_open").length})`],
              ["coming_soon", `Coming Soon (${all.filter((b) => batchLaunchState(b) === "coming_soon").length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition ${
                filter === id
                  ? "bg-academy-navy text-white"
                  : "border border-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New batch
        </button>
      </div>

      {shown.length === 0 ? (
        <ListState query={batches} empty="No batches match this filter." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((b) => {
            const st = batchLaunchState(b);
            const meta = STATUS_META[st];
            return (
              <li key={b.id} className="space-y-3 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-bold text-academy-navy">{b.title}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-academy-navy">
                        {formatFeePKR(b.feeAmount, b.feePeriod)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-academy-royal">
                      {b.className} ({b.stream})
                      {b.teacherName ? ` • Teacher: ${b.teacherName}` : " • No teacher assigned"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Starts {b.startTime === "00:00" ? formatDatePK(b.startDate) : formatDateTimePK(b.startsAt)}
                      {b.endDate ? ` — Ends ${formatDatePK(b.endDate)}` : ""} • {b.enrolledCount ?? 0} confirmed students
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={plainBtn} onClick={() => setEditing(b)}>
                      <Pencil className="size-4" /> Edit Fee / Dates
                    </button>
                    {(b.enrolledCount ?? 0) === 0 && (
                      <button
                        type="button"
                        className={dangerBtn}
                        aria-label={`Delete ${b.title}`}
                        onClick={() => void handleDelete(b)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-slate-50/70 p-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Status:</span>
                  {(["open_now", "enrollment_open", "coming_soon"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={st === opt || busyId === b.id}
                      onClick={() => void handleStatus(b, opt)}
                      className={cn(
                        "min-h-8 cursor-pointer rounded-lg border px-3 text-xs font-bold transition disabled:cursor-default",
                        st === opt
                          ? STATUS_META[opt].activeCls
                          : "border-border bg-white text-slate-600 hover:bg-slate-100",
                      )}
                    >
                      {STATUS_META[opt].short}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <BatchAdminDialog
          key={editing === "new" ? "new" : editing.id}
          batch={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BatchAdminDialog({ batch, onClose }: { batch: BatchItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const today = todayPK();
  const initialStart = batch?.startDate ?? today;
  const initialLaunchStatus: CourseLaunchStatus = batch ? batchLaunchState(batch) : "enrollment_open";
  const [form, setForm] = useState({
    title: batch?.title ?? "",
    classId: batch ? String(batch.classId) : "",
    feeAmount: batch ? String(batch.feeAmount) : "1500",
    feePeriod: (batch?.feePeriod ?? "monthly") as "monthly" | "total",
    launchStatus: initialLaunchStatus,
    startDate: initialStart,
    startTime: batch?.startTime ?? "16:00",
    endDate: batch?.endDate ?? sessionEnd(initialStart, 3),
    description: batch?.description ?? "",
    paymentInstructions: batch?.paymentInstructions ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });

  return (
    <Modal title={batch ? `Edit Batch: ${batch.title}` : "New Batch"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const startDate = form.launchStatus === "open_now" ? today : form.startDate;
          const startTime = form.launchStatus === "open_now" ? "00:00" : form.startTime;
          const endDate =
            form.launchStatus === "open_now" && (!form.endDate || form.endDate <= today)
              ? sessionEnd(today, 3)
              : form.endDate;
          const ok = await save(
            () =>
              saveBatchFn({
                data: {
                  title: form.title,
                  feeAmount: Number(form.feeAmount),
                  feePeriod: form.feePeriod,
                  startDate,
                  startTime,
                  endDate,
                  description: form.description,
                  paymentInstructions: form.paymentInstructions,
                  id: batch?.id,
                  classId: Number(form.classId),
                  isActive: form.launchStatus !== "coming_soon",
                },
              }),
            batch ? "Batch updated & synced with website." : "Batch created & synced with website.",
            "The batch could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await queryClient.invalidateQueries();
          onClose();
        }}
      >
        <Field label="Batch title">
          <input required maxLength={160} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Course">
          <select
            required
            disabled={!!batch}
            className={inputCls}
            value={form.classId}
            onChange={(e) => {
              const course = classes.data?.find((c) => String(c.id) === e.target.value);
              setForm((f) => ({
                ...f,
                classId: e.target.value,
                ...(course?.startDate && { startDate: course.startDate, endDate: course.endDate ?? "" }),
              }));
            }}
          >
            <option value="">Choose a course</option>
            {classes.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.stream})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Fee in PKR (0 = Free)">
          <input required type="number" min={0} className={inputCls} value={form.feeAmount} onChange={(e) => set("feeAmount", e.target.value)} />
        </Field>
        <Field label="Fee Billing">
          <select
            className={inputCls}
            value={form.feePeriod}
            onChange={(e) => set("feePeriod", e.target.value === "monthly" ? "monthly" : "total")}
          >
            <option value="monthly">Per Month</option>
            <option value="total">Full Course</option>
          </select>
        </Field>
        <Field label="Batch status" className="sm:col-span-2">
          <select
            className={inputCls}
            value={form.launchStatus}
            onChange={(e) => {
              const next = e.target.value as CourseLaunchStatus;
              setForm((f) => {
                if (next === "open_now") {
                  return {
                    ...f,
                    launchStatus: next,
                    startDate: today,
                    startTime: "00:00",
                    endDate: f.endDate && f.endDate > today ? f.endDate : sessionEnd(today, 3),
                  };
                }
                if (next === "enrollment_open" && f.startDate <= today) {
                  const upcoming = addDaysPK(today, 7);
                  return {
                    ...f,
                    launchStatus: next,
                    startDate: upcoming,
                    startTime: "16:00",
                    endDate: sessionEnd(upcoming, 3),
                  };
                }
                return { ...f, launchStatus: next };
              });
            }}
          >
            <option value="open_now">Open Now (Live Immediately)</option>
            <option value="enrollment_open">Enrollment Open (Scheduled Start)</option>
            <option value="coming_soon">Coming Soon (Closed)</option>
          </select>
        </Field>
        <SessionDates
          key={form.classId}
          endRequired
          start={form.startDate}
          end={form.endDate}
          onChange={(startDate, endDate) => setForm((f) => ({ ...f, startDate, endDate }))}
        />
        <Field label="Start time">
          <input required type="time" className={inputCls} value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
        </Field>
        <Field label="Short description (optional)">
          <input className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Extra payment note for this batch (optional)" className="sm:col-span-2">
          <textarea
            rows={2}
            placeholder="Optional — students automatically see your Admin Payment Accounts (JazzCash / EasyPaisa / Bank)"
            className={areaCls}
            value={form.paymentInstructions}
            onChange={(e) => set("paymentInstructions", e.target.value)}
          />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : batch ? "Save Changes" : "Create Batch"}
        </button>
      </form>
    </Modal>
  );
}

// -------- Tab 5: Full LMS Content Hub --------

function ContentHubTab() {
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const rows = classes.data ?? [];

  return (
    <div className="space-y-6">
      <div className="lms-card space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-bold text-academy-navy">Quick LMS Management Tools</h2>
          <p className="text-xs text-muted-foreground">Jump straight into any module to manage lectures, notes, quizzes, live classes &amp; students.</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { to: "/courses" as const, label: "Lectures & Video Links", icon: BookOpen },
            { to: "/resources" as const, label: "Notes, Slides & Files", icon: FolderOpen },
            { to: "/assignments" as const, label: "Assignments", icon: ClipboardList },
            { to: "/quizzes" as const, label: "Quizzes & MCQs", icon: Timer },
            { to: "/live-classes" as const, label: "Live Classes", icon: Video },
            { to: "/announcements" as const, label: "Announcements", icon: Megaphone },
            { to: "/doubts" as const, label: "Student Questions", icon: MessageSquare },
            { to: "/students" as const, label: "Enrolled Students", icon: UsersIcon },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-white p-3 text-xs font-bold text-academy-navy transition hover:border-academy-royal/40 hover:bg-blue-50/40"
              >
                <Icon className="size-4 shrink-0 text-academy-gold" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="lms-card">
        <div className="border-b border-border p-4">
          <h2 className="font-display text-lg font-bold text-academy-navy">Course Content Readiness</h2>
          <p className="text-xs text-muted-foreground">Track weeks, video link progress, resources, assignments, and quizzes per course.</p>
        </div>
        {!rows.length ? (
          <ListState query={classes} empty="No courses yet." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((c) => {
              const total = c.lessonCount ?? 0;
              const linked = c.linkedVideoCount ?? 0;
              const pct = total > 0 ? Math.round((linked / total) * 100) : 0;
              const st: CourseLaunchStatus = c.courseStatus ?? "coming_soon";
              return (
                <li key={c.id} className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-academy-navy">{c.name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[st].badgeCls}`}>
                          {STATUS_META[st].short}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {c.weekCount ?? 0} weeks • {linked}/{total} videos linked ({pct}%) • {c.resourceCount ?? 0} resources •{" "}
                        {c.assignmentCount ?? 0} assignments • {c.quizCount ?? 0} quizzes
                      </p>
                    </div>
                    {c.subjectId && (
                      <div className="flex flex-wrap gap-1.5">
                        <Link to="/courses" search={{ subject: c.subjectId }} className={plainBtn}>
                          <BookOpen className="size-3.5" /> Open Lectures
                        </Link>
                        <Link to="/resources" search={{ subject: c.subjectId }} className={plainBtn}>
                          <FolderOpen className="size-3.5" /> Open Resources
                        </Link>
                      </div>
                    )}
                  </div>
                  {total > 0 && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : "bg-academy-gold")}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

// -------- Tab 3: Payment Accounts (JazzCash / EasyPaisa / Bank) --------

const EMPTY_SETTINGS: PaymentSettings = {
  jazzcashEnabled: true,
  jazzcashTitle: "",
  jazzcashNumber: "",
  easypaisaEnabled: true,
  easypaisaTitle: "",
  easypaisaNumber: "",
  bankEnabled: true,
  bankName: "",
  bankTitle: "",
  bankAccount: "",
  bankIban: "",
  campusNote: "",
  whatsappNumber: "+92 313 8272600",
};

function PaymentSettingsTab() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ["payment-settings"],
    queryFn: () => getPaymentSettingsFn(),
  });
  const [form, setForm] = useState<PaymentSettings>(EMPTY_SETTINGS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!settingsQuery.data) return;
    const d = settingsQuery.data;
    setForm({
      jazzcashEnabled: d.jazzcashEnabled,
      jazzcashTitle: d.jazzcashTitle ?? "",
      jazzcashNumber: d.jazzcashNumber ?? "",
      easypaisaEnabled: d.easypaisaEnabled,
      easypaisaTitle: d.easypaisaTitle ?? "",
      easypaisaNumber: d.easypaisaNumber ?? "",
      bankEnabled: d.bankEnabled,
      bankName: d.bankName ?? "",
      bankTitle: d.bankTitle ?? "",
      bankAccount: d.bankAccount ?? "",
      bankIban: d.bankIban ?? "",
      campusNote: d.campusNote ?? "",
      whatsappNumber: d.whatsappNumber ?? "",
    });
  }, [settingsQuery.data]);

  const set = <K extends keyof PaymentSettings>(key: K, value: PaymentSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await save(
      () => savePaymentSettingsFn({ data: form }),
      "Payment accounts saved! Website & LMS students now see these exact details.",
      "Could not save payment settings.",
    );
    setBusy(false);
    if (ok) await queryClient.invalidateQueries({ queryKey: ["payment-settings"] });
  }

  return (
    <div className="space-y-6">
      <form className="lms-card space-y-6 p-4 sm:p-6" onSubmit={handleSubmit}>
        <div>
          <h2 className="font-display text-lg font-bold text-academy-navy">
            Global Fee Payment Accounts
          </h2>
          <p className="text-xs text-muted-foreground">
            Changes saved here appear immediately on the Website admissions form, LMS enrollment page, and student payment popup.
          </p>
        </div>

        {/* JazzCash */}
        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-rose-700">JazzCash Account</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.jazzcashEnabled}
                onChange={(e) => set("jazzcashEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account Title">
              <input
                maxLength={120}
                placeholder="e.g. Muhammad Zain"
                className={inputCls}
                value={form.jazzcashTitle ?? ""}
                onChange={(e) => set("jazzcashTitle", e.target.value)}
              />
            </Field>
            <Field label="JazzCash Number">
              <input
                maxLength={40}
                placeholder="e.g. 0300-1234567"
                className={inputCls}
                value={form.jazzcashNumber ?? ""}
                onChange={(e) => set("jazzcashNumber", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* EasyPaisa */}
        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-emerald-700">EasyPaisa Account</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.easypaisaEnabled}
                onChange={(e) => set("easypaisaEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account Title">
              <input
                maxLength={120}
                placeholder="e.g. Muhammad Zain"
                className={inputCls}
                value={form.easypaisaTitle ?? ""}
                onChange={(e) => set("easypaisaTitle", e.target.value)}
              />
            </Field>
            <Field label="EasyPaisa Number">
              <input
                maxLength={40}
                placeholder="e.g. 0345-1234567"
                className={inputCls}
                value={form.easypaisaNumber ?? ""}
                onChange={(e) => set("easypaisaNumber", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* Bank Transfer */}
        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-academy-royal">Bank Account Transfer</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.bankEnabled}
                onChange={(e) => set("bankEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bank Name">
              <input
                maxLength={120}
                placeholder="e.g. Meezan Bank / HBL"
                className={inputCls}
                value={form.bankName ?? ""}
                onChange={(e) => set("bankName", e.target.value)}
              />
            </Field>
            <Field label="Account Title">
              <input
                maxLength={120}
                placeholder="e.g. The Century Academy"
                className={inputCls}
                value={form.bankTitle ?? ""}
                onChange={(e) => set("bankTitle", e.target.value)}
              />
            </Field>
            <Field label="Account Number">
              <input
                maxLength={80}
                placeholder="e.g. 01020304050607"
                className={inputCls}
                value={form.bankAccount ?? ""}
                onChange={(e) => set("bankAccount", e.target.value)}
              />
            </Field>
            <Field label="IBAN (optional)">
              <input
                maxLength={60}
                placeholder="e.g. PK00MEZN0001020304050607"
                className={inputCls}
                value={form.bankIban ?? ""}
                onChange={(e) => set("bankIban", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* Campus & WhatsApp */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp Number for Fee Confirmation">
            <input
              maxLength={40}
              placeholder="+92 313 8272600"
              className={inputCls}
              value={form.whatsappNumber ?? ""}
              onChange={(e) => set("whatsappNumber", e.target.value)}
            />
          </Field>
          <Field label="Campus Office Payment Note" className="sm:col-span-2">
            <textarea
              rows={2}
              maxLength={500}
              className={areaCls}
              value={form.campusNote ?? ""}
              onChange={(e) => set("campusNote", e.target.value)}
            />
          </Field>
        </div>

        <button type="submit" disabled={busy || settingsQuery.isLoading} className={primaryBtn}>
          <Save className="size-4" />
          {busy ? "Saving…" : "Save Payment Accounts"}
        </button>
      </form>

      <div className="lms-card space-y-3 p-4 sm:p-6">
        <h3 className="font-display text-base font-bold text-academy-navy">Live Student Preview</h3>
        <PaymentAccountsCard settings={form} />
      </div>
    </div>
  );
}

// -------- Tab 4: User Accounts --------

function Users() {
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [editing, setEditing] = useState<DirectoryUser | "new" | null>(null);
  const term = search.trim().toLowerCase();
  const shown = (users.data ?? []).filter(
    (u) =>
      (!role || u.role === role) &&
      (!term || `${u.name} ${u.email} ${u.rollNo ?? ""} ${u.className ?? ""}`.toLowerCase().includes(term)),
  );
  return (
    <div className="lms-card">
      <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_10rem_auto]">
        <input
          className={inputCls}
          aria-label="Search"
          placeholder="Search name, e-mail, roll no or class"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={inputCls}
          aria-label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole | "")}
        >
          <option value="">All roles</option>
          {Object.entries(ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New account
        </button>
      </div>
      {shown.length === 0 ? (
        <ListState query={users} empty="No account found." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {u.name} {!u.isActive && <span className="text-xs text-rose-700">(closed)</span>}
                </p>
                <p className="break-all text-xs text-muted-foreground">{u.email}</p>
                <p className="text-xs text-slate-600">
                  {ROLES[u.role]}
                  {u.className ? `, ${u.className}` : ""}
                  {u.rollNo ? ` (${u.rollNo})` : ""}
                  {u.role === "parent"
                    ? `, ${u.childIds.map((id) => users.data?.find((x) => x.id === id)?.name).filter(Boolean).join(" and ") || "no child linked"}`
                    : ""}
                </p>
              </div>
              <button type="button" className={plainBtn} aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
                <Pencil className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <AccountDialog
          user={editing === "new" ? null : editing}
          students={(users.data ?? []).filter((u) => u.role === "student")}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

// -------- Tab 5: Subjects --------

function Subjects() {
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const [editing, setEditing] = useState<SubjectItem | "new" | null>(null);
  return (
    <div className="lms-card">
      <div className="border-b border-border p-4">
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New subject
        </button>
      </div>
      {!subjects.data?.length ? (
        <ListState query={subjects} empty="No subjects yet." />
      ) : (
        <ul className="divide-y divide-border">
          {subjects.data.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {s.name} ({s.code})
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.className}, {s.teacherName ?? "no teacher yet"}
                </p>
              </div>
              <button type="button" className={plainBtn} aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
                <Pencil className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <SubjectDialog subject={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SubjectDialog({ subject, onClose }: { subject: SubjectItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    classId: subject ? String(subject.classId) : "",
    code: subject?.code ?? "",
    name: subject?.name ?? "",
    teacherId: subject?.teacherId ? String(subject.teacherId) : "",
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  return (
    <Modal title={subject ? `Edit ${subject.name}` : "New subject"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () =>
              saveSubjectFn({
                data: {
                  ...form,
                  id: subject?.id,
                  classId: Number(form.classId),
                  teacherId: Number(form.teacherId) || null,
                },
              }),
            "Subject saved.",
            "The subject could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await queryClient.invalidateQueries({ queryKey: ["subjects"] });
          await queryClient.invalidateQueries({ queryKey: ["classes"] });
          onClose();
        }}
      >
        <Field label="Course">
          <select
            required
            disabled={Boolean(subject)}
            className={inputCls}
            value={form.classId}
            onChange={(e) => set("classId", e.target.value)}
          >
            <option value="">Choose a course</option>
            {classes.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Teacher">
          <select className={inputCls} value={form.teacherId} onChange={(e) => set("teacherId", e.target.value)}>
            <option value="">No teacher yet</option>
            {users.data
              ?.filter((u) => u.role === "teacher" && (u.isActive || String(u.id) === form.teacherId))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Subject name">
          <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Code, for example CHM-101">
          <input required maxLength={30} className={inputCls} value={form.code} onChange={(e) => set("code", e.target.value)} />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save subject"}
        </button>
      </form>
    </Modal>
  );
}
