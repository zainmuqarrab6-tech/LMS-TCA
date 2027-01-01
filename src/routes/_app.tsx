import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  Layers,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Receipt,
  Settings,
  Timer,
  Users,
  Video,
  X,
} from "lucide-react";
import { Field, Modal, inputCls, primaryBtn, save } from "@/components/ui";
import { changeMyPasswordFn, getCurrentUserFn, logoutFn } from "@/lib/auth-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { cn, initials } from "@/lib/utils";
import type { SessionUser } from "@/lib/types";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.fetchQuery({
      queryKey: ["current-user"],
      queryFn: () => getCurrentUserFn(),
      staleTime: 60_000,
    });
    if (!user) {
      context.queryClient.removeQueries({ queryKey: ["current-user"] });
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
  schoolRecord?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/batches", label: "Batches & Payments", icon: Layers },
  { to: "/courses", label: "Courses & Lectures", icon: BookOpen },
  { to: "/resources", label: "Resources", icon: FolderOpen },
  { to: "/assignments", label: "Assignments", icon: ClipboardList },
  { to: "/quizzes", label: "Quizzes & MCQs", icon: Timer },
  { to: "/live-classes", label: "Live Classes", icon: Video },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck, schoolRecord: true },
  { to: "/results", label: "Marks & Results", icon: GraduationCap, schoolRecord: true },
  { to: "/fees", label: "Fee Status", icon: Receipt, schoolRecord: true, roles: ["admin", "student", "parent"] },
  { to: "/certificates", label: "Certificates", icon: Award, roles: ["admin", "student", "parent"] },
  { to: "/announcements", label: "Announcements", icon: Megaphone },
  { to: "/doubts", label: "Questions", icon: MessageSquare },
  { to: "/students", label: "Students", icon: Users, roles: ["admin", "teacher"] },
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
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Close mobile drawer when resizing to desktop so Radix Dialog never traps focus behind a hidden overlay
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setSidebarOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.includes(user.role)) && (LMS_KEEPS_SCHOOL_RECORDS || !item.schoolRecord),
  );

  async function handleLogout() {
    // A full page load also forgets everything this person has seen
    if (await save(() => logoutFn(), null, "You could not be signed out. Check your internet.")) {
      try {
        const prefix = `lms-quiz-${user.id}-`;
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) toRemove.push(k);
        }
        for (const k of toRemove) localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
      window.location.assign("/login");
    }
  }

  function renderSidebarBody(onClose?: () => void) {
    return (
      <>
        <div className="h-20 px-5 flex items-center justify-between border-b border-white/10">
          <Link to="/dashboard" onClick={onClose} className="flex items-center gap-3">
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
          {onClose && (
            <button
              type="button"
              aria-label="Close menu"
              className="lg:hidden grid size-11 shrink-0 place-items-center text-white/80 hover:text-white cursor-pointer"
              onClick={onClose}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 min-h-11 px-3.5 rounded-xl text-sm font-medium transition",
                  active
                    ? "bg-white text-academy-navy shadow-sm"
                    : "text-blue-100/85 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className={cn("w-4 h-4 shrink-0", active ? "text-academy-gold" : "text-blue-200/80")} />
                <span>{item.to === "/students" && user.role === "teacher" ? "My Students" : item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] border-t border-white/10 space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-academy-gold text-academy-navy font-bold text-sm flex items-center justify-center shrink-0">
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
            onClick={() => {
              onClose?.();
              setChangingPassword(true);
            }}
            className="w-full min-h-11 flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-11 flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-rose-500/90 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-dvh flex bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-academy-navy focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to content
      </a>

      {/* Mobile Drawer (Radix Dialog: traps focus & closes on Escape) */}
      <Dialog.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden" />
          <Dialog.Content
            aria-label="Navigation menu"
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-40 flex h-dvh w-68 flex-col bg-academy-navy text-white shadow-2xl outline-none lg:hidden"
          >
            <Dialog.Title className="sr-only">Navigation Menu</Dialog.Title>
            {renderSidebarBody(() => setSidebarOpen(false))}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky top-0 left-0 z-20 h-dvh w-68 shrink-0 flex-col bg-academy-navy text-white">
        {renderSidebarBody()}
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-border px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden grid size-11 place-items-center rounded-lg border border-border text-foreground"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="font-display text-sm font-bold text-academy-navy lg:hidden">
                {visibleNav.find((n) => pathname.startsWith(n.to))?.label}
              </p>
              <p className="text-xs text-muted-foreground hidden lg:block">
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

        <main id="main" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto outline-none">
          <Outlet />
        </main>
      </div>
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
    </div>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Change password" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () => changeMyPasswordFn({ data: { current, next } }),
            "Your password is changed. Other devices are signed out.",
            "The password could not be changed.",
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Current password">
          <input required type="password" autoComplete="current-password" className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password (at least 8 letters)">
          <input required type="password" minLength={8} maxLength={200} autoComplete="new-password" className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
    </Modal>
  );
}
