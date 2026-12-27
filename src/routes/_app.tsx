import { useState } from "react";
import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import {
  BookOpen,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Receipt,
  Settings,
  Timer,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getCurrentUserFn, logoutFn } from "@/lib/auth-fns";
import { cn, initials } from "@/lib/utils";
import type { SessionUser } from "@/lib/types";

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (!user) {
      throw redirect({ to: "/login" });
    }
    return { user };
  },
  component: AppShellLayout,
});

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: SessionUser["role"][];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/batches", label: "Batches & Payments", icon: Layers },
  { to: "/courses", label: "Courses & Lectures", icon: BookOpen },
  { to: "/assignments", label: "Assignments", icon: ClipboardList },
  { to: "/quizzes", label: "Quizzes & MCQs", icon: Timer },
  { to: "/live-classes", label: "Live Classes", icon: Video },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/results", label: "Marks & Results", icon: GraduationCap },
  { to: "/fees", label: "Fee Status", icon: Receipt, roles: ["admin", "student", "parent"] },
  { to: "/announcements", label: "Announcements", icon: Megaphone },
  { to: "/doubts", label: "Doubts & Q&A", icon: MessageSquare },
  { to: "/admin", label: "Admin Setup", icon: Settings, roles: ["admin"] },
];

const ROLE_BADGE: Record<SessionUser["role"], string> = {
  admin: "bg-amber-100 text-amber-800 border-amber-200",
  teacher: "bg-blue-100 text-blue-800 border-blue-200",
  student: "bg-emerald-100 text-emerald-800 border-emerald-200",
  parent: "bg-purple-100 text-purple-800 border-purple-200",
};

function AppShellLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

  async function handleLogout() {
    await logoutFn();
    toast.success("Signed out safely.");
    await navigate({ to: "/login" });
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-40 h-screen w-68 shrink-0 flex flex-col bg-academy-navy text-white transition-transform duration-200",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="h-20 px-5 flex items-center justify-between border-b border-white/10">
          <Link to="/dashboard" className="flex items-center gap-3">
            <img
              src="/century-logo.png"
              alt="TCA"
              className="w-10 h-10 rounded-xl bg-white p-1 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm leading-tight truncate">
                Century Academy
              </p>
              <p className="text-[11px] text-amber-300 font-medium truncate">
                Learning Management
              </p>
            </div>
          </Link>
          <button
            type="button"
            className="lg:hidden text-white/80 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition",
                  active
                    ? "bg-white text-academy-navy shadow-sm"
                    : "text-blue-100/85 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className={cn("w-4 h-4 shrink-0", active ? "text-academy-gold" : "text-blue-200/80")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-academy-gold text-white font-bold text-sm flex items-center justify-center shrink-0">
              {initials(user.name)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{user.name}</p>
              <p className="text-[11px] text-blue-200/75 capitalize truncate">
                {user.role}
                {user.className ? ` • ${user.className}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-rose-500/90 py-2 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-border px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-border text-foreground"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs text-muted-foreground hidden sm:block">
                The Century Academy of Science, Commerce &amp; Arts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user.role === "parent" && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                Read-Only Parent View
              </span>
            )}
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-semibold border capitalize",
                ROLE_BADGE[user.role],
              )}
            >
              {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
