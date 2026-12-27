import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Pencil, Plus, Upload } from "lucide-react";
import { SessionDates } from "@/components/SessionDates";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import {
  getBatchEnrollmentsAdminFn,
  getBatchesFn,
  getPaymentProofFn,
  requestBatchEnrollmentFn,
  reviewBatchEnrollmentFn,
  saveBatchFn,
  setBatchActiveFn,
} from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { formatCurrencyPKR, formatDatePK, formatDateTimePK, readFile, saveFile, todayPK } from "@/lib/utils";
import { NOT_PAID } from "@/lib/types";
import type { BatchEnrollmentAdminRow, BatchItem } from "@/lib/types";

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
  const [editing, setEditing] = useState<BatchItem | "new" | null>(null);
  const [paying, setPaying] = useState<BatchItem | null>(null);
  const [busy, setBusy] = useState(false);
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });

  const { pay } = Route.useSearch();
  const navigate = Route.useNavigate();
  useEffect(() => {
    const batch = pay ? batches.data?.find((b) => b.id === pay) : null;
    if (!batch) return;
    if (user.role === "student" && needsPayment(batch)) setPaying(batch);
    void navigate({ search: {}, replace: true });
  }, [pay, batches.data, user.role, navigate]);

  async function joinFree(batch: BatchItem) {
    setBusy(true);
    await save(() => requestBatchEnrollmentFn({ data: { batchId: batch.id } }), "You have joined the batch.", "You could not join the batch.");
    await queryClient.invalidateQueries();
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Batches & Payments" note="Lectures of a paid batch open after the office has checked the payment.">
        {isAdmin && !editing && (
          <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New batch
          </button>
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
        <div className="lms-card">
          <ListState query={batches} empty="No batches yet." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {batches.data.map((b) => {
            const mine = b.myEnrollment;
            return (
              <div key={b.id} className={`lms-card flex min-w-0 flex-col justify-between gap-4 p-5 ${b.isActive ? "" : "opacity-70"}`}>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-academy-royal">
                      {b.stream}
                    </span>
                    <span className="font-display text-base font-bold text-academy-navy">
                      {b.feeAmount > 0 ? formatCurrencyPKR(b.feeAmount) : "Free"}
                    </span>
                  </div>
                  <h3 className="break-words font-display text-lg font-bold text-academy-navy">{b.title}</h3>
                  <p className="text-xs text-muted-foreground">{b.className}</p>
                  {b.description && <p className="break-words text-xs text-slate-600">{b.description}</p>}
                  <p className="text-xs text-slate-600">
                    {b.hasStarted ? "Started" : "Starts"} {startText(b)}
                    {b.endDate ? `, until ${formatDatePK(b.endDate)}` : ""}
                  </p>
                  {isAdmin && <p className="text-xs text-slate-600">{b.enrolledCount ?? 0} students</p>}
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
                  <button
                    type="button"
                    className={plainBtn}
                    onClick={async () => {
                      await save(
                        () => setBatchActiveFn({ data: { batchId: b.id, isActive: !b.isActive } }),
                        b.isActive ? "Batch closed for new students." : "Batch is open again.",
                        "The batch could not be changed.",
                      );
                      await queryClient.invalidateQueries({ queryKey: ["batches"] });
                    }}
                  >
                    {b.isActive ? "Close for new students" : "Open again"}
                  </button>
                  </div>
                )}
                {user.role === "student" &&
                  (mine?.status === "approved" ? (
                    <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700">
                      <CheckCircle2 className="size-4 shrink-0" /> {b.hasStarted ? "Joined" : `Joined, opens ${startText(b)}`}
                    </p>
                  ) : mine?.status === "pending" && !needsPayment(b) ? (
                    <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-800">
                      <Clock className="size-4" /> Payment is being checked
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {mine?.status === "rejected" && (
                        <p className="break-words rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                          Not accepted{mine.adminNote ? `: ${mine.adminNote}` : "."}
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        className={`${primaryBtn} w-full`}
                        onClick={() => (b.feeAmount > 0 ? setPaying(b) : void joinFree(b))}
                      >
                        {b.feeAmount === 0 ? "Join free" : !mine ? "Join and pay" : mine.status === "pending" ? "Send fee payment" : "Send payment again"}
                      </button>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      )}
      {paying && <PaymentDialog batch={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}

/** Midnight means that no time was set: the batch opens with the day. */
const startText = (b: BatchItem) => (b.startTime === "00:00" ? formatDatePK(b.startDate) : formatDateTimePK(b.startsAt));

/** Applied, but the office has no payment to check yet; or never applied. */
const needsPayment = (b: BatchItem) =>
  b.feeAmount > 0 && (!b.myEnrollment || (b.myEnrollment.status === "pending" && b.myEnrollment.paymentMethod === NOT_PAID));

function PaymentDialog({ batch, onClose }: { batch: BatchItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState("JazzCash");
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Join ${batch.title}`} onClose={onClose}>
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
              ? "Sent. The lectures open when the office has checked your payment."
              : `Sent. After the office has checked it, the lectures open on ${startText(batch)}.`,
            "Your payment details could not be sent.",
          );
          await queryClient.invalidateQueries({ queryKey: ["batches"] });
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <p className="text-sm">
          Fee: <strong>{formatCurrencyPKR(batch.feeAmount)}</strong>
        </p>
        {batch.paymentInstructions && (
          <p className="whitespace-pre-line break-words rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            {batch.paymentInstructions}
          </p>
        )}
        <p className="text-xs text-muted-foreground">Paying at the office? Then close this window, the office opens your batch.</p>
        <Field label="How did you pay?">
          <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="JazzCash">JazzCash</option>
            <option value="EasyPaisa">EasyPaisa</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </select>
        </Field>
        <Field label="Transaction ID">
          <input required maxLength={120} className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-border bg-slate-50 px-4 py-2 text-sm font-semibold text-academy-navy focus-within:border-academy-royal">
          <Upload className="size-4 shrink-0 text-academy-blue" />
          <span className="min-w-0 break-all">{proof?.name ?? "Choose the receipt or screenshot (at most 4 MB)"}</span>
          <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
        </label>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
          {busy ? "Sending…" : "Send payment details"}
        </button>
      </form>
    </Modal>
  );
}

function Requests() {
  const requests = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
    refetchInterval: 60_000,
  });
  const [reviewing, setReviewing] = useState<BatchEnrollmentAdminRow | null>(null);
  const pending = requests.data?.filter((r) => r.status === "pending").length ?? 0;
  return (
    <div className="lms-card">
      <div className="flex items-center justify-between gap-2 border-b border-border p-4">
        <h2 className="font-display text-lg font-bold text-academy-navy">Applications and payments</h2>
        {pending > 0 && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{pending} waiting</span>
        )}
      </div>
      {!requests.data?.length ? (
        <ListState query={requests} empty="No requests yet." />
      ) : (
        <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
          {requests.data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {r.studentName} {r.rollNo ? `(${r.rollNo})` : ""}
                </p>
                <p className="break-words text-xs text-muted-foreground">
                  {r.batchTitle}
                  {r.paymentMethod === NOT_PAID ? "" : `, ${formatCurrencyPKR(r.amountPaid)}`}
                </p>
                <p className="break-words text-xs text-slate-600">
                  {r.studentPhone ? `${r.studentPhone}, ` : ""}
                  {r.studentEmail}
                </p>
                <p className="break-all text-xs text-slate-600">
                  {r.paymentMethod}
                  {r.transactionId ? `, ID ${r.transactionId}` : ""}, {formatDateTimePK(r.createdAt)}
                </p>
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
                    Decide
                  </button>
                ) : (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${r.status === "approved" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
                  >
                    {r.status}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {reviewing && <ReviewDialog request={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}

function ReviewDialog({ request, onClose }: { request: BatchEnrollmentAdminRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(status: "approved" | "rejected") {
    setBusy(true);
    const ok = await save(
      () => reviewBatchEnrollmentFn({ data: { enrollmentId: request.id, status, adminNote: note } }),
      status === "approved" ? "Approved. The lectures open when the batch starts." : "Rejected. The student can send it again.",
      "The decision could not be saved.",
    );
    await queryClient.invalidateQueries();
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={`Payment of ${request.studentName}`} onClose={onClose}>
      <div className="space-y-4">
        {request.paymentMethod === NOT_PAID ? (
          <p className="break-words text-sm">
            {request.batchTitle}: no payment was sent online. Approve only if the office has received the fee.
          </p>
        ) : (
        <p className="break-words text-sm">
          {request.batchTitle}: {formatCurrencyPKR(request.amountPaid)} by {request.paymentMethod}, transaction ID{" "}
          <strong className="break-all">{request.transactionId || "not given"}</strong>. Check that this money has arrived.
        </p>
        )}
        <Field label="Note for the student (say why, if you reject)">
          <input maxLength={255} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} className={dangerBtn} onClick={() => void decide("rejected")}>
            Reject
          </button>
          <button type="button" disabled={busy} className={primaryBtn} onClick={() => void decide("approved")}>
            Approve
          </button>
        </div>
      </div>
    </Modal>
  );
}

function BatchForm({ batch, onClose }: { batch: BatchItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: batch?.title ?? "",
    classId: batch ? String(batch.classId) : "",
    feeAmount: batch ? String(batch.feeAmount) : "",
    startDate: batch?.startDate ?? todayPK(),
    startTime: batch?.startTime ?? "16:00",
    endDate: batch?.endDate ?? "",
    description: batch?.description ?? "",
    paymentInstructions: batch?.paymentInstructions ?? "",
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  return (
    <form
      className="lms-card grid gap-4 p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () => saveBatchFn({ data: { ...form, id: batch?.id, classId: Number(form.classId), feeAmount: Number(form.feeAmount) } }),
          batch ? "Batch saved." : "Batch published.",
          "The batch could not be saved.",
        );
        await queryClient.invalidateQueries({ queryKey: ["batches"] });
        setBusy(false);
        if (ok) onClose();
      }}
    >
      <Field label="Batch title">
        <input required maxLength={160} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="Course">
        <select required disabled={!!batch} className={inputCls} value={form.classId} onChange={(e) => {
            // A course with exact dates gives them to its batch
            const course = classes.data?.find((c) => String(c.id) === e.target.value);
            setForm((f) => ({
              ...f,
              classId: e.target.value,
              ...(course?.startDate && { startDate: course.startDate, endDate: course.endDate ?? "" }),
            }));
          }}>
          <option value="">Choose a course</option>
          {classes.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fee in rupees (0 is free)">
        <input required type="number" min={0} className={inputCls} value={form.feeAmount} onChange={(e) => set("feeAmount", e.target.value)} />
      </Field>
      <Field label="Short description (optional)">
        <input className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <SessionDates
        key={form.classId}
        start={form.startDate}
        end={form.endDate}
        onChange={(startDate, endDate) => setForm((f) => ({ ...f, startDate, endDate }))}
      />
      <Field label="Start time">
        <input required type="time" className={inputCls} value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
      </Field>
      <Field label="Where should students send the fee?" className="sm:col-span-2">
        <textarea
          rows={2}
          required={Number(form.feeAmount) > 0}
          placeholder="JazzCash or bank account number and the account name"
          className={areaCls}
          value={form.paymentInstructions}
          onChange={(e) => set("paymentInstructions", e.target.value)}
        />
      </Field>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Week 1 opens by itself at the start date and time, then one more week every 7 days. If there is a fee, the course
        also stays locked until you approve the payment.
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
