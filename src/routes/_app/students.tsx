import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, UserPlus } from "lucide-react";
import { AccountDialog } from "@/components/AccountDialog";
import { Field, ListState, Modal, PageTitle, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { addStudentFn, getBatchEnrollmentsAdminFn, getBatchesFn } from "@/lib/batch-fns";
import { getDirectoryUsersFn, type DirectoryUser } from "@/lib/portal-fns";
import { NOT_PAID } from "@/lib/types";
import { formatCurrencyPKR, formatDatePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/students")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  component: StudentsPage,
});

function StudentsPage() {
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const enrollments = useQuery({ queryKey: ["batch-enrollments-admin"], queryFn: () => getBatchEnrollmentsAdminFn() });
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<DirectoryUser | "new" | null>(null);
  const [editing, setEditing] = useState<DirectoryUser | null>(null);
  const students = (users.data ?? []).filter((u) => u.role === "student");
  const batchesOf = (id: number) => (enrollments.data ?? []).filter((e) => e.studentId === id && e.status !== "rejected");
  const term = search.trim().toLowerCase();
  const shown = students.filter((u) =>
    [u.name, u.email, u.phone, u.rollNo, u.className, ...batchesOf(u.id).map((e) => e.batchTitle)]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  return (
    <div className="space-y-6">
      <PageTitle title="Students" note="Add a student here, or let them apply themselves on the website.">
        <button type="button" className={primaryBtn} onClick={() => setAdding("new")}>
          <UserPlus className="size-4" /> Add student
        </button>
      </PageTitle>
      <div className="lms-card">
        <div className="border-b border-border p-4">
          <input className={inputCls} aria-label="Search" placeholder="Search name, phone, e-mail or batch" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {shown.length === 0 ? (
          <ListState query={users} empty={term ? "No student found." : "No students yet."} />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words text-sm font-semibold text-academy-navy">
                    {u.name} {u.fatherName ? `S/D/O ${u.fatherName}` : ""} {u.rollNo ? `(${u.rollNo})` : ""}{" "}
                    {!u.isActive && <span className="text-xs text-rose-700">(closed)</span>}
                  </p>
                  <p className="break-all text-xs text-muted-foreground">
                    {[u.phone, u.email, u.cnic && `CNIC: ${u.cnic}`, u.city, u.qualification].filter(Boolean).join(" • ")}
                  </p>
                  {batchesOf(u.id).map((e) => (
                    <p key={e.id} className="break-words text-xs text-slate-600">
                      {e.applicationNo ? `[${e.applicationNo}] ` : ""}
                      {e.batchTitle}
                      {e.status === "approved" && e.paymentConfirmed ? (
                        <strong className="text-emerald-700"> • Payment Confirmed</strong>
                      ) : e.status === "pending" ? (
                        <strong className="text-amber-800">
                          {e.paymentMethod === NOT_PAID ? " • Fee Not Paid (Locked)" : " • Payment Under Check (Locked)"}
                        </strong>
                      ) : null}
                    </p>
                  ))}
                  {batchesOf(u.id).length === 0 && <p className="text-xs text-slate-600">{u.className ?? "No batch yet"}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" className={plainBtn} onClick={() => setAdding(u)}>
                    Add to batch
                  </button>
                  <button type="button" className={plainBtn} aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
                    <Pencil className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {adding && (
        <AddDialog key={adding === "new" ? 0 : adding.id} student={adding === "new" ? null : adding} onClose={() => setAdding(null)} />
      )}
      {editing && <AccountDialog user={editing} students={students} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AddDialog({ student, onClose }: { student: DirectoryUser | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: "", phone: "", email: "", password: "", rollNo: "", batchId: "" });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [feeReceived, setFeeReceived] = useState(false);
  const [busy, setBusy] = useState(false);
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => getBatchesFn() });
  const batch = batches.data?.find((b) => String(b.id) === form.batchId);
  const today = new Date();
  return (
    <Modal title={student ? `Add ${student.name} to a batch` : "Add student"} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await save(
            () => addStudentFn({ data: { ...form, studentId: student?.id, batchId: Number(form.batchId) || null, feeReceived } }),
            batch && batch.feeAmount > 0 && !feeReceived ? "Saved. The lectures stay locked until the fee is approved." : "Student added.",
            "The student could not be added.",
          );
          await queryClient.invalidateQueries();
          setBusy(false);
          if (ok) onClose();
        }}
      >
        {!student && (
          <>
            <Field label="Student name">
              <input required maxLength={120} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Phone or WhatsApp (optional)">
              <input type="tel" maxLength={40} className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            </Field>
            <Field label="E-mail (used to sign in)">
              <input required type="email" maxLength={160} autoComplete="off" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
            <Field label="Password (at least 8 characters)">
              <input required minLength={8} maxLength={200} autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => set("password", e.target.value)} />
            </Field>
            <Field label="Roll number (optional)">
              <input maxLength={40} className={inputCls} value={form.rollNo} onChange={(e) => set("rollNo", e.target.value)} />
            </Field>
          </>
        )}
        <Field label={student ? "Batch" : "Batch (optional)"}>
          <select required={Boolean(student)} className={inputCls} value={form.batchId} onChange={(e) => set("batchId", e.target.value)}>
            <option value="">{batches.data?.length === 0 ? "No batch made yet" : "Choose a batch"}</option>
            {batches.data
              ?.filter((b) => !b.endDate || new Date(`${b.endDate}T23:59:59+05:00`) >= today)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
          </select>
        </Field>
        {batch && (
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {batch.className}, from {formatDatePK(batch.startDate)}, {batch.feeAmount > 0 ? `fee ${formatCurrencyPKR(batch.feeAmount)}` : "free"}
          </p>
        )}
        {batch && batch.feeAmount > 0 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5 shrink-0" checked={feeReceived} onChange={(e) => setFeeReceived(e.target.checked)} />
            The full fee of {formatCurrencyPKR(batch.feeAmount)} has been received at the office
          </label>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : student ? "Add to batch" : "Add student"}
        </button>
      </form>
    </Modal>
  );
}
