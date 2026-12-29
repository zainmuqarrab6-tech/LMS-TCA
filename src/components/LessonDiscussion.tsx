import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, GraduationCap, MessageSquare, Plus, Send, User } from "lucide-react";
import { Field, ListState, areaCls, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { createDoubtThreadFn, getLessonDiscussionsFn, replyDoubtThreadFn } from "@/lib/portal-fns";
import { cn, formatDateTimePK } from "@/lib/utils";
import type { LessonDiscussionItem, SessionUser } from "@/lib/types";

export function LessonDiscussion({
  lessonId,
  subjectId,
  user,
}: {
  lessonId: number;
  subjectId: number;
  user: SessionUser;
}) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const discussions = useQuery({
    queryKey: ["lesson-discussions", lessonId],
    queryFn: () => getLessonDiscussionsFn({ data: { lessonId } }),
    refetchInterval: 30_000,
  });

  const threads = discussions.data ?? [];
  const canAsk = user.role === "student";

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setBusy(true);
    const ok = await save(
      () => createDoubtThreadFn({ data: { subjectId, lessonId, title, message } }),
      "Your question has been posted under this lecture.",
      "Your question could not be posted.",
    );
    if (ok) {
      setTitle("");
      setMessage("");
      setAsking(false);
      await queryClient.invalidateQueries({ queryKey: ["lesson-discussions", lessonId] });
      await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
    }
    setBusy(false);
  }

  return (
    <section className="lms-card space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-academy-navy">
            <MessageSquare className="size-5 shrink-0 text-academy-blue" />
            Lecture Discussion &amp; Q&amp;A
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
              {threads.length}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Ask anything you didn&apos;t understand in this video — fellow students who know the answer and teachers can
            both reply.
          </p>
        </div>
        {canAsk && !asking && (
          <button type="button" className={primaryBtn} onClick={() => setAsking(true)}>
            <Plus className="size-4" /> Ask a Question
          </button>
        )}
      </div>

      {canAsk && asking && (
        <form onSubmit={handleAsk} className="space-y-3 rounded-xl border border-academy-royal/25 bg-blue-50/40 p-4">
          <Field label="Question Title">
            <input
              required
              maxLength={200}
              placeholder="e.g. How do we adjust the brush angle in this step?"
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label="Details (what part of the video is confusing?)">
            <textarea
              required
              rows={3}
              maxLength={5000}
              placeholder="Explain your question clearly so classmates and teachers can help..."
              className={areaCls}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={plainBtn} onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primaryBtn}>
              <Send className="size-4" /> {busy ? "Posting…" : "Post Question"}
            </button>
          </div>
        </form>
      )}

      {threads.length === 0 ? (
        <ListState
          query={discussions}
          empty="No questions on this lecture yet. Be the first to ask if anything is unclear!"
        />
      ) : (
        <div className="space-y-4">
          {threads.map((thread) => (
            <DiscussionThread key={thread.id} thread={thread} lessonId={lessonId} user={user} />
          ))}
        </div>
      )}
    </section>
  );
}

function DiscussionThread({
  thread,
  lessonId,
  user,
}: {
  thread: LessonDiscussionItem;
  lessonId: number;
  user: SessionUser;
}) {
  const queryClient = useQueryClient();
  const [replyOpen, setReplyOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const isStaff = user.role === "admin" || user.role === "teacher";
  const canReply = user.role !== "parent";
  const [firstMessage, ...replies] = thread.messages;

  async function sendReply(resolve: boolean) {
    if (!reply.trim()) return;
    setBusy(true);
    const ok = await save(
      () => replyDoubtThreadFn({ data: { threadId: thread.id, message: reply, resolve } }),
      resolve ? "Answer posted and marked as Answered." : "Your reply has been posted.",
      "Your reply could not be posted.",
    );
    if (ok) {
      setReply("");
      setReplyOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["lesson-discussions", lessonId] });
      await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
    }
    setBusy(false);
  }

  return (
    <article className="space-y-3 rounded-2xl border border-border bg-white p-4">
      {/* Question Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-semibold text-academy-navy">
              <User className="size-3.5 text-academy-blue" /> {thread.studentName}
            </span>
            <span>• {formatDateTimePK(thread.createdAt)}</span>
          </div>
          <h4 className="break-words font-display text-base font-bold text-academy-navy">{thread.title}</h4>
          {firstMessage && (
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
              {firstMessage.message}
            </p>
          )}
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
            thread.status === "resolved"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-amber-50 text-amber-800 border border-amber-200",
          )}
        >
          {thread.status === "resolved" && <CheckCircle2 className="size-3.5" />}
          {thread.status === "resolved" ? "Answered" : "Open"}
        </span>
      </div>

      {/* Replies from fellow students and teachers */}
      {replies.length > 0 && (
        <div className="space-y-2.5 border-l-2 border-slate-200 pl-3.5 sm:pl-4">
          {replies.map((m) => {
            const fromTeacher = m.senderRole === "teacher" || m.senderRole === "admin";
            const isAsker = m.senderId === thread.studentId;
            return (
              <div
                key={m.id}
                className={cn(
                  "rounded-xl border p-3 text-sm",
                  fromTeacher
                    ? "border-blue-200 bg-blue-50/70"
                    : "border-slate-200 bg-slate-50/80",
                )}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-academy-navy">{m.senderName}</span>
                  {fromTeacher ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-academy-navy px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <GraduationCap className="size-3" />
                      {m.senderRole === "admin" ? "Official / Admin Answer" : "Teacher Answer"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {isAsker ? "Student (Asked)" : "Fellow Student"}
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground">{formatDateTimePK(m.createdAt)}</span>
                </div>
                <p className="whitespace-pre-line break-words leading-relaxed text-slate-800">{m.message}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Reply Actions */}
      {canReply && (
        <div className="pt-1">
          {!replyOpen ? (
            <button
              type="button"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-academy-navy hover:bg-slate-50"
              onClick={() => setReplyOpen(true)}
            >
              <Send className="size-3.5" />
              {isStaff ? "Write Teacher Answer" : "Reply / Help Answer"}
            </button>
          ) : (
            <form
              className="space-y-2.5 rounded-xl border border-border bg-slate-50/60 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void sendReply(false);
              }}
            >
              <textarea
                rows={2}
                required
                maxLength={5000}
                placeholder={
                  isStaff
                    ? "Write the official explanation or answer..."
                    : "Know the answer? Share it to help your classmate!"
                }
                className={areaCls}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className={plainBtn}
                  onClick={() => {
                    setReplyOpen(false);
                    setReply("");
                  }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy || !reply.trim()} className={plainBtn}>
                  <Send className="size-4" /> Send Reply
                </button>
                {isStaff && thread.status !== "resolved" && (
                  <button
                    type="button"
                    disabled={busy || !reply.trim()}
                    className={primaryBtn}
                    onClick={() => void sendReply(true)}
                  >
                    <CheckCircle2 className="size-4" /> Reply &amp; Mark Answered
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
