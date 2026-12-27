import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { BookOpen, GraduationCap, ShieldCheck, Users, ArrowRight, Eye, EyeOff } from "lucide-react";
import { getCurrentUserFn, loginFn } from "@/lib/auth-fns";

export const Route = createFileRoute("/login")({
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginFn({ data: { email, password } });
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(`Welcome back, ${res.user.name}!`);
      await navigate({ to: "/dashboard" });
    } catch {
      setError("Login failed. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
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
            <h1 className="font-display text-2xl font-bold leading-tight">
              The Century Academy
            </h1>
            <p className="text-sm text-blue-100/80">of Science, Commerce &amp; Arts</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg">
          <h2 className="font-display text-4xl font-bold leading-tight">
            One Modern LMS for Learning, Testing &amp; Progress
          </h2>
          <p className="text-blue-100/85 text-base leading-relaxed">
            Access video lectures, PDF notes, homework submissions, timed MCQ quizzes, live
            Zoom/Meet classes, attendance, results, and fee status — built for our entire
            academic community.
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
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="flex flex-col items-center text-center lg:hidden">
            <img
              src="/century-logo.png"
              alt="The Century Academy"
              className="w-16 h-16 rounded-2xl bg-white p-1.5 shadow-md object-contain mb-3"
            />
            <h1 className="font-display text-2xl font-bold text-academy-navy">
              The Century Academy LMS
            </h1>
            <p className="text-sm text-muted-foreground">Science, Commerce &amp; Arts</p>
          </div>

          <div className="lms-card p-7 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-academy-navy">Sign in to LMS</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Use your Academy account (Admin, Teacher, Student, or Parent).
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@thecenturyacademy.com"
                  className="w-full h-11 rounded-xl border border-input bg-white px-3.5 text-sm outline-none focus:ring-2 focus:ring-academy-royal/30 focus:border-academy-royal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Password</label>
                <div className="relative">
                  <input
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
              >
                {loading ? "Signing in..." : "Sign In"}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="pt-4 border-t border-border">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Seeded Demo Accounts
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { role: "Admin", email: "admin@thecenturyacademy.com", pass: "Academy123!" },
                  { role: "Teacher", email: "ayesha@thecenturyacademy.com", pass: "Teacher123!" },
                  { role: "Student", email: "student@thecenturyacademy.com", pass: "Student123!" },
                  { role: "Parent", email: "parent@thecenturyacademy.com", pass: "Parent123!" },
                ].map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                    }}
                    className="rounded-lg border border-border hover:border-academy-royal/40 hover:bg-accent/50 px-2.5 py-2 text-left transition cursor-pointer"
                  >
                    <p className="font-semibold text-academy-navy">{acc.role}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{acc.email}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
