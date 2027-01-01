import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { Field, ListState, Modal, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getClassesFn, getSubjectsFn, saveSubjectFn } from "@/lib/lms-fns";
import { getDirectoryUsersFn } from "@/lib/portal-fns";
import type { SubjectItem } from "@/lib/types";

export function SubjectsTab() {
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const [editing, setEditing] = useState<SubjectItem | "new" | null>(null);
  return (
    <div className="lms-card">
      <div className="border-b border-border p-4">
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New subject
        </button>
      </div>
      {!subjects.data?.length ? (
        <ListState query={subjects} empty="No subjects yet." />
      ) : (
        <ul className="divide-y divide-border">
          {subjects.data.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {s.name} ({s.code})
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.className}, {s.teacherName ?? "no teacher yet"}
                </p>
              </div>
              <button type="button" className={plainBtn} aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
                <Pencil className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <SubjectDialog subject={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SubjectDialog({ subject, onClose }: { subject: SubjectItem | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    classId: subject ? String(subject.classId) : "",
    code: subject?.code ?? "",
    name: subject?.name ?? "",
    teacherId: subject?.teacherId ? String(subject.teacherId) : "",
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  return (
    <Modal title={subject ? `Edit ${subject.name}` : "New subject"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () =>
              saveSubjectFn({
                data: {
                  ...form,
                  id: subject?.id,
                  classId: Number(form.classId),
                  teacherId: Number(form.teacherId) || null,
                },
              }),
            "Subject saved.",
            "The subject could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["subjects"] }),
            queryClient.invalidateQueries({ queryKey: ["classes"] }),
          ]);
          onClose();
        }}
      >
        <Field label="Course">
          <select
            required
            disabled={Boolean(subject)}
            className={inputCls}
            value={form.classId}
            onChange={(e) => set("classId", e.target.value)}
          >
            <option value="">Choose a course</option>
            {classes.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Teacher">
          <select className={inputCls} value={form.teacherId} onChange={(e) => set("teacherId", e.target.value)}>
            <option value="">No teacher yet</option>
            {users.data
              ?.filter((u) => u.role === "teacher" && (u.isActive || String(u.id) === form.teacherId))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Subject name">
          <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Code, for example CHM-101">
          <input required maxLength={30} className={inputCls} value={form.code} onChange={(e) => set("code", e.target.value)} />
        </Field>
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save subject"}
        </button>
      </form>
    </Modal>
  );
}
