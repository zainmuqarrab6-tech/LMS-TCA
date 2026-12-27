import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  PlayCircle,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createLessonFn,
  deleteLessonFn,
  getLessonsFn,
  getSubjectsFn,
  toggleLessonCompleteFn,
} from "@/lib/lms-fns";
import { cn, toVideoEmbedUrl } from "@/lib/utils";
import type { LessonItem, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/courses")({
  component: CoursesPage,
});

function CoursesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";

  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [showAddLesson, setShowAddLesson] = useState(false);

  const [chapterTitle, setChapterTitle] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [notesUrl, setNotesUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");

  const { data: subjects = [], isLoading: loadingSubjects } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
  });

  const activeSubject: SubjectItem | null = useMemo(() => {
    if (!subjects.length) return null;
    return subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0] ?? null;
  }, [subjects, selectedSubjectId]);

  const { data: lessons = [], isLoading: loadingLessons } = useQuery({
    queryKey: ["lessons", activeSubject?.id],
    queryFn: () => getLessonsFn({ data: { subjectId: activeSubject!.id } }),
    enabled: Boolean(activeSubject?.id),
  });

  // Group lessons by chapter title
  const chapters = useMemo(() => {
    const map = new Map<string, LessonItem[]>();
    for (const l of lessons) {
      const list = map.get(l.chapterTitle) ?? [];
      list.push(l);
      map.set(l.chapterTitle, list);
    }
    return Array.from(map.entries());
  }, [lessons]);

  const currentLesson = activeLesson && lessons.some((l) => l.id === activeLesson.id)
    ? activeLesson
    : lessons[0] ?? null;

  const embedUrl = toVideoEmbedUrl(currentLesson?.videoUrl);

  async function handleAddLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSubject) return;
    try {
      await createLessonFn({
        data: {
          subjectId: activeSubject.id,
          chapterTitle,
          title,
          description,
          videoUrl,
          notesUrl,
          durationMinutes: Number(durationMinutes || 0),
          sortOrder: lessons.length + 1,
        },
      });
      toast.success("Lecture added successfully!");
      setChapterTitle("");
      setTitle("");
      setDescription("");
      setVideoUrl("");
      setNotesUrl("");
      setShowAddLesson(false);
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject.id] });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not add lecture. Please check fields.");
    }
  }

  async function handleToggleComplete(lesson: LessonItem) {
    try {
      await toggleLessonCompleteFn({
        data: { lessonId: lesson.id, completed: !lesson.completed },
      });
      toast.success(lesson.completed ? "Marked as incomplete" : "Lesson completed!");
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject?.id] });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not update lesson progress.");
    }
  }

  async function handleDeleteLesson(id: number) {
    if (!activeSubject) return;
    try {
      await deleteLessonFn({ data: { id } });
      toast.success("Lecture deleted.");
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject.id] });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not delete lecture.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Courses, Lectures &amp; Notes
          </h1>
          <p className="text-sm text-muted-foreground">
            Stream unlisted YouTube/Vimeo lectures and open Google Drive / PDF chapter notes.
          </p>
        </div>
        {canManage && activeSubject && (
          <button
            type="button"
            onClick={() => setShowAddLesson((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-4 py-2.5 text-sm font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Lecture
          </button>
        )}
      </div>

      {/* Subject Pills */}
      {loadingSubjects ? (
        <div className="lms-card p-6 text-sm text-muted-foreground">Loading subjects…</div>
      ) : subjects.length === 0 ? (
        <div className="lms-card p-8 text-center text-sm text-muted-foreground">
          No subjects assigned yet. Ask Admin to create classes &amp; subjects in Admin Setup.
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {subjects.map((s) => {
              const active = s.id === activeSubject?.id;
              const pct =
                user.role === "student" && (s.lessonCount ?? 0) > 0
                  ? Math.round(((s.completedCount ?? 0) / (s.lessonCount ?? 1)) * 100)
                  : null;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(s.id);
                    setActiveLesson(null);
                  }}
                  className={cn(
                    "text-left rounded-2xl p-4 border transition cursor-pointer",
                    active
                      ? "bg-academy-navy text-white border-academy-navy shadow-md"
                      : "bg-white border-border hover:border-academy-royal/40",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-[11px] font-bold px-2 py-0.5 rounded-full",
                        active ? "bg-amber-400/20 text-amber-200" : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {s.stream} • {s.code}
                    </span>
                    <BookOpen className={cn("w-4 h-4", active ? "text-amber-300" : "text-academy-blue")} />
                  </div>
                  <p className="font-display font-bold text-base mt-2 truncate">{s.name}</p>
                  <p className={cn("text-xs truncate", active ? "text-blue-100/80" : "text-muted-foreground")}>
                    {s.className} • {s.lessonCount ?? 0} lessons
                  </p>
                  {pct !== null && (
                    <div className="mt-3">
                      <div className={cn("h-1.5 rounded-full overflow-hidden", active ? "bg-white/20" : "bg-slate-200")}>
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <p className={cn("text-[11px] mt-1", active ? "text-blue-100" : "text-muted-foreground")}>
                        {pct}% complete
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Add Lecture Form (Teacher / Admin) */}
          {showAddLesson && activeSubject && canManage && (
            <form onSubmit={handleAddLesson} className="lms-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-academy-navy">
                Add Lecture to {activeSubject.name}
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <input
                  required
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="Chapter Title (e.g. Chapter 1: Cell Structure)"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Lecture Title"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="YouTube / Vimeo Unlisted URL"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  value={notesUrl}
                  onChange={(e) => setNotesUrl(e.target.value)}
                  placeholder="PDF Notes / Google Drive Link"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  placeholder="Duration (minutes)"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary / key topics"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddLesson(false)}
                  className="rounded-xl border border-border px-4 py-2 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-academy-navy text-white px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  Save Lecture
                </button>
              </div>
            </form>
          )}

          {/* Player + Chapter List */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {currentLesson ? (
                <div className="lms-card overflow-hidden">
                  {embedUrl ? (
                    <div className="aspect-video bg-slate-950">
                      <iframe
                        src={embedUrl}
                        title={currentLesson.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <div className="aspect-video bg-gradient-to-br from-academy-navy to-academy-navy-light text-white flex flex-col items-center justify-center p-6 text-center">
                      <PlayCircle className="w-14 h-14 text-amber-300 mb-3" />
                      <p className="font-display text-lg font-bold">{currentLesson.title}</p>
                      <p className="text-xs text-blue-100/80 mt-1">
                        No embeddable video link attached. Check notes below.
                      </p>
                    </div>
                  )}

                  <div className="p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-academy-gold uppercase tracking-wide">
                          {currentLesson.chapterTitle}
                        </p>
                        <h2 className="font-display text-xl font-bold text-academy-navy mt-1">
                          {currentLesson.title}
                        </h2>
                        {currentLesson.description && (
                          <p className="text-sm text-muted-foreground mt-2">{currentLesson.description}</p>
                        )}
                      </div>

                      {user.role === "student" && (
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(currentLesson)}
                          className={cn(
                            "shrink-0 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition cursor-pointer",
                            currentLesson.completed
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-white text-academy-navy border-border hover:bg-accent",
                          )}
                        >
                          {currentLesson.completed ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                          {currentLesson.completed ? "Completed" : "Mark Complete"}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2 border-t border-border">
                      {currentLesson.notesUrl && (
                        <a
                          href={currentLesson.notesUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-4 py-2 text-xs font-semibold transition"
                        >
                          <FileText className="w-4 h-4" />
                          Open PDF / Drive Notes
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {currentLesson.videoUrl && (
                        <a
                          href={currentLesson.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 text-xs font-semibold transition"
                        >
                          Open Video Link
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="lms-card p-10 text-center text-sm text-muted-foreground">
                  {loadingLessons ? "Loading lectures…" : "No lectures uploaded for this subject yet."}
                </div>
              )}
            </div>

            <div className="lms-card p-5 space-y-4 h-fit">
              <h3 className="font-display font-bold text-base text-academy-navy">
                Chapter Curriculum ({lessons.length})
              </h3>
              {chapters.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chapters will appear here once added.</p>
              ) : (
                <div className="space-y-4">
                  {chapters.map(([chapter, items]) => (
                    <div key={chapter} className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {chapter}
                      </p>
                      <div className="space-y-1.5">
                        {items.map((lesson) => {
                          const selected = lesson.id === currentLesson?.id;
                          return (
                            <div
                              key={lesson.id}
                              className={cn(
                                "rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition",
                                selected
                                  ? "border-academy-royal bg-blue-50/70"
                                  : "border-border hover:bg-slate-50",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setActiveLesson(lesson)}
                                className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                              >
                                {lesson.completed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <PlayCircle className="w-4 h-4 text-academy-blue shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-academy-navy truncate">
                                    {lesson.title}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {lesson.durationMinutes > 0 ? `${lesson.durationMinutes} min` : "Video / Notes"}
                                  </p>
                                </div>
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLesson(lesson.id)}
                                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                                  title="Delete lecture"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
