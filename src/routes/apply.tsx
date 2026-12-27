import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Field, ListState, inputCls, primaryBtn, save } from "@/components/ui";
import { applyFn, getOpenBatchesFn, type PublicBatch } from "@/lib/batch-fns";
import { cn, formatCurrencyPKR, formatDatePK, formatDateTimePK } from "@/lib/utils";

export const Route = createFileRoute("/apply")({
  head: () => ({ meta: [{ title: "Apply for a batch: The Century Academy" }] }),
  component: ApplyPage,
});

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !["course", "courses", "class", "classes", "batch", "to", "and", "the", "basic", "one"].includes(w));

/** Is this batch about the course that was chosen on the website? */
const fits = (batch: PublicBatch, course: string) => {
  const own = words(`${batch.title} ${batch.className}`);
  return words(course).some((w) => own.includes(w));
};

function ApplyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ batchId: 0, name: "", phone: "", email: "", password: "", website: "" });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [course, setCourse] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const batches = useQuery({ queryKey: ["open-batches"], queryFn: () => getOpenBatchesFn() });

  // The website hands over what was already typed there. The part after "#" never reaches a server log.
  useEffect(() => {
    const given = new URLSearchParams(window.location.hash.slice(1));
    setCourse(given.get("course") ?? "");
    setForm((f) => ({ ...f, name: given.get("name") || f.name, phone: given.get("phone") || f.phone }));
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
    setReady(true);
  }, []);

  const matching = batches.data?.filter((b) => fits(b, course)) ?? [];
  const list = [...matching, ...(batches.data?.filter((b) => !matching.includes(b)) ?? [])];
  const chosen = form.batchId || (matching.length === 1 ? matching[0]!.id : 0);

  return (
    <div className="min-h-dvh bg-background p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <img src="/century-logo.png" alt="" className="size-14 shrink-0 rounded-xl bg-white object-contain p-1.5 shadow" />
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-academy-navy sm:text-2xl">Apply for a batch</h1>
            <p className="text-sm text-muted-foreground">The Century Academy, online learning</p>
          </div>
        </div>

        {course && (
          <p className="break-words rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Your application for <strong>{course}</strong> has reached the office.{" "}
            {batches.data && matching.length === 0
              ? "No online batch of this course is open right now. The office will contact you."
              : "One more step: choose your batch and a password for your online lectures."}
          </p>
        )}

        {!list.length ? (
          <div className="lms-card">
            <ListState query={batches} empty="No batch is taking students online right now. Please contact the academy office." />
          </div>
        ) : (
          <form
            className="lms-card space-y-5 p-4 sm:p-6"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              let result: Awaited<ReturnType<typeof applyFn>> | null = null;
              await save(
                async () => {
                  result = await applyFn({ data: { ...form, batchId: chosen } });
                },
                "Your account is ready.",
                "The application could not be sent. Please try again.",
              );
              setBusy(false);
              const done = result as Awaited<ReturnType<typeof applyFn>> | null;
              if (!done) return;
              queryClient.clear();
              if (done.mustPay) await navigate({ to: "/batches", search: { pay: done.batchId } });
              else await navigate({ to: "/courses" });
            }}
          >
            <fieldset className="min-w-0 space-y-2">
              <legend className="mb-1.5 text-sm font-medium">Choose your batch</legend>
              {list.map((b) => (
                <label
                  key={b.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3",
                    chosen === b.id ? "border-academy-royal bg-blue-50" : "border-border bg-white",
                  )}
                >
                  <input
                    type="radio"
                    name="batch"
                    required
                    className="mt-1 size-4 shrink-0"
                    checked={chosen === b.id}
                    onChange={() => setForm((f) => ({ ...f, batchId: b.id }))}
                  />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block break-words text-sm font-bold text-academy-navy">{b.title}</span>
                    <span className="block break-words text-xs text-muted-foreground">
                      {b.className}, {b.stream}
                    </span>
                    {b.description && <span className="block break-words text-xs text-slate-600">{b.description}</span>}
                    <span className="block text-xs text-slate-600">
                      Starts {b.startsAt.endsWith("00:00:00") ? formatDatePK(b.startsAt) : formatDateTimePK(b.startsAt)}
                      {b.endDate ? `, until ${formatDatePK(b.endDate)}` : ""}
                    </span>
                    <span className="block text-sm font-bold text-academy-navy">
                      {b.feeAmount > 0 ? formatCurrencyPKR(b.feeAmount) : "Free"}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Student name">
                <input required maxLength={120} autoComplete="name" className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label="Phone or WhatsApp">
                <input required type="tel" maxLength={40} autoComplete="tel" className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              </Field>
              <Field label="E-mail (you sign in with it)">
                <input required type="email" maxLength={160} autoComplete="username" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="Choose a password (at least 8 characters)">
                <input required type="password" minLength={8} maxLength={200} autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => set("password", e.target.value)} />
              </Field>
            </div>
            <div className="hidden" aria-hidden="true">
              <input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} />
            </div>
            <button type="submit" disabled={busy || !ready} className={`${primaryBtn} w-full`}>
              {busy ? "Sending…" : "Apply and open my account"}
            </button>
          </form>
        )}
        <p className="text-center text-sm">
          Already have an account?{" "}
          <Link to="/login" className="inline-flex min-h-11 items-center font-semibold text-academy-royal underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
