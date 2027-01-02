import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Upload } from "lucide-react";
import { PaymentAccountsCard, enabledPaymentMethods } from "@/components/PaymentAccountsCard";
import { Field, ListState, areaCls, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getCurrentUserFn } from "@/lib/auth-fns";
import {
  applyFn,
  enrollExistingStudentFn,
  getBatchPaymentInfoFn,
  getComingSoonCoursesFn,
  getOpenBatchesFn,
  type PublicBatch,
} from "@/lib/batch-fns";
import { LMS_SITE, canonicalUrl } from "@/lib/site-meta";
import { COURSE_TYPES } from "@/lib/types";
import {
  cn,
  formatDatePK,
  formatDateTimePK,
  formatFeePKR,
  formatFileSize,
  readFile,
  validateUploadFile,
} from "@/lib/utils";

const ALLOWED_PROOF_EXTS = ["pdf", "jpg", "jpeg", "png", "webp", "gif", "heic"] as const;

export const Route = createFileRoute("/apply")({
  head: () => ({
    meta: [
      { title: `Apply & Enroll — ${LMS_SITE.lmsName}` },
      {
        name: "description",
        content:
          "Apply and enroll online in 3-month and 6-month skill course batches at The Century Academy LMS.",
      },
    ],
    links: [{ rel: "canonical", href: canonicalUrl("/apply") }],
  }),
  component: ApplyPage,
});

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length > 1 &&
        !["course", "courses", "class", "classes", "batch", "to", "and", "the", "basic", "one"].includes(w),
    );

/** Is this batch about the course that was chosen on the website? */
const fits = (batch: PublicBatch, course: string) => {
  if (!course) return false;
  const own = words(`${batch.title} ${batch.className}`);
  return words(course).some((w) => own.includes(w));
};

