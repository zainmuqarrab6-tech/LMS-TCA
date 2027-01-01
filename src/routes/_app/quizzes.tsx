import { useEffect, useRef, useState } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Play, Plus, Timer, Trash2, Users } from "lucide-react";
import { WeekSelect } from "@/components/WeekSelect";
import { Field, ListState, Modal, PageTitle, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import {
  allowQuizAgainFn,
  createQuizFn,
  deleteQuizFn,
  getQuizAttemptsFn,
  getQuizzesFn,
  getSubjectsFn,
  saveQuizProgressFn,
  startQuizFn,
  submitQuizAttemptFn,
} from "@/lib/lms-fns";
import { errorText, formatDateTimePK } from "@/lib/utils";
import type { QuizItem, QuizQuestion } from "@/lib/types";

export const Route = createFileRoute("/_app/quizzes")({
  component: QuizzesPage,
});

type Option = "A" | "B" | "C" | "D";
type Answers = Record<string, Option>;
const OPTIONS = ["A", "B", "C", "D"] as const;

interface RunningQuiz {
  quiz: QuizItem;
  questions: QuizQuestion[];
  deadline: number;
}

function QuizzesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";
  const [creating, setCreating] = useState(false);
  const [running, setRunning] = useState<RunningQuiz | null>(null);
  const [results, setResults] = useState<QuizItem | null>(null);
  const [starting, setStarting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const list = useQuery({ queryKey: ["quizzes"], queryFn: () => getQuizzesFn() });
  const reload = () => queryClient.invalidateQueries({ queryKey: ["quizzes"] });

  const formatLeft = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };

  async function start(quiz: QuizItem) {
    const isResume = Boolean(quiz.startedAt);
    if (
      !isResume &&
      !window.confirm(
        `Start "${quiz.title}"? You have ${quiz.timeLimitMinutes} minutes. The clock keeps running if you close the page.`,
      )
    ) {
      return;
    }
    const key = `lms-quiz-${user.id}-${quiz.id}`;

    setStarting(true);
    await save(
      async () => {
        const res = await startQuizFn({ data: { quizId: quiz.id } });
        if (res.timeOver) {
          localStorage.removeItem(key);
          await reload();
          toast.info(
            res.hadAnswers
              ? `Quiz time ended. Your saved answers were submitted: ${res.score} / ${res.totalMarks}`
              : `Quiz time ended. No answers were saved: ${res.score} / ${res.totalMarks}`,
            { duration: 8000 },
          );
          return;
        }
        setRunning({ quiz, questions: res.questions, deadline: Date.now() + res.secondsLeft * 1000 });
      },
      null,
      "The quiz could not be opened.",
    );
    setStarting(false);
  }

  if (running) {
    return (
      <QuizRun
        key={running.quiz.id}
        {...running}
        storageKey={`lms-quiz-${user.id}-${running.quiz.id}`}
        onDone={async () => {
          await reload();
          setRunning(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Quizzes & MCQs" note="Timed tests that are marked at once.">
        {canManage && !creating && (
          <button type="button" className={primaryBtn} onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New quiz
          </button>
        )}
      </PageTitle>
      {creating && <QuizForm onClose={() => setCreating(false)} />}
      {!list.data?.length ? (
        <div className="lms-card">
          <ListState query={list} empty="No quizzes yet." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((q) => (
            <div key={q.id} className="lms-card flex min-w-0 flex-col justify-between gap-3 p-5">
              <div className="min-w-0 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-academy-royal">
                  {q.subjectName}, {q.className}
                </p>
                <h3 className="break-words font-display text-lg font-bold text-academy-navy">{q.title}</h3>
                {q.description && <p className="break-words text-xs text-muted-foreground">{q.description}</p>}
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Timer className="size-3.5 text-academy-gold" /> {q.timeLimitMinutes} min
                  </span>
                  <span>{q.questionCount} questions</span>
                  <span>{q.totalMarks} marks</span>
                </p>
              </div>
              {user.role === "student" &&
                (q.myAttempt ? (
                  <p className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="size-4" /> Done
                    </span>
                    {q.myAttempt.score} / {q.myAttempt.totalMarks}
                  </p>
                ) : (
                  <button type="button" disabled={starting} onClick={() => start(q)} className={primaryBtn}>
                    <Play className="size-4" />{" "}
                    {q.startedAt
                      ? (q.secondsLeft ?? 0) > 0
                        ? `Resume quiz (${formatLeft(q.secondsLeft ?? 0)} left)`
                        : "Submit saved answers"
                      : "Start quiz"}
                  </button>
                ))}
              {user.role === "parent" && (
                <p className="border-t border-border pt-2 text-xs text-slate-700">
                  {q.children?.length
                    ? q.children.map((c) => `${c.studentName}: ${c.result}`).join(", ")
                    : "Not taken yet"}
                </p>
              )}
              {canManage && (
                <div className="flex gap-2">
                  <button type="button" className={`${plainBtn} flex-1`} onClick={() => setResults(q)}>
                    <Users className="size-4" /> Results ({q.attemptCount})
                  </button>
                  {q.attemptCount === 0 && (
                    <button
                      type="button"
                      disabled={deletingId === q.id}
                      className={dangerBtn}
                      aria-label={`Delete ${q.title}`}
                      onClick={async () => {
                        if (!window.confirm(`Delete the quiz "${q.title}"?`)) return;
                        setDeletingId(q.id);
                        await save(() => deleteQuizFn({ data: { id: q.id } }), "Quiz deleted.", "It could not be deleted.");
                        await reload();
                        setDeletingId(null);
                      }}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {results && <QuizResults quiz={results} onClose={() => setResults(null)} />}
    </div>
  );
}

function QuizRun({
  quiz,
  questions,
  deadline,
  storageKey,
  onDone,
}: RunningQuiz & { storageKey: string; onDone: () => Promise<void> }) {
  // Answers survive a reload, because the clock does too
  const [answers, setAnswers] = useState<Answers>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}") as Answers;
    } catch {
      return {};
    }
  });
  const [now, setNow] = useState(() => Date.now());
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState("");
  const sent = useRef(false);
  const latest = useRef(answers);
  const syncTimer = useRef<number | null>(null);
  const secondsLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
  const [liveNotice, setLiveNotice] = useState("");
  const announcedRef = useRef(new Set<string>());

  useEffect(() => {
    return () => {
      if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    };
  }, []);

  useBlocker({
    shouldBlockFn: () =>
      !sent.current && !window.confirm("Your quiz is still running. Leave? The clock keeps going."),
    enableBeforeUnload: () => !sent.current,
  });

  useEffect(() => {
    if (secondsLeft <= 300 && secondsLeft > 60 && !announcedRef.current.has("5m")) {
      announcedRef.current.add("5m");
      setLiveNotice("5 minutes remaining in this quiz.");
    } else if (secondsLeft <= 60 && secondsLeft > 0 && !announcedRef.current.has("1m")) {
      announcedRef.current.add("1m");
      setLiveNotice("1 minute remaining in this quiz.");
    } else if (secondsLeft === 0 && !announcedRef.current.has("0")) {
      announcedRef.current.add("0");
      setLiveNotice("Time is over. Submitting your quiz answers.");
    }
  }, [secondsLeft]);

  function choose(id: number, option: Option) {
    latest.current = { ...latest.current, [String(id)]: option };
    setAnswers(latest.current);
    try {
      localStorage.setItem(storageKey, JSON.stringify(latest.current));
    } catch {
      // private mode: the answers stay on the page
    }
    if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      if (!sent.current) {
        void saveQuizProgressFn({ data: { quizId: quiz.id, answers: latest.current } }).catch(() => {});
      }
    }, 1000);
  }

  async function submit() {
    if (sent.current) return;
    sent.current = true;
    if (syncTimer.current !== null) {
      window.clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    setSending(true);
    setFailed("");
    try {
      const res = await submitQuizAttemptFn({ data: { quizId: quiz.id, answers: latest.current } });
      localStorage.removeItem(storageKey);
      toast.success(`Your score: ${res.score} / ${res.totalMarks}`);
      await onDone();
    } catch (err) {
      sent.current = false;
      setSending(false);
      setFailed(errorText(err, "Your answers could not be sent. Check your internet and press Submit again."));
    }
  }
  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= deadline) {
        window.clearInterval(timer);
        void submitRef.current();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const answered = questions.filter((q) => answers[String(q.id)]).length;
  return (
    <div className="lms-card">
      <div className="sticky top-16 z-10 flex items-center justify-between gap-3 rounded-t-2xl border-b border-border bg-white p-4">
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-bold text-academy-navy">{quiz.title}</h1>
          <p className="text-xs text-muted-foreground">
            {answered} of {questions.length} answered
          </p>
        </div>
        <p
          role="timer"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-mono text-sm font-bold text-rose-700"
        >
          <Timer className="size-4" />
          {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}
        </p>
        <span className="sr-only" aria-live="assertive">
          {liveNotice}
        </span>
      </div>
      <ol className="space-y-6 p-4">
        {questions.map((q, i) => (
          <li key={q.id} className="space-y-2">
            <p className="whitespace-pre-line break-words text-sm font-semibold text-academy-navy">
              {i + 1}. {q.questionText}
            </p>
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={`Answers to question ${i + 1}`}>
              {OPTIONS.map((o) => {
                const on = answers[String(q.id)] === o;
                return (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={on}
                    disabled={sending || secondsLeft === 0}
                    onClick={() => choose(q.id, o)}
                    className={`min-h-11 cursor-pointer break-words rounded-xl border px-3.5 py-2.5 text-left text-sm ${on ? "border-academy-navy bg-academy-navy text-white" : "border-border bg-white hover:border-academy-royal/40"}`}
                  >
                    <span className="mr-2 font-bold">{o}.</span>
                    {q[`option${o}`]}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      <div className="space-y-3 border-t border-border p-4">
        {failed && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{failed}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {failed && secondsLeft === 0 && (
            <button type="button" className={plainBtn} onClick={() => void onDone()}>
              Back to quizzes
            </button>
          )}
          <button
            type="button"
            disabled={sending}
            className={primaryBtn}
            onClick={() => {
              const open = questions.length - answered;
              if (open > 0 && secondsLeft > 0 && !window.confirm(`${open} questions are not answered. Submit anyway?`)) return;
              void submit();
            }}
          >
            {sending ? "Sending…" : "Submit answers"}
          </button>
        </div>
      </div>
    </div>
  );
}

function QuizResults({ quiz, onClose }: { quiz: QuizItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [allowingId, setAllowingId] = useState<number | null>(null);
  const attempts = useQuery({
    queryKey: ["quiz-attempts", quiz.id],
    queryFn: () => getQuizAttemptsFn({ data: { quizId: quiz.id } }),
    staleTime: 0,
  });
  return (
    <Modal title={`Results: ${quiz.title}`} onClose={onClose}>
      {!attempts.data?.length ? (
        <ListState query={attempts} empty="No student has taken this quiz yet." />
      ) : (
        <ul className="divide-y divide-border">
          {attempts.data.map((a) => (
            <li key={a.studentId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-academy-navy">
                  {a.studentName} {a.rollNo ? `(${a.rollNo})` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {a.submittedAt ? formatDateTimePK(a.submittedAt) : "Opened, not handed in"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-sm font-bold">{a.score === null ? "—" : `${a.score} / ${a.totalMarks}`}</p>
                <button
                  type="button"
                  disabled={allowingId === a.studentId}
                  className={plainBtn}
                  onClick={async () => {
                    if (!window.confirm(`Let ${a.studentName} take this quiz again? The present result is deleted.`)) return;
                    setAllowingId(a.studentId);
                    await save(
                      () => allowQuizAgainFn({ data: { quizId: quiz.id, studentId: a.studentId } }),
                      "The student can take the quiz again.",
                      "This could not be saved.",
                    );
                    await queryClient.invalidateQueries({ queryKey: ["quiz-attempts", quiz.id] });
                    await queryClient.invalidateQueries({ queryKey: ["quizzes"] });
                    setAllowingId(null);
                  }}
                >
                  {allowingId === a.studentId ? "Saving…" : "Allow again"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

const EMPTY = { questionText: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOption: "A" as Option, marks: 1 };

function QuizForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [subjectId, setSubjectId] = useState("");
  const [weekId, setWeekId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [timeLimit, setTimeLimit] = useState("10");
  const [questions, setQuestions] = useState([EMPTY]);
  const [busy, setBusy] = useState(false);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  const edit = (index: number, change: Partial<typeof EMPTY>) =>
    setQuestions((list) => list.map((q, i) => (i === index ? { ...q, ...change } : q)));

  return (
    <form
      className="lms-card space-y-5 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await save(
          () =>
            createQuizFn({
              data: { subjectId: Number(subjectId), weekId: Number(weekId) || null, title, description, timeLimitMinutes: Number(timeLimit), questions },
            }),
          "Quiz published.",
          "The quiz could not be saved.",
        );
        await queryClient.invalidateQueries({ queryKey: ["quizzes"] });
        setBusy(false);
        if (ok) onClose();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject">
          <select required className={inputCls} value={subjectId} onChange={(e) => {
              setSubjectId(e.target.value);
              setWeekId("");
            }}>
            <option value="">Choose a subject</option>
            {subjects.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.className})
              </option>
            ))}
          </select>
        </Field>
        <WeekSelect subjectId={Number(subjectId)} value={weekId} onChange={setWeekId} />
        <Field label="Quiz title">
          <input required maxLength={200} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Time (minutes)">
          <input required type="number" min={1} max={300} className={inputCls} value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} />
        </Field>
        <Field label="Short note (optional)">
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
      {questions.map((q, i) => (
        <fieldset key={i} className="min-w-0 space-y-3 rounded-xl border border-border bg-slate-50/60 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-academy-navy">Question {i + 1}</p>
            {questions.length > 1 && (
              <button
                type="button"
                className={dangerBtn}
                aria-label={`Remove question ${i + 1}`}
                onClick={() => setQuestions((list) => list.filter((_, x) => x !== i))}
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
          <textarea
            required
            rows={2}
            aria-label={`Question ${i + 1}`}
            className={`${inputCls} h-auto py-2`}
            value={q.questionText}
            onChange={(e) => edit(i, { questionText: e.target.value })}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {OPTIONS.map((o) => (
              <input
                key={o}
                required
                maxLength={300}
                placeholder={`Option ${o}`}
                aria-label={`Option ${o} of question ${i + 1}`}
                className={inputCls}
                value={q[`option${o}`]}
                onChange={(e) => edit(i, { [`option${o}`]: e.target.value })}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Correct answer">
              <select className={inputCls} value={q.correctOption} onChange={(e) => edit(i, { correctOption: e.target.value as Option })}>
                {OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    Option {o}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Marks">
              <input required type="number" min={1} max={100} className={inputCls} value={q.marks || ""} onChange={(e) => edit(i, { marks: Number(e.target.value) })} />
            </Field>
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={plainBtn} onClick={() => setQuestions((list) => [...list, EMPTY])}>
          <Plus className="size-4" /> Add question
        </button>
        <div className="flex gap-2">
          <button type="button" className={plainBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={primaryBtn}>
            {busy ? "Saving…" : "Publish"}
          </button>
        </div>
      </div>
    </form>
  );
}
