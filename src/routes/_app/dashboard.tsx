import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarCheck,
  ClipboardList,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Receipt,
  Users,
  Video,
} from "lucide-react";
import { ListState } from "@/components/ui";
import { getDashboardSummaryFn } from "@/lib/auth-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { formatCurrencyPKR, formatDateTimePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = Route.useRouteContext();
  const summary = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => getDashboardSummaryFn(),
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
              {user.stream ? `${user.stream} Stream` : "Academic Portal"}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Welcome back, {user.name.split(" ")[0]}!
            </h1>
            <p className="text-blue-100/85 text-sm mt-1">
              {user.role === "admin" && "Manage classes, faculty, students, lectures and announcements."}
              {user.role === "teacher" && "Upload lectures & notes, grade homework, run quizzes, and teach live."}
              {user.role === "student" && `${user.className || "Student"} — stay on top of lectures, quizzes, and deadlines.`}
              {user.role === "parent" && "Read-only overview of your children's lectures, assignments and quizzes."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/courses"
              className="rounded-xl bg-amber-500 hover:bg-amber-600 text-white inline-flex min-h-11 items-center px-4 text-sm font-semibold transition"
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
                  <a
                    href={lc.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-academy-navy hover:bg-academy-navy-light text-white min-h-11 px-3 text-xs font-semibold transition"
                  >
                    Join <ExternalLink className="w-3.5 h-3.5" />
                  </a>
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
