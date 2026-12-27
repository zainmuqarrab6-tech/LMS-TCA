import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, Pin, Plus } from "lucide-react";
import { createAnnouncementFn, getAnnouncementsFn } from "@/lib/portal-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { AnnouncementItem } from "@/lib/types";

export const Route = createFileRoute("/_app/announcements")({
  component: AnnouncementsPage,
});

function AnnouncementsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canPost = user.role === "admin" || user.role === "teacher";

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<AnnouncementItem["audience"]>("all");
  const [isPinned, setIsPinned] = useState(false);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["announcements"],
    queryFn: () => getAnnouncementsFn(),
  });

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createAnnouncementFn({ data: { title, body, audience, isPinned } });
      toast.success("Announcement posted!");
      setTitle("");
      setBody("");
      setIsPinned(false);
      await queryClient.invalidateQueries({ queryKey: ["announcements"] });
    } catch {
      toast.error("Failed to post announcement.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
          Announcements
        </h1>
        <p className="text-sm text-muted-foreground">
          Important notices, test schedules, holidays, and Academy updates.
        </p>
      </div>

      {canPost && (
        <form onSubmit={handlePost} className="lms-card p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement Title"
              className="sm:col-span-2 h-10 rounded-xl border border-input px-3 text-sm"
            />
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementItem["audience"])}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              <option value="all">Everyone</option>
              <option value="students">Students</option>
              <option value="parents">Parents</option>
              <option value="teachers">Teachers</option>
            </select>
          </div>
          <textarea
            required
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write announcement message..."
            className="w-full rounded-xl border border-input p-3 text-sm"
          />
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="rounded"
              />
              Pin to top
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Post Notice
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">
          <Megaphone className="w-6 h-6 mx-auto mb-1 text-slate-300" />
          No announcements yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div key={a.id} className="lms-card p-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-lg text-academy-navy flex items-center gap-2">
                  {a.isPinned && <Pin className="w-4 h-4 text-academy-gold" />}
                  {a.title}
                </h3>
                <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {a.audience}
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{a.body}</p>
              <p className="text-xs text-muted-foreground pt-2">
                Posted by {a.authorName} • {formatDateTimePK(a.createdAt)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
