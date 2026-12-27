import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus, Trash2, Video } from "lucide-react";
import { Field, ListState, PageTitle, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getSubjectsFn } from "@/lib/lms-fns";
import { createLiveClassFn, deleteLiveClassFn, getLiveClassesFn } from "@/lib/portal-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { LiveClassItem } from "@/lib/types";

export const Route = createFileRoute("/_app/live-classes")({
  component: LiveClassesPage,
});

function LiveClassesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [adding, setAdding] = useState(false);
  const list = useQuery({ queryKey: ["live-classes"], queryFn: () => getLiveClassesFn() });

  return (
    <div className="space-y-6">
      <PageTitle title="Live Classes" note="Online classes on Zoom or Google Meet. All times are Pakistan time.">
        {canManage && !adding && (
          <button type="button" className={primaryBtn} onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Schedule class
          </button>
        )}
      </PageTitle>
      {adding && <LiveClassForm onClose={() => setAdding(false)} />}
      {!list.data?.length ? (
        <div className="lms-card">
          <ListState query={list} empty="No live classes scheduled yet." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((lc) => (
            <div key={lc.id} className={`lms-card flex min-w-0 flex-col justify-between gap-3 p-5 ${lc.isOver ? "opacity-70" : ""}`}>
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                  <Video className="size-3" /> {lc.platform}
                </span>
                <h3 className="break-words font-display text-lg font-bold text-academy-navy">{lc.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {lc.subjectName}, {lc.className}
                </p>
                <p className="text-xs text-slate-600">By {lc.teacherName}</p>
                <p className="pt-1 text-xs font-semibold text-academy-royal">
                  {formatDateTimePK(lc.scheduledAt)} ({lc.durationMinutes} min)
                </p>
                {lc.meetingId && <p className="break-all text-xs text-muted-foreground">Meeting ID: {lc.meetingId}</p>}
              </div>
              <div className="flex gap-2">
                {lc.isOver ? (
                  <p className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-600">
                    Finished
                  </p>
                ) : (
                  <a href={lc.meetingUrl} target="_blank" rel="noreferrer" className={`${primaryBtn} flex-1`}>
                    Join class <ExternalLink className="size-4" />
                  </a>
                )}
                {(user.role === "admin" || lc.teacherId === user.id) && (
                  <button
                    type="button"
                    className={dangerBtn}
                    aria-label={`Delete ${lc.title}`}
                    onClick={async () => {
                      if (!window.confirm(`Delete the live class "${lc.title}"?`)) return;
                      await save(() => deleteLiveClassFn({ data: { id: lc.id } }), "Live class deleted.", "It could not be deleted.");
                      await queryClient.invalidateQueries({ queryKey: ["live-classes"] });
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LiveClassForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    subjectId: "",
    title: "",
    platform: "Zoom" as LiveClassItem["platform"],
    meetingUrl: "",
    meetingId: "",
    scheduledAt: "",
    durationMinutes: "45",
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  return (
    <form
      className="lms-card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            createLiveClassFn({
              data: { ...form, subjectId: Number(form.subjectId), durationMinutes: Number(form.durationMinutes) },
            }),
          "Live class scheduled.",
          "The live class could not be saved.",
        );
        await queryClient.invalidateQueries({ queryKey: ["live-classes"] });
        setBusy(false);
        if (ok) onClose();
      }}
    >
      <Field label="Subject">
        <select required className={inputCls} value={form.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
          <option value="">Choose a subject</option>
          {subjects.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.className})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Title">
        <input required maxLength={200} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="Platform">
        <select className={inputCls} value={form.platform} onChange={(e) => set("platform", e.target.value)}>
          <option value="Zoom">Zoom</option>
          <option value="Google Meet">Google Meet</option>
          <option value="Other">Other</option>
        </select>
      </Field>
      <Field label="Meeting link">
        <input required inputMode="url" className={inputCls} value={form.meetingUrl} placeholder="https://zoom.us/j/..." onChange={(e) => set("meetingUrl", e.target.value)} />
      </Field>
      <Field label="Meeting ID or passcode (optional)">
        <input maxLength={120} className={inputCls} value={form.meetingId} onChange={(e) => set("meetingId", e.target.value)} />
      </Field>
      <Field label="Date and time">
        <input required type="datetime-local" className={inputCls} value={form.scheduledAt} onChange={(e) => set("scheduledAt", e.target.value)} />
      </Field>
      <Field label="Minutes">
        <input required type="number" min={5} max={600} className={inputCls} value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
      </Field>
      <div className="flex items-end justify-end gap-2 sm:col-span-1 lg:col-span-2">
        <button type="button" className={plainBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Saving…" : "Schedule"}
        </button>
      </div>
    </form>
  );
}
