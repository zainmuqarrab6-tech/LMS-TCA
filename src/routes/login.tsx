import { useEffect, useState } from "react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, GraduationCap, ShieldCheck, Users, ArrowRight, Eye, EyeOff } from "lucide-react";
import {
  confirmPasswordResetFn,
  getCurrentUserFn,
  loginFn,
  requestPasswordResetFn,
} from "@/lib/auth-fns";
import { LMS_SITE, canonicalUrl } from "@/lib/site-meta";
import { errorText } from "@/lib/utils";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: `${LMS_SITE.lmsName} — Sign In` },
      { name: "description", content: LMS_SITE.description },
      { property: "og:title", content: `${LMS_SITE.lmsName} — Sign In` },
      { property: "og:description", content: LMS_SITE.description },
    ],
    links: [{ rel: "canonical", href: canonicalUrl("/login") }],
  }),
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (user) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  // On a slow phone the button can be tapped before the page works: the form would only reload
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await requestPasswordResetFn({ data: { email } });
      setInfo(res.message);
      setMode("reset");
    } catch (err) {
      setError(errorText(err, "Could not send the reset code. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await confirmPasswordResetFn({ data: { email, code: resetCode, newPassword } });
      queryClient.removeQueries({ queryKey: ["current-user"] });
      toast.success(`Password updated! Welcome back, ${res.name}.`);
      await navigate({ to: "/dashboard" });
    } catch (err) {
      setError(errorText(err, "Could not reset password. Please check the code."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginFn({ data: { email, password } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      queryClient.removeQueries({ queryKey: ["current-user"] });
      toast.success(`Welcome back, ${res.name}!`);
      await navigate({ to: "/dashboard" });
    } catch {
      setError("Login failed. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-background">
      {/* Left Brand Panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 text-white overflow-hidden bg-gradient-to-br from-[#07172c] via-[#0b2545] to-[#133e87]">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-academy-blue/20 blur-3xl" />
        <div className="absolute bottom-0 -left-20 w-80 h-80 rounded-full bg-academy-gold/20 blur-3xl" />

        <div className="relative z-10 flex items-center gap-4">
          <img
            src="/century-logo.png"
            alt="The Century Academy"
            className="w-14 h-14 rounded-xl bg-white p-1.5 shadow-lg object-contain"
          />
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-300 font-semibold">
              Official Digital Campus
            </p>
            <p className="font-display text-2xl font-bold leading-tight">
              The Century Academy
            </p>
            <p className="text-sm text-blue-100/80">of Science, Commerce &amp; Arts</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg">
          <h2 className="font-display text-4xl font-bold leading-tight">
            Online Courses LMS — 3 &amp; 6 Months Skill Programs
          </h2>
          <p className="text-blue-100/85 text-base leading-relaxed">
            Access video lectures, PDF notes, homework submissions, timed MCQ quizzes, live
            Zoom/Meet classes and answers to your questions, in one place.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { icon: BookOpen, label: "Lectures & Notes" },
              { icon: GraduationCap, label: "Quizzes & Grading" },
              { icon: Users, label: "Parent Read-Only" },
              { icon: ShieldCheck, label: "Role-Based Access" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2.5 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm font-medium backdrop-blur-sm"
              >
                <item.icon className="w-4 h-4 text-amber-300 shrink-0" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-100/60">
          © {new Date().getFullYear()} The Century Academy of Science, Commerce &amp; Arts
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex min-w-0 items-center justify-center p-4 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="flex flex-col items-center text-center lg:hidden">
            <img
              src="/century-logo.png"
              alt="The Century Academy"
              className="w-16 h-16 rounded-2xl bg-white p-1.5 shadow-md object-contain mb-3"
            />
            <p className="font-display text-2xl font-bold text-academy-navy">
              The Century Academy LMS
            </p>
            <p className="text-sm text-muted-foreground">Science, Commerce &amp; Arts</p>
          </div>

          <div className="lms-card p-5 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-academy-navy">Sign in to LMS</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Use your Academy account (Admin, Teacher, Student, or Parent).
              </p>
            </div>

            <Link
              to="/apply"
              className="block rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-900 transition hover:bg-emerald-100"
            >
              <span className="inline-block rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Batch 1 • 15 Jan 2027
              </span>
              <span className="mt-1 block font-bold">
                Basic Computer Course (3 Months) — Admissions Open!
              </span>
              <span className="block text-[11px] text-emerald-800">
                Tap here to enroll now. Other courses are Coming Soon.
              </span>
            </Link>

            {info && (
              <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
                {info}
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            {mode === "login" && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-sm font-medium text-foreground">Email Address</label>
                  <input
                    id="email"
                    autoComplete="username"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-11 rounded-xl border border-input bg-white px-3.5 text-sm outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="password" className="text-sm font-medium text-foreground">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfo(null);
                        setMode("forgot");
                      }}
                      className="cursor-pointer text-xs font-semibold text-academy-royal hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      autoComplete="current-password"
                      type={showPass ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 rounded-xl border border-input bg-white px-3.5 pr-11 text-sm outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 cursor-pointer place-items-center text-muted-foreground hover:text-foreground"
                      aria-label={showPass ? "Hide password" : "Show password"}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !ready}
                  className="w-full h-11 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
                >
                  {loading ? "Signing in..." : "Sign In"}
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  Enter your account email and we will send you a 6-digit password reset code (valid for 15 minutes).
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="reset-email" className="text-sm font-medium text-foreground">Email Address</label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-11 rounded-xl border border-input bg-white px-3.5 text-sm outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !ready}
                  className="w-full h-11 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {loading ? "Sending code..." : "Send 6-Digit Reset Code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setMode("login");
                  }}
                  className="w-full cursor-pointer text-xs font-semibold text-slate-600 hover:underline"
                >
                  Back to Sign In
                </button>
              </form>
            )}

            {mode === "reset" && (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reset-code" className="text-sm font-medium text-foreground">6-Digit Code</label>
                  <input
                    id="reset-code"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="w-full h-11 rounded-xl border border-input bg-white px-3.5 text-center font-mono text-lg tracking-[0.4em] outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="text-sm font-medium text-foreground">
                    New Password (min 8 characters)
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    minLength={8}
                    maxLength={200}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Choose a new password"
                    className="w-full h-11 rounded-xl border border-input bg-white px-3.5 text-sm outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !ready}
                  className="w-full h-11 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {loading ? "Updating password..." : "Reset Password & Sign In"}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode("forgot");
                    }}
                    className="cursor-pointer font-semibold text-academy-royal hover:underline"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfo(null);
                      setMode("login");
                    }}
                    className="cursor-pointer font-semibold text-slate-600 hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
                <p className="text-center text-[11px] text-muted-foreground">
                  No email? WhatsApp the office:{" "}
                  <a href="https://wa.me/923138272600" target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline">
                    +92 313 8272600
                  </a>
                </p>
              </form>
            )}

            <div className="border-t border-border pt-4 space-y-2.5 text-center">
              <p className="text-xs text-muted-foreground">
                New student?{" "}
                <Link to="/apply" className="font-semibold text-academy-royal underline">
                  Apply for a batch
                </Link>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600">
                <a href={LMS_SITE.telHref} className="font-semibold text-academy-navy hover:underline">
                  {LMS_SITE.helpline}
                </a>
                <a
                  href={`mailto:${LMS_SITE.email}`}
                  className="font-semibold text-academy-navy hover:underline"
                >
                  {LMS_SITE.email}
                </a>
              </div>
              <nav
                aria-label="LMS Information Links"
                className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-500"
              >
                <Link to="/about" className="hover:text-academy-navy hover:underline">
                  About
                </Link>
                <Link to="/contact" className="hover:text-academy-navy hover:underline">
                  Contact
                </Link>
                <Link to="/terms" className="hover:text-academy-navy hover:underline">
                  Terms &amp; Privacy
                </Link>
                <Link to="/apply" className="hover:text-academy-navy hover:underline">
                  Enroll
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
