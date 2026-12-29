import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, Send } from "lucide-react";
import { Field, ListState, PageTitle, areaCls, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getSubjectsFn } from "@/lib/lms-fns";
import { createDoubtThreadFn, getDoubtMessagesFn, getDoubtThreadsFn, replyDoubtThreadFn } from "@/lib/portal-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { DoubtThreadItem } from "@/lib/types";

export const Route = createFileRoute("/_app/doubts")({
  component: DoubtsPage,
});

function DoubtsPage() {
  const { user } = Route.useRouteContext();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const threads = useQuery({ queryKey: ["doubt-threads"], queryFn: () => getDoubtThreadsFn(), refetchInterval: 60_000 });
  const active = threads.data?.find((t) => t.id === selectedId) ?? threads.data?.[0];

  return (
    <div className="space-y-6">
      <PageTitle title="Questions" note="Students ask, teachers answer.">
        {user.role === "student" && !asking && (
          <button type="button" className={primaryBtn} onClick={() => setAsking(true)}>
            <Plus className="size-4" /> Ask a question
          </button>
        )}
      </PageTitle>
      {asking && (
        <AskForm
          onClose={(id) => {
            setAsking(false);
            if (id) setSelectedId(id);
          }}
        />
      )}
      {!active ? (
        <div className="lms-card">
          <ListState query={threads} empty="No questions yet." />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lms-card h-fit max-h-72 space-y-2 overflow-y-auto p-3 lg:max-h-[70dvh]">
            {threads.data?.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === active.id}
                onClick={() => setSelectedId(t.id)}
                className={`w-full cursor-pointer rounded-xl border p-3 text-left ${t.id === active.id ? "border-academy-royal bg-blue-50/70" : "border-border hover:bg-slate-50"}`}
              >
                <span className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase text-academy-royal">
                  {t.subjectName}
                  {t.status === "resolved" && <CheckCircle2 className="size-4 text-emerald-600" aria-label="Answered" />}
                </span>
                <span className="mt-1 line-clamp-2 block break-words text-sm font-semibold text-academy-navy">{t.title}</span>
                {t.lessonTitle && (
                  <span className="mt-1 inline-block max-w-full truncate rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-academy-royal">
                    Lecture: {t.lessonTitle}
                  </span>
                )}
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t.studentName}, {t.messageCount} messages
                </span>
              </button>
            ))}
          </div>
          <Thread key={active.id} thread={active} />
        </div>
      )}
    </div>
  );
}

function Thread({ thread }: { thread: DoubtThreadItem }) {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const isStaff = user.role === "admin" || user.role === "teacher";
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const messages = useQuery({
    queryKey: ["doubt-messages", thread.id],
    queryFn: () => getDoubtMessagesFn({ data: { threadId: thread.id } }),
    refetchInterval: 20_000,
  });

  async function send(resolve: boolean) {
    if (!reply.trim()) return;
    setBusy(true);
    const ok = await save(
      () => replyDoubtThreadFn({ data: { threadId: thread.id, message: reply, resolve } }),
      null,
      "Your reply could not be sent.",
    );
    if (ok) setReply("");
    await queryClient.invalidateQueries({ queryKey: ["doubt-messages", thread.id] });
    await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
    setBusy(false);
  }

  return (
    <section className="lms-card flex min-w-0 flex-col p-4 lg:col-span-2">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-academy-royal">
            {thread.subjectName}
            {thread.lessonTitle ? ` • Lecture: ${thread.lessonTitle}` : ""}
          </p>
          <h2 className="break-words font-display text-lg font-bold text-academy-navy">{thread.title}</h2>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${thread.status === "resolved" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
        >
          {thread.status === "resolved" ? "Answered" : "Open"}
        </span>
      </div>
      {!messages.data ? (
        <ListState query={messages} empty="" />
      ) : (
        <div className="space-y-3 py-4">
          {messages.data.map((m) => {
            const mine = m.senderId === user.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${mine ? "bg-academy-navy text-white" : "bg-slate-100 text-slate-800"}`}>
                  <p className={`mb-1 text-[11px] font-bold ${mine ? "text-amber-300" : "text-academy-royal"}`}>
                    {m.senderName}
                    {m.senderRole !== "student" && ` (${m.senderRole})`}
                  </p>
                  <p className="whitespace-pre-line break-words leading-relaxed">{m.message}</p>
                  <p className={`mt-1 text-[11px] ${mine ? "text-blue-200" : "text-slate-500"}`}>{formatDateTimePK(m.createdAt)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {user.role !== "parent" && (
        <form
          className="flex flex-wrap gap-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(false);
          }}
        >
          <textarea
            rows={2}
            aria-label="Your reply"
            placeholder="Write a reply"
            className={`${areaCls} min-h-16`}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
          <button type="submit" disabled={busy || !reply.trim()} className={primaryBtn}>
            <Send className="size-4" /> Send
          </button>
          {isStaff && thread.status !== "resolved" && (
            <button type="button" disabled={busy || !reply.trim()} className={plainBtn} onClick={() => void send(true)}>
              Send and mark answered
            </button>
          )}
        </form>
      )}
    </section>
  );
}

function AskForm({ onClose }: { onClose: (id?: number) => void }) {
  const queryClient = useQueryClient();
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => getSubjectsFn() });
  return (
    <form
      className="lms-card space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        let id: number | undefined;
        const ok = await save(
          async () => {
            id = (await createDoubtThreadFn({ data: { subjectId: Number(subjectId), title, message } })).id;
          },
          "Your question is sent.",
          "Your question could not be sent.",
        );
        await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
        setBusy(false);
        if (ok) onClose(id);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Subject">
          <select required className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choose a subject</option>
            {subjects.data
              ?.filter((s) => s.hasAccess)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Topic">
          <input required maxLength={200} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </div>
      <Field label="Your question">
        <textarea required rows={3} className={areaCls} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <button type="button" className={plainBtn} onClick={() => onClose()}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
  );
}
