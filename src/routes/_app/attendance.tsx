import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Field, ListState, PageTitle, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getClassesFn } from "@/lib/lms-fns";
import { getAttendanceFn, getClassStudentsFn, markAttendanceFn } from "@/lib/portal-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { cn, formatDatePK, todayPK } from "@/lib/utils";
import type { AttendanceRow } from "@/lib/types";

export const Route = createFileRoute("/_app/attendance")({
  beforeLoad: () => {
    if (!LMS_KEEPS_SCHOOL_RECORDS) throw redirect({ to: "/dashboard" });
  },
  component: AttendancePage,
});

type Status = AttendanceRow["status"];
const STATUSES: { value: Status; label: string; badge: string; active: string }[] = [
  { value: "present", label: "Present", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", active: "bg-emerald-600 text-white border-emerald-600" },
  { value: "absent", label: "Absent", badge: "bg-rose-50 text-rose-700 border-rose-200", active: "bg-rose-600 text-white border-rose-600" },
  { value: "leave", label: "Leave", badge: "bg-amber-50 text-amber-700 border-amber-200", active: "bg-amber-600 text-white border-amber-600" },
  { value: "late", label: "Late", badge: "bg-sky-50 text-sky-700 border-sky-200", active: "bg-sky-700 text-white border-sky-700" },
];

function AttendancePage() {
  const { user } = Route.useRouteContext();
  return user.role === "admin" || user.role === "teacher" ? <Register /> : <MyAttendance />;
}

function Register() {
  const [classId, setClassId] = useState<number | null>(null);
  const [date, setDate] = useState(todayPK());
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const activeId = classId ?? classes.data?.[0]?.id ?? null;

  return (
    <div className="space-y-6">
      <PageTitle title="Attendance" note="Choose a class and a day, mark the students, then save." />
      {!classes.data?.length ? (
        <div className="lms-card">
          <ListState query={classes} empty="No class yet. The admin adds classes and gives subjects to teachers." />
        </div>
      ) : (
        <>
          <div className="lms-card grid gap-3 p-4 sm:grid-cols-2">
            <Field label="Class">
              <select className={inputCls} value={activeId ?? ""} onChange={(e) => setClassId(Number(e.target.value))}>
                {classes.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input
                type="date"
                className={inputCls}
                value={date}
                max={todayPK()}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </Field>
          </div>
          {activeId && <ClassSheet key={`${activeId}-${date}`} classId={activeId} date={date} />}
        </>
      )}
    </div>
  );
}

function ClassSheet({ classId, date }: { classId: number; date: string }) {
  const queryClient = useQueryClient();
  const [changes, setChanges] = useState<Record<number, Status>>({});
  const [busy, setBusy] = useState(false);
  const students = useQuery({
    queryKey: ["class-students", classId],
    queryFn: () => getClassStudentsFn({ data: { classId } }),
  });
  const records = useQuery({
    queryKey: ["attendance", classId, date],
    queryFn: () => getAttendanceFn({ data: { classId, date } }),
  });

  if (!students.data?.length || !records.data) {
    return (
      <div className="lms-card">
        <ListState query={students.data?.length ? records : students} empty="No students in this class yet." />
      </div>
    );
  }
  const saved = new Map(records.data.map((r) => [r.studentId, r.status]));
  const current = (id: number) => changes[id] ?? saved.get(id);
  const unmarked = students.data.filter((s) => !current(s.id));
  const changed = Object.entries(changes).filter(([id, status]) => saved.get(Number(id)) !== status);

  return (
    <div className="lms-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
        <p className="text-sm font-semibold text-academy-navy">
          {students.data.length} {students.data.length === 1 ? "student" : "students"}{unmarked.length > 0 ? `, ${unmarked.length} not marked` : ", all marked"}
        </p>
        {unmarked.length > 0 && (
          <button
            type="button"
            className={plainBtn}
            onClick={() =>
              setChanges((c) => ({ ...c, ...Object.fromEntries(unmarked.map((s) => [s.id, "present" as const])) }))
            }
          >
            Mark the rest present
          </button>
        )}
      </div>
      <ul className="divide-y divide-border">
        {students.data.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 break-words text-sm font-semibold text-academy-navy">
              {s.name} {s.rollNo && <span className="text-xs font-normal text-muted-foreground">({s.rollNo})</span>}
            </p>
            <div className="grid grid-cols-4 gap-1.5 sm:w-80" role="group" aria-label={`Attendance of ${s.name}`}>
              {STATUSES.map((st) => {
                const on = current(s.id) === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setChanges((c) => ({ ...c, [s.id]: st.value }))}
                    className={cn(
                      "min-h-11 cursor-pointer rounded-lg border text-xs font-semibold",
                      on ? st.active : "border-border bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 rounded-b-2xl border-t border-border bg-white p-4">
        <button
          type="button"
          disabled={busy || changed.length === 0}
          className={`${primaryBtn} w-full sm:w-auto`}
          onClick={async () => {
            setBusy(true);
            const ok = await save(
              () =>
                markAttendanceFn({
                  data: {
                    classId,
                    date,
                    entries: changed.map(([id, status]) => ({ studentId: Number(id), status })),
                  },
                }),
              "Attendance saved.",
              "Attendance could not be saved.",
            );
            if (ok) {
              await queryClient.invalidateQueries({ queryKey: ["attendance"] });
              setChanges({});
            }
            setBusy(false);
          }}
        >
          {busy ? "Saving…" : changed.length > 0 ? `Save ${changed.length} marked` : "Nothing to save"}
        </button>
      </div>
    </div>
  );
}

function MyAttendance() {
  const { user } = Route.useRouteContext();
  const records = useQuery({ queryKey: ["attendance", "mine"], queryFn: () => getAttendanceFn({ data: {} }) });
  return (
    <div className="space-y-6">
      <PageTitle
        title="Attendance"
        note={user.role === "parent" ? "Daily attendance of your children." : "Your daily attendance."}
      />
      <div className="lms-card">
        {!records.data?.length ? (
          <ListState query={records} empty="No attendance records yet." />
        ) : (
          <ul className="divide-y divide-border">
            {records.data.map((r) => {
              const st = STATUSES.find((x) => x.value === r.status);
              return (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-academy-navy">{formatDatePK(r.attendanceDate)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.role === "parent" ? `${r.studentName}, ` : ""}
                      {r.className}
                      {r.remarks ? `, ${r.remarks}` : ""}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold", st?.badge)}>
                    {st?.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
