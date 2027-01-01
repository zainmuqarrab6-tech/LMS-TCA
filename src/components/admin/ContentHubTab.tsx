import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardList,
  FolderOpen,
  Megaphone,
  MessageSquare,
  Timer,
  Users as UsersIcon,
  Video,
} from "lucide-react";
import { ListState, plainBtn } from "@/components/ui";
import { getClassesFn } from "@/lib/lms-fns";
import type { CourseLaunchStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { STATUS_META } from "./statusMeta";

export function ContentHubTab() {
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const rows = classes.data ?? [];

  return (
    <div className="space-y-6">
      <div className="lms-card space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-bold text-academy-navy">Quick LMS Management Tools</h2>
          <p className="text-xs text-muted-foreground">
            Jump straight into any module to manage lectures, notes, quizzes, live classes &amp; students.
          </p>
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
          <p className="text-xs text-muted-foreground">
            Track weeks, video link progress, resources, assignments, and quizzes per course.
          </p>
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
                        {c.weekCount ?? 0} weeks • {linked}/{total} videos linked ({pct}%) • {c.resourceCount ?? 0}{" "}
                        resources • {c.assignmentCount ?? 0} assignments • {c.quizCount ?? 0} quizzes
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
                        className={cn(
                          "h-full rounded-full transition-all",
                          pct === 100 ? "bg-emerald-500" : "bg-academy-gold",
                        )}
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
