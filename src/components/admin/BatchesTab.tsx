import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { BatchFormDialog } from "@/components/BatchFormDialog";
import { ListState, dangerBtn, plainBtn, primaryBtn, save } from "@/components/ui";
import { deleteBatchFn, getBatchesFn, setBatchStatusFn } from "@/lib/batch-fns";
import type { BatchItem, CourseLaunchStatus } from "@/lib/types";
import { cn, formatDatePK, formatDateTimePK, formatFeePKR } from "@/lib/utils";
import { STATUS_META } from "./statusMeta";

function batchLaunchState(b: BatchItem): CourseLaunchStatus {
  if (!b.isActive) return "coming_soon";
  return b.hasStarted ? "open_now" : "enrollment_open";
}

export function BatchesTab() {
  const queryClient = useQueryClient();
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });
  const [filter, setFilter] = useState<"all" | CourseLaunchStatus>("all");
  const [editing, setEditing] = useState<BatchItem | "new" | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const invalidateBatchQueries = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["batches"] }),
      queryClient.invalidateQueries({ queryKey: ["classes"] }),
      queryClient.invalidateQueries({ queryKey: ["open-batches"] }),
      queryClient.invalidateQueries({ queryKey: ["coming-soon-courses"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["outline"] }),
      queryClient.invalidateQueries({ queryKey: ["lessons"] }),
    ]);

  const all = batches.data ?? [];
  const shown = all.filter((b) => (filter === "all" ? true : batchLaunchState(b) === filter));

  async function handleStatus(b: BatchItem, next: CourseLaunchStatus) {
    if (batchLaunchState(b) === next) return;
    const count = b.enrolledCount ?? 0;
    const dateNote =
      next === "open_now"
        ? b.hasStarted || count > 0
          ? `Start date (${formatDatePK(b.startDate)}) will be kept unchanged.`
          : "Start date will be set to today."
        : next === "enrollment_open"
          ? b.hasStarted || count > 0
            ? "This batch has already started or has confirmed students."
            : `Start date will be ${b.startDate}.`
          : "New applications will be paused.";
    if (
      !window.confirm(
        `Set "${b.title}" to ${STATUS_META[next].label}?\n\nConfirmed students: ${count}\n${dateNote}`,
      )
    ) {
      return;
    }
    setBusyId(b.id);
    const ok = await save(
      () => setBatchStatusFn({ data: { batchId: b.id, status: next } }),
      next === "open_now"
        ? `"${b.title}" is now OPEN NOW (Live immediately)!`
        : next === "enrollment_open"
          ? `"${b.title}" set to Enrollment Open (scheduled start).`
          : `"${b.title}" marked Coming Soon (closed).`,
      "The batch status could not be updated.",
    );
    setBusyId(null);
    if (ok) await invalidateBatchQueries();
  }

  async function handleDelete(b: BatchItem) {
    if (!window.confirm(`Delete batch "${b.title}"? Only empty batches with 0 applications can be deleted.`)) return;
    setBusyId(b.id);
    const ok = await save(
      () => deleteBatchFn({ data: { batchId: b.id } }),
      "Batch deleted.",
      "Could not delete this batch.",
    );
    setBusyId(null);
    if (ok) await invalidateBatchQueries();
  }

  return (
    <div className="lms-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", `All (${all.length})`],
              ["open_now", `Open Now (${all.filter((b) => batchLaunchState(b) === "open_now").length})`],
              ["enrollment_open", `Enrollment Open (${all.filter((b) => batchLaunchState(b) === "enrollment_open").length})`],
              ["coming_soon", `Coming Soon (${all.filter((b) => batchLaunchState(b) === "coming_soon").length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition ${
                filter === id
                  ? "bg-academy-navy text-white"
                  : "border border-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New batch
        </button>
      </div>

      {shown.length === 0 ? (
        <ListState query={batches} empty="No batches match this filter." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((b) => {
            const st = batchLaunchState(b);
            const meta = STATUS_META[st];
            return (
              <li key={b.id} className="space-y-3 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-bold text-academy-navy">{b.title}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-academy-navy">
                        {formatFeePKR(b.feeAmount, b.feePeriod)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-academy-royal">
                      {b.className} ({b.stream})
                      {b.teacherName ? ` • Teacher: ${b.teacherName}` : " • No teacher assigned"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Starts {b.startTime === "00:00" ? formatDatePK(b.startDate) : formatDateTimePK(b.startsAt)}
                      {b.endDate ? ` — Ends ${formatDatePK(b.endDate)}` : ""} • {b.enrolledCount ?? 0} confirmed students
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={plainBtn} onClick={() => setEditing(b)}>
                      <Pencil className="size-4" /> Edit Fee / Dates
                    </button>
                    {(b.enrolledCount ?? 0) === 0 && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        className={dangerBtn}
                        aria-label={`Delete ${b.title}`}
                        onClick={() => void handleDelete(b)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-slate-50/70 p-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Status:</span>
                  {(["open_now", "enrollment_open", "coming_soon"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={st === opt}
                      aria-label={`Set ${b.title} to ${STATUS_META[opt].label}`}
                      disabled={st === opt || busyId === b.id}
                      onClick={() => void handleStatus(b, opt)}
                      className={cn(
                        "min-h-11 cursor-pointer rounded-lg border px-3 text-xs font-bold transition disabled:cursor-default",
                        st === opt
                          ? STATUS_META[opt].activeCls
                          : "border-border bg-white text-slate-600 hover:bg-slate-100",
                      )}
                    >
                      {STATUS_META[opt].short}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <BatchFormDialog
          key={editing === "new" ? "new" : editing.id}
          batch={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
