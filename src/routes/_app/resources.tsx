import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Eye,
  FileArchive,
  FileText,
  FolderOpen,
  Lock,
  Plus,
  Presentation,
  Trash2,
  BookOpenCheck,
} from "lucide-react";
import { Field, ListState, Modal, PageTitle, areaCls, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getOutlineFn, getSubjectsFn } from "@/lib/lms-fns";
import { deleteCourseResourceFn, getCourseResourcesFn, saveCourseResourceFn } from "@/lib/resource-fns";
import { cn, formatDateTimePK, refreshAt } from "@/lib/utils";
import type { CourseResourceItem, ResourceCategory, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/resources")({
  validateSearch: (search: Record<string, unknown>): { subject?: number } =>
    Number(search["subject"]) > 0 ? { subject: Number(search["subject"]) } : {},
  component: ResourcesPage,
});

const CATEGORY_META: Record<ResourceCategory, { label: string; short: string; cls: string; icon: typeof FileText }> = {
  notes: { label: "Student Notes", short: "Notes", cls: "bg-blue-100 text-blue-800 border-blue-200", icon: FileText },
  slides: { label: "Lecture Slides", short: "Slides", cls: "bg-amber-100 text-amber-800 border-amber-200", icon: Presentation },
  practice: { label: "Practice Files", short: "Practice", cls: "bg-emerald-100 text-emerald-800 border-emerald-200", icon: FileArchive },
  guide: { label: "Guides", short: "Guide", cls: "bg-purple-100 text-purple-800 border-purple-200", icon: BookOpenCheck },
};

const FILTER_TABS: { key: "all" | ResourceCategory; label: string }[] = [
  { key: "all", label: "All" },
  { key: "notes", label: "Student Notes" },
  { key: "slides", label: "Lecture Slides" },
  { key: "practice", label: "Practice Files" },
  { key: "guide", label: "Guides" },
];

