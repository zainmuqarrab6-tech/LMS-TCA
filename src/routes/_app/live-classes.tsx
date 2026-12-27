import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Plus, Video } from "lucide-react";
import { createLiveClassFn, getLiveClassesFn } from "@/lib/portal-fns";
import { getSubjectsFn } from "@/lib/lms-fns";
import { formatDateTimePK } from "@/lib/utils";
import type { LiveClassItem } from "@/lib/types";

export const Route = createFileRoute("/_app/live-classes")({
  component: LiveClassesPage,
});

function LiveClassesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";

  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<LiveClassItem["platform"]>("Zoom");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingId, setMeetingId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("45");

  const { data: liveClasses = [], isLoading } = useQuery({
    queryKey: ["live-classes"],
    queryFn: () => getLiveClassesFn(),
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
    enabled: canManage,
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createLiveClassFn({
        data: {
          subjectId: Number(subjectId || subjects[0]?.id),
          title,
          platform,
          meetingUrl,
          meetingId,
          scheduledAt,
          durationMinutes: Number(durationMinutes || 45),
        },
      });
      toast.success("Live class scheduled!");
      setTitle("");
      setMeetingUrl("");
      setMeetingId("");
      setScheduledAt("");
      await queryClient.invalidateQueries({ queryKey: ["live-classes"] });
    } catch {
      toast.error("Could not schedule live class.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
          Live Classes (Zoom / Google Meet)
        </h1>
        <p className="text-sm text-muted-foreground">
          Join upcoming interactive online sessions with faculty.
        </p>
      </div>

      {canManage && (
        <form onSubmit={handleCreate} className="lms-card p-6 grid sm:grid-cols-3 gap-4">
          <select
            value={subjectId || String(subjects[0]?.id ?? "")}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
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
            placeholder="Session Title"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as LiveClassItem["platform"])}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
          >
            <option value="Zoom">Zoom</option>
            <option value="Google Meet">Google Meet</option>
            <option value="Other">Other</option>
          </select>
          <input
            required
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            placeholder="https://zoom.us/j/... or meet.google.com/..."
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            value={meetingId}
            onChange={(e) => setMeetingId(e.target.value)}
            placeholder="Meeting ID / Passcode (optional)"
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <input
            required
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="h-10 rounded-xl border border-input px-3 text-sm"
          />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <input
              type="number"
              min={10}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="w-28 h-10 rounded-xl border border-input px-3 text-sm"
              placeholder="Minutes"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-academy-navy text-white px-5 h-10 text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Schedule Class
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">Loading…</div>
      ) : liveClasses.length === 0 ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">
          No live classes scheduled yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {liveClasses.map((lc) => (
            <div key={lc.id} className="lms-card p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 text-sky-700 px-2.5 py-0.5 text-[11px] font-bold">
                  <Video className="w-3 h-3" /> {lc.platform}
                </span>
                <h3 className="font-display font-bold text-lg text-academy-navy">{lc.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {lc.subjectName} • {lc.className}
                </p>
                <p className="text-xs text-slate-600">By {lc.teacherName}</p>
                <p className="text-xs font-semibold text-academy-royal pt-1">
                  {formatDateTimePK(lc.scheduledAt)} ({lc.durationMinutes} min)
                </p>
                {lc.meetingId && (
                  <p className="text-[11px] text-muted-foreground">Meeting ID: {lc.meetingId}</p>
                )}
              </div>
              <a
                href={lc.meetingUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white py-2.5 text-xs font-semibold transition"
              >
                Join Live Session <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
