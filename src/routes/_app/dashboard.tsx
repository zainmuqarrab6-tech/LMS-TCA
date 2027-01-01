import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Megaphone,
  MessageSquare,
  Receipt,
  Users,
  Video,
} from "lucide-react";
import { OfficialReceiptModal } from "@/components/FeeReceiptView";
import { JoinLive } from "@/components/JoinLive";
import { ListState } from "@/components/ui";
import { getDashboardSummaryFn } from "@/lib/auth-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { NOT_PAID } from "@/lib/types";
import { formatCurrencyPKR, formatDatePK, formatDateTimePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = Route.useRouteContext();
  const [receiptId, setReceiptId] = useState<number | null>(null);
  const summary = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => getDashboardSummaryFn(),
    refetchInterval: 60_000,
  });

  const { data } = summary;
  const stats = data?.stats;

  if (summary.isError && !data) {
    return (
      <div className="lms-card">
        <ListState query={summary} empty="" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#07172c] via-[#0b2545] to-[#133e87] p-6 sm:p-8 text-white shadow-lg">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-academy-gold/20 blur-2xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-amber-300 font-semibold">
              {user.stream ? user.stream : "Courses Portal"}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Welcome back, {user.name.split(" ")[0]}!
            </h1>
            <p className="text-blue-100/85 text-sm mt-1">
              {user.role === "admin" && "Manage 3 & 6-month courses, batches, instructors, students, lectures and announcements."}
              {user.role === "teacher" && "Upload lectures & notes, grade homework, run quizzes, and teach live."}
              {user.role === "student" && `${user.className || "Student"} — stay on top of lectures, quizzes, and deadlines.`}
              {user.role === "parent" && "Read-only overview of your children's lectures, assignments and quizzes."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/courses"
              className="rounded-xl bg-amber-500 hover:bg-amber-400 text-academy-navy inline-flex min-h-11 items-center px-4 text-sm font-bold transition"
            >
              Open Courses
            </Link>
            <Link
              to="/live-classes"
              className="rounded-xl bg-white/15 hover:bg-white/25 text-white inline-flex min-h-11 items-center px-4 text-sm font-semibold border border-white/20 transition"
            >
              Live Classes
            </Link>
          </div>
        </div>
      </div>

      {/* Monthly fee (months 2, 3, ...): from a week before it is due */}
      {(user.role === "student" || user.role === "parent") && data?.feeNotice && (() => {
        const fee = data.feeNotice;
        const waiting = fee.proofStatus === "pending";
        return (
          <section
            className={`lms-card border-l-4 p-4 sm:p-5 ${
              fee.locked ? "border-l-rose-500" : waiting ? "border-l-emerald-500" : "border-l-amber-500"
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-bold text-academy-navy">
                  {fee.locked ? <Lock className="size-4 shrink-0 text-rose-600" /> : <Receipt className="size-4 shrink-0 text-amber-600" />}
                  {waiting
                    ? `${fee.voucherMonth} fee sent, the office is checking it`
                    : `${fee.voucherMonth} fee: ${formatCurrencyPKR(fee.amountLeft)}, due ${formatDatePK(fee.dueDate)}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fee.locked
                    ? "New weeks are closed until this fee is paid. Send your payment to open them again."
                    : waiting
                      ? "Your weeks stay open while the office checks your payment."
                      : fee.proofStatus === "rejected"
                        ? "The office could not accept your last payment. Open Fee Status to see why and send it again."
                        : "Pay by JazzCash, EasyPaisa or bank and send the transaction ID from Fee Status."}
                </p>
              </div>
              {!waiting && (
                <Link
                  to="/fees"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-academy-navy px-5 text-sm font-bold text-white transition hover:bg-academy-navy-light"
                >
                  Pay fee
                </Link>
              )}
            </div>
          </section>
        );
      })()}

      {/* Continue Where You Left Off (Student) */}
      {user.role === "student" && data?.continueLearning && (() => {
        const cl = data.continueLearning;
        const pct = cl.totalOpenCount > 0 ? Math.round((cl.completedCount / cl.totalOpenCount) * 100) : 0;
        const mins = Math.floor(cl.positionSeconds / 60);
        const secs = String(cl.positionSeconds % 60).padStart(2, "0");
        return (
          <section className="lms-card border-l-4 border-l-academy-gold p-4 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                  Continue Where You Left Off • {cl.courseName} • {cl.weekLabel}
                </p>
                <h2 className="break-words font-display text-lg font-bold text-academy-navy sm:text-xl">
                  {cl.lessonTitle}
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {cl.completedCount} of {cl.totalOpenCount} open lessons completed ({pct}%)
                  </span>
                  {cl.positionSeconds > 3 && (
                    <span className="font-semibold text-academy-royal">
                      Saved at {mins}:{secs}
                    </span>
                  )}
                </div>
                <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              <Link
                to="/courses"
                search={{ subject: cl.subjectId, lesson: cl.lessonId }}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-academy-navy px-5 text-sm font-bold text-white transition hover:bg-academy-navy-light"
              >
                {cl.positionSeconds > 3 ? `Resume at ${mins}:${secs}` : "Start Lesson"}
              </Link>
            </div>
          </section>
        );
      })()}

      {/* Admin Control Center Summary */}
      {user.role === "admin" && data?.adminStats && (
        <section className="lms-card space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-academy-navy">Admin Control Center</h2>
              <p className="text-xs text-muted-foreground">
                Control courses, teachers, batch start dates, fees, payment accounts &amp; student enrollments from one place.
              </p>
            </div>
            <Link
              to="/admin"
              search={{ tab: "payments" }}
              className="inline-flex min-h-9 items-center rounded-lg border border-academy-royal/30 bg-blue-50 px-3 text-xs font-bold text-academy-royal hover:bg-blue-100"
            >
              Payment Accounts
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Link to="/batches" className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 transition hover:bg-amber-50">
              <p className="text-[11px] font-semibold text-amber-800">Pending Approvals</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-900">{data.adminStats.pendingEnrollments}</p>
            </Link>
            <Link
              to="/admin"
              search={{ tab: "batches" }}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 transition hover:bg-emerald-50"
            >
              <p className="text-[11px] font-semibold text-emerald-800">Open Batches</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-900">{data.adminStats.openBatches}</p>
            </Link>
            <Link
              to="/admin"
              search={{ tab: "batches" }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:bg-slate-100"
            >
              <p className="text-[11px] font-semibold text-slate-600">Coming Soon</p>
              <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{data.adminStats.comingSoonBatches}</p>
            </Link>
            <Link
              to="/admin"
              search={{ tab: "courses" }}
              className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 transition hover:bg-blue-50"
            >
              <p className="text-[11px] font-semibold text-academy-royal">Total Courses</p>
              <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{data.adminStats.totalCourses}</p>
            </Link>
            <Link
              to="/admin"
              search={{ tab: "users" }}
              className="rounded-xl border border-purple-200 bg-purple-50/70 p-3.5 transition hover:bg-purple-50"
            >
              <p className="text-[11px] font-semibold text-purple-800">Active Teachers</p>
              <p className="mt-1 font-display text-2xl font-bold text-purple-900">{data.adminStats.totalTeachers}</p>
            </Link>
            <Link
              to="/admin"
              search={{ tab: "certificates" }}
              className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 transition hover:bg-emerald-100"
            >
              <p className="text-[11px] font-semibold text-emerald-800">Issued Certificates</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-900">{data.adminStats.issuedCertificates}</p>
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin"
              search={{ tab: "courses" }}
              className="inline-flex min-h-9 items-center rounded-lg bg-academy-navy px-3.5 text-xs font-bold text-white hover:bg-academy-navy-light"
            >
              Courses &amp; Teachers
            </Link>
            <Link
              to="/admin"
              search={{ tab: "batches" }}
              className="inline-flex min-h-9 items-center rounded-lg border border-border bg-white px-3.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
            >
              Batches, Dates &amp; Fees
            </Link>
            <Link
              to="/admin"
              search={{ tab: "payments" }}
              className="inline-flex min-h-9 items-center rounded-lg border border-border bg-white px-3.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
            >
              JazzCash / EasyPaisa / Bank
            </Link>
            <Link
              to="/students"
              className="inline-flex min-h-9 items-center rounded-lg border border-border bg-white px-3.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
            >
              Enrolled Students
            </Link>
            <Link
              to="/admin"
              search={{ tab: "certificates" }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Award className="size-3.5" /> Certificates
            </Link>
            <Link
              to="/batches"
              className="inline-flex min-h-9 items-center rounded-lg border border-border bg-white px-3.5 text-xs font-semibold text-academy-navy hover:bg-slate-50"
            >
              Verify Payments
            </Link>
          </div>
        </section>
      )}

      {/* Student / Parent Enrollment & Payment Confirmation Gate Status */}
      {(user.role === "student" || user.role === "parent") && (
        <section className="lms-card space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-academy-navy">
                My Enrollment &amp; Batch Access Status
              </h2>
              <p className="text-xs text-muted-foreground">
                Your account is active. Batch lectures unlock strictly after fee payment confirmation.
              </p>
            </div>
            {user.role === "student" && (
              <Link
                to="/apply"
                className="inline-flex min-h-10 items-center rounded-xl border border-academy-royal/30 bg-blue-50 px-3.5 text-xs font-bold text-academy-royal hover:bg-blue-100"
              >
                + Enroll in Another Course
              </Link>
            )}
          </div>

          {!data?.enrollments?.length ? (
            <div className="rounded-xl border border-dashed border-border bg-slate-50 p-5 text-center">
              <p className="text-sm text-muted-foreground">
                You are not enrolled in any batch yet.
              </p>
              {user.role === "student" && (
                <Link
                  to="/apply"
                  className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-academy-navy px-4 text-xs font-bold text-white hover:bg-academy-navy-light"
                >
                  Apply for a Course
                </Link>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.enrollments.map((enr) => {
                const confirmed = enr.status === "approved" && enr.paymentConfirmed;
                const unpaid = enr.status === "pending" && enr.paymentMethod === NOT_PAID;
                const underCheck = enr.status === "pending" && !unpaid;
                return (
                  <div
                    key={enr.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-white p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                          {enr.className}
                        </span>
                        {enr.applicationNo && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                            {enr.applicationNo}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-academy-navy">{enr.batchTitle}</h3>
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-semibold">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                          Account: Active
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 ${
                            confirmed
                              ? "bg-emerald-50 text-emerald-700"
                              : enr.status === "rejected"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          Payment:{" "}
                          {confirmed
                            ? "Confirmed"
                            : enr.status === "rejected"
                              ? "Rejected"
                              : underCheck
                                ? "Under Verification"
                                : "Pending"}
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 pt-1 text-xs text-slate-600">
                        {confirmed ? (
                          enr.hasStarted ? (
                            <>
                              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                              Batch Active &amp; Unlocked
                            </>
                          ) : (
                            <>
                              <Clock className="size-3.5 shrink-0 text-emerald-600" />
                              Starts {formatDateTimePK(enr.startsAt)}
                            </>
                          )
                        ) : (
                          <>
                            <Lock className="size-3.5 shrink-0 text-amber-600" />
                            Batch Locked until payment is confirmed
                          </>
                        )}
                      </p>
                      {enr.adminNote && (
                        <p className="text-xs italic text-slate-500">Office note: {enr.adminNote}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {confirmed && enr.hasStarted ? (
                        <Link
                          to="/courses"
                          className="inline-flex min-h-9 items-center rounded-lg bg-academy-navy px-3 text-xs font-bold text-white hover:bg-academy-navy-light"
                        >
                          Open Lectures
                        </Link>
                      ) : unpaid || enr.status === "rejected" ? (
                        <Link
                          to="/batches"
                          search={{ pay: enr.batchId }}
                          className="inline-flex min-h-9 items-center rounded-lg bg-amber-500 px-3 text-xs font-bold text-academy-navy hover:bg-amber-400"
                        >
                          {enr.status === "rejected" ? "Submit Payment Again" : "Submit Fee Payment"}
                        </Link>
                      ) : (
                        <Link
                          to="/batches"
                          className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs font-semibold text-academy-navy hover:bg-slate-50"
                        >
                          View Status
                        </Link>
                      )}
                      {confirmed && enr.receiptNo && (
                        <button
                          type="button"
                          onClick={() => setReceiptId(enr.id)}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <Receipt className="size-3.5" /> Fee Receipt
                        </button>
                      )}
                      {enr.certificateNo && (
                        <Link
                          to="/certificates"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Award className="size-3.5" /> Certificate Issued — Download
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Subjects"
          value={!stats ? "…" : String(stats?.subjects ?? 0)}
          icon={BookOpen}
          tone="navy"
        />
        {(user.role === "admin" || user.role === "teacher") ? (
          <StatCard
            label={user.role === "teacher" ? "My Students" : "Students"}
            value={!stats ? "…" : String(stats?.totalStudents ?? 0)}
            icon={Users}
            tone="blue"
          />
        ) : LMS_KEEPS_SCHOOL_RECORDS && (
          <StatCard
            label="Attendance"
            value={
              !stats
                ? "…"
                : stats?.attendancePercent !== null && stats?.attendancePercent !== undefined
                  ? `${stats.attendancePercent}%`
                  : "N/A"
            }
            icon={CalendarCheck}
            tone="emerald"
          />
        )}
        <StatCard
          label="Active Assignments"
          value={!stats ? "…" : String(stats?.pendingAssignments ?? 0)}
          icon={ClipboardList}
          tone="gold"
        />
        {user.role === "student" || user.role === "parent" ? LMS_KEEPS_SCHOOL_RECORDS && (
          <StatCard
            label="Pending Fees"
            value={!stats ? "…" : formatCurrencyPKR(stats?.unpaidFeeTotal ?? 0)}
            icon={Receipt}
            tone={(stats?.unpaidFeeTotal ?? 0) > 0 ? "rose" : "emerald"}
          />
        ) : (
          <StatCard
            label="Open Questions"
            value={!stats ? "…" : String(stats?.openDoubts ?? 0)}
            icon={MessageSquare}
            tone="blue"
          />
        )}
      </div>

      {/* Two-column content */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upcoming Live Classes */}
        <div className="lms-card min-w-0 p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-academy-navy flex items-center gap-2">
              <Video className="w-5 h-5 text-academy-blue" />
              Upcoming Live Classes
            </h2>
            <Link to="/live-classes" className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-academy-royal hover:underline">
              View all
            </Link>
          </div>

          {!data?.liveClasses?.length ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No upcoming live classes scheduled yet.
            </p>
          ) : (
            <div className="space-y-3">
              {data.liveClasses.map((lc) => (
                <div
                  key={lc.id}
                  className="rounded-xl border border-border p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-academy-navy break-words">{lc.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {lc.subjectName} • {lc.teacherName} • {lc.platform}
                    </p>
                    <p className="text-xs text-academy-royal font-medium mt-1">
                      {formatDateTimePK(lc.scheduledAt)} ({lc.durationMinutes} min)
                    </p>
                  </div>
                  {lc.meetingUrl && <JoinLive id={lc.id} platform={lc.platform} url={lc.meetingUrl} />}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Latest Announcements */}
        <div className="lms-card min-w-0 p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-academy-navy flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-academy-gold" />
              Latest Announcements
            </h2>
            <Link to="/announcements" className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-academy-royal hover:underline">
              View all
            </Link>
          </div>

          {!data?.announcements?.length ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No announcements posted yet.
            </p>
          ) : (
            <div className="space-y-3">
              {data.announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-border p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-academy-navy">{a.title}</p>
                    {a.isPinned && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{a.body}</p>
                  <p className="text-[11px] text-slate-500 pt-1">
                    {a.authorName} • {formatDateTimePK(a.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {receiptId !== null && (
        <OfficialReceiptModal enrollmentId={receiptId} onClose={() => setReceiptId(null)} />
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof BookOpen;
  tone: "navy" | "blue" | "gold" | "emerald" | "rose";
}) {
  const styles = {
    navy: "bg-[#0b2545]/10 text-[#0b2545]",
    blue: "bg-sky-100 text-sky-700",
    gold: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
  }[tone];

  return (
    <div className="lms-card p-4 sm:p-5 flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="font-display text-lg sm:text-2xl font-bold text-academy-navy mt-1 break-words">{value}</p>
      </div>
      <div className={`hidden min-[400px]:flex w-10 h-10 rounded-xl items-center justify-center shrink-0 ${styles}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