function ResourcesPage() {
  const { user } = Route.useRouteContext();
  const { subject: initialSubject } = Route.useSearch();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [subjectId, setSubjectId] = useState<number | null>(initialSubject ?? null);
  useEffect(() => {
    if (initialSubject) setSubjectId(initialSubject);
  }, [initialSubject]);
  const subjects = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
    refetchInterval: (q) => refreshAt((q.state.data ?? []).map((s) => s.opensAt)),
  });
  const subject = subjects.data?.find((s) => s.id === subjectId) ?? subjects.data?.[0];

  return (
    <div className="space-y-6">
      <PageTitle
        title="Course Resources"
        note="Download weekly PDF notes, lecture slides, and practice files for your enrolled course."
      />
      {!subject ? (
        <div className="lms-card space-y-4 p-6 text-center">
          <ListState
            query={subjects}
            empty={
              user.role === "student"
                ? "You are not enrolled in any course yet. Enroll in a batch to unlock course resources."
                : "No courses found yet."
            }
          />
          {user.role === "student" && !subjects.isLoading && (
            <Link to="/apply" className={primaryBtn}>
              Enroll in a Course
            </Link>
          )}
        </div>
      ) : (
        <>
          {subjects.data && subjects.data.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
              {subjects.data.map((s) => {
                const active = s.id === subject.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSubjectId(s.id)}
                    className={cn(
                      "w-56 shrink-0 cursor-pointer rounded-2xl border p-4 text-left sm:w-auto sm:min-w-0",
                      active ? "border-academy-navy bg-academy-navy text-white" : "border-border bg-white hover:border-academy-royal/40",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      {s.stream}, {s.code}
                      {!s.hasAccess && !s.paymentConfirmed && <Lock className="size-4" aria-label="Locked" />}
                    </span>
                    <span className="mt-1 block truncate font-display text-base font-bold">{s.name}</span>
                    <span className={cn("block truncate text-xs", active ? "text-blue-100" : "text-muted-foreground")}>
                      Instructor: {s.teacherName || "Not assigned yet"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!canManage && !subject.paymentConfirmed ? (
            <div className="lms-card space-y-4 border-amber-200 bg-amber-50/40 p-6 text-center sm:p-10">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Lock className="size-7" />
              </div>
              <h2 className="font-display text-xl font-bold text-academy-navy">
                Resources Locked — Waiting for Payment Confirmation
              </h2>
              <p className="mx-auto max-w-lg text-sm text-slate-600">
                Weekly PDF notes, lecture slides, and practice files unlock automatically as soon as The Century Academy
                confirms your fee payment.
              </p>
              <Link to="/batches" className={primaryBtn}>
                Submit / Check Payment
              </Link>
            </div>
          ) : (
            <CourseResourcesPanel key={subject.id} subject={subject} canManage={canManage} />
          )}
        </>
      )}
    </div>
  );
}

function CourseResourcesPanel({ subject, canManage }: { subject: SubjectItem; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<"all" | ResourceCategory>("all");
  const [weekFilter, setWeekFilter] = useState<string>("all");
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<CourseResourceItem | null>(null);

  const resources = useQuery({
    queryKey: ["course-resources", subject.id],
    queryFn: () => getCourseResourcesFn({ data: { subjectId: subject.id } }),
  });
  const outline = useQuery({
    queryKey: ["outline", subject.id],
    queryFn: () => getOutlineFn({ data: { subjectId: subject.id } }),
  });

  const weeks = (outline.data ?? []).filter((w) => w.id !== null && w.weekNo !== null);
  const items = resources.data ?? [];

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (category !== "all" && item.category !== category) return false;
        if (weekFilter !== "all" && String(item.weekNo ?? 0) !== weekFilter) return false;
        return true;
      }),
    [items, category, weekFilter],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, { weekNo: number | null; weekTitle: string; items: CourseResourceItem[] }>();
    for (const item of filtered) {
      const key = item.weekNo ? `w-${item.weekNo}` : "general";
      if (!map.has(key)) {
        map.set(key, {
          weekNo: item.weekNo,
          weekTitle: item.weekNo ? `Week ${item.weekNo}${item.weekTitle ? ` — ${item.weekTitle}` : ""}` : "General Course Files",
          items: [],
        });
      }
      map.get(key)!.items.push(item);
    }
    return [...map.values()].sort((a, b) => (a.weekNo ?? 0) - (b.weekNo ?? 0));
  }, [filtered]);

  const reload = () => queryClient.invalidateQueries({ queryKey: ["course-resources", subject.id] });

  return (
    <div className="space-y-4">
      <div className="lms-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategory(tab.key)}
              className={cn(
                "min-h-9 cursor-pointer rounded-xl border px-3 text-xs font-bold transition",
                category === tab.key
                  ? "border-academy-navy bg-academy-navy text-white"
                  : "border-border bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by week"
            className="min-h-9 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-academy-navy"
            value={weekFilter}
            onChange={(e) => setWeekFilter(e.target.value)}
          >
            <option value="all">All weeks ({items.length})</option>
            {weeks.map((w) => (
              <option key={w.id} value={String(w.weekNo)}>
                Week {w.weekNo}: {w.title}
              </option>
            ))}
          </select>
          {canManage && (
            <button type="button" className={primaryBtn} onClick={() => setAdding(true)}>
              <Plus className="size-4" /> Add Resource
            </button>
          )}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="lms-card">
          <ListState
            query={resources}
            empty="No resources match this filter yet."
          />
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section key={group.weekNo ?? "general"} className="space-y-3">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-academy-navy">
                <FolderOpen className="size-4 text-academy-gold" />
                {group.weekTitle}
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {group.items.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  const Icon = meta.icon;
                  const isPdf = item.fileType.toUpperCase() === "PDF" && Boolean(item.fileUrl);
                  return (
                    <article key={item.id} className="lms-card flex min-w-0 flex-col justify-between gap-3 p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-academy-navy">
                          <Icon className="size-5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-bold", meta.cls)}>
                              {meta.short}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {item.fileType}
                            </span>
                          </div>
                          <h3 className="break-words font-display text-sm font-bold text-academy-navy sm:text-base">
                            {item.title}
                          </h3>
                          {item.description && (
                            <p className="break-words text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        {item.open && item.fileUrl ? (
                          <div className="flex flex-wrap gap-2">
                            {isPdf && (
                              <button type="button" className={plainBtn} onClick={() => setPreview(item)}>
                                <Eye className="size-4" /> Preview PDF
                              </button>
                            )}
                            <a href={item.fileUrl} target="_blank" rel="noreferrer" download className={primaryBtn}>
                              <Download className="size-4" /> Download
                            </a>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                            <Lock className="size-3.5" />
                            {item.opensAt ? `Opens on ${formatDateTimePK(item.opensAt)}` : "Locked until week opens"}
                          </span>
                        )}

                        {canManage && (
                          <button
                            type="button"
                            className={dangerBtn}
                            aria-label={`Delete ${item.title}`}
                            onClick={async () => {
                              if (!window.confirm(`Delete resource "${item.title}"?`)) return;
                              await save(
                                () => deleteCourseResourceFn({ data: { id: item.id } }),
                                "Resource deleted.",
                                "Could not delete resource.",
                              );
                              await reload();
                            }}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {preview && preview.fileUrl && (
        <Modal title={preview.title} onClose={() => setPreview(null)}>
          <div className="space-y-3">
            <iframe
              src={preview.fileUrl}
              title={preview.title}
              className="h-[70dvh] w-full rounded-xl border border-border bg-slate-50"
            />
            <div className="flex justify-end">
              <a href={preview.fileUrl} target="_blank" rel="noreferrer" download className={primaryBtn}>
                <Download className="size-4" /> Download {preview.fileType}
              </a>
            </div>
          </div>
        </Modal>
      )}

      {adding && (
        <AddResourceModal
          subject={subject}
          weeks={weeks.map((w) => ({ id: w.id!, weekNo: w.weekNo!, title: w.title }))}
          onDone={reload}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

function AddResourceModal({
  subject,
  weeks,
  onDone,
  onClose,
}: {
  subject: SubjectItem;
  weeks: { id: number; weekNo: number; title: string }[];
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    weekId: String(weeks[0]?.id ?? ""),
    title: "",
    category: "notes" as ResourceCategory,
    fileType: "PDF",
    fileUrl: "",
    description: "",
  });
  const [busy, setBusy] = useState(false);

  return (
    <Modal title={`Add Resource: ${subject.name}`} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () =>
              saveCourseResourceFn({
                data: {
                  subjectId: subject.id,
                  weekId: Number(form.weekId) || null,
                  title: form.title,
                  category: form.category,
                  fileType: form.fileType,
                  fileUrl: form.fileUrl,
                  description: form.description,
                },
              }),
            "Resource added.",
            "Could not save resource.",
          );
          if (ok) await onDone();
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Field label="Title" className="sm:col-span-2">
          <input required maxLength={200} className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Week">
          <select className={inputCls} value={form.weekId} onChange={(e) => setForm({ ...form, weekId: e.target.value })}>
            <option value="">General (open from start)</option>
            {weeks.map((w) => (
              <option key={w.id} value={w.id}>
                Week {w.weekNo}: {w.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select
            className={inputCls}
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as ResourceCategory })}
          >
            <option value="notes">Student Notes</option>
            <option value="slides">Lecture Slides</option>
            <option value="practice">Practice File</option>
            <option value="guide">Guide</option>
          </select>
        </Field>
        <Field label="File link (PDF, Google Drive, or /course-materials/...)">
          <input
            required
            placeholder="https://drive.google.com/..."
            className={inputCls}
            value={form.fileUrl}
            onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
          />
        </Field>
        <Field label="File type">
          <input maxLength={40} placeholder="PDF / ZIP" className={inputCls} value={form.fileType} onChange={(e) => setForm({ ...form, fileType: e.target.value })} />
        </Field>
        <Field label="Description (optional)" className="sm:col-span-2">
          <textarea rows={2} className={areaCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save Resource"}
        </button>
      </form>
    </Modal>
  );
}
