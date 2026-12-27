import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Plus } from "lucide-react";
import {
  createFeeVoucherFn,
  getDirectoryUsersFn,
  getFeeVouchersFn,
  markFeePaidFn,
} from "@/lib/portal-fns";
import { formatCurrencyPKR, formatDatePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/fees")({
  component: FeesPage,
});

function FeesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const isAdmin = user.role === "admin";

  const [studentId, setStudentId] = useState("");
  const [month, setMonth] = useState("January 2027");
  const [amount, setAmount] = useState("6500");
  const [dueDate, setDueDate] = useState("2027-01-10");

  const { data: vouchers = [], isLoading } = useQuery({
    queryKey: ["fee-vouchers"],
    queryFn: () => getFeeVouchersFn(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ["directory-users"],
    queryFn: () => getDirectoryUsersFn(),
    enabled: isAdmin,
  });

  const students = users.filter((u) => u.role === "student");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createFeeVoucherFn({
        data: {
          studentId: Number(studentId || students[0]?.id),
          voucherMonth: month,
          amount: Number(amount),
          dueDate,
        },
      });
      toast.success("Fee voucher created!");
      await queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] });
    } catch {
      toast.error("Could not create voucher.");
    }
  }

  async function handleMarkPaid(id: number, voucherAmount: number) {
    try {
      await markFeePaidFn({ data: { voucherId: id, paidAmount: voucherAmount, status: "paid" } });
      toast.success("Marked as Paid!");
      await queryClient.invalidateQueries({ queryKey: ["fee-vouchers"] });
    } catch {
      toast.error("Failed to update voucher status.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">Fee Status</h1>
        <p className="text-sm text-muted-foreground">
          Monthly tuition voucher status for students and read-only parent tracking.
        </p>
      </div>

      {isAdmin && (
        <form onSubmit={handleCreate} className="lms-card p-5 grid sm:grid-cols-5 gap-3 items-end">
          <select
            value={studentId || String(students[0]?.id ?? "")}
            onChange={(e) => setStudentId(e.target.value)}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            required
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            placeholder="Month (e.g. January 2027)"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            required
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (PKR)"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            required
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <button
            type="submit"
            className="h-10 rounded-xl bg-academy-navy text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Issue Voucher
          </button>
        </form>
      )}

      <div className="lms-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-border text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Month</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Due Date</th>
                <th className="px-5 py-3">Status</th>
                {isAdmin && <th className="px-5 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">Loading…</td></tr>
              ) : vouchers.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">No fee vouchers found.</td></tr>
              ) : (
                vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-academy-navy">{v.voucherMonth}</td>
                    <td className="px-5 py-3">{v.studentName}</td>
                    <td className="px-5 py-3 font-semibold">{formatCurrencyPKR(v.amount)}</td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">{formatDatePK(v.dueDate)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                          v.status === "paid"
                            ? "bg-emerald-50 text-emerald-700"
                            : v.status === "partial"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3 text-right">
                        {v.status !== "paid" && (
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(v.id, v.amount)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
