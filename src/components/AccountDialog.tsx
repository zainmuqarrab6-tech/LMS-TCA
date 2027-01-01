import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Field, Modal, inputCls, primaryBtn, save } from "@/components/ui";
import { saveUserFn } from "@/lib/auth-fns";
import { getClassesFn } from "@/lib/lms-fns";
import type { DirectoryUser } from "@/lib/portal-fns";
import type { UserRole } from "@/lib/types";

export const ROLES: Record<UserRole, string> = { student: "Student", teacher: "Teacher", parent: "Parent", admin: "Admin" };

export function AccountDialog({ user, students, onClose }: { user: DirectoryUser | null; students: DirectoryUser[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    password: "",
    role: user?.role ?? ("student" as UserRole),
    phone: user?.phone ?? "",
    rollNo: user?.rollNo ?? "",
    classId: user?.classId ? String(user.classId) : "",
    isActive: user?.isActive ?? true,
    childIds: user?.childIds ?? [],
  });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  return (
    <Modal title={user ? `Edit ${user.name}` : "New account"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () => saveUserFn({ data: { ...form, id: user?.id, classId: Number(form.classId) || null } }),
            "Account saved.",
            "The account could not be saved.",
          );
          setBusy(false);
          if (!ok) return;
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["directory-users"] }),
            queryClient.invalidateQueries({ queryKey: ["subjects"] }),
            queryClient.invalidateQueries({ queryKey: ["classes"] }),
            queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
          ]);
          onClose();
        }}
      >
        {!user && (
          <Field label="Role">
            <select className={inputCls} value={form.role} onChange={(e) => set({ role: e.target.value as UserRole })}>
              {Object.entries(ROLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Name">
          <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="E-mail (used to sign in)">
          <input required type="email" maxLength={160} autoComplete="off" className={inputCls} value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label={user ? "New password (empty keeps the old one)" : "Password (at least 8 letters)"}>
          <input required={!user} minLength={8} maxLength={200} autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => set({ password: e.target.value })} />
        </Field>
        <Field label="Phone (optional)">
          <input type="tel" maxLength={40} className={inputCls} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        {form.role === "student" && (
          <>
            <Field label="Roll number">
              <input maxLength={40} className={inputCls} value={form.rollNo} onChange={(e) => set({ rollNo: e.target.value })} />
            </Field>
            <Field label="Course">
              <select className={inputCls} value={form.classId} onChange={(e) => set({ classId: e.target.value })}>
                <option value="">No course yet</option>
                {classes.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {form.role === "parent" && (
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className="text-xs font-semibold text-muted-foreground">Children of this parent</legend>
            <div className="mt-1 max-h-52 overflow-y-auto rounded-xl border border-input">
              {students.length === 0 && <p className="p-3 text-sm text-muted-foreground">Add the students first.</p>}
              {students.map((s) => (
                <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    checked={form.childIds.includes(s.id)}
                    onChange={(e) =>
                      set({ childIds: e.target.checked ? [...form.childIds, s.id] : form.childIds.filter((x) => x !== s.id) })
                    }
                  />
                  <span className="min-w-0 break-words">
                    {s.name} {s.rollNo ? `(${s.rollNo})` : ""}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {user && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
            This person may sign in
          </label>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : "Save account"}
        </button>
      </form>
    </Modal>
  );
}
