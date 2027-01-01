import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, Modal, dangerBtn, inputCls, primaryBtn, save } from "@/components/ui";
import { reviewBatchEnrollmentFn } from "@/lib/batch-fns";
import { NOT_PAID, type BatchEnrollmentAdminRow } from "@/lib/types";
import { formatCurrencyPKR, formatFeePKR } from "@/lib/utils";

export function ReviewEnrollmentDialog({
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
        const res = await reviewBatchEnrollmentFn({
          data: { enrollmentId: request.id, status, adminNote: note },
        });
        issuedReceiptNo = res.receiptNo;
        emailSent = res.emailSent;
      },
      null,
      "The decision could not be saved.",
    );
    if (ok) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["batch-enrollments-admin"] }),
        queryClient.invalidateQueries({ queryKey: ["batches"] }),
        queryClient.invalidateQueries({ queryKey: ["classes"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["teacher-students"] }),
      ]);
    }
    setBusy(false);
    if (!ok) return;

    if (status === "approved") {
      toast.success(
        issuedReceiptNo
          ? emailSent
            ? `Payment confirmed! Official Receipt ${issuedReceiptNo} issued & emailed.`
            : `Payment confirmed! Official Receipt ${issuedReceiptNo} issued (email not sent — you can resend from the list).`
          : "Payment confirmed! Batch is now unlocked.",
      );
      onClose();
      onIssuedReceipt?.(request.id);
    } else {
      toast.success("Payment rejected. The batch stays locked and the student can re-submit.");
      onClose();
    }
  }

  return (
    <Modal title={`Confirm Payment: ${request.studentName}`} onClose={onClose}>
      <div className="space-y-4">
        {request.applicationNo && (
          <p className="font-mono text-xs font-bold text-slate-600">Application No: {request.applicationNo}</p>
        )}
        {request.paymentMethod === NOT_PAID ? (
          <p className="break-words text-sm">
            <strong>
              {request.className} — {request.batchTitle}
            </strong>
            : no online payment was submitted yet. Confirm only if the campus office has received the fee of{" "}
            <strong>{formatFeePKR(request.feeAmount, request.feePeriod)}</strong>.
          </p>
        ) : (
          <p className="break-words text-sm">
            <strong>
              {request.className} — {request.batchTitle}
            </strong>
            : {formatCurrencyPKR(request.amountPaid)} via <strong>{request.paymentMethod}</strong>, Transaction ID{" "}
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