function formatCnic(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

function ApplyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useQuery({ queryKey: ["current-user"], queryFn: () => getCurrentUserFn() });
  const isLoggedInStudent = currentUser.data?.role === "student";

  const topRef = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [proofError, setProofError] = useState<string | null>(null);
  const [streamFilter, setStreamFilter] = useState<string>("All");
  const go = (n: 1 | 2 | 3) => {
    setStep(n);
    requestAnimationFrame(() => {
      topRef.current?.scrollIntoView({ block: "start" });
      topRef.current?.focus();
    });
  };
  const [form, setForm] = useState({
    batchId: 0,
    name: "",
    fatherName: "",
    cnic: "",
    gender: "Male",
    phone: "",
    city: "Faisalabad",
    qualification: "Matric / O-Level",
    preferredTiming: "Evening (2:30 PM - 7:30 PM)",
    address: "",
    applicantNotes: "",
    email: "",
    password: "",
    confirmPassword: "",
    payNow: false,
    paymentMethod: "JazzCash",
    transactionId: "",
    declared: false,
    website: "",
  });
  const [proof, setProof] = useState<File | null>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const [course, setCourse] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const batches = useQuery({ queryKey: ["open-batches"], queryFn: () => getOpenBatchesFn() });
  const comingSoon = useQuery({ queryKey: ["coming-soon-courses"], queryFn: () => getComingSoonCoursesFn() });

  // Read course/name/phone from hash or search query.
  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const searchParams = new URLSearchParams(window.location.search);
    const incomingCourse = hashParams.get("course") || searchParams.get("course") || "";
    const incomingName = hashParams.get("name") || searchParams.get("name") || "";
    const incomingPhone = hashParams.get("phone") || searchParams.get("phone") || "";
    setCourse(incomingCourse);
    setForm((f) => ({
      ...f,
      name: incomingName || f.name,
      phone: incomingPhone || f.phone,
    }));
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    setReady(true);
  }, []);

  const allBatches = batches.data ?? [];
  const matching = allBatches.filter((b) => fits(b, course));
  const orderedBatches = [...matching, ...allBatches.filter((b) => !matching.includes(b))];
  const visibleBatches =
    streamFilter === "All"
      ? orderedBatches
      : orderedBatches.filter((b) => b.stream.toLowerCase() === streamFilter.toLowerCase());

  const chosenId = form.batchId || (matching.length === 1 ? matching[0]!.id : 0);
  const chosenBatch = allBatches.find((b) => b.id === chosenId) ?? null;
  const mustPay = Boolean(chosenBatch && chosenBatch.feeAmount > 0);

  const paymentInfo = useQuery({
    queryKey: ["batch-payment-info", chosenId],
    queryFn: () => getBatchPaymentInfoFn({ data: { batchId: chosenId } }),
    enabled: Boolean(step === 3 && chosenId > 0 && mustPay && form.payNow),
  });

  useEffect(() => {
    const allowed = enabledPaymentMethods(paymentInfo.data?.paymentSettings);
    if (!allowed.includes(form.paymentMethod as "JazzCash" | "EasyPaisa" | "Bank Transfer")) {
      setForm((f) => ({ ...f, paymentMethod: allowed[0]! }));
    }
  }, [paymentInfo.data?.paymentSettings, form.paymentMethod]);

  function clearErr(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function focusField(id: string) {
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  function canAdvanceStep1() {
    if (!chosenBatch) {
      setFieldErrors({ batchId: "Please select a batch to continue." });
      toast.error("Please select a batch to continue.", { duration: 8000 });
      return false;
    }
    clearErr("batchId");
    return true;
  }

  function canAdvanceStep2() {
    const errs: Record<string, string> = {};
    if (!isLoggedInStudent) {
      if (!form.name.trim()) errs["name"] = "Please enter your full name.";
      if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 10) {
        errs["phone"] = "Please enter a valid 10+ digit mobile / WhatsApp number.";
      }
    }
    if (form.cnic.trim() && form.cnic.replace(/\D/g, "").length !== 13) {
      errs["cnic"] = "CNIC / B-Form must be 13 digits (e.g. 33100-1234567-1).";
    }
    setFieldErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      toast.error(errs[first]!, { duration: 8000 });
      focusField(`apply-${first}`);
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) {
      if (canAdvanceStep1()) go(2);
      return;
    }
    if (step === 2) {
      if (canAdvanceStep2()) go(3);
      return;
    }
    if (!chosenBatch) {
      toast.error("Please choose a batch.", { duration: 8000 });
      return;
    }
    const errs: Record<string, string> = {};
    if (!isLoggedInStudent) {
      if (!form.email.trim()) errs["email"] = "Please enter your email address.";
      if (form.password.length < 8) errs["password"] = "Password must be at least 8 characters.";
      if (form.password !== form.confirmPassword) {
        errs["confirmPassword"] = "Password and confirm password do not match.";
      }
    }
    if (mustPay && form.payNow && !form.transactionId.trim()) {
      errs["transactionId"] = "Please enter the payment transaction ID.";
    }
    if (!form.declared) {
      errs["declared"] = "Please accept the enrollment declaration.";
    }
    setFieldErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      toast.error(errs[first]!, { duration: 8000 });
      focusField(`apply-${first}`);
      return;
    }
    if (proofError) {
      toast.error(proofError, { duration: 8000 });
      return;
    }

    setBusy(true);
    let result: { batchId: number; mustPay: boolean; applicationNo: string; paymentSubmitted: boolean } | null = null;
    await save(
      async () => {
        const proofUpload = form.payNow && proof ? await readFile(proof) : null;
        if (isLoggedInStudent) {
          result = await enrollExistingStudentFn({
            data: {
              batchId: chosenBatch.id,
              fatherName: form.fatherName,
              cnic: form.cnic,
              gender: form.gender,
              city: form.city,
              qualification: form.qualification,
              address: form.address,
              preferredTiming: form.preferredTiming,
              applicantNotes: form.applicantNotes,
              payNow: mustPay && form.payNow,
              paymentMethod: form.paymentMethod,
              transactionId: form.transactionId,
              proofFileName: proofUpload?.name ?? null,
              proofFileData: proofUpload?.data ?? null,
            },
          });
        } else {
          result = await applyFn({
            data: {
              batchId: chosenBatch.id,
              name: form.name,
              fatherName: form.fatherName,
              cnic: form.cnic,
              gender: form.gender,
              phone: form.phone,
              city: form.city,
              qualification: form.qualification,
              address: form.address,
              preferredTiming: form.preferredTiming,
              applicantNotes: form.applicantNotes,
              email: form.email,
              password: form.password,
              payNow: mustPay && form.payNow,
              paymentMethod: form.paymentMethod,
              transactionId: form.transactionId,
              proofFileName: proofUpload?.name ?? null,
              proofFileData: proofUpload?.data ?? null,
              website: form.website,
            },
          });
        }
      },
      null,
      "The application could not be sent. Please check your details and try again.",
    );
    setBusy(false);
    const done = result as {
      batchId: number;
      mustPay: boolean;
      applicationNo: string;
      paymentSubmitted: boolean;
    } | null;
    if (!done) return;

    toast.success(
      done.mustPay
        ? `Application ${done.applicationNo} received! Your account is active — batch unlocks after payment confirmation.`
        : `Application ${done.applicationNo} confirmed!`,
    );
    queryClient.clear();
    if (done.mustPay && !done.paymentSubmitted) {
      await navigate({ to: "/batches", search: { pay: done.batchId } });
    } else {
      await navigate({ to: "/dashboard" });
    }
  }

  return (
    <div className="min-h-dvh bg-background p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/century-logo.png"
              alt="The Century Academy"
              className="size-14 shrink-0 rounded-xl bg-white object-contain p-1.5 shadow"
            />
            <div className="min-w-0">
              <h1
                ref={topRef}
                tabIndex={-1}
                className="font-display text-xl font-bold text-academy-navy outline-none sm:text-2xl"
              >
                {isLoggedInStudent ? "Enroll in Another Batch" : "Apply & Enroll Online"}
              </h1>
              <p className="text-sm text-muted-foreground">The Century Academy LMS — Digital Enrollment Portal</p>
            </div>
          </div>
          {isLoggedInStudent && (
            <Link to="/dashboard" className={plainBtn}>
              Back to Dashboard
            </Link>
          )}
        </div>

        {course && (
          <p className="break-words rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Selected course: <strong>{course}</strong>.{" "}
            {batches.data && matching.length === 0
              ? "No open online batch for this exact course right now — you can select another open batch below or contact the academy office."
              : "Complete the 3 quick steps below to submit your application."}
          </p>
        )}

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: 1 as const, label: "1. Select Batch" },
            { n: 2 as const, label: "2. Student Profile" },
            { n: 3 as const, label: isLoggedInStudent ? "3. Fee & Confirm" : "3. Account & Fee" },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              aria-current={step === s.n ? "step" : undefined}
              onClick={() => {
                if (s.n < step) go(s.n);
              }}
              className={cn(
                "min-h-11 rounded-xl border px-3 text-xs font-bold transition sm:text-sm",
                step === s.n
                  ? "border-academy-navy bg-academy-navy text-white"
                  : step > s.n
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 cursor-pointer"
                    : "border-border bg-white text-muted-foreground",
              )}
            >
              {step > s.n && <CheckCircle2 className="mr-1 inline size-3.5" />}
              {s.label}
            </button>
          ))}
        </div>

        {!allBatches.length ? (
          <div className="lms-card">
            <ListState
              query={batches}
              empty="No batch is taking students online right now. Please contact the academy office."
            />
          </div>
        ) : (
          <form className="lms-card space-y-6 p-4 sm:p-6" onSubmit={handleSubmit}>
            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {["All", ...COURSE_TYPES].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStreamFilter(t)}
                      className={cn(
                        "min-h-9 cursor-pointer rounded-full px-3.5 text-xs font-bold transition",
                        streamFilter === t
                          ? "bg-academy-navy text-white"
                          : "border border-border bg-white text-slate-700 hover:bg-slate-50",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {!visibleBatches.length ? (
                  <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-muted-foreground">
                    No open batches under <strong>{streamFilter}</strong> right now. Try selecting{" "}
                    <strong>All</strong>.
                  </p>
                ) : (
                  <fieldset className="min-w-0 space-y-2.5">
                    <legend className="mb-1 text-sm font-semibold text-academy-navy">Choose Your Course Batch</legend>
                    {fieldErrors["batchId"] && (
                      <p role="alert" className="text-xs font-semibold text-rose-700">
                        {fieldErrors["batchId"]}
                      </p>
                    )}
                    {visibleBatches.map((b) => (
                      <label
                        key={b.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition",
                          chosenId === b.id
                            ? "border-academy-royal bg-blue-50/70 ring-1 ring-academy-royal/30"
                            : "border-border bg-white hover:border-academy-royal/40",
                        )}
                      >
                        <input
                          type="radio"
                          name="batch"
                          required
                          className="mt-1 size-4 shrink-0"
                          checked={chosenId === b.id}
                          onChange={() => set("batchId", b.id)}
                        />
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="break-words font-display text-base font-bold text-academy-navy">
                                {b.title}
                              </span>
                              {b.hasStarted ? (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                  {b.feeAmount > 0
                                    ? "Open Now — starts after fee confirmation"
                                    : "Open Now — Start Immediately"}
                                </span>
                              ) : (
                                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-academy-royal">
                                  Enrollment Open • Starts {formatDatePK(b.startsAt)}
                                </span>
                              )}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-academy-navy">
                              {formatFeePKR(b.feeAmount, b.feePeriod)}
                            </span>
                          </span>
                          <span className="block break-words text-xs font-semibold text-academy-royal">
                            {b.className} • {b.stream}
                          </span>
                          {b.description && (
                            <span className="block break-words text-xs text-slate-600">{b.description}</span>
                          )}
                          <span className="block text-xs text-slate-500">
                            Starts{" "}
                            {b.startsAt.endsWith("00:00:00") ? formatDatePK(b.startsAt) : formatDateTimePK(b.startsAt)}
                            {b.endDate ? ` — Ends ${formatDatePK(b.endDate)}` : ""}
                          </span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={() => {
                      if (canAdvanceStep1()) go(2);
                    }}
                  >
                    Next: Student Profile <ArrowRight className="size-4" />
                  </button>
                </div>

                {Boolean(comingSoon.data?.length) && (
                  <div className="space-y-3 border-t border-border pt-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-academy-navy">Coming Soon Courses</h3>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Opening Soon
                      </span>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {comingSoon.data?.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-slate-50/70 px-3.5 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-800">{c.name}</p>
                            <p className="text-[11px] text-muted-foreground">{c.stream}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Coming Soon
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  Selected Batch: <strong>{chosenBatch?.title}</strong> ({chosenBatch?.className})
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {!isLoggedInStudent && (
                    <>
                      <Field label="Student Full Name *">
                        <input
                          id="apply-name"
                          required
                          maxLength={120}
                          autoComplete="name"
                          aria-invalid={Boolean(fieldErrors["name"])}
                          aria-describedby={fieldErrors["name"] ? "err-name" : undefined}
                          className={inputCls}
                          value={form.name}
                          onChange={(e) => {
                            clearErr("name");
                            set("name", e.target.value);
                          }}
                        />
                        {fieldErrors["name"] && (
                          <p id="err-name" role="alert" className="text-xs font-semibold text-rose-700">
                            {fieldErrors["name"]}
                          </p>
                        )}
                      </Field>
                      <Field label="Mobile / WhatsApp Number *">
                        <input
                          id="apply-phone"
                          required
                          type="tel"
                          maxLength={40}
                          autoComplete="tel"
                          placeholder="03XX-XXXXXXX"
                          aria-invalid={Boolean(fieldErrors["phone"])}
                          aria-describedby={fieldErrors["phone"] ? "err-phone" : undefined}
                          className={inputCls}
                          value={form.phone}
                          onChange={(e) => {
                            clearErr("phone");
                            set("phone", e.target.value);
                          }}
                        />
                        {fieldErrors["phone"] && (
                          <p id="err-phone" role="alert" className="text-xs font-semibold text-rose-700">
                            {fieldErrors["phone"]}
                          </p>
                        )}
                      </Field>
                    </>
                  )}
                  <Field label="Father / Guardian Name">
                    <input
                      maxLength={120}
                      className={inputCls}
                      value={form.fatherName}
                      onChange={(e) => set("fatherName", e.target.value)}
                    />
                  </Field>
                  <Field label="CNIC / B-Form (13 digits)">
                    <input
                      id="apply-cnic"
                      maxLength={15}
                      placeholder="33100-1234567-1"
                      aria-invalid={Boolean(fieldErrors["cnic"])}
                      aria-describedby={fieldErrors["cnic"] ? "err-cnic" : undefined}
                      className={inputCls}
                      value={form.cnic}
                      onChange={(e) => {
                        clearErr("cnic");
                        set("cnic", formatCnic(e.target.value));
                      }}
                    />
                    {fieldErrors["cnic"] && (
                      <p id="err-cnic" role="alert" className="text-xs font-semibold text-rose-700">
                        {fieldErrors["cnic"]}
                      </p>
                    )}
                  </Field>
                  <Field label="Gender">
                    <select className={inputCls} value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </Field>
                  <Field label="City">
                    <input
                      maxLength={80}
                      className={inputCls}
                      value={form.city}
                      onChange={(e) => set("city", e.target.value)}
                    />
                  </Field>
                  <Field label="Highest Qualification">
                    <select
                      className={inputCls}
                      value={form.qualification}
                      onChange={(e) => set("qualification", e.target.value)}
                    >
                      <option value="Primary / Middle">Primary / Middle</option>
                      <option value="Matric / O-Level">Matric / O-Level</option>
                      <option value="Intermediate / A-Level">Intermediate / A-Level</option>
                      <option value="Bachelor / BS / ADP">Bachelor / BS / ADP</option>
                      <option value="Master / MPhil">Master / MPhil</option>
                      <option value="Other">Other</option>
                    </select>
                  </Field>
                  <Field label="Preferred Class Timing">
                    <select
                      className={inputCls}
                      value={form.preferredTiming}
                      onChange={(e) => set("preferredTiming", e.target.value)}
                    >
                      <option value="Morning (8:30 AM - 1:30 PM)">Morning (8:30 AM - 1:30 PM)</option>
                      <option value="Evening (2:30 PM - 7:30 PM)">Evening (2:30 PM - 7:30 PM)</option>
                      <option value="Weekend Batch">Weekend Batch</option>
                      <option value="Online Flexible (LMS)">Online Flexible (LMS)</option>
                    </select>
                  </Field>
                  <Field label="Home Address (Optional)" className="sm:col-span-2">
                    <input
                      maxLength={255}
                      className={inputCls}
                      value={form.address}
                      onChange={(e) => set("address", e.target.value)}
                    />
                  </Field>
                  <Field label="Notes / Questions (Optional)" className="sm:col-span-2">
                    <textarea
                      rows={2}
                      maxLength={2000}
                      className={areaCls}
                      value={form.applicantNotes}
                      onChange={(e) => set("applicantNotes", e.target.value)}
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <button type="button" className={plainBtn} onClick={() => go(1)}>
                    <ArrowLeft className="size-4" /> Back
                  </button>
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={() => {
                      if (canAdvanceStep2()) go(3);
                    }}
                  >
                    Next: Account &amp; Payment <ArrowRight className="size-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-5">
                {mustPay && (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <Lock className="mt-0.5 size-5 shrink-0 text-amber-700" />
                    <div>
                      <p className="font-bold">Strict Payment Confirmation Rule</p>
                      <p className="mt-0.5 text-xs leading-relaxed">
                        Your LMS account becomes active right away so you can track your application. However,{" "}
                        <strong>{chosenBatch?.title}</strong> and its lectures remain strictly locked until our office
                        confirms your fee of <strong>{formatFeePKR(chosenBatch?.feeAmount ?? 0, chosenBatch?.feePeriod)}</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {!isLoggedInStudent && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Email Address (LMS Sign-in) *" className="sm:col-span-2">
                      <input
                        id="apply-email"
                        required
                        type="email"
                        maxLength={160}
                        autoComplete="username"
                        aria-invalid={Boolean(fieldErrors["email"])}
                        aria-describedby={fieldErrors["email"] ? "err-email" : undefined}
                        className={inputCls}
                        value={form.email}
                        onChange={(e) => {
                          clearErr("email");
                          set("email", e.target.value);
                        }}
                      />
                      {fieldErrors["email"] && (
                        <p id="err-email" role="alert" className="text-xs font-semibold text-rose-700">
                          {fieldErrors["email"]}
                        </p>
                      )}
                    </Field>
                    <Field label="Password (min 8 characters) *">
                      <input
                        id="apply-password"
                        required
                        type="password"
                        minLength={8}
                        maxLength={200}
                        autoComplete="new-password"
                        aria-invalid={Boolean(fieldErrors["password"])}
                        aria-describedby={fieldErrors["password"] ? "err-password" : undefined}
                        className={inputCls}
                        value={form.password}
                        onChange={(e) => {
                          clearErr("password");
                          set("password", e.target.value);
                        }}
                      />
                      {fieldErrors["password"] && (
                        <p id="err-password" role="alert" className="text-xs font-semibold text-rose-700">
                          {fieldErrors["password"]}
                        </p>
                      )}
                    </Field>
                    <Field label="Confirm Password *">
                      <input
                        id="apply-confirmPassword"
                        required
                        type="password"
                        minLength={8}
                        maxLength={200}
                        autoComplete="new-password"
                        aria-invalid={Boolean(fieldErrors["confirmPassword"])}
                        aria-describedby={fieldErrors["confirmPassword"] ? "err-confirmPassword" : undefined}
                        className={inputCls}
                        value={form.confirmPassword}
                        onChange={(e) => {
                          clearErr("confirmPassword");
                          set("confirmPassword", e.target.value);
                        }}
                      />
                      {fieldErrors["confirmPassword"] && (
                        <p id="err-confirmPassword" role="alert" className="text-xs font-semibold text-rose-700">
                          {fieldErrors["confirmPassword"]}
                        </p>
                      )}
                    </Field>
                  </div>
                )}

                {mustPay && (
                  <div className="space-y-4 rounded-xl border border-border bg-slate-50/70 p-4">
                    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold text-academy-navy">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0"
                        checked={form.payNow}
                        onChange={(e) => set("payNow", e.target.checked)}
                      />
                      Submit Fee Payment Proof Now (Optional — or pay later / at campus office)
                    </label>

                    {form.payNow && (
                      <div className="space-y-3 border-t border-border pt-3">
                        <PaymentAccountsCard
                          settings={paymentInfo.data?.paymentSettings}
                          selectedMethod={form.paymentMethod}
                          extraInstructions={paymentInfo.data?.paymentInstructions}
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Payment Method *">
                            <select
                              className={inputCls}
                              value={form.paymentMethod}
                              onChange={(e) => set("paymentMethod", e.target.value)}
                            >
                              {enabledPaymentMethods(paymentInfo.data?.paymentSettings).map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Transaction ID *">
                            <input
                              id="apply-transactionId"
                              required={form.payNow}
                              maxLength={120}
                              className={inputCls}
                              aria-invalid={Boolean(fieldErrors["transactionId"])}
                              value={form.transactionId}
                              onChange={(e) => {
                                set("transactionId", e.target.value);
                                setFieldErrors((fe) => ({ ...fe, transactionId: "" }));
                              }}
                            />
                            {fieldErrors["transactionId"] && (
                              <p role="alert" className="text-xs font-semibold text-rose-700">
                                {fieldErrors["transactionId"]}
                              </p>
                            )}
                          </Field>
                        </div>
                        <div className="space-y-1.5">
                          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-border bg-white px-4 py-2 text-sm font-semibold text-academy-navy">
                            <Upload className="size-4 shrink-0 text-academy-blue" />
                            <span className="min-w-0 break-all">
                              {proof
                                ? `${proof.name} (${formatFileSize(proof.size)})`
                                : "Upload payment receipt or screenshot (max 4 MB; photos auto-compressed)"}
                            </span>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="sr-only"
                              aria-invalid={Boolean(proofError)}
                              onChange={(e) => {
                                const picked = e.target.files?.[0] ?? null;
                                if (!picked) {
                                  setProof(null);
                                  setProofError(null);
                                  return;
                                }
                                const err = validateUploadFile(picked, ALLOWED_PROOF_EXTS);
                                if (err) {
                                  setProof(null);
                                  setProofError(err);
                                  e.target.value = "";
                                  return;
                                }
                                setProofError(null);
                                setProof(picked);
                              }}
                            />
                          </label>
                          {proofError && (
                            <p role="alert" className="text-xs font-semibold text-rose-700">
                              {proofError}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-white p-3 text-xs leading-relaxed text-slate-700">
                    <input
                      id="apply-declared"
                      required
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0"
                      aria-invalid={Boolean(fieldErrors["declared"])}
                      checked={form.declared}
                      onChange={(e) => {
                        set("declared", e.target.checked);
                        setFieldErrors((fe) => ({ ...fe, declared: "" }));
                      }}
                    />
                    <span>
                      I confirm that the provided information is accurate. I understand that my LMS account will activate
                      immediately, and batch lectures/content will only unlock after fee payment confirmation by The
                      Century Academy office.
                    </span>
                  </label>
                  {fieldErrors["declared"] && (
                    <p role="alert" className="text-xs font-semibold text-rose-700">
                      {fieldErrors["declared"]}
                    </p>
                  )}
                </div>

                <div className="hidden" aria-hidden="true">
                  <input
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={(e) => set("website", e.target.value)}
                  />
                </div>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <button type="button" className={plainBtn} onClick={() => go(2)}>
                    <ArrowLeft className="size-4" /> Back
                  </button>
                  <button type="submit" disabled={busy || !ready} className={primaryBtn}>
                    {busy ? "Submitting…" : isLoggedInStudent ? "Submit Batch Enrollment" : "Submit Application & Open Account"}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {!isLoggedInStudent && (
          <p className="text-center text-sm">
            Already have an account?{" "}
            <Link to="/login" className="inline-flex min-h-11 items-center font-semibold text-academy-royal underline">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
