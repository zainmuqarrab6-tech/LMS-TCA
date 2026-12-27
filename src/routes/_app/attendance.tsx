import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarCheck, Plus } from "lucide-react";
import { getAttendanceFn, getDirectoryUsersFn, markAttendanceFn } from "@/lib/portal-fns";
import { cn, formatDatePK } from "@/lib/utils";
import type { AttendanceRow } from "@/lib/types";

export const Route = createFileRoute("/_app/attendance")({
  component: AttendancePage,
});

const STATUS_STYLE: Record<AttendanceRow["status"], string> = {
  present: "bg-emerald-50 text-emerald-700 border-emerald-200",
  absent: "bg-rose-50 text-rose-700 border-rose-200",
  leave: "bg-amber-50 text-amber-700 border-amber-200",
  late: "bg-sky-50 text-sky-700 border-sky-200",
};

function AttendancePage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canMark = user.role === "admin" || user.role === "teacher";

  const [studentId, setStudentId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<AttendanceRow["status"]>("present");
  const [remarks, setRemarks] = useState("");

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["attendance"],
    queryFn: () => getAttendanceFn({ data: {} }),
  });

  const { data: users = [] } = useQuery({
    queryKey: ["directory-users"],
    queryFn: () => getDirectoryUsersFn(),
    enabled: canMark,
  });

  const students = users.filter((u) => u.role === "student");

  async function handleMark(e: React.FormEvent) {
    e.preventDefault();
    const target = students.find((s) => String(s.id) === studentId) ?? students[0];
    if (!target || !target.classId) {
      toast.error("Please select a student assigned to a class.");
      return;
    }
    try {
      await markAttendanceFn({
        data: { studentId: target.id, classId: target.classId, attendanceDate: date, status, remarks },
      });
      toast.success("Attendance saved!");
      setRemarks("");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch {
      toast.error("Could not save attendance.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Daily presence tracking for students, visible read-only to parents.
        </p>
      </div>

      {canMark && (
        <form onSubmit={handleMark} className="lms-card p-5 grid sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Student</label>
            <select
              value={studentId || String(students[0]?.id ?? "")}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.rollNo || "No Roll"})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-input px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AttendanceRow["status"])}
              className="w-full h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="leave">Leave</option>
            </select>
          </div>
          <button
            type="submit"
            className="h-10 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Save
          </button>
        </form>
      )}

      <div className="lms-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-border text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Class</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">Loading…</td></tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">
                    <CalendarCheck className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                    No attendance records yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium">{formatDatePK(r.attendanceDate)}</td>
                    <td className="px-5 py-3">
                      {r.studentName} {r.rollNo ? <span className="text-xs text-muted-foreground">({r.rollNo})</span> : null}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{r.className}</td>
                    <td className="px-5 py-3">
                      <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize", STATUS_STYLE[r.status])}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">{r.remarks || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
