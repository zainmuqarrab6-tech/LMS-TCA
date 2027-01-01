import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { AccountDialog, ROLES } from "@/components/AccountDialog";
import { ListState, inputCls, plainBtn, primaryBtn } from "@/components/ui";
import { getDirectoryUsersFn, type DirectoryUser } from "@/lib/portal-fns";
import type { UserRole } from "@/lib/types";

export function UsersTab() {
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
        <input
          className={inputCls}
          aria-label="Search"
          placeholder="Search name, e-mail, roll no or class"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={inputCls}
          aria-label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole | "")}
        >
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
