import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw } from "lucide-react";
import { AccountDialog, ROLES } from "@/components/AccountDialog";
import { SessionDates } from "@/components/SessionDates";
import { Field, ListState, Modal, PageTitle, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getClassesFn, getSubjectsFn, saveClassFn, saveSubjectFn, syncAcademyCoursesFn } from "@/lib/lms-fns";
import { getDirectoryUsersFn, type DirectoryUser } from "@/lib/portal-fns";
import { formatDatePK, sessionEnd, todayPK } from "@/lib/utils";
import { COURSE_TYPES, type ClassGroup, type SubjectItem, type UserRole } from "@/lib/types";

export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  component: AdminPage,
});

function AdminPage() {
  const [tab, setTab] = useState<"users" | "subjects" | "classes">("users");
  return (
    <div className="space-y-6">
      <PageTitle title="Admin Setup" note="Accounts and courses." />
      <div className="grid grid-cols-3 gap-2 sm:w-96">
        {(
          [
            ["users", "Accounts"],
            ["subjects", "Subjects"],
            ["classes", "Courses"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={tab === value ? primaryBtn : plainBtn}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "users" ? <Users /> : tab === "subjects" ? <Subjects /> : <Classes />}
    </div>
  );
}

function Users() {
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [editing, setEditing] = useState<DirectoryUser | "new" | null>(null);
  const term = search.trim().toLowerCase();
  const shown = (users.data ?? []).filter(
    (u) =>
      (!role || u.role === role) &&
      (!term || `${u.name} ${u.email} ${u.rollNo ?? ""} ${u.className ?? ""}`.toLowerCase().includes(term)),
  );
  return (
    <div className="lms-card">
      <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_10rem_auto]">
        <input className={inputCls} aria-label="Search" placeholder="Search name, e-mail, roll no or class" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={inputCls} aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as UserRole | "")}>
          <option value="">All roles</option>
          {Object.entries(ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New account
        </button>
      </div>
      {shown.length === 0 ? (
        <ListState query={users} empty="No account found." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {u.name} {!u.isActive && <span className="text-xs text-rose-700">(closed)</span>}
                </p>
                <p className="break-all text-xs text-muted-foreground">{u.email}</p>
                <p className="text-xs text-slate-600">
                  {ROLES[u.role]}
                  {u.className ? `, ${u.className}` : ""}
                  {u.rollNo ? ` (${u.rollNo})` : ""}
                  {u.role === "parent"
                    ? `, ${u.childIds.map((id) => users.data?.find((x) => x.id === id)?.name).filter(Boolean).join(" and ") || "no child linked"}`
                    : ""}
                </p>
              </div>
              <button type="button" className={plainBtn} aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
                <Pencil className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <AccountDialog
          user={editing === "new" ? null : editing}
          students={(users.data ?? []).filter((u) => u.role === "student")}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Subjects() {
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
                data: { ...form, id: subject?.id, classId: Number(form.classId), teacherId: Number(form.teacherId) || null },
              }),
            "Subject saved.",
            "The subject could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await queryClient.invalidateQueries({ queryKey: ["subjects"] });
          onClose();
        }}
      >
        <Field label="Course">
          <select required disabled={Boolean(subject)} className={inputCls} value={form.classId} onChange={(e) => set("classId", e.target.value)}>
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

function Classes() {
  const queryClient = useQueryClient();
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const [editing, setEditing] = useState<ClassGroup | "new" | null>(null);
  const [syncing, setSyncing] = useState(false);

  async function handleSync() {
    setSyncing(true);
    await save(
      async () => {
        const res = await syncAcademyCoursesFn();
        await queryClient.invalidateQueries({ queryKey: ["classes"] });
        await queryClient.invalidateQueries({ queryKey: ["subjects"] });
        return res;
      },
      "All 12 website courses are synced with the LMS.",
      "Could not sync website courses.",
    );
    setSyncing(false);
  }

  return (
    <div className="lms-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-4">
        <button type="button" className={primaryBtn} onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New course
        </button>
        <button type="button" disabled={syncing} className={plainBtn} onClick={() => void handleSync()}>
          <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing…" : "Sync Website Courses"}
        </button>
      </div>
      {!classes.data?.length ? (
        <ListState query={classes} empty="No courses yet." />
      ) : (
        <ul className="divide-y divide-border">
          {classes.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="break-words font-semibold text-academy-navy">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.stream}, {c.startDate ? `${formatDatePK(c.startDate)} to ${formatDatePK(c.endDate)}` : c.sessionYear}
                </p>
                <p className="text-xs text-slate-600">
                  {c.studentCount} {c.studentCount === 1 ? "student" : "students"}
                </p>
              </div>
              <button type="button" className={plainBtn} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                <Pencil className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ClassDialog
          group={editing === "new" ? null : editing}
          types={[...new Set([...COURSE_TYPES, ...(classes.data ?? []).map((c) => c.stream)])]}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ClassDialog({ group, types, onClose }: { group: ClassGroup | null; types: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: group?.name ?? "",
    stream: group?.stream ?? COURSE_TYPES[0]!,
    sessionYear: group && !group.startDate ? group.sessionYear : "2026-2027",
    startDate: group?.startDate ?? todayPK(),
    endDate: group?.endDate ?? sessionEnd(todayPK(), 3),
  });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const [byDates, setByDates] = useState(group ? Boolean(group.startDate) : true);
  const [teacherId, setTeacherId] = useState("");
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={group ? `Edit ${group.name}` : "New course"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () =>
              saveClassFn({
                data: {
                  ...form,
                  id: group?.id,
                  startDate: byDates ? form.startDate : null,
                  withSubject: !group,
                  teacherId: Number(teacherId) || null,
                },
              }),
            "Course saved.",
            "The course could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await queryClient.invalidateQueries();
          onClose();
        }}
      >
        <Field label="Course name">
          <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Course type (choose or write)">
          <input required maxLength={40} list="course-types" className={inputCls} value={form.stream} onChange={(e) => set({ stream: e.target.value })} />
          <datalist id="course-types">
            {types.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        {!group && (
          <Field label="Teacher" className="sm:col-span-2">
            <select className={inputCls} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">No teacher yet</option>
              {users.data
                ?.filter((u) => u.role === "teacher" && u.isActive)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field label="Session" className="sm:col-span-2">
          <select className={inputCls} value={byDates ? "dates" : "year"} onChange={(e) => setByDates(e.target.value === "dates")}>
            <option value="year">A whole year</option>
            <option value="dates">Exact dates (3 months or other)</option>
          </select>
        </Field>
        {byDates ? (
          <SessionDates
            endRequired
            start={form.startDate}
            end={form.endDate}
            onChange={(startDate, endDate) => set({ startDate, endDate })}
          />
        ) : (
          <Field label="Year, for example 2026-2027">
            <input required maxLength={20} className={inputCls} value={form.sessionYear} onChange={(e) => set({ sessionYear: e.target.value })} />
          </Field>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save course"}
        </button>
      </form>
    </Modal>
  );
}
