import { useEffect, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Plus, Upload } from "lucide-react";
import { PaymentAccountsCard, enabledPaymentMethods } from "@/components/PaymentAccountsCard";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getPaymentSettingsFn } from "@/lib/batch-fns";
import {
  createFeeVoucherFn,
  getDirectoryUsersFn,
  getFeeProofFn,
  getFeeVouchersFn,
  receiveFeeFn,
  reviewFeeProofFn,
  submitFeeProofFn,
} from "@/lib/portal-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import {
  addDaysPK,
  formatCurrencyPKR,
  formatDatePK,
  formatDateTimePK,
  formatFileSize,
  readFile,
  saveFile,
  todayPK,
  validateUploadFile,
} from "@/lib/utils";
import type { FeeVoucherRow } from "@/lib/types";

export const Route = createFileRoute("/_app/fees")({
  beforeLoad: ({ context }) => {
    if (!LMS_KEEPS_SCHOOL_RECORDS || context.user.role === "teacher") throw redirect({ to: "/dashboard" });
  },
  component: FeesPage,
});

const STATUS_STYLE: Record<FeeVoucherRow["status"], string> = {
  paid: "bg-emerald-50 text-emerald-700",
  partial: "bg-amber-50 text-amber-700",
  unpaid: "bg-rose-50 text-rose-700",
};

const ALLOWED_PROOF_EXTS = ["pdf", "jpg", "jpeg", "png", "webp", "gif", "heic"] as const;

