import { useEffect, useState } from "react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // On a slow phone the button can be tapped before the page works: the form would only reload
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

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
            <h1 className="font-display text-2xl font-bold leading-tight">
              The Century Academy
            </h1>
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
            <h1 className="font-display text-2xl font-bold text-academy-navy">
              The Century Academy LMS
            </h1>
            <p className="text-sm text-muted-foreground">Science, Commerce &amp; Arts</p>
          </div>

          <div className="lms-card p-5 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-academy-navy">Sign in to LMS</h2>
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

            {error && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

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
                <label htmlFor="password" className="text-sm font-medium text-foreground">Password</label>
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

            <p className="border-t border-border pt-4 text-xs text-muted-foreground">
              New student?{" "}
              <Link to="/apply" className="inline-flex min-h-11 items-center font-semibold text-academy-royal underline">
                Apply for a batch
              </Link>
              <br />
              Password forgotten? Please contact the academy office.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
