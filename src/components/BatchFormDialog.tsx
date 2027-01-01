import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Field, Modal, areaCls, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { saveBatchFn } from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { sessionEnd, todayPK } from "@/lib/utils";
import type { BatchItem, CourseLaunchStatus } from "@/lib/types";

export function BatchFormDialog({
  batch,
  onClose,
  asModal = true,
}: {
  batch: BatchItem | null;
  onClose: () => void;
  asModal?: boolean;
}) {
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
    feeAmount: batch ? String(batch.feeAmount) : "1500",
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

  const formBody = (
    <form
      className={asModal ? "grid gap-4 sm:grid-cols-2" : "lms-card grid gap-4 p-4 sm:grid-cols-2"}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const switchingToOpenNow = form.launchStatus === "open_now" && (!batch || initialLaunchStatus !== "open_now");
        const startDate = switchingToOpenNow ? today : form.startDate;
        const startTime = switchingToOpenNow ? "00:00" : form.startTime;
        const endDate =
          switchingToOpenNow && (!form.endDate || form.endDate <= today)
            ? sessionEnd(today, 3)
            : form.endDate;
        const ok = await save(
          () =>
            saveBatchFn({
              data: {
                id: batch?.id,
                title: form.title,
                classId: Number(form.classId),
                feeAmount: Number(form.feeAmount),
                feePeriod: form.feePeriod,
                startDate,
                startTime,
                endDate,
                description: form.description,
                paymentInstructions: form.paymentInstructions,
                isActive: form.launchStatus !== "coming_soon",
              },
            }),
          batch ? "Batch saved." : "Batch published.",
          "The batch could not be saved.",
        );
        if (ok) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["batches"] }),
            queryClient.invalidateQueries({ queryKey: ["classes"] }),
            queryClient.invalidateQueries({ queryKey: ["open-batches"] }),
            queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
          ]);
        }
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
          disabled={Boolean(batch)}
          className={inputCls}
          value={form.classId}
          onChange={(e) => {
            const course = classes.data?.find((c) => String(c.id) === e.target.value);
            setForm((f) => ({
              ...f,
              classId: e.target.value,
              ...(course?.startDate ? { startDate: course.startDate, endDate: course.endDate ?? "" } : {}),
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
        <input
          required
          type="number"
          min={0}
          className={inputCls}
          value={form.feeAmount}
          onChange={(e) => set("feeAmount", e.target.value)}
        />
      </Field>
      <Field label="Fee Billing">
        <select
          className={inputCls}
          value={form.feePeriod}
          onChange={(e) => set("feePeriod", e.target.value as "monthly" | "total")}
        >
          <option value="monthly">Per Month</option>
          <option value="total">Total Course Fee</option>
        </select>
      </Field>
      <Field label="Launch Status" className="sm:col-span-2">
        <select
          className={inputCls}
          value={form.launchStatus}
          onChange={(e) => set("launchStatus", e.target.value as CourseLaunchStatus)}
        >
          <option value="open_now">Open Now (Live Immediately)</option>
          <option value="enrollment_open">Enrollment Open (Scheduled Start)</option>
          <option value="coming_soon">Coming Soon (Closed)</option>
        </select>
      </Field>
      {form.launchStatus !== "open_now" ? (
        <>
          <Field label="Start date">
            <input
              required
              type="date"
              className={inputCls}
              value={form.startDate}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  startDate: e.target.value,
                  endDate: f.endDate && f.endDate > e.target.value ? f.endDate : sessionEnd(e.target.value, 3),
                }))
              }
            />
          </Field>
          <Field label="Opening time (Pakistan)">
            <input
              type="time"
              className={inputCls}
              value={form.startTime}
              onChange={(e) => set("startTime", e.target.value)}
            />
          </Field>
        </>
      ) : batch ? (
        <Field label="Start date (kept unchanged)">
          <input type="date" readOnly className={`${inputCls} bg-slate-50 text-slate-600`} value={form.startDate} />
        </Field>
      ) : null}
      <Field label="End date">
        <input
          type="date"
          className={inputCls}
          value={form.endDate}
          onChange={(e) => set("endDate", e.target.value)}
        />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea
          rows={2}
          maxLength={2000}
          className={areaCls}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </Field>
      <Field label="Extra payment note (optional)" className="sm:col-span-2">
        <textarea
          rows={2}
          maxLength={2000}
          className={areaCls}
          value={form.paymentInstructions}
          onChange={(e) => set("paymentInstructions", e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        <button type="button" className={plainBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Saving…" : batch ? "Save changes" : "Publish batch"}
        </button>
      </div>
    </form>
  );

  if (!asModal) return formBody;
  return (
    <Modal title={batch ? `Edit Batch: ${batch.title}` : "Create New Batch"} onClose={onClose}>
      {formBody}
    </Modal>
  );
}
