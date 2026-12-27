import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Clock, Layers, Plus, ShieldCheck, Upload, XCircle } from "lucide-react";
import {
  createBatchFn,
  getBatchEnrollmentsAdminFn,
  getBatchesFn,
  requestBatchEnrollmentFn,
  reviewBatchEnrollmentFn,
} from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { formatCurrencyPKR, formatDatePK, formatDateTimePK } from "@/lib/utils";
import type { BatchItem } from "@/lib/types";

export const Route = createFileRoute("/_app/batches")({
  component: BatchesPage,
});

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function BatchesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const isAdmin = user.role === "admin";
  const isStudent = user.role === "student";

  // Admin create batch form
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [classId, setClassId] = useState("");
  const [feeAmount, setFeeAmount] = useState("5000");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");
  const [paymentInstructions, setPaymentInstructions] = useState(
    "JazzCash / EasyPaisa: 0300-XXXXXXX (The Century Academy). Send fee and upload screenshot / transaction ID below.",
  );

  // Student enroll modal state
  const [enrollingBatch, setEnrollingBatch] = useState<BatchItem | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("JazzCash");
  const [transactionId, setTransactionId] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: batches = [], isLoading } = useQuery({
    queryKey: ["batches"],
    queryFn: () => getBatchesFn(),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: () => getClassesFn(),
    enabled: isAdmin,
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
    enabled: isAdmin,
  });

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createBatchFn({
        data: {
          title,
          classId: Number(classId || classes[0]?.id),
          feeAmount: Number(feeAmount || 0),
          startDate,
          endDate: endDate || undefined,
          description,
          paymentInstructions,
        },
      });
      toast.success("Batch created successfully!");
      setTitle("");
      setDescription("");
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    } catch {
      toast.error("Could not create batch.");
    }
  }

  async function handleEnrollSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollingBatch) return;
    setSubmitting(true);
    try {
      let proofFileData: string | null = null;
      let proofFileName: string | null = null;
      if (proofFile) {
        if (proofFile.size > 4 * 1024 * 1024) {
          toast.error("Screenshot must be under 4 MB.");
          return;
        }
        proofFileData = await readFileAsDataUrl(proofFile);
        proofFileName = proofFile.name;
      }

      await requestBatchEnrollmentFn({
        data: {
          batchId: enrollingBatch.id,
          paymentMethod,
          transactionId,
          amountPaid: enrollingBatch.feeAmount,
          proofFileName,
          proofFileData,
        },
      });
      toast.success("Payment proof submitted! Admin approval will unlock your batch.");
      setEnrollingBatch(null);
      setTransactionId("");
      setProofFile(null);
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    } catch {
      toast.error("Could not submit enrollment request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(enrollmentId: number, status: "approved" | "rejected") {
    try {
      await reviewBatchEnrollmentFn({
        data: {
          enrollmentId,
          status,
          adminNote: status === "approved" ? "Payment verified — batch unlocked." : "Please verify transaction ID and re-upload.",
        },
      });
      toast.success(status === "approved" ? "Enrollment approved & access unlocked!" : "Enrollment rejected.");
      await queryClient.invalidateQueries({ queryKey: ["batch-enrollments-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    } catch {
      toast.error("Could not update enrollment status.");
    }
  }

  const pendingCount = enrollments.filter((e) => e.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Batches &amp; Online Payment Access
          </h1>
          <p className="text-sm text-muted-foreground">
            DigiSkills-style cohort system — lectures unlock automatically after payment verification.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Batch
          </button>
        )}
      </div>

      {/* Admin Create Batch Form */}
      {showCreate && isAdmin && (
        <form onSubmit={handleCreateBatch} className="lms-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-academy-navy">New Paid Online Batch</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Batch Title (e.g. FSc Pre-Medical Batch 01)"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <select
              value={classId || String(classes[0]?.id ?? "")}
              onChange={(e) => setClassId(e.target.value)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.stream})</option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              required
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
              placeholder="Batch Fee (PKR)"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="End Date (optional)"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short batch description"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <textarea
              rows={2}
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              placeholder="JazzCash / EasyPaisa / Bank details shown to students"
              className="sm:col-span-2 rounded-xl border border-input p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border px-4 py-2 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer">
              Publish Batch
            </button>
          </div>
        </form>
      )}

      {/* Batch Cards */}
      {isLoading ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">Loading batches…</div>
      ) : batches.length === 0 ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">
          <Layers className="w-7 h-7 mx-auto mb-2 text-slate-300" />
          No batches created yet. {isAdmin ? "Click 'Create Batch' to launch your first paid online batch." : "Check back soon."}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((b) => {
            const st = b.myEnrollment?.status;
            return (
              <div key={b.id} className="lms-card p-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-academy-royal">
                      {b.stream}
                    </span>
                    <span className="font-display font-bold text-base text-academy-navy">
                      {b.feeAmount > 0 ? formatCurrencyPKR(b.feeAmount) : "Free"}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-academy-navy">{b.title}</h3>
                  <p className="text-xs text-muted-foreground">{b.className}</p>
                  {b.description && <p className="text-xs text-slate-600">{b.description}</p>}
                  <p className="text-[11px] text-slate-500 pt-1">
                    Starts: {formatDatePK(b.startDate)} • {b.enrolledCount ?? 0} enrolled
                  </p>
                </div>

                {isStudent && (
                  st === "approved" ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Enrolled &amp; Unlocked
                    </div>
                  ) : st === "pending" ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800 flex items-center justify-center gap-1.5">
                      <Clock className="w-4 h-4" /> Payment Pending Approval
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEnrollingBatch(b)}
                      className="w-full rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      {st === "rejected" ? "Re-submit Payment Proof" : "Enroll & Pay Online"}
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Student Payment Submission Panel */}
      {enrollingBatch && isStudent && (
        <form onSubmit={handleEnrollSubmit} className="lms-card p-6 space-y-4 border-2 border-academy-royal/30">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-academy-navy">
                Enroll in {enrollingBatch.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                Batch Fee: <strong>{formatCurrencyPKR(enrollingBatch.feeAmount)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnrollingBatch(null)}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>

          {enrollingBatch.paymentInstructions && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-900">
              <strong className="block mb-1">Payment Instructions:</strong>
              {enrollingBatch.paymentInstructions}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              <option value="JazzCash">JazzCash</option>
              <option value="EasyPaisa">EasyPaisa</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
            <input
              required
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="Transaction ID / Reference Number"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              Upload Payment Screenshot / Receipt (Image or PDF, max 4 MB)
            </label>
            <label className="flex items-center justify-center gap-2 h-20 rounded-xl border-2 border-dashed border-border hover:border-academy-royal/50 bg-slate-50 cursor-pointer text-xs font-medium text-slate-600">
              <Upload className="w-4 h-4 text-academy-blue" />
              {proofFile ? proofFile.name : "Click to choose receipt file"}
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit Payment Proof"}
          </button>
        </form>
      )}

      {/* Admin Payment Approvals Queue */}
      {isAdmin && (
        <div className="lms-card overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-academy-navy flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-academy-gold" />
              Payment Verification Queue
            </h2>
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">
                {pendingCount} Pending
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-border text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Batch</th>
                  <th className="px-5 py-3">Payment Details</th>
                  <th className="px-5 py-3">Proof</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {enrollments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">
                      No enrollment requests yet.
                    </td>
                  </tr>
                ) : (
                  enrollments.map((en) => (
                    <tr key={en.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-academy-navy">{en.studentName}</p>
                        <p className="text-xs text-muted-foreground">{en.studentEmail}</p>
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-medium">{en.batchTitle}</p>
                        <p className="text-xs text-muted-foreground">{formatCurrencyPKR(en.amountPaid)}</p>
                      </td>
                      <td className="px-5 py-3 text-xs">
                        <p className="font-semibold">{en.paymentMethod}</p>
                        <p className="text-muted-foreground">TID: {en.transactionId || "—"}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTimePK(en.createdAt)}</p>
                      </td>
                      <td className="px-5 py-3 text-xs">
                        {en.proofFileData ? (
                          <a
                            href={en.proofFileData}
                            download={en.proofFileName || "payment-proof"}
                            className="text-academy-royal font-semibold hover:underline"
                          >
                            View / Save Receipt
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                            en.status === "approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : en.status === "rejected"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {en.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {en.status === "pending" && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReview(en.id, "approved")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReview(en.id, "rejected")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
