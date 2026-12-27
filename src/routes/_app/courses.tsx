import { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FileText,
  Lock,
  PlayCircle,
  Plus,
  Shield,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createLessonFn,
  deleteLessonFn,
  getLessonsFn,
  getSubjectsFn,
  submitAssignmentFn,
  toggleLessonCompleteFn,
} from "@/lib/lms-fns";
import { cn, formatDateTimePK } from "@/lib/utils";
import type { LessonItem, SubjectItem } from "@/lib/types";

export const Route = createFileRoute("/_app/courses")({
  component: CoursesPage,
});

// Minimal YouTube IFrame API types for auto-completion tracking
declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onStateChange?: (event: { data: number }) => void;
          };
        },
      ) => { destroy: () => void };
      PlayerState?: { ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function CoursesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const canManage = user.role === "admin" || user.role === "teacher";

  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [showInlineNotes, setShowInlineNotes] = useState(false);

  // Add Lecture + optional inline assignment form
  const [chapterTitle, setChapterTitle] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [notesUrl, setNotesUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [inlineAssTitle, setInlineAssTitle] = useState("");
  const [inlineAssInstructions, setInlineAssInstructions] = useState("");
  const [inlineAssMaxMarks, setInlineAssMaxMarks] = useState("20");

  // Below-video assignment upload state (students stay INSIDE the LMS!)
  const [answerText, setAnswerText] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<{ destroy: () => void } | null>(null);

  const { data: subjects = [], isLoading: loadingSubjects } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => getSubjectsFn(),
  });

  const activeSubject: SubjectItem | null = useMemo(() => {
    if (!subjects.length) return null;
    return subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0] ?? null;
  }, [subjects, selectedSubjectId]);

  const subjectLocked = user.role === "student" && activeSubject?.hasAccess === false;

  const { data: lessons = [], isLoading: loadingLessons } = useQuery({
    queryKey: ["lessons", activeSubject?.id],
    queryFn: () => getLessonsFn({ data: { subjectId: activeSubject!.id } }),
    enabled: Boolean(activeSubject?.id && !subjectLocked),
  });

  const chapters = useMemo(() => {
    const map = new Map<string, LessonItem[]>();
    for (const l of lessons) {
      const list = map.get(l.chapterTitle) ?? [];
      list.push(l);
      map.set(l.chapterTitle, list);
    }
    return Array.from(map.entries());
  }, [lessons]);

  const currentLesson =
    activeLesson && lessons.some((l) => l.id === activeLesson.id)
      ? lessons.find((l) => l.id === activeLesson.id) ?? null
      : lessons[0] ?? null;

  // Auto-mark lesson COMPLETED when student finishes watching the YouTube video!
  useEffect(() => {
    if (!currentLesson || currentLesson.videoProvider !== "youtube" || !currentLesson.youtubeId) {
      return;
    }

    let cancelled = false;

    function mountPlayer() {
      if (cancelled || !ytHostRef.current || !window.YT?.Player || !currentLesson?.youtubeId) return;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore cleanup errors
        }
      }
      ytHostRef.current.innerHTML = "";
      const inner = document.createElement("div");
      ytHostRef.current.appendChild(inner);

      ytPlayerRef.current = new window.YT.Player(inner, {
        videoId: currentLesson.youtubeId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          fs: 1,
          playsinline: 1,
        },
        events: {
          onStateChange: async (event: { data: number }) => {
            // YT.PlayerState.ENDED === 0
            if (event.data === 0 && user.role === "student" && !currentLesson.completed) {
              try {
                await toggleLessonCompleteFn({
                  data: { lessonId: currentLesson.id, completed: true, watchPercent: 100 },
                });
                toast.success("Video complete! Status automatically updated to Completed.");
                await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject?.id] });
                await queryClient.invalidateQueries({ queryKey: ["subjects"] });
              } catch {
                // ignore network blip
              }
            }
          },
        },
      });
    }

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        mountPlayer();
      };
      if (!document.getElementById("yt-iframe-api")) {
        const script = document.createElement("script");
        script.id = "yt-iframe-api";
        script.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [currentLesson?.id, currentLesson?.youtubeId, user.role, activeSubject?.id]);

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
          inlineAssignmentTitle: inlineAssTitle || undefined,
          inlineAssignmentInstructions: inlineAssInstructions || undefined,
          inlineAssignmentMaxMarks: Number(inlineAssMaxMarks || 20),
        },
      });
      toast.success("Lecture saved!");
      setChapterTitle("");
      setTitle("");
      setDescription("");
      setVideoUrl("");
      setNotesUrl("");
      setInlineAssTitle("");
      setInlineAssInstructions("");
      setShowAddLesson(false);
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject.id] });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not add lecture.");
    }
  }

  async function handleManualComplete(lesson: LessonItem) {
    try {
      await toggleLessonCompleteFn({
        data: { lessonId: lesson.id, completed: !lesson.completed, watchPercent: 100 },
      });
      toast.success(lesson.completed ? "Marked incomplete" : "Marked Completed!");
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject?.id] });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not update progress.");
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

  async function handleInlineAssignmentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentLesson?.assignment) return;
    if (!uploadFile && !answerText.trim()) {
      toast.error("Please upload a file or write your answer.");
      return;
    }
    setUploading(true);
    try {
      let fileData: string | null = null;
      let fileName: string | null = null;
      let fileMime: string | null = null;

      if (uploadFile) {
        if (uploadFile.size > 4 * 1024 * 1024) {
          toast.error("File size must be under 4 MB.");
          return;
        }
        fileData = await fileToDataUrl(uploadFile);
        fileName = uploadFile.name;
        fileMime = uploadFile.type || "application/octet-stream";
      }

      await submitAssignmentFn({
        data: {
          assignmentId: currentLesson.assignment.id,
          answerText,
          fileData,
          fileName,
          fileMime,
        },
      });
      toast.success("Assignment uploaded successfully inside LMS!");
      setAnswerText("");
      setUploadFile(null);
      await queryClient.invalidateQueries({ queryKey: ["lessons", activeSubject?.id] });
    } catch {
      toast.error("Could not upload assignment.");
    } finally {
      setUploading(false);
    }
  }

  const inlineAss = currentLesson?.assignment ?? null;
  const inlineSub = inlineAss?.mySubmission ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
            Courses, Lectures &amp; Practice
          </h1>
          <p className="text-sm text-muted-foreground">
            Watch protected lectures, auto-track completion, upload assignments &amp; view results — all inside the LMS.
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
          No subjects available yet.
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {subjects.map((s) => {
              const active = s.id === activeSubject?.id;
              const locked = user.role === "student" && s.hasAccess === false;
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
                    setShowInlineNotes(false);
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
                    {locked ? (
                      <Lock className={cn("w-4 h-4", active ? "text-amber-300" : "text-rose-500")} />
                    ) : (
                      <BookOpen className={cn("w-4 h-4", active ? "text-amber-300" : "text-academy-blue")} />
                    )}
                  </div>
                  <p className="font-display font-bold text-base mt-2 truncate">{s.name}</p>
                  <p className={cn("text-xs truncate", active ? "text-blue-100/80" : "text-muted-foreground")}>
                    {locked ? "Payment Required" : `${s.className} • ${s.lessonCount ?? 0} lessons`}
                  </p>
                  {pct !== null && !locked && (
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
                Add Protected Lecture to {activeSubject.name}
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <input
                  required
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="Chapter Title (e.g. Week 1: Fundamentals)"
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
                  placeholder="Unlisted YouTube / Vimeo URL (Hidden from students)"
                  className="h-10 rounded-xl border border-input px-3 text-sm"
                />
                <input
                  value={notesUrl}
                  onChange={(e) => setNotesUrl(e.target.value)}
                  placeholder="PDF Notes / Google Drive Link (Viewed in LMS)"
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

              <div className="pt-3 border-t border-border space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-academy-royal">
                  Optional: Inline Assignment (Appears directly below the video)
                </p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    value={inlineAssTitle}
                    onChange={(e) => setInlineAssTitle(e.target.value)}
                    placeholder="Assignment Title"
                    className="h-10 rounded-xl border border-input px-3 text-sm sm:col-span-2"
                  />
                  <input
                    type="number"
                    min={1}
                    value={inlineAssMaxMarks}
                    onChange={(e) => setInlineAssMaxMarks(e.target.value)}
                    placeholder="Max Marks"
                    className="h-10 rounded-xl border border-input px-3 text-sm"
                  />
                  <input
                    value={inlineAssInstructions}
                    onChange={(e) => setInlineAssInstructions(e.target.value)}
                    placeholder="Assignment instructions..."
                    className="h-10 rounded-xl border border-input px-3 text-sm sm:col-span-3"
                  />
                </div>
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

          {/* Locked Batch Gate */}
          {subjectLocked ? (
            <div className="lms-card p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="font-display text-2xl font-bold text-academy-navy">
                Batch Enrollment Required
              </h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                {activeSubject?.accessReason ||
                  "Complete online payment for an active batch to unlock these video lectures and assignments."}
              </p>
              <Link
                to="/batches"
                className="inline-flex items-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-6 py-3 text-sm font-semibold transition"
              >
                Go to Batches &amp; Pay Online
              </Link>
            </div>
          ) : (
            /* Player + Below-Video Assignment + Chapter Curriculum */
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-5">
                {currentLesson ? (
                  <>
                    {/* Protected Video Player */}
                    <div
                      className="lms-card overflow-hidden select-none"
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      <div className="relative aspect-video bg-slate-950 overflow-hidden">
                        {currentLesson.videoProvider === "youtube" && currentLesson.youtubeId ? (
                          <div ref={ytHostRef} className="w-full h-full [&_iframe]:w-full [&_iframe]:h-full" />
                        ) : currentLesson.embedUrl ? (
                          <iframe
                            src={currentLesson.embedUrl}
                            title={currentLesson.title}
                            className="w-full h-full"
                            allow="autoplay; encrypted-media; fullscreen"
                            allowFullScreen
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-academy-navy to-academy-navy-light text-white flex flex-col items-center justify-center p-6 text-center">
                            <PlayCircle className="w-14 h-14 text-amber-300 mb-3" />
                            <p className="font-display text-lg font-bold">{currentLesson.title}</p>
                            <p className="text-xs text-blue-100/80 mt-1">
                              No video attached. Open notes below.
                            </p>
                          </div>
                        )}

                        {/* Top shield: blocks clicking YouTube title/share/watch-later */}
                        {currentLesson.videoProvider === "youtube" && (
                          <>
                            <div
                              className="absolute top-0 left-0 right-0 h-14 z-10 pointer-events-auto"
                              onContextMenu={(e) => e.preventDefault()}
                              title="Protected LMS Player"
                            />
                            {/* Bottom-right shield: blocks clicking YouTube logo to leave LMS */}
                            <div
                              className="absolute bottom-0 right-0 w-36 h-12 z-10 pointer-events-auto"
                              onContextMenu={(e) => e.preventDefault()}
                            />
                          </>
                        )}

                        {/* Dynamic Anti-Leak Watermark (Name + Roll No) */}
                        <div className="pointer-events-none absolute top-16 right-4 z-20 rounded-md bg-black/35 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/60 backdrop-blur-[1px]">
                          {user.name} {user.rollNo ? `• ${user.rollNo}` : `• ${user.email}`}
                        </div>
                      </div>

                      <div className="p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-semibold text-academy-gold uppercase tracking-wide">
                                {currentLesson.chapterTitle}
                              </p>
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                <Shield className="w-3 h-3 text-emerald-600" /> Protected Stream
                              </span>
                            </div>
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
                              onClick={() => handleManualComplete(currentLesson)}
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

                        {/* In-LMS Notes Toggle (NO leaving to YouTube or external tabs!) */}
                        {currentLesson.notesPreviewUrl && (
                          <div className="pt-2 border-t border-border space-y-3">
                            <button
                              type="button"
                              onClick={() => setShowInlineNotes((v) => !v)}
                              className="inline-flex items-center gap-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-4 py-2 text-xs font-semibold transition cursor-pointer"
                            >
                              <FileText className="w-4 h-4" />
                              {showInlineNotes ? "Hide Lecture Notes" : "View Lecture Notes Inside LMS"}
                            </button>
                            {showInlineNotes && (
                              <div className="rounded-xl border border-border overflow-hidden h-[460px] bg-slate-50">
                                <iframe
                                  src={currentLesson.notesPreviewUrl}
                                  title="Lecture Notes"
                                  className="w-full h-full"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* BELOW-VIDEO INLINE ASSIGNMENT UPLOAD & RESULT (DigiSkills Style!) */}
                    {inlineAss && (
                      <div className="lms-card p-6 space-y-4 border-l-4 border-l-academy-gold">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wide text-academy-gold flex items-center gap-1.5">
                              <ClipboardCheck className="w-4 h-4" />
                              Lesson Assignment (Submit Below)
                            </p>
                            <h3 className="font-display text-lg font-bold text-academy-navy mt-1">
                              {inlineAss.title}
                            </h3>
                            <p className="text-sm text-muted-foreground mt-1">{inlineAss.instructions}</p>
                          </div>
                          <span className="rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">
                            {inlineAss.maxMarks} Marks
                          </span>
                        </div>

                        <p className="text-xs text-slate-500">
                          Due Date: {formatDateTimePK(inlineAss.dueDate)}
                        </p>

                        {/* Result Card shown directly below video when graded */}
                        {inlineSub && (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                {inlineSub.status === "graded"
                                  ? `Result: ${inlineSub.marksObtained} / ${inlineAss.maxMarks} Marks`
                                  : "Assignment Submitted — Awaiting Teacher Grading"}
                              </p>
                              <span className="text-[11px] text-emerald-700">
                                {formatDateTimePK(inlineSub.submittedAt)}
                              </span>
                            </div>
                            {inlineSub.submissionFileName && (
                              <p className="text-xs text-emerald-700">
                                Uploaded file: <strong>{inlineSub.submissionFileName}</strong>
                              </p>
                            )}
                            {inlineSub.feedback && (
                              <p className="text-xs text-emerald-900 pt-1">
                                <strong>Teacher Feedback:</strong> {inlineSub.feedback}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Direct Upload Form inside LMS */}
                        {user.role === "student" && inlineSub?.status !== "graded" && (
                          <form onSubmit={handleInlineAssignmentSubmit} className="space-y-3 pt-2 border-t border-border">
                            <textarea
                              rows={3}
                              value={answerText}
                              onChange={(e) => setAnswerText(e.target.value)}
                              placeholder="Write your answer or notes here (optional if uploading a file)..."
                              className="w-full rounded-xl border border-input p-3 text-sm"
                            />
                            <div className="flex flex-wrap items-center gap-3">
                              <label className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-border hover:border-academy-royal/50 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-academy-navy cursor-pointer">
                                <Upload className="w-4 h-4 text-academy-blue" />
                                {uploadFile ? uploadFile.name : "Upload Assignment File (PDF/DOC/Image)"}
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,image/*"
                                  className="hidden"
                                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                                />
                              </label>
                              <button
                                type="submit"
                                disabled={uploading}
                                className="rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {uploading ? "Uploading…" : inlineSub ? "Update Submission" : "Submit Assignment"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="lms-card p-10 text-center text-sm text-muted-foreground">
                    {loadingLessons ? "Loading lectures…" : "No lectures uploaded for this subject yet."}
                  </div>
                )}
              </div>

              {/* Right Sidebar: Chapter Curriculum */}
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
                                  onClick={() => {
                                    setActiveLesson(lesson);
                                    setShowInlineNotes(false);
                                  }}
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
                                      {lesson.completed ? "Completed" : lesson.durationMinutes > 0 ? `${lesson.durationMinutes} min` : "Video"}
                                      {lesson.assignment ? " • Assignment" : ""}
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
          )}
        </>
      )}
    </div>
  );
}
