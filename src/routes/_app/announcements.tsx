import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, Trash2 } from "lucide-react";
import { Field, ListState, PageTitle, areaCls, dangerBtn, inputCls, primaryBtn, save } from "@/components/ui";
import { getBatchesFn } from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { createAnnouncementFn, deleteAnnouncementFn, getAnnouncementsFn } from "@/lib/portal-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { AnnouncementItem } from "@/lib/types";

export const Route = createFileRoute("/_app/announcements")({
  component: AnnouncementsPage,
});

const AUDIENCE: Record<AnnouncementItem["audience"], string> = {
  all: "Everyone",
  students: "Students",
  parents: "Parents",
  teachers: "Teachers",
  class: "One course",
};

function AnnouncementsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["announcements"], queryFn: () => getAnnouncementsFn() });
  return (
    <div className="space-y-6">
      <PageTitle title="Announcements" note="Notices, test schedules and holidays." />
      {(user.role === "admin" || user.role === "teacher") && <PostForm />}
      {!list.data?.length ? (
        <div className="lms-card">
          <ListState query={list} empty="No announcements yet." />
        </div>
      ) : (
        <div className="space-y-4">
          {list.data.map((a) => (
            <article key={a.id} className="lms-card space-y-2 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words font-display text-lg font-bold text-academy-navy">
                  {a.isPinned && <Pin className="mr-1.5 inline size-4 text-academy-gold" aria-label="Pinned" />}
                  {a.title}
                </h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  {a.audience === "class"
                    ? `${a.className}${a.batchTitle ? ` — ${a.batchTitle}` : ""}`
                    : AUDIENCE[a.audience]}
                </span>
              </div>
              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{a.body}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {a.authorName}, {formatDateTimePK(a.createdAt)}
                </p>
                {a.canDelete && (
                  <button
                    type="button"
                    className={dangerBtn}
                    onClick={async () => {
                      if (!window.confirm(`Delete the announcement "${a.title}"?`)) return;
                      await save(() => deleteAnnouncementFn({ data: { id: a.id } }), "Announcement deleted.", "It could not be deleted.");
                      await queryClient.invalidateQueries({ queryKey: ["announcements"] });
                    }}
                  >
                    <Trash2 className="size-4" /> Delete
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function PostForm() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<AnnouncementItem["audience"]>("all");
  const [classId, setClassId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [busy, setBusy] = useState(false);
  const classes = useQuery({
    queryKey: ["classes"],
    queryFn: () => getClassesFn(),
    enabled: audience === "class",
  });
  const batches = useQuery({
    queryKey: ["batches"],
    queryFn: () => getBatchesFn(),
    enabled: audience === "class" && Boolean(classId),
  });
  const classBatches = (batches.data ?? []).filter((b) => String(b.classId) === classId);
  return (
    <form
      className="lms-card space-y-4 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            createAnnouncementFn({
              data: {
                title,
                body,
                audience,
                classId: Number(classId) || null,
                batchId: audience === "class" && Number(batchId) ? Number(batchId) : null,
                isPinned,
              },
            }),
          "Announcement posted.",
          "The announcement could not be posted.",
        );
        if (ok) {
          setTitle("");
          setBody("");
          setBatchId("");
          setIsPinned(false);
          await queryClient.invalidateQueries({ queryKey: ["announcements"] });
        }
        setBusy(false);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Title" className={audience === "class" ? "" : "sm:col-span-2"}>
          <input required maxLength={200} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Who should see it">
          <select
            className={inputCls}
            value={audience}
            onChange={(e) => {
              setAudience(e.target.value as AnnouncementItem["audience"]);
              setBatchId("");
            }}
          >
            {Object.entries(AUDIENCE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {audience === "class" && (
          <>
            <Field label="Course">
              <select
                required
                className={inputCls}
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setBatchId("");
                }}
              >
                <option value="">Choose a course</option>
                {classes.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Batch (Optional — strict isolation)" className="sm:col-span-3">
              <select className={inputCls} value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">All confirmed students in this course</option>
                {classBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Only batch: {b.title}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
      </div>
      <Field label="Message">
        <textarea required rows={3} className={areaCls} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
          Keep at the top
        </label>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Posting…" : "Post"}
        </button>
      </div>
    </form>
  );
}
