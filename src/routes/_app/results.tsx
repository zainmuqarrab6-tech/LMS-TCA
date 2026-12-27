import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Field, ListState, PageTitle, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getSubjectsFn } from "@/lib/lms-fns";
import { getClassStudentsFn, getExamMarksFn, saveExamMarksFn } from "@/lib/portal-fns";
import { LMS_KEEPS_SCHOOL_RECORDS } from "@/lib/features";
import { formatDatePK, todayPK } from "@/lib/utils";

export const Route = createFileRoute("/_app/results")({
  beforeLoad: () => {
    if (!LMS_KEEPS_SCHOOL_RECORDS) throw redirect({ to: "/dashboard" });
  },
  component: ResultsPage,
});

function ResultsPage() {
  const { user } = Route.useRouteContext();
  const canEdit = user.role === "admin" || user.role === "teacher";
  const [adding, setAdding] = useState(false);
  const marks = useQuery({ queryKey: ["exam-marks"], queryFn: () => getExamMarksFn() });

  return (
    <div className="space-y-6">
      <PageTitle title="Marks & Results" note="Results of monthly tests and exams, subject by subject.">
        {canEdit && !adding && (
          <button type="button" className={primaryBtn} onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Enter marks
          </button>
        )}
      </PageTitle>

      {adding && <MarksForm onClose={() => setAdding(false)} />}

      <div className="lms-card">
        {!marks.data?.length ? (
          <ListState query={marks} empty="No marks yet." />
        ) : (
          <ul className="divide-y divide-border">
            {marks.data.map((m) => {
              const pct = m.totalMarks > 0 ? Math.round((m.obtainedMarks / m.totalMarks) * 100) : 0;
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-academy-navy">
                      {user.role === "student" ? m.subjectName : `${m.studentName}${m.rollNo ? ` (${m.rollNo})` : ""}`}
                    </p>
                    <p className="break-words text-xs text-muted-foreground">
                      {user.role === "student" ? "" : `${m.subjectName}, `}
                      {m.examTitle}, {formatDatePK(m.examDate)}
                      {m.remarks ? `, ${m.remarks}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums">
                      {m.obtainedMarks} / {m.totalMarks}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${pct >= 75 ? "bg-emerald-50 text-emerald-700" : pct >= 50 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}
                    >
                      {pct}%
                    </span>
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

function MarksForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [examTitle, setExamTitle] = useState("Monthly Test");
  const [totalMarks, setTotalMarks] = useState("50");
  const [examDate, setExamDate] = useState(todayPK());
  const [obtained, setObtained] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const subject = subjects.data?.find((s) => s.id === subjectId) ?? subjects.data?.[0];
  const students = useQuery({
    queryKey: ["class-students", subject?.classId],
    queryFn: () => getClassStudentsFn({ data: { classId: subject!.classId } }),
    enabled: Boolean(subject),
  });
  const entries = Object.entries(obtained).filter(([, v]) => v.trim() !== "");

  if (!subject) {
    return (
      <div className="lms-card">
        <ListState query={subjects} empty="No subject is given to you yet." />
      </div>
    );
  }

  return (
    <form
      className="lms-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            saveExamMarksFn({
              data: {
                subjectId: subject.id,
                examTitle,
                totalMarks: Number(totalMarks),
                examDate,
                entries: entries.map(([id, v]) => ({ studentId: Number(id), obtainedMarks: Number(v) })),
              },
            }),
          "Marks saved.",
          "The marks could not be saved.",
        );
        setBusy(false);
        if (ok) {
          await queryClient.invalidateQueries({ queryKey: ["exam-marks"] });
          onClose();
        }
      }}
    >
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Subject">
          <select
            className={inputCls}
            value={subject.id}
            onChange={(e) => {
              setSubjectId(Number(e.target.value));
              setObtained({});
            }}
          >
            {subjects.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.className})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Exam">
          <input required maxLength={160} className={inputCls} value={examTitle} onChange={(e) => setExamTitle(e.target.value)} />
        </Field>
        <Field label="Total marks">
          <input required type="number" min={1} className={inputCls} value={totalMarks} onChange={(e) => setTotalMarks(e.target.value)} />
        </Field>
        <Field label="Date">
          <input required type="date" max={todayPK()} className={inputCls} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </Field>
      </div>
      {!students.data?.length ? (
        <ListState query={students} empty="No students in this class yet." />
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {students.data.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2">
              <label htmlFor={`m-${s.id}`} className="min-w-0 break-words text-sm font-semibold text-academy-navy">
                {s.name} {s.rollNo && <span className="text-xs font-normal text-muted-foreground">({s.rollNo})</span>}
              </label>
              <input
                id={`m-${s.id}`}
                type="number"
                inputMode="decimal"
                step="0.5"
                min={0}
                max={Number(totalMarks) || undefined}
                placeholder="—"
                className={`${inputCls} max-w-24 shrink-0 text-center`}
                value={obtained[s.id] ?? ""}
                onChange={(e) => setObtained((o) => ({ ...o, [s.id]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap justify-end gap-2 p-4">
        <button type="button" className={plainBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className={primaryBtn} disabled={busy || entries.length === 0}>
          {busy ? "Saving…" : `Save marks (${entries.length})`}
        </button>
      </div>
    </form>
  );
}