function FeesPage() {
  const { user } = Route.useRouteContext();
  const isAdmin = user.role === "admin";
  const [search, setSearch] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const [onlyProofs, setOnlyProofs] = useState(false);
  const [receiving, setReceiving] = useState<FeeVoucherRow | null>(null);
  const [checking, setChecking] = useState<FeeVoucherRow | null>(null);
  const [paying, setPaying] = useState<FeeVoucherRow | null>(null);
  const vouchers = useQuery({ queryKey: ["fee-vouchers"], queryFn: () => getFeeVouchersFn() });

  const proofsWaiting = (vouchers.data ?? []).filter((v) => v.proofStatus === "pending").length;
  const term = search.trim().toLowerCase();
  const shown = (vouchers.data ?? []).filter(
    (v) =>
      (!onlyDue || v.status !== "paid") &&
      (!onlyProofs || v.proofStatus === "pending") &&
      (!term || `${v.studentName} ${v.rollNo ?? ""} ${v.voucherMonth}`.toLowerCase().includes(term)),
  );
  const due = shown.reduce((sum, v) => sum + v.amount - v.paidAmount, 0);

  return (
    <div className="space-y-6">
      <PageTitle
        title="Fee Status"
        note={
          isAdmin
            ? "Monthly vouchers are made by the LMS a week before each month of a monthly batch. Check sent payments here."
            : "Your monthly fee vouchers. Pay by JazzCash, EasyPaisa or bank and send the transaction ID here."
        }
      />
      {isAdmin && <VoucherForm />}
      <div className="lms-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-academy-navy">
            Remaining: {vouchers.data ? formatCurrencyPKR(due) : "…"}
            {isAdmin && proofsWaiting > 0 && (
              <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700">
                {proofsWaiting} payment{proofsWaiting === 1 ? "" : "s"} to check
              </span>
            )}
          </p>
          {isAdmin && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="size-5" checked={onlyProofs} onChange={(e) => setOnlyProofs(e.target.checked)} />
                Only to check
              </label>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="size-5" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
                Only unpaid
              </label>
              <input
                className={inputCls}
                placeholder="Search name, roll no or month"
                aria-label="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </div>
        {shown.length === 0 ? (
          <ListState query={vouchers} empty={vouchers.data?.length ? "Nothing found." : "No fee vouchers yet."} />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="break-words text-sm font-semibold text-academy-navy">
                    {user.role === "student" ? v.voucherMonth : v.studentName}
                    {user.role !== "student" && v.rollNo ? ` (${v.rollNo})` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {user.role === "student" ? "" : `${v.voucherMonth}, `}
                    {v.periodNo ? `month ${v.periodNo}${v.batchTitle ? ` of ${v.batchTitle}` : ""}, ` : ""}
                    due {formatDatePK(v.dueDate)}
                    {v.paidAt ? `, last paid ${formatDatePK(v.paidAt)}` : ""}
                  </p>
                  {v.proofStatus === "pending" && (
                    <p className="text-xs font-semibold text-blue-700">
                      {isAdmin
                        ? `Payment sent: ${v.proofMethod ?? ""} ${v.proofTransactionId ?? ""}`
                        : "Payment sent, the office is checking it."}
                    </p>
                  )}
                  {v.proofStatus === "rejected" && v.status !== "paid" && (
                    <p className="text-xs font-semibold text-rose-700">
                      Payment not accepted{v.proofNote ? `: ${v.proofNote}` : "."}
                    </p>
                  )}
                  {v.locksWeeks && (
                    <p className="flex items-center gap-1 text-xs font-semibold text-rose-700">
                      <Lock className="size-3.5 shrink-0" /> New weeks are closed until this fee is paid.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-bold">{formatCurrencyPKR(v.amount)}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[v.status]}`}>
                      {v.status === "partial" ? `${formatCurrencyPKR(v.amount - v.paidAmount)} left` : v.status}
                    </span>
                  </div>
                  {isAdmin && v.proofStatus === "pending" && v.status !== "paid" && (
                    <button type="button" className={primaryBtn} onClick={() => setChecking(v)}>
                      Check payment
                    </button>
                  )}
                  {isAdmin && v.status !== "paid" && v.proofStatus !== "pending" && (
                    <button type="button" className={primaryBtn} onClick={() => setReceiving(v)}>
                      Receive
                    </button>
                  )}
                  {!isAdmin && v.status !== "paid" && v.proofStatus !== "pending" && (
                    <button type="button" className={primaryBtn} onClick={() => setPaying(v)}>
                      {v.proofStatus === "rejected" ? "Send again" : "Pay"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {receiving && <ReceiveDialog voucher={receiving} onClose={() => setReceiving(null)} />}
      {checking && <CheckPaymentDialog voucher={checking} onClose={() => setChecking(null)} />}
      {paying && <PayDialog voucher={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}

/** Student or parent: send the payment of one month for the office to check. */
function PayDialog({ voucher, onClose }: { voucher: FeeVoucherRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const paymentSettings = useQuery({ queryKey: ["payment-settings"], queryFn: () => getPaymentSettingsFn() });
  const allowedMethods = enabledPaymentMethods(paymentSettings.data);
  const [method, setMethod] = useState<string>("JazzCash");
  useEffect(() => {
    if (!allowedMethods.includes(method as "JazzCash" | "EasyPaisa" | "Bank Transfer")) {
      setMethod(allowedMethods[0]!);
    }
  }, [allowedMethods, method]);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const left = voucher.amount - voucher.paidAmount;
  return (
    <Modal title={`Pay fee: ${voucher.voucherMonth}`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (proofError) return;
          setBusy(true);
          const ok = await save(
            async () => {
              const uploaded = proof ? await readFile(proof) : null;
              return submitFeeProofFn({
                data: {
                  voucherId: voucher.id,
                  paymentMethod: method,
                  transactionId: reference,
                  proofFileName: uploaded?.name ?? null,
                  proofFileData: uploaded?.data ?? null,
                },
              });
            },
            "Payment sent. The office will check it; your weeks stay open meanwhile.",
            "Your payment could not be sent.",
          );
          if (ok) {
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] }),
              queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
              queryClient.invalidateQueries({ queryKey: ["outline"] }),
            ]);
          }
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <p className="text-sm">
          Amount: <strong>{formatCurrencyPKR(left)}</strong>, due {formatDatePK(voucher.dueDate)}
        </p>
        <PaymentAccountsCard settings={paymentSettings.data} selectedMethod={method} />
        <p className="text-xs text-muted-foreground">
          Paying cash at the campus office? Close this window; the office will mark the fee as received.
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
        <div className="space-y-1.5">
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-border bg-slate-50 px-4 py-2 text-sm font-semibold text-academy-navy focus-within:border-academy-royal">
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
        <button type="submit" disabled={busy || Boolean(proofError)} className={`${primaryBtn} w-full`}>
          {busy ? "Sending…" : "Send payment for checking"}
        </button>
      </form>
    </Modal>
  );
}

/** Admin: accept a sent monthly payment, or return it with a reason. */
function CheckPaymentDialog({ voucher, onClose }: { voucher: FeeVoucherRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async (decision: "approved" | "rejected") => {
    setBusy(true);
    const ok = await save(
      () => reviewFeeProofFn({ data: { voucherId: voucher.id, decision, note } }),
      decision === "approved" ? "Fee marked as paid." : "Payment returned to the student.",
      "The decision could not be saved.",
    );
    await queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title={`Check payment: ${voucher.studentName ?? ""}`} onClose={onClose}>
      <div className="space-y-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Month</dt>
          <dd>{voucher.voucherMonth}</dd>
          <dt className="text-muted-foreground">Amount</dt>
          <dd>{formatCurrencyPKR(voucher.amount - voucher.paidAmount)}</dd>
          <dt className="text-muted-foreground">Paid by</dt>
          <dd>{voucher.proofMethod ?? "—"}</dd>
          <dt className="text-muted-foreground">Transaction ID</dt>
          <dd className="break-all font-mono">{voucher.proofTransactionId ?? "—"}</dd>
          <dt className="text-muted-foreground">Sent</dt>
          <dd>{formatDateTimePK(voucher.proofSubmittedAt)}</dd>
        </dl>
        {voucher.hasProofFile ? (
          <button
            type="button"
            className={plainBtn}
            onClick={() =>
              void save(
                async () => saveFile(await getFeeProofFn({ data: { voucherId: voucher.id } })),
                null,
                "The receipt could not be opened.",
              )
            }
          >
            <Download className="size-4" /> Download receipt
          </button>
        ) : (
          <p className="text-xs text-muted-foreground">No receipt file was sent. Check the transaction ID in your account.</p>
        )}
        <Field label="Note to the student (needed to return it)">
          <textarea className={areaCls} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} className={primaryBtn} onClick={() => void decide("approved")}>
            Accept, mark paid
          </button>
          <button
            type="button"
            disabled={busy || !note.trim()}
            className={dangerBtn}
            onClick={() => void decide("rejected")}
          >
            Return to student
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ReceiveDialog({ voucher, onClose }: { voucher: FeeVoucherRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const left = voucher.amount - voucher.paidAmount;
  const [amount, setAmount] = useState(String(left));
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Receive fee: ${voucher.studentName}`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () => receiveFeeFn({ data: { voucherId: voucher.id, amount: Number(amount) } }),
            "Fee received.",
            "The fee could not be saved.",
          );
          await queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] });
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <p className="text-sm">
          {voucher.voucherMonth}: {formatCurrencyPKR(voucher.amount)}, remaining {formatCurrencyPKR(left)}
        </p>
        <Field label="Amount received (Rs)">
          <input
            required
            type="number"
            min={1}
            max={left}
            step="any"
            className={inputCls}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
          {busy ? "Saving…" : "Save payment"}
        </button>
      </form>
    </Modal>
  );
}

function VoucherForm() {
  const queryClient = useQueryClient();
  const [studentId, setStudentId] = useState("");
  const [month, setMonth] = useState(todayPK().slice(0, 7));
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(addDaysPK(todayPK(), 10));
  const [busy, setBusy] = useState(false);
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const students = (users.data ?? []).filter((u) => u.role === "student" && u.isActive);
  return (
    <form
      className="lms-card grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            createFeeVoucherFn({
              data: { studentId: Number(studentId), voucherMonth: month, amount: Number(amount), dueDate },
            }),
          "Fee voucher made.",
          "The voucher could not be made.",
        );
        if (ok) setStudentId("");
        await queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] });
        setBusy(false);
      }}
    >
      <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-5">
        Only for fees outside a monthly batch (those vouchers are made by the LMS).
      </p>
      <Field label="Student">
        <select required className={inputCls} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="">Choose a student</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} {s.rollNo ? `(${s.rollNo})` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Month">
        <input required type="month" className={inputCls} value={month} onChange={(e) => setMonth(e.target.value)} />
      </Field>
      <Field label="Amount (Rs)">
        <input required type="number" min={1} className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Due date">
        <input required type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <button type="submit" disabled={busy} className={primaryBtn}>
        <Plus className="size-4" /> Make voucher
      </button>
    </form>
  );
}
