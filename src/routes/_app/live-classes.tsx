import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Video } from "lucide-react";
import { JoinLive } from "@/components/JoinLive";
import { Field, ListState, Modal, PageTitle, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getBatchesFn } from "@/lib/batch-fns";
import { getSubjectsFn } from "@/lib/lms-fns";
import { createLiveClassFn, deleteLiveClassFn, getLiveClassesFn, getLiveOptionsFn } from "@/lib/portal-fns";
import { courseName, formatDateTimePK } from "@/lib/utils";
import { LIVE_PLATFORMS } from "@/lib/types";
import type { LiveClassItem } from "@/lib/types";

export const Route = createFileRoute("/_app/live-classes")({
  component: LiveClassesPage,
});

function LiveClassesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<LiveClassItem | null>(null);
  const list = useQuery({
    queryKey: ["live-classes"], queryFn: () => getLiveClassesFn(),
    // The join button appears by itself
    refetchInterval: 60_000,
  });

  return (
    <div className="space-y-6">
      <PageTitle title="Live Classes" note="Join your classes here. All times are Pakistan time.">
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
                  {courseName(lc.subjectName, lc.batchTitle ?? lc.className)}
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
                ) : !lc.meetingUrl ? (
                  <p className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-amber-50 px-3 text-center text-xs font-semibold text-amber-800">
                    The link opens 15 minutes before
                  </p>
                ) : (
                  <JoinLive id={lc.id} platform={lc.platform} url={lc.meetingUrl} className="flex-1" />
                )}
                {(user.role === "admin" || lc.teacherId === user.id) && (
                  <button
                    type="button"
                    className={dangerBtn}
                    aria-label={`Delete ${lc.title}`}
                    onClick={() => setDeleting(lc)}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {deleting && <DeleteDialog item={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function DeleteDialog({ item, onClose }: { item: LiveClassItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function remove(andLater: boolean) {
    setBusy(true);
    const ok = await save(() => deleteLiveClassFn({ data: { id: item.id, andLater } }), "Deleted.", "It could not be deleted.");
    await queryClient.invalidateQueries({ queryKey: ["live-classes"] });
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={`Delete "${item.title}"?`} onClose={onClose}>
      <div className="grid gap-2">
        <p className="pb-2 text-sm">{formatDateTimePK(item.scheduledAt)}</p>
        <button type="button" disabled={busy} className={dangerBtn} onClick={() => void remove(false)}>
          Only this class
        </button>
        <button type="button" disabled={busy} className={dangerBtn} onClick={() => void remove(true)}>
          This and all later ones with this title
        </button>
        <button type="button" className={plainBtn} onClick={onClose}>
          Keep
        </button>
      </div>
    </Modal>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function LiveClassForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    subjectId: "",
    batchId: "",
    title: "",
    platform: "YouTube Live" as LiveClassItem["platform"],
    meetingUrl: "",
    meetingId: "",
    scheduledAt: "",
    durationMinutes: "45",
    repeatUntil: "",
  });
  const options = useQuery({ queryKey: ["live-options"], queryFn: () => getLiveOptionsFn() });
  const isRoom = form.platform === "LMS video room";
  const isYouTube = form.platform === "YouTube Live";
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const allBatches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });
  const classId = subjects.data?.find((s) => String(s.id) === form.subjectId)?.classId;
  const batches = allBatches.data?.filter((b) => b.classId === classId) ?? [];

  /** A batch brings its own start and end; what is already filled in stays. */
  function chooseBatch(id: string) {
    const batch = batches.find((b) => String(b.id) === id);
    setForm((f) => ({
      ...f,
      batchId: id,
      scheduledAt: f.scheduledAt || (batch && !batch.hasStarted ? `${batch.startDate}T${batch.startTime}` : ""),
      repeatUntil: f.repeatUntil || (batch?.endDate ?? ""),
    }));
  }
  return (
    <form
      className="lms-card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            createLiveClassFn({
              data: {
                ...form,
                subjectId: Number(form.subjectId),
                batchId: Number(form.batchId) || null,
                durationMinutes: Number(form.durationMinutes),
                repeatDays,
              },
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
        <select required className={inputCls} value={form.subjectId} onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value, batchId: "" }))}>
          <option value="">Choose a subject</option>
          {subjects.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.className})
            </option>
          ))}
        </select>
      </Field>
      <Field label="For">
        <select className={inputCls} value={form.batchId} onChange={(e) => chooseBatch(e.target.value)}>
          <option value="">The whole course</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              Only batch: {b.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Title">
        <input required maxLength={200} className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="Platform">
        <select className={inputCls} value={form.platform} onChange={(e) => set("platform", e.target.value)}>
          {LIVE_PLATFORMS.map((p) => (
            <option key={p} value={p} disabled={p === "LMS video room" && !options.data?.room}>
              {p === "LMS video room" && options.data && !options.data.room ? `${p} (not set up yet)` : p}
              {p === "YouTube Live" ? " (inside the LMS)" : ""}
            </option>
          ))}
        </select>
      </Field>
      {!isRoom && (
      <Field label={isYouTube ? "YouTube link of the live video" : "Meeting link"}>
        <input required inputMode="url" className={inputCls} value={form.meetingUrl} placeholder={isYouTube ? "https://youtube.com/live/..." : "https://zoom.us/j/..."} onChange={(e) => set("meetingUrl", e.target.value)} />
      </Field>
      )}
      {!isRoom && !isYouTube && (
      <Field label="Meeting ID or passcode (optional)">
        <input maxLength={120} className={inputCls} value={form.meetingId} onChange={(e) => set("meetingId", e.target.value)} />
      </Field>
      )}
      <Field label={repeatDays.length > 0 ? "First class, date and time" : "Date and time"}>
        <input required type="datetime-local" className={inputCls} value={form.scheduledAt} onChange={(e) => set("scheduledAt", e.target.value)} />
      </Field>
      <Field label="Minutes">
        <input required type="number" min={5} max={600} className={inputCls} value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
      </Field>
      <fieldset className="min-w-0 sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Repeat every week on (optional)</legend>
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((name, day) => (
            <button
              key={name}
              type="button"
              aria-pressed={repeatDays.includes(day)}
              onClick={() => setRepeatDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : [...d, day]))}
              className={`min-h-11 cursor-pointer rounded-lg border text-xs font-semibold ${repeatDays.includes(day) ? "border-academy-navy bg-academy-navy text-white" : "border-border bg-white"}`}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      {repeatDays.length > 0 && (
        <Field label="Last day">
          <input required type="date" min={form.scheduledAt.slice(0, 10)} className={inputCls} value={form.repeatUntil} onChange={(e) => set("repeatUntil", e.target.value)} />
        </Field>
      )}
      <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-3">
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
