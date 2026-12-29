import { useState } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, GraduationCap, MessageSquare, Pencil, Receipt, UserPlus } from "lucide-react";
import { AccountDialog } from "@/components/AccountDialog";
import { OfficialReceiptModal } from "@/components/FeeReceiptView";
import { Field, ListState, Modal, PageTitle, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import {
  addStudentFn,
  getBatchEnrollmentsAdminFn,
  getBatchesFn,
  getPaymentProofFn,
  getTeacherStudentsFn,
  reviewBatchEnrollmentFn,
} from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { getDirectoryUsersFn, type DirectoryUser } from "@/lib/portal-fns";
import { NOT_PAID, type BatchEnrollmentAdminRow } from "@/lib/types";
import { formatCurrencyPKR, formatDatePK, formatDateTimePK, formatFeePKR, saveFile } from "@/lib/utils";

export const Route = createFileRoute("/_app/students")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "admin" && context.user.role !== "teacher") {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: StudentsRoute,
});

function StudentsRoute() {
  const { user } = Route.useRouteContext();
  return user.role === "teacher" ? <TeacherStudentsView /> : <AdminStudentsView />;
}

type AdminStudentFilter = "all" | "confirmed" | "pending_verification" | "not_paid" | "no_batch";

function AdminStudentsView() {
  const users = useQuery({ queryKey: ["directory-users"], queryFn: () => getDirectoryUsersFn() });
  const enrollments = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
    refetchInterval: 60_000,
  });
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AdminStudentFilter>("all");
  const [courseFilter, setCourseFilter] = useState("");
  const [adding, setAdding] = useState<DirectoryUser | "new" | null>(null);
  const [editing, setEditing] = useState<DirectoryUser | null>(null);
  const [reviewing, setReviewing] = useState<BatchEnrollmentAdminRow | null>(null);
  const [receiptId, setReceiptId] = useState<number | null>(null);

  const students = (users.data ?? []).filter((u) => u.role === "student");
  const batchesOf = (id: number) => (enrollments.data ?? []).filter((e) => e.studentId === id && e.status !== "rejected");
  const term = search.trim().toLowerCase();

  const matchesFilter = (u: DirectoryUser) => {
    const enrs = batchesOf(u.id);
    if (filter === "confirmed") return enrs.some((e) => e.status === "approved" && e.paymentConfirmed);
    if (filter === "pending_verification") return enrs.some((e) => e.status === "pending" && e.paymentMethod !== NOT_PAID);
    if (filter === "not_paid") return enrs.some((e) => e.status === "pending" && e.paymentMethod === NOT_PAID);
    if (filter === "no_batch") return enrs.length === 0;
    return true;
  };

  const matchesCourse = (u: DirectoryUser) => {
    if (!courseFilter) return true;
    const cid = Number(courseFilter);
    return u.classId === cid || batchesOf(u.id).some((e) => e.classId === cid);
  };

  const shown = students.filter((u) => {
    if (!matchesFilter(u) || !matchesCourse(u)) return false;
    if (!term) return true;
    const enrs = batchesOf(u.id);
    return [
      u.name,
      u.fatherName,
      u.cnic,
      u.email,
      u.phone,
      u.rollNo,
      u.className,
      ...enrs.flatMap((e) => [e.applicationNo, e.batchTitle, e.className, e.teacherName]),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  const filterTabs: { id: AdminStudentFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: students.length },
    {
      id: "confirmed",
      label: "Payment Confirmed",
      count: students.filter((u) => batchesOf(u.id).some((e) => e.status === "approved" && e.paymentConfirmed)).length,
    },
    {
      id: "pending_verification",
      label: "Under Verification",
      count: students.filter((u) => batchesOf(u.id).some((e) => e.status === "pending" && e.paymentMethod !== NOT_PAID))
        .length,
    },
    {
      id: "not_paid",
      label: "Fee Not Paid",
      count: students.filter((u) => batchesOf(u.id).some((e) => e.status === "pending" && e.paymentMethod === NOT_PAID))
        .length,
    },
    {
      id: "no_batch",
      label: "No Batch",
      count: students.filter((u) => batchesOf(u.id).length === 0).length,
    },
  ];

  return (
    <div className="space-y-6">
      <PageTitle
        title="Students"
        note="Every student who enrolls online appears here and is automatically assigned to their course teacher."
      >
        <button type="button" className={primaryBtn} onClick={() => setAdding("new")}>
          <UserPlus className="size-4" /> Add student
        </button>
      </PageTitle>

      <div className="lms-card">
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition ${
                  filter === t.id
                    ? "bg-academy-navy text-white"
                    : "border border-border bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
            <input
              className={inputCls}
              aria-label="Search"
              placeholder="Search name, father name, CNIC, phone, email, app no, batch or teacher"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={inputCls}
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="">All courses</option>
              {classes.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {shown.length === 0 ? (
          <ListState query={users} empty={term || filter !== "all" || courseFilter ? "No matching student found." : "No students yet."} />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((u) => {
              const enrs = batchesOf(u.id);
              return (
                <li key={u.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-4">
                  <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                    <p className="break-words text-sm font-bold text-academy-navy">
                      {u.name} {u.fatherName ? `S/D/O ${u.fatherName}` : ""} {u.rollNo ? `(${u.rollNo})` : ""}{" "}
                      {!u.isActive && <span className="text-xs text-rose-700">(closed)</span>}
                    </p>
                    <p className="break-all text-xs text-muted-foreground">
                      {[u.phone, u.email, u.cnic && `CNIC: ${u.cnic}`, u.city, u.qualification].filter(Boolean).join(" • ")}
                    </p>

                    {enrs.map((e) => (
                      <div
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="break-words font-semibold text-academy-navy">
                            {e.applicationNo && (
                              <span className="mr-1.5 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                                {e.applicationNo}
                              </span>
                            )}
                            {e.className} — {e.batchTitle}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {e.teacherName ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-academy-royal">
                                <GraduationCap className="size-3" /> Teacher: {e.teacherName}
                              </span>
                            ) : (
                              <Link
                                to="/admin"
                                search={{ tab: "courses" }}
                                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
                              >
                                No teacher assigned — Assign
                              </Link>
                            )}
                            {e.status === "approved" && e.paymentConfirmed ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                Payment Confirmed
                              </span>
                            ) : e.status === "pending" ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                {e.paymentMethod === NOT_PAID ? "Fee Not Paid (Locked)" : `Under Check (${e.paymentMethod})`}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {e.proofFileName && (
                            <button
                              type="button"
                              className="min-h-8 cursor-pointer rounded-lg border border-border bg-white px-2.5 text-[11px] font-semibold text-academy-navy hover:bg-slate-50"
                              onClick={() =>
                                save(
                                  async () => saveFile(await getPaymentProofFn({ data: { enrollmentId: e.id } })),
                                  null,
                                  "The receipt could not be loaded.",
                                )
                              }
                            >
                              Receipt
                            </button>
                          )}
                          {e.status === "pending" && (
                            <button
                              type="button"
                              className="min-h-8 cursor-pointer rounded-lg bg-academy-navy px-2.5 text-[11px] font-bold text-white hover:bg-academy-navy-light"
                              onClick={() => setReviewing(e)}
                            >
                              Review Payment
                            </button>
                          )}
                          {e.status === "approved" && e.paymentConfirmed && (
                            <button
                              type="button"
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              onClick={() => setReceiptId(e.id)}
                            >
                              <Receipt className="size-3.5" /> Official Receipt
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {enrs.length === 0 && (
                      <p className="text-xs text-slate-600">{u.className ?? "No batch enrolled yet"}</p>
                    )}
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
              );
            })}
          </ul>
        )}
      </div>

      {adding && (
        <AddDialog key={adding === "new" ? 0 : adding.id} student={adding === "new" ? null : adding} onClose={() => setAdding(null)} />
      )}
      {editing && <AccountDialog user={editing} students={students} onClose={() => setEditing(null)} />}
      {reviewing && <ReviewEnrollmentModal request={reviewing} onClose={() => setReviewing(null)} />}
      {receiptId !== null && (
        <OfficialReceiptModal enrollmentId={receiptId} isAdmin onClose={() => setReceiptId(null)} />
      )}
    </div>
  );
}

function ReviewEnrollmentModal({ request, onClose }: { request: BatchEnrollmentAdminRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(status: "approved" | "rejected") {
    setBusy(true);
    const ok = await save(
      () => reviewBatchEnrollmentFn({ data: { enrollmentId: request.id, status, adminNote: note } }),
      status === "approved"
        ? "Payment confirmed! Batch is now unlocked and visible to the assigned teacher."
        : "Payment rejected. Batch remains locked.",
      "The decision could not be saved.",
    );
    await queryClient.invalidateQueries();
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal title={`Confirm Payment: ${request.studentName}`} onClose={onClose}>
      <div className="space-y-4">
        {request.applicationNo && (
          <p className="font-mono text-xs font-bold text-slate-600">Application No: {request.applicationNo}</p>
        )}
        {request.paymentMethod === NOT_PAID ? (
          <p className="break-words text-sm">
            <strong>
              {request.className} — {request.batchTitle}
            </strong>
            : no online payment submitted yet. Confirm only if the office received{" "}
            <strong>{formatFeePKR(request.feeAmount, request.feePeriod)}</strong>.
          </p>
        ) : (
          <p className="break-words text-sm">
            <strong>
              {request.className} — {request.batchTitle}
            </strong>
            : {formatCurrencyPKR(request.amountPaid)} via <strong>{request.paymentMethod}</strong>, TX ID:{" "}
            <strong className="break-all">{request.transactionId || "not provided"}</strong>.
          </p>
        )}
        <Field label="Note for student (optional)">
          <input maxLength={255} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} className={dangerBtn} onClick={() => void decide("rejected")}>
            Reject Payment
          </button>
          <button type="button" disabled={busy} className={primaryBtn} onClick={() => void decide("approved")}>
            Confirm &amp; Unlock Batch
          </button>
        </div>
      </div>
    </Modal>
  );
}

function TeacherStudentsView() {
  const rowsQuery = useQuery({
    queryKey: ["teacher-students"],
    queryFn: () => getTeacherStudentsFn(),
    refetchInterval: 60_000,
  });
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");

  const all = rowsQuery.data ?? [];
  const courses = [...new Map(all.map((r) => [r.classId, r.className])).entries()];
  const term = search.trim().toLowerCase();

  const shown = all.filter((r) => {
    if (courseFilter && String(r.classId) !== courseFilter) return false;
    if (!term) return true;
    return [r.studentName, r.fatherName, r.studentEmail, r.studentPhone, r.rollNo, r.className, r.batchTitle, r.applicationNo]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  return (
    <div className="space-y-6">
      <PageTitle
        title="My Students"
        note="Students enrolled in your assigned courses are listed here automatically. Manage their questions and assignments directly."
      >
        <Link to="/doubts" className={plainBtn}>
          <MessageSquare className="size-4" /> Questions
        </Link>
        <Link to="/assignments" className={primaryBtn}>
          Assignments
        </Link>
      </PageTitle>

      <div className="lms-card">
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_14rem]">
          <input
            className={inputCls}
            aria-label="Search students"
            placeholder="Search student name, phone, email, batch or application no"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className={inputCls}
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All my courses</option>
            {courses.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {shown.length === 0 ? (
          <ListState
            query={rowsQuery}
            empty={term || courseFilter ? "No matching student found." : "No students are enrolled in your assigned courses yet."}
          />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((r) => {
              const active = r.status === "approved" && r.paymentConfirmed;
              return (
                <li key={`${r.batchId}-${r.studentId}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {r.applicationNo && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                          {r.applicationNo}
                        </span>
                      )}
                      <p className="break-words text-sm font-bold text-academy-navy">
                        {r.studentName}
                        {r.fatherName ? ` S/D/O ${r.fatherName}` : ""}
                        {r.rollNo ? ` (${r.rollNo})` : ""}
                      </p>
                    </div>
                    <p className="break-words text-xs font-medium text-academy-royal">
                      {r.className} — {r.batchTitle}
                    </p>
                    <p className="break-all text-xs text-muted-foreground">
                      {[r.studentPhone, r.studentEmail, r.city].filter(Boolean).join(" • ")} • Applied{" "}
                      {formatDateTimePK(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="size-3.5" /> Active / Confirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                        <Clock className="size-3.5" /> Waiting for Payment
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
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
                  {b.title} ({b.className})
                </option>
              ))}
          </select>
        </Field>
        {batch && (
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {batch.className}, from {formatDatePK(batch.startDate)}, {formatFeePKR(batch.feeAmount, batch.feePeriod)}
            {batch.teacherName ? ` • Assigned teacher: ${batch.teacherName}` : " • No teacher assigned yet"}
          </p>
        )}
        {batch && batch.feeAmount > 0 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5 shrink-0" checked={feeReceived} onChange={(e) => setFeeReceived(e.target.checked)} />
            The fee of {formatFeePKR(batch.feeAmount, batch.feePeriod)} has been received at the office
          </label>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2`}>
          {busy ? "Saving…" : student ? "Add to batch" : "Add student"}
        </button>
      </form>
    </Modal>
  );
}
