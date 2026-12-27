import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MessageSquare, Plus, Send } from "lucide-react";
import {
  createDoubtThreadFn,
  getDoubtMessagesFn,
  getDoubtThreadsFn,
  replyDoubtThreadFn,
} from "@/lib/portal-fns";
import { getSubjectsFn } from "@/lib/lms-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { DoubtThreadItem } from "@/lib/types";

export const Route = createFileRoute("/_app/doubts")({
  component: DoubtsPage,
});

function DoubtsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canPost = user.role !== "parent";

  const [selectedThread, setSelectedThread] = useState<DoubtThreadItem | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [firstMsg, setFirstMsg] = useState("");
  const [replyText, setReplyText] = useState("");

  const { data: threads = [], isLoading } = useQuery({
    queryKey: ["doubt-threads"],
    queryFn: () => getDoubtThreadsFn(),
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
    enabled: canPost,
  });

  const activeThread = selectedThread ?? threads[0] ?? null;

  const { data: messages = [] } = useQuery({
    queryKey: ["doubt-messages", activeThread?.id],
    queryFn: () => getDoubtMessagesFn({ data: { threadId: activeThread!.id } }),
    enabled: Boolean(activeThread?.id),
  });

  async function handleNewThread(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createDoubtThreadFn({
        data: {
          subjectId: Number(subjectId || subjects[0]?.id),
          title,
          message: firstMsg,
        },
      });
      toast.success("Question posted!");
      setTitle("");
      setFirstMsg("");
      setShowNew(false);
      await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
      const created = threads.find((t) => t.id === res.id);
      if (created) setSelectedThread(created);
    } catch {
      toast.error("Could not post question.");
    }
  }

  async function handleReply(e: React.FormEvent, resolve = false) {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    try {
      await replyDoubtThreadFn({
        data: { threadId: activeThread.id, message: replyText, resolve },
      });
      setReplyText("");
      toast.success(resolve ? "Replied & marked resolved!" : "Reply sent!");
      await queryClient.invalidateQueries({ queryKey: ["doubt-messages", activeThread.id] });
      await queryClient.invalidateQueries({ queryKey: ["doubt-threads"] });
    } catch {
      toast.error("Could not send reply.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Doubts &amp; Discussion Chat
          </h1>
          <p className="text-sm text-muted-foreground">
            Ask subject questions directly and get teacher clarifications.
          </p>
        </div>
        {canPost && (
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Ask a Doubt
          </button>
        )}
      </div>

      {showNew && canPost && (
        <form onSubmit={handleNewThread} className="lms-card p-6 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={subjectId || String(subjects[0]?.id ?? "")}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.className})</option>
              ))}
            </select>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Topic / Short Question Title"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
          </div>
          <textarea
            required
            rows={3}
            value={firstMsg}
            onChange={(e) => setFirstMsg(e.target.value)}
            placeholder="Describe your question clearly..."
            className="w-full rounded-xl border border-input p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="rounded-xl border px-4 py-2 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer">Post Question</button>
          </div>
        </form>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lms-card p-4 space-y-2 h-fit">
          <h2 className="font-display font-bold text-sm text-academy-navy px-1">
            Threads ({threads.length})
          </h2>
          {isLoading ? (
            <p className="text-xs text-muted-foreground p-3">Loading…</p>
          ) : threads.length === 0 ? (
            <p className="text-xs text-muted-foreground p-3">No questions posted yet.</p>
          ) : (
            threads.map((t) => {
              const selected = activeThread?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThread(t)}
                  className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                    selected ? "border-academy-royal bg-blue-50/70" : "border-border hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-academy-royal">{t.subjectName}</span>
                    {t.status === "resolved" && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-academy-navy mt-1 line-clamp-2">{t.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {t.studentName} • {t.messageCount} msgs
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-2 lms-card p-6 flex flex-col min-h-[420px]">
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground text-sm">
              <MessageSquare className="w-8 h-8 mb-2 text-slate-300" />
              Select a thread to view messages.
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-border flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-academy-royal">{activeThread.subjectName}</p>
                  <h3 className="font-display font-bold text-lg text-academy-navy">{activeThread.title}</h3>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${
                    activeThread.status === "resolved"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {activeThread.status}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3">
                {messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                          mine ? "bg-academy-navy text-white" : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        <p className={`text-[10px] font-bold uppercase mb-1 ${mine ? "text-amber-300" : "text-academy-royal"}`}>
                          {m.senderName} • {m.senderRole}
                        </p>
                        <p className="leading-relaxed">{m.message}</p>
                        <p className={`text-[10px] mt-1 ${mine ? "text-blue-200" : "text-slate-400"}`}>
                          {formatDateTimePK(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {canPost && (
                <form onSubmit={(e) => handleReply(e, false)} className="pt-3 border-t border-border flex flex-wrap gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your reply..."
                    className="flex-1 min-w-48 h-10 rounded-xl border border-input px-3.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-xl bg-academy-navy text-white px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                  {(user.role === "admin" || user.role === "teacher") && activeThread.status !== "resolved" && (
                    <button
                      type="button"
                      onClick={(e) => handleReply(e, true)}
                      className="h-10 rounded-xl bg-emerald-600 text-white px-4 text-xs font-semibold cursor-pointer"
                    >
                      Send &amp; Resolve
                    </button>
                  )}
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
