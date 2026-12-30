import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Lock, Pencil, Plus, Receipt, Upload } from "lucide-react";
import { OfficialReceiptModal } from "@/components/FeeReceiptView";
import { PaymentAccountsCard, enabledPaymentMethods } from "@/components/PaymentAccountsCard";
import { SessionDates } from "@/components/SessionDates";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import {
  getBatchEnrollmentsAdminFn,
  getBatchesFn,
  getPaymentProofFn,
  getPaymentSettingsFn,
  requestBatchEnrollmentFn,
  reviewBatchEnrollmentFn,
  saveBatchFn,
  setBatchStatusFn,
} from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { addDaysPK, formatCurrencyPKR, formatDatePK, formatDateTimePK, formatFeePKR, readFile, saveFile, sessionEnd, todayPK } from "@/lib/utils";
import { NOT_PAID } from "@/lib/types";
import type { BatchEnrollmentAdminRow, BatchItem, CourseLaunchStatus } from "@/lib/types";

export const Route = createFileRoute("/_app/batches")({
  // ?pay=5 opens the payment form of batch 5: straight after applying
  validateSearch: (search: Record<string, unknown>): { pay?: number } =>
    Number(search.pay) > 0 ? { pay: Number(search.pay) } : {},
  component: BatchesPage,
});

function BatchesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const isAdmin = user.role === "admin";
  const isStudent = user.role === "student";
  const [editing, setEditing] = useState<BatchItem | "new" | null>(null);
  const [paying, setPaying] = useState<BatchItem | null>(null);
  const [receiptEnrollmentId, setReceiptEnrollmentId] = useState<number | null>(null);
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });

  const { pay } = Route.useSearch();
  const navigate = Route.useNavigate();
  useEffect(() => {
    const batch = pay ? batches.data?.find((b) => b.id === pay) : null;
    if (!batch) return;
    if (user.role === "student" && needsPayment(batch)) setPaying(batch);
    void navigate({ search: {}, replace: true });
  }, [pay, batches.data, user.role, navigate]);

  return (
    <div className="space-y-6">
      <PageTitle
        title={isStudent ? "My Enrolled Batches & Fee Payments" : "Batches & Payments"}
        note={
          isStudent
            ? "Only batches you enrolled in appear here. Lectures unlock after your fee payment is confirmed."
            : "Lectures of a paid batch open only after the office confirms the payment."
        }
      >
        {isAdmin && !editing && (
          <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New batch
          </button>
        )}
        {isStudent && (
          <Link to="/apply" className={plainBtn}>
            <Plus className="size-4" /> Enroll in Another Course
          </Link>
        )}
      </PageTitle>
      {editing && (
        <BatchForm
          key={editing === "new" ? "new" : editing.id}
          batch={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {isAdmin && <Requests />}

      {!batches.data?.length ? (
        <div className="lms-card space-y-4 p-6 text-center">
          <ListState
            query={batches}
            empty={
              isStudent
                ? "You have not enrolled in any batch yet. Apply for a course to get started."
                : "No batches yet."
            }
          />
          {isStudent && !batches.isLoading && (
            <Link to="/apply" className={primaryBtn}>
              Apply for a Course
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {batches.data.map((b) => {
            const mine = b.myEnrollment;
            return (
              <div
                key={b.id}
                className={`lms-card flex min-w-0 flex-col justify-between gap-4 p-5 ${b.isActive ? "" : "opacity-75"}`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-academy-royal">
                        {b.stream}
                      </span>
                      {batchDurationLabel(b.startDate, b.endDate) && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          {batchDurationLabel(b.startDate, b.endDate)}
                        </span>
                      )}
                      {isAdmin && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            !b.isActive
                              ? "bg-amber-100 text-amber-800"
                              : b.hasStarted
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-blue-100 text-academy-royal"
                          }`}
                        >
                          {!b.isActive
                            ? "Coming Soon (Closed)"
                            : b.hasStarted
                              ? "Open Now (Live)"
                              : "Enrollment Open"}
                        </span>
                      )}
                    </div>
                    <span className="font-display text-base font-bold text-academy-navy">
                      {formatFeePKR(b.feeAmount, b.feePeriod)}
                    </span>
                  </div>
                  <h3 className="break-words font-display text-lg font-bold text-academy-navy">{b.title}</h3>
                  <p className="text-xs font-medium text-muted-foreground">
                    {b.className}
                    {b.teacherName ? ` • Teacher: ${b.teacherName}` : ""}
                  </p>
                  {mine?.applicationNo && (
                    <p className="text-[11px] font-mono font-semibold text-slate-600">
                      App No: {mine.applicationNo}
                    </p>
                  )}
                  {b.description && <p className="break-words text-xs text-slate-600">{b.description}</p>}
                  <p className="text-xs text-slate-600">
                    {b.hasStarted ? "Started" : "Starts"} {startText(b)}
                    {b.endDate ? `, until ${formatDatePK(b.endDate)}` : ""}
                  </p>
                  {mine?.preferredTiming && (
                    <p className="text-xs text-slate-500">Timing: {mine.preferredTiming}</p>
                  )}
                  {isAdmin && <p className="text-xs text-slate-600">{b.enrolledCount ?? 0} confirmed students</p>}
                </div>
                {isAdmin && (
                  <div className="grid gap-2">
                    <button
                      type="button"
                      className={plainBtn}
                      onClick={() => {
                        setEditing(b);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <Pencil className="size-4" /> Edit
                    </button>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ["open_now", "Open Now"],
                          ["enrollment_open", "Enroll Open"],
                          ["coming_soon", "Soon"],
                        ] as const
                      ).map(([st, lbl]) => {
                        const active =
                          st === "coming_soon"
                            ? !b.isActive
                            : st === "open_now"
                              ? b.isActive && b.hasStarted
                              : b.isActive && !b.hasStarted;
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={active}
                            onClick={async () => {
                              await save(
                                () => setBatchStatusFn({ data: { batchId: b.id, status: st } }),
                                st === "open_now"
                                  ? "Batch is now OPEN NOW (Live immediately)!"
                                  : st === "enrollment_open"
                                    ? "Batch set to Enrollment Open (scheduled start)."
                                    : "Batch marked Coming Soon (closed).",
                                "The batch status could not be changed.",
                              );
                              await queryClient.invalidateQueries();
                            }}
                            className={`min-h-8 cursor-pointer rounded-lg border px-1.5 text-[11px] font-bold transition disabled:cursor-default ${
                              active
                                ? st === "open_now"
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : st === "enrollment_open"
                                    ? "border-academy-royal bg-academy-royal text-white"
                                    : "border-amber-500 bg-amber-500 text-white"
                                : "border-border bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {(isStudent || user.role === "parent") && mine && (
                  <StudentBatchStatus
                    batch={b}
                    canPay={isStudent}
                    onPay={() => setPaying(b)}
                    onViewReceipt={() => setReceiptEnrollmentId(mine.id)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      {paying && <PaymentDialog batch={paying} onClose={() => setPaying(null)} />}
      {receiptEnrollmentId !== null && (
        <OfficialReceiptModal
          enrollmentId={receiptEnrollmentId}
          isAdmin={isAdmin}
          onClose={() => setReceiptEnrollmentId(null)}
        />
      )}
    </div>
  );
}

function StudentBatchStatus({
  batch: b,
  canPay,
  onPay,
  onViewReceipt,
}: {
  batch: BatchItem;
  canPay: boolean;
  onPay: () => void;
  onViewReceipt: () => void;
}) {
  const mine = b.myEnrollment;
  if (!mine) return null;

  if (mine.status === "approved" && mine.paymentConfirmed) {
    return (
      <div className="space-y-2">
        <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-center text-xs font-bold text-emerald-800">
          <CheckCircle2 className="size-4 shrink-0" />
          {b.hasStarted ? "Payment Confirmed — Active" : `Payment Confirmed — Starts ${startText(b)}`}
        </p>
        <div className="grid gap-2">
          {b.hasStarted && (
            <Link to="/courses" className={`${primaryBtn} w-full`}>
              Open Lectures
            </Link>
          )}
          <button type="button" className={`${plainBtn} w-full`} onClick={onViewReceipt}>
            <Receipt className="size-4" /> Official Fee Receipt{mine.receiptNo ? ` (${mine.receiptNo})` : ""}
          </button>
        </div>
      </div>
    );
  }

  if (mine.status === "pending" && !needsPayment(b)) {
    return (
      <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-center text-xs font-bold text-amber-800">
        <Clock className="size-4 shrink-0" /> Payment Under Verification — Batch Locked
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {mine.status === "rejected" ? (
        <p className="break-words rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
          Payment Rejected{mine.adminNote ? `: ${mine.adminNote}` : "."} Batch remains locked.
        </p>
      ) : (
        <p className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-center text-xs font-bold text-amber-800">
          <Lock className="size-3.5 shrink-0" /> Fee Payment Required — Batch Locked
        </p>
      )}
      {canPay && (
        <button type="button" className={`${primaryBtn} w-full`} onClick={onPay}>
          {mine.status === "rejected" ? "Submit Payment Again" : "Submit Fee Payment"}
        </button>
      )}
    </div>
  );
}

/** Midnight means that no time was set: the batch opens with the day. */
const startText = (b: BatchItem) => (b.startTime === "00:00" ? formatDatePK(b.startDate) : formatDateTimePK(b.startsAt));

const batchDurationLabel = (startDate: string, endDate: string | null) => {
  if (!startDate || !endDate) return null;
  if (sessionEnd(startDate, 3) === endDate) return "3 Months";
  if (sessionEnd(startDate, 6) === endDate) return "6 Months";
  return null;
};

/** Applied, but the office has no payment to check yet; or never applied. */
const needsPayment = (b: BatchItem) =>
  b.feeAmount > 0 &&
  (!b.myEnrollment ||
    b.myEnrollment.status === "rejected" ||
    (b.myEnrollment.status === "pending" && b.myEnrollment.paymentMethod === NOT_PAID));

function PaymentDialog({ batch, onClose }: { batch: BatchItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const paymentSettings = useQuery({
    queryKey: ["payment-settings"],
    queryFn: () => getPaymentSettingsFn(),
  });
  const allowedMethods = enabledPaymentMethods(paymentSettings.data);
  const [method, setMethod] = useState<string>("JazzCash");
  useEffect(() => {
    if (!allowedMethods.includes(method as "JazzCash" | "EasyPaisa" | "Bank Transfer")) {
      setMethod(allowedMethods[0]!);
    }
  }, [allowedMethods, method]);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Fee Payment: ${batch.title}`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            async () =>
              requestBatchEnrollmentFn({
                data: {
                  batchId: batch.id,
                  paymentMethod: method,
                  transactionId: reference,
                  proofFileName: proof?.name,
                  proofFileData: proof ? await readFile(proof) : null,
                },
              }),
            batch.hasStarted
              ? "Payment details sent! Batch lectures unlock as soon as the office confirms your payment."
              : `Payment details sent! After confirmation, lectures unlock on ${startText(batch)}.`,
            "Your payment details could not be sent.",
          );
          await queryClient.invalidateQueries();
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <p className="text-sm">
          Fee: <strong>{formatFeePKR(batch.feeAmount, batch.feePeriod)}</strong>
        </p>
        <PaymentAccountsCard
          settings={paymentSettings.data}
          selectedMethod={method}
          extraInstructions={batch.paymentInstructions}
        />
        <p className="text-xs text-muted-foreground">
          Paying cash at the campus office? Close this window — our office will confirm your payment and unlock your batch.
        </p>
        <Field label="How did you pay?">
          <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
            {allowedMethods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Transaction ID / Reference Number">
          <input required maxLength={120} className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-border bg-slate-50 px-4 py-2 text-sm font-semibold text-academy-navy focus-within:border-academy-royal">
          <Upload className="size-4 shrink-0 text-academy-blue" />
          <span className="min-w-0 break-all">{proof?.name ?? "Upload payment receipt or screenshot (max 4 MB)"}</span>
          <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
        </label>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
          {busy ? "Sending…" : "Submit Payment for Confirmation"}
        </button>
      </form>
    </Modal>
  );
}

type RequestFilter = "all" | "pending_verification" | "not_paid" | "confirmed" | "rejected";

export function Requests() {
  const requests = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
    refetchInterval: 60_000,
  });
  const [reviewing, setReviewing] = useState<BatchEnrollmentAdminRow | null>(null);
  const [receiptId, setReceiptId] = useState<number | null>(null);
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [search, setSearch] = useState("");

  const all = requests.data ?? [];
  const pendingCount = all.filter((r) => r.status === "pending").length;
  const term = search.trim().toLowerCase();

  const shown = all.filter((r) => {
    if (filter === "pending_verification" && !(r.status === "pending" && r.paymentMethod !== NOT_PAID)) return false;
    if (filter === "not_paid" && !(r.status === "pending" && r.paymentMethod === NOT_PAID)) return false;
    if (filter === "confirmed" && !(r.status === "approved" && r.paymentConfirmed)) return false;
    if (filter === "rejected" && r.status !== "rejected") return false;
    if (!term) return true;
    return [
      r.applicationNo,
      r.studentName,
      r.fatherName,
      r.cnic,
      r.studentEmail,
      r.studentPhone,
      r.batchTitle,
      r.className,
      r.transactionId,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  const tabs: { id: RequestFilter; label: string }[] = [
    { id: "all", label: `All (${all.length})` },
    {
      id: "pending_verification",
      label: `Pending Verification (${all.filter((r) => r.status === "pending" && r.paymentMethod !== NOT_PAID).length})`,
    },
    {
      id: "not_paid",
      label: `Fee Not Paid (${all.filter((r) => r.status === "pending" && r.paymentMethod === NOT_PAID).length})`,
    },
    {
      id: "confirmed",
      label: `Confirmed (${all.filter((r) => r.status === "approved" && r.paymentConfirmed).length})`,
    },
    { id: "rejected", label: `Rejected (${all.filter((r) => r.status === "rejected").length})` },
  ];

  return (
    <div className="lms-card">
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-academy-navy">Applications & Payment Verification</h2>
          {pendingCount > 0 && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              {pendingCount} waiting for confirmation
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition ${
                filter === t.id
                  ? "bg-academy-navy text-white"
                  : "border border-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          className={inputCls}
          placeholder="Search Application No, Name, CNIC, Email, Phone, or Batch..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {shown.length === 0 ? (
        <ListState query={requests} empty={term || filter !== "all" ? "No matching applications." : "No requests yet."} />
      ) : (
        <ul className="max-h-[34rem] divide-y divide-border overflow-y-auto">
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  {r.applicationNo && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-academy-navy">
                      {r.applicationNo}
                    </span>
                  )}
                  <p className="break-words text-sm font-bold text-academy-navy">
                    {r.studentName}
                    {r.fatherName ? ` S/D/O ${r.fatherName}` : ""}
                    {r.rollNo ? ` (${r.rollNo})` : ""}
                  </p>
                </div>
                <p className="break-words text-xs font-medium text-academy-royal">
                  {r.className} — {r.batchTitle}
                  {r.paymentMethod === NOT_PAID ? "" : ` • ${formatCurrencyPKR(r.amountPaid)}`}
                </p>
                <p className="break-words text-xs text-slate-600">
                  {[
                    r.cnic && `CNIC: ${r.cnic}`,
                    r.gender,
                    r.city,
                    r.qualification,
                    r.preferredTiming && `Timing: ${r.preferredTiming}`,
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </p>
                <p className="break-words text-xs text-slate-600">
                  {r.studentPhone ? `${r.studentPhone} • ` : ""}
                  {r.studentEmail}
                </p>
                <p className="break-all text-xs text-slate-500">
                  {r.paymentMethod}
                  {r.transactionId ? ` • TX ID: ${r.transactionId}` : ""} • {formatDateTimePK(r.createdAt)}
                </p>
                {r.applicantNotes && (
                  <p className="break-words text-xs italic text-slate-500">Note: {r.applicantNotes}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {r.proofFileName && (
                  <button
                    type="button"
                    className={plainBtn}
                    onClick={() =>
                      save(
                        async () => saveFile(await getPaymentProofFn({ data: { enrollmentId: r.id } })),
                        null,
                        "The receipt could not be loaded.",
                      )
                    }
                  >
                    Receipt
                  </button>
                )}
                {r.status === "pending" ? (
                  <button type="button" className={primaryBtn} onClick={() => setReviewing(r)}>
                    Review Payment
                  </button>
                ) : (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                        r.status === "approved" && r.paymentConfirmed
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {r.status === "approved" && r.paymentConfirmed ? "Payment Confirmed" : r.status}
                    </span>
                    {r.status === "approved" && r.paymentConfirmed && (
                      <button type="button" className={plainBtn} onClick={() => setReceiptId(r.id)}>
                        <Receipt className="size-4" /> Official Receipt
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {reviewing && (
        <ReviewDialog
          request={reviewing}
          onClose={() => setReviewing(null)}
          onIssuedReceipt={(id) => setReceiptId(id)}
        />
      )}
      {receiptId !== null && (
        <OfficialReceiptModal enrollmentId={receiptId} isAdmin onClose={() => setReceiptId(null)} />
      )}
    </div>
  );
}

function ReviewDialog({
  request,
  onClose,
  onIssuedReceipt,
}: {
  request: BatchEnrollmentAdminRow;
  onClose: () => void;
  onIssuedReceipt?: (enrollmentId: number) => void;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(status: "approved" | "rejected") {
    setBusy(true);
    let issuedReceiptNo: string | null = null;
    let emailSent = false;
    const ok = await save(
      async () => {
        const res = await reviewBatchEnrollmentFn({ data: { enrollmentId: request.id, status, adminNote: note } });
        issuedReceiptNo = res.receiptNo;
        emailSent = res.emailSent;
      },
      null,
      "The decision could not be saved.",
    );
    await queryClient.invalidateQueries();
    setBusy(false);
    if (ok) {
      if (status === "approved") {
        const { toast } = await import("sonner");
        toast.success(
          issuedReceiptNo
            ? emailSent
              ? `Payment confirmed! Official Receipt ${issuedReceiptNo} issued & emailed.`
              : `Payment confirmed! Official Receipt ${issuedReceiptNo} issued.`
            : "Payment confirmed! Batch is now unlocked.",
        );
        onClose();
        onIssuedReceipt?.(request.id);
      } else {
        const { toast } = await import("sonner");
        toast.success("Payment rejected. The batch stays locked and the student can re-submit.");
        onClose();
      }
    }
  }
  return (
    <Modal title={`Confirm Payment: ${request.studentName}`} onClose={onClose}>
      <div className="space-y-4">
        {request.applicationNo && (
          <p className="text-xs font-mono font-bold text-slate-600">Application No: {request.applicationNo}</p>
        )}
        {request.paymentMethod === NOT_PAID ? (
          <p className="break-words text-sm">
            <strong>{request.className} — {request.batchTitle}</strong>: no online payment was submitted yet. Confirm
            only if the campus office has received the fee of <strong>{formatFeePKR(request.feeAmount, request.feePeriod)}</strong>.
          </p>
        ) : (
          <p className="break-words text-sm">
            <strong>{request.className} — {request.batchTitle}</strong>: {formatCurrencyPKR(request.amountPaid)} via{" "}
            <strong>{request.paymentMethod}</strong>, Transaction ID{" "}
            <strong className="break-all">{request.transactionId || "not given"}</strong>. Verify that the money has
            arrived before unlocking the batch.
          </p>
        )}
        <Field label="Note for the student (reason if rejected, or welcome note)">
          <input maxLength={255} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} className={dangerBtn} onClick={() => void decide("rejected")}>
            Reject Payment
          </button>
          <button type="button" disabled={busy} className={primaryBtn} onClick={() => void decide("approved")}>
            Confirm Payment &amp; Unlock Batch
          </button>
        </div>
      </div>
    </Modal>
  );
}

function BatchForm({ batch, onClose }: { batch: BatchItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const today = todayPK();
  const initialStart = batch?.startDate ?? today;
  const initialLaunchStatus: CourseLaunchStatus = batch
    ? !batch.isActive
      ? "coming_soon"
      : batch.hasStarted
        ? "open_now"
        : "enrollment_open"
    : "enrollment_open";
  const [form, setForm] = useState({
    title: batch?.title ?? "",
    classId: batch ? String(batch.classId) : "",
    feeAmount: batch ? String(batch.feeAmount) : "",
    feePeriod: (batch?.feePeriod ?? "monthly") as "monthly" | "total",
    launchStatus: initialLaunchStatus,
    startDate: initialStart,
    startTime: batch?.startTime ?? "16:00",
    endDate: batch?.endDate ?? sessionEnd(initialStart, 3),
    description: batch?.description ?? "",
    paymentInstructions: batch?.paymentInstructions ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  return (
    <form
      className="lms-card grid gap-4 p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const startDate = form.launchStatus === "open_now" ? today : form.startDate;
        const startTime = form.launchStatus === "open_now" ? "00:00" : form.startTime;
        const endDate =
          form.launchStatus === "open_now" && (!form.endDate || form.endDate <= today)
            ? sessionEnd(today, 3)
            : form.endDate;
        const ok = await save(
          () =>
            saveBatchFn({
              data: {
                title: form.title,
                feeAmount: Number(form.feeAmount),
                feePeriod: form.feePeriod,
                startDate,
                startTime,
                endDate,
                description: form.description,
                paymentInstructions: form.paymentInstructions,
                id: batch?.id,
                classId: Number(form.classId),
                isActive: form.launchStatus !== "coming_soon",
              },
            }),
          batch ? "Batch saved." : "Batch published.",
          "The batch could not be saved.",
        );
        await queryClient.invalidateQueries();
        setBusy(false);
        if (ok) onClose();
      }}
    >
      <Field label="Batch title">
        <input required maxLength={160} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="Course">
        <select
          required
          disabled={!!batch}
          className={inputCls}
          value={form.classId}
          onChange={(e) => {
            // A course with exact dates gives them to its batch
            const course = classes.data?.find((c) => String(c.id) === e.target.value);
            setForm((f) => ({
              ...f,
              classId: e.target.value,
              ...(course?.startDate && { startDate: course.startDate, endDate: course.endDate ?? "" }),
            }));
          }}
        >
          <option value="">Choose a course</option>
          {classes.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.stream})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fee in rupees (0 is free)">
        <input required type="number" min={0} className={inputCls} value={form.feeAmount} onChange={(e) => set("feeAmount", e.target.value)} />
      </Field>
      <Field label="Fee Billing">
        <select
          className={inputCls}
          value={form.feePeriod}
          onChange={(e) => set("feePeriod", e.target.value === "monthly" ? "monthly" : "total")}
        >
          <option value="monthly">Per Month</option>
          <option value="total">Full Course</option>
        </select>
      </Field>
      <Field label="Short description (optional)">
        <input className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <SessionDates
        key={form.classId}
        endRequired
        start={form.startDate}
        end={form.endDate}
        onChange={(startDate, endDate) => setForm((f) => ({ ...f, startDate, endDate }))}
      />
      <Field label="Start time">
        <input required type="time" className={inputCls} value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
      </Field>
      <Field label="Extra payment note for this batch (optional)" className="sm:col-span-2">
        <textarea
          rows={2}
          placeholder="Optional batch-specific note — students automatically see your Admin Payment Accounts (JazzCash / EasyPaisa / Bank)"
          className={areaCls}
          value={form.paymentInstructions}
          onChange={(e) => set("paymentInstructions", e.target.value)}
        />
      </Field>
      <Field label="Batch status">
        <select
          className={inputCls}
          value={form.launchStatus}
          onChange={(e) => {
            const next = e.target.value as CourseLaunchStatus;
            setForm((f) => {
              if (next === "open_now") {
                return {
                  ...f,
                  launchStatus: next,
                  startDate: today,
                  startTime: "00:00",
                  endDate: f.endDate && f.endDate > today ? f.endDate : sessionEnd(today, 3),
                };
              }
              if (next === "enrollment_open" && f.startDate <= today) {
                const upcoming = addDaysPK(today, 7);
                return {
                  ...f,
                  launchStatus: next,
                  startDate: upcoming,
                  startTime: "16:00",
                  endDate: sessionEnd(upcoming, 3),
                };
              }
              return { ...f, launchStatus: next };
            });
          }}
        >
          <option value="open_now">Open Now (Live Immediately)</option>
          <option value="enrollment_open">Enrollment Open (Scheduled Start)</option>
          <option value="coming_soon">Coming Soon (Closed)</option>
        </select>
      </Field>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Week 1 opens at the start date and time, then one more week every 7 days. If there is a fee, the batch and all
        its course content stay strictly locked until you confirm the payment.
      </p>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" className={plainBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Saving…" : batch ? "Save" : "Publish"}
        </button>
      </div>
    </form>
  );
}
