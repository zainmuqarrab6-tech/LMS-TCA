import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ClipboardList, ExternalLink, Plus, Send } from "lucide-react";
import {
  createAssignmentFn,
  getAssignmentsFn,
  getSubjectsFn,
  getSubmissionsFn,
  gradeSubmissionFn,
  submitAssignmentFn,
} from "@/lib/lms-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { AssignmentItem } from "@/lib/types";

export const Route = createFileRoute("/_app/assignments")({
  component: AssignmentsPage,
});

function AssignmentsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";

  const [showCreate, setShowCreate] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentItem | null>(null);

  // Create form
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [maxMarks, setMaxMarks] = useState("20");

  // Student submit form
  const [answerText, setAnswerText] = useState("");
  const [submissionUrl, setSubmissionUrl] = useState("");

  // Grade state
  const [gradeInputs, setGradeInputs] = useState<Record<number, { marks: string; feedback: string }>>({});

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
  });

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["assignments"],
    queryFn: () => getAssignmentsFn(),
  });

  const { data: submissions = [] } = useQuery({
    queryKey: ["submissions", selectedAssignment?.id],
    queryFn: () => getSubmissionsFn({ data: { assignmentId: selectedAssignment!.id } }),
    enabled: Boolean(canManage && selectedAssignment?.id),
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createAssignmentFn({
        data: {
          subjectId: Number(subjectId || subjects[0]?.id),
          title,
          instructions,
          attachmentUrl,
          dueDate,
          maxMarks: Number(maxMarks || 20),
        },
      });
      toast.success("Assignment created!");
      setShowCreate(false);
      setTitle("");
      setInstructions("");
      setAttachmentUrl("");
      setDueDate("");
      await queryClient.invalidateQueries({ queryKey: ["assignments"] });
    } catch {
      toast.error("Failed to create assignment.");
    }
  }

  async function handleStudentSubmit(e: React.FormEvent, assignmentId: number) {
    e.preventDefault();
    try {
      await submitAssignmentFn({
        data: { assignmentId, answerText, submissionUrl },
      });
      toast.success("Homework submitted!");
      setAnswerText("");
      setSubmissionUrl("");
      setSelectedAssignment(null);
      await queryClient.invalidateQueries({ queryKey: ["assignments"] });
    } catch {
      toast.error("Could not submit homework.");
    }
  }

  async function handleGrade(submissionId: number) {
    const draft = gradeInputs[submissionId];
    if (!draft || draft.marks === "") {
      toast.error("Enter marks before saving.");
      return;
    }
    try {
      await gradeSubmissionFn({
        data: {
          submissionId,
          marksObtained: Number(draft.marks),
          feedback: draft.feedback,
        },
      });
      toast.success("Submission graded!");
      await queryClient.invalidateQueries({ queryKey: ["submissions", selectedAssignment?.id] });
    } catch {
      toast.error("Failed to save grade.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Assignments &amp; Homework
          </h1>
          <p className="text-sm text-muted-foreground">
            Submit homework links/answers online and review teacher feedback &amp; marks.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Assignment
          </button>
        )}
      </div>

      {showCreate && canManage && (
        <form onSubmit={handleCreate} className="lms-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-academy-navy">Create Assignment</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <select
              required
              value={subjectId || String(subjects[0]?.id ?? "")}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-10 rounded-xl border border-input px-3 text-sm bg-white"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.className})
                </option>
              ))}
            </select>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assignment Title"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              type="number"
              min={1}
              required
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              placeholder="Max Marks"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="Worksheet / Google Drive URL (optional)"
              className="h-10 rounded-xl border border-input px-3 text-sm sm:col-span-2"
            />
            <textarea
              required
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Clear homework instructions..."
              className="rounded-xl border border-input p-3 text-sm sm:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border px-4 py-2 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer">
              Publish Assignment
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">Loading assignments…</div>
      ) : assignments.length === 0 ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">
          No assignments posted yet.
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {assignments.map((a) => (
            <div key={a.id} className="lms-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                    {a.subjectName} • {a.className}
                  </span>
                  <h3 className="font-display font-bold text-lg text-academy-navy mt-0.5">{a.title}</h3>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-xs font-bold">
                  {a.maxMarks} Marks
                </span>
              </div>

              <p className="text-sm text-muted-foreground">{a.instructions}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-border">
                <span>Due: {formatDateTimePK(a.dueDate)}</span>
                <span>By {a.teacherName}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {a.attachmentUrl && (
                  <a
                    href={a.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                  >
                    Worksheet <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                {canManage && (
                  <button
                    type="button"
                    onClick={() => setSelectedAssignment(a)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-academy-navy text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Grade Submissions ({a.submissionCount ?? 0})
                  </button>
                )}

                {user.role === "student" && (
                  a.mySubmission ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {a.mySubmission.status === "graded"
                        ? `Graded: ${a.mySubmission.marksObtained}/${a.maxMarks}`
                        : "Submitted"}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedAssignment(a)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-academy-gold hover:bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Homework
                    </button>
                  )
                )}
              </div>

              {a.mySubmission?.feedback && (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                  <strong>Teacher Feedback:</strong> {a.mySubmission.feedback}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Drawer / Panel for Student Submit or Teacher Grading */}
      {selectedAssignment && (
        <div className="lms-card p-6 space-y-4 border-2 border-academy-royal/30">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-academy-navy">
              {canManage ? `Submissions — ${selectedAssignment.title}` : `Submit — ${selectedAssignment.title}`}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedAssignment(null)}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>

          {user.role === "student" && (
            <form onSubmit={(e) => handleStudentSubmit(e, selectedAssignment.id)} className="space-y-3">
              <textarea
                rows={4}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Write your answer or summary here..."
                className="w-full rounded-xl border border-input p-3 text-sm"
              />
              <input
                value={submissionUrl}
                onChange={(e) => setSubmissionUrl(e.target.value)}
                placeholder="Google Drive / PDF link to your homework (optional)"
                className="w-full h-10 rounded-xl border border-input px-3 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-academy-navy text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
              >
                Turn In Assignment
              </button>
            </form>
          )}

          {canManage && (
            <div className="space-y-3">
              {submissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No student submissions yet.</p>
              ) : (
                submissions.map((sub) => {
                  const draft = gradeInputs[sub.id] ?? {
                    marks: sub.marksObtained !== null ? String(sub.marksObtained) : "",
                    feedback: sub.feedback ?? "",
                  };
                  return (
                    <div key={sub.id} className="rounded-xl border border-border p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-academy-navy">
                          {sub.studentName} {sub.rollNo ? `(${sub.rollNo})` : ""}
                        </p>
                        <span className="text-xs text-muted-foreground">{formatDateTimePK(sub.submittedAt)}</span>
                      </div>
                      {sub.answerText && <p className="text-sm text-slate-700">{sub.answerText}</p>}
                      {sub.submissionFileData && (
                        <a
                          href={sub.submissionFileData}
                          download={sub.submissionFileName || "student-assignment"}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 text-academy-royal border border-blue-200 px-3 py-1 text-xs font-semibold hover:bg-blue-100 mr-2"
                        >
                          Download Uploaded File ({sub.submissionFileName || "file"})
                        </a>
                      )}
                      {sub.submissionUrl && (
                        <a
                          href={sub.submissionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-academy-royal hover:underline"
                        >
                          Open Student File <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="number"
                          min={0}
                          max={selectedAssignment.maxMarks}
                          placeholder={`Marks / ${selectedAssignment.maxMarks}`}
                          value={draft.marks}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, marks: e.target.value },
                            }))
                          }
                          className="h-9 w-28 rounded-lg border border-input px-2.5 text-xs"
                        />
                        <input
                          placeholder="Feedback for student"
                          value={draft.feedback}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                          className="h-9 flex-1 min-w-48 rounded-lg border border-input px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleGrade(sub.id)}
                          className="h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 text-xs font-semibold cursor-pointer"
                        >
                          Save Grade
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
