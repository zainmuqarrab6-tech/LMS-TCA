import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Play, Plus, Timer, Trash2 } from "lucide-react";
import {
  createQuizFn,
  getQuizQuestionsFn,
  getQuizzesFn,
  getSubjectsFn,
  submitQuizAttemptFn,
} from "@/lib/lms-fns";
import type { QuizItem, QuizQuestion } from "@/lib/types";

export const Route = createFileRoute("/_app/quizzes")({
  component: QuizzesPage,
});

interface DraftQuestion {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D";
}

function QuizzesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";

  const [showCreate, setShowCreate] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [timeLimit, setTimeLimit] = useState("10");
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([
    { questionText: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOption: "A" },
  ]);

  // Active quiz attempt
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
  });

  const { data: quizzes = [], isLoading } = useQuery({
    queryKey: ["quizzes"],
    queryFn: () => getQuizzesFn(),
  });

  useEffect(() => {
    if (!activeQuiz || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleSubmitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeQuiz, secondsLeft]);

  async function startQuiz(quiz: QuizItem) {
    try {
      const qs = await getQuizQuestionsFn({ data: { quizId: quiz.id } });
      setQuestions(qs);
      setAnswers({});
      setActiveQuiz(quiz);
      setSecondsLeft(quiz.timeLimitMinutes * 60);
    } catch {
      toast.error("Could not load quiz questions.");
    }
  }

  async function handleSubmitQuiz() {
    if (!activeQuiz) return;
    try {
      const res = await submitQuizAttemptFn({
        data: { quizId: activeQuiz.id, answers },
      });
      toast.success(`Quiz graded! Score: ${res.score} / ${res.totalMarks}`);
      setActiveQuiz(null);
      setQuestions([]);
      await queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    } catch {
      toast.error("Could not submit quiz.");
    }
  }

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createQuizFn({
        data: {
          subjectId: Number(subjectId || subjects[0]?.id),
          title,
          description,
          timeLimitMinutes: Number(timeLimit || 10),
          questions: draftQuestions,
        },
      });
      toast.success("MCQ Quiz published!");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setDraftQuestions([
        { questionText: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOption: "A" },
      ]);
      await queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    } catch {
      toast.error("Could not create quiz.");
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Quizzes &amp; MCQs Tests
          </h1>
          <p className="text-sm text-muted-foreground">
            Timed board-pattern MCQ assessments with instant automatic grading.
          </p>
        </div>
        {canManage && !activeQuiz && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create MCQ Quiz
          </button>
        )}
      </div>

      {/* Active Timed Quiz Attempt */}
      {activeQuiz && (
        <div className="lms-card p-6 space-y-6 border-2 border-academy-royal/40">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <h2 className="font-display text-xl font-bold text-academy-navy">{activeQuiz.title}</h2>
              <p className="text-xs text-muted-foreground">{activeQuiz.subjectName} • {questions.length} MCQs</p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 px-4 py-2 font-mono font-bold text-sm">
              <Timer className="w-4 h-4" />
              {mm}:{ss}
            </div>
          </div>

          <div className="space-y-5">
            {questions.map((q, idx) => (
              <div key={q.id} className="space-y-2.5">
                <p className="font-semibold text-sm text-academy-navy">
                  {idx + 1}. {q.questionText}
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {(["A", "B", "C", "D"] as const).map((opt) => {
                    const label =
                      opt === "A" ? q.optionA : opt === "B" ? q.optionB : opt === "C" ? q.optionC : q.optionD;
                    const chosen = answers[String(q.id)] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: opt }))}
                        className={`text-left rounded-xl border px-3.5 py-2.5 text-xs font-medium transition cursor-pointer ${
                          chosen
                            ? "bg-academy-navy text-white border-academy-navy"
                            : "bg-white border-border hover:border-academy-royal/40"
                        }`}
                      >
                        <span className="font-bold mr-2">{opt}.</span>
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="rounded-xl border px-4 py-2 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitQuiz}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 text-sm font-semibold cursor-pointer"
            >
              Submit &amp; Auto-Grade
            </button>
          </div>
        </div>
      )}

      {/* Create Quiz Form */}
      {showCreate && canManage && !activeQuiz && (
        <form onSubmit={handleCreateQuiz} className="lms-card p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-academy-navy">New MCQ Quiz</h2>
          <div className="grid sm:grid-cols-3 gap-4">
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
              placeholder="Quiz Title"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              type="number"
              min={1}
              required
              value={timeLimit}
              onChange={(e) => setTimeLimit(e.target.value)}
              placeholder="Time Limit (minutes)"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
          </div>

          <div className="space-y-4">
            {draftQuestions.map((dq, idx) => (
              <div key={idx} className="rounded-xl border border-border p-4 space-y-3 bg-slate-50/60">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase text-academy-navy">Question {idx + 1}</p>
                  {draftQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDraftQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={dq.questionText}
                  onChange={(e) =>
                    setDraftQuestions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, questionText: e.target.value } : item)),
                    )
                  }
                  placeholder="Enter MCQ question..."
                  className="w-full h-10 rounded-xl border border-input bg-white px-3 text-sm"
                />
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {(["A", "B", "C", "D"] as const).map((opt) => {
                    const key = `option${opt}` as const;
                    return (
                      <input
                        key={opt}
                        required
                        value={dq[key]}
                        onChange={(e) =>
                          setDraftQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, [key]: e.target.value } : item)),
                          )
                        }
                        placeholder={`Option ${opt}`}
                        className="h-9 rounded-lg border border-input bg-white px-3 text-xs"
                      />
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold">Correct Answer:</span>
                  <select
                    value={dq.correctOption}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, correctOption: e.target.value as "A" | "B" | "C" | "D" } : item,
                        ),
                      )
                    }
                    className="h-8 rounded-lg border border-input bg-white px-2"
                  >
                    <option value="A">Option A</option>
                    <option value="B">Option B</option>
                    <option value="C">Option C</option>
                    <option value="D">Option D</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setDraftQuestions((prev) => [
                  ...prev,
                  { questionText: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOption: "A" },
                ])
              }
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              + Add Question
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border px-4 py-2 text-sm cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer">
                Publish Quiz
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Quiz List */}
      {!activeQuiz && (
        isLoading ? (
          <div className="lms-card p-8 text-center text-sm text-muted-foreground">Loading quizzes…</div>
        ) : quizzes.length === 0 ? (
          <div className="lms-card p-8 text-center text-sm text-muted-foreground">
            No quizzes published yet.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quizzes.map((q) => (
              <div key={q.id} className="lms-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                    {q.subjectName} • {q.className}
                  </span>
                  <h3 className="font-display font-bold text-lg text-academy-navy">{q.title}</h3>
                  {q.description && <p className="text-xs text-muted-foreground">{q.description}</p>}
                  <div className="flex items-center gap-3 text-xs text-slate-600 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Timer className="w-3.5 h-3.5 text-academy-gold" /> {q.timeLimitMinutes} min
                    </span>
                    <span>{q.questionCount} MCQs</span>
                    <span>{q.totalMarks} marks</span>
                  </div>
                </div>

                {user.role === "student" ? (
                  q.myAttempt ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> Completed
                      </span>
                      <span>
                        {q.myAttempt.score} / {q.myAttempt.totalMarks}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startQuiz(q)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Start Timed Quiz
                    </button>
                  )
                ) : (
                  <p className="text-xs text-muted-foreground pt-2 border-t border-border">
                    Created by {q.teacherName}
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
