import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Field, ListState, Modal, PageTitle, inputCls, primaryBtn, save } from "@/components/ui";
import { createFeeVoucherFn, getDirectoryUsersFn, getFeeVouchersFn, receiveFeeFn } from "@/lib/portal-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { addDaysPK, formatCurrencyPKR, formatDatePK, todayPK } from "@/lib/utils";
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

function FeesPage() {
  const { user } = Route.useRouteContext();
  const isAdmin = user.role === "admin";
  const [search, setSearch] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const [receiving, setReceiving] = useState<FeeVoucherRow | null>(null);
  const vouchers = useQuery({ queryKey: ["fee-vouchers"], queryFn: () => getFeeVouchersFn() });

  const term = search.trim().toLowerCase();
  const shown = (vouchers.data ?? []).filter(
    (v) =>
      (!onlyDue || v.status !== "paid") &&
      (!term || `${v.studentName} ${v.rollNo ?? ""} ${v.voucherMonth}`.toLowerCase().includes(term)),
  );
  const due = shown.reduce((sum, v) => sum + v.amount - v.paidAmount, 0);

  return (
    <div className="space-y-6">
      <PageTitle title="Fee Status" note={isAdmin ? "Make monthly vouchers and receive fees." : "Monthly fee vouchers."} />
      {isAdmin && <VoucherForm />}
      <div className="lms-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-academy-navy">Remaining: {vouchers.data ? formatCurrencyPKR(due) : "…"}</p>
          {isAdmin && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-academy-navy">
                    {user.role === "student" ? v.voucherMonth : v.studentName}
                    {user.role !== "student" && v.rollNo ? ` (${v.rollNo})` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {user.role === "student" ? "" : `${v.voucherMonth}, `}due {formatDatePK(v.dueDate)}
                    {v.paidAt ? `, last paid ${formatDatePK(v.paidAt)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-bold">{formatCurrencyPKR(v.amount)}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[v.status]}`}>
                      {v.status === "partial" ? `${formatCurrencyPKR(v.amount - v.paidAmount)} left` : v.status}
                    </span>
                  </div>
                  {isAdmin && v.status !== "paid" && (
                    <button type="button" className={primaryBtn} onClick={() => setReceiving(v)}>
                      Receive
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {receiving && <ReceiveDialog voucher={receiving} onClose={() => setReceiving(null)} />}
    </div>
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
