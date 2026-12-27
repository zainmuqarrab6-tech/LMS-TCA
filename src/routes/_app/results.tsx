import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { addExamMarkFn, getDirectoryUsersFn, getExamMarksFn } from "@/lib/portal-fns";
import { getSubjectsFn } from "@/lib/lms-fns";
import { formatDatePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/results")({
  component: ResultsPage,
});

function ResultsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canEdit = user.role === "admin" || user.role === "teacher";

  const [studentId, setStudentId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examTitle, setExamTitle] = useState("Monthly Test");
  const [totalMarks, setTotalMarks] = useState("50");
  const [obtainedMarks, setObtainedMarks] = useState("");
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: marks = [], isLoading } = useQuery({
    queryKey: ["exam-marks"],
    queryFn: () => getExamMarksFn(),
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
    enabled: canEdit,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["directory-users"],
    queryFn: () => getDirectoryUsersFn(),
    enabled: canEdit,
  });

  const students = users.filter((u) => u.role === "student");

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    try {
      await addExamMarkFn({
        data: {
          studentId: Number(studentId || students[0]?.id),
          subjectId: Number(subjectId || subjects[0]?.id),
          examTitle,
          totalMarks: Number(totalMarks),
          obtainedMarks: Number(obtainedMarks),
          examDate,
        },
      });
      toast.success("Exam marks saved!");
      setObtainedMarks("");
      await queryClient.invalidateQueries({ queryKey: ["exam-marks"] });
    } catch {
      toast.error("Could not save exam marks.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
          Marks &amp; Exam Results
        </h1>
        <p className="text-sm text-muted-foreground">
          Subject-wise monthly tests, midterm, and board preparation results.
        </p>
      </div>

      {canEdit && (
        <form onSubmit={handleAdd} className="lms-card p-5 grid sm:grid-cols-6 gap-3 items-end">
          <select
            value={studentId || String(students[0]?.id ?? "")}
            onChange={(e) => setStudentId(e.target.value)}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            value={subjectId || String(subjects[0]?.id ?? "")}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            required
            value={examTitle}
            onChange={(e) => setExamTitle(e.target.value)}
            placeholder="Exam Title"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            required
            type="number"
            min={0}
            value={obtainedMarks}
            onChange={(e) => setObtainedMarks(e.target.value)}
            placeholder="Obtained"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            required
            type="number"
            min={1}
            value={totalMarks}
            onChange={(e) => setTotalMarks(e.target.value)}
            placeholder="Total"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <button
            type="submit"
            className="h-10 rounded-xl bg-academy-navy text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      )}

      <div className="lms-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-border text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Exam</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Subject</th>
                <th className="px-5 py-3">Marks</th>
                <th className="px-5 py-3">Percentage</th>
                <th className="px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">Loading…</td></tr>
              ) : marks.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">No marks uploaded yet.</td></tr>
              ) : (
                marks.map((m) => {
                  const pct = m.totalMarks > 0 ? Math.round((m.obtainedMarks / m.totalMarks) * 100) : 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-academy-navy">{m.examTitle}</td>
                      <td className="px-5 py-3">{m.studentName}</td>
                      <td className="px-5 py-3 text-muted-foreground">{m.subjectName}</td>
                      <td className="px-5 py-3 font-semibold">{m.obtainedMarks} / {m.totalMarks}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${pct >= 75 ? "bg-emerald-50 text-emerald-700" : pct >= 50 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>
                          {pct}%
                        </span>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground text-xs">{formatDatePK(m.examDate)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
