import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: { data: number }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState?: { ENDED: number; PLAYING: number; PAUSED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface ProtectedVideoPlayerProps {
  youtubeId: string;
  lessonTitle: string;
  watermarkText: string;
  isCompleted: boolean;
  initialPositionSeconds?: number;
  onSaveProgress?: (progress: {
    positionSeconds: number;
    deltaSeconds: number;
    durationSeconds: number;
  }) => void;
  onComplete: () => void;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

export function ProtectedVideoPlayer({
  youtubeId,
  lessonTitle,
  watermarkText,
  isCompleted,
  initialPositionSeconds = 0,
  onSaveProgress,
  onComplete,
}: ProtectedVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const completedOnceRef = useRef<boolean>(isCompleted);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onSaveProgressRef = useRef(onSaveProgress);
  onSaveProgressRef.current = onSaveProgress;
  const initialPosRef = useRef(initialPositionSeconds);
  const hasResumedRef = useRef(false);
  const pendingDeltaRef = useRef(0);
  const lastSampleTimeRef = useRef<number | null>(null);
  const lastFlushAtRef = useRef(0);
  const lastKnownPosRef = useRef(initialPositionSeconds);
  const lastKnownDurRef = useRef(0);
  const waitRef = useRef(0);

  const [resumedFrom, setResumedFrom] = useState<number | null>(null);

  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<"idle" | "playing" | "paused" | "ended">("idle");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [problem, setProblem] = useState("");
  // Some phones play a video only when the video itself is tapped: then the cover goes away
  const [uncovered, setUncovered] = useState(false);
  const [wmPos, setWmPos] = useState({ top: 14, left: 68 });

  useEffect(() => {
    completedOnceRef.current = isCompleted;
  }, [isCompleted]);

  function flushProgress(force = false) {
    if (!onSaveProgressRef.current) return;
    const now = Date.now();
    if (!force && now - lastFlushAtRef.current < 14_500) return;
    const pos = Math.max(0, Math.round(lastKnownPosRef.current));
    const dur = Math.max(0, Math.round(lastKnownDurRef.current));
    const delta = Math.max(0, Math.round(pendingDeltaRef.current));
    if (pos === 0 && delta === 0) return;
    pendingDeltaRef.current = 0;
    lastFlushAtRef.current = now;
    onSaveProgressRef.current({ positionSeconds: pos, deltaSeconds: delta, durationSeconds: dur });
  }
  const flushRef = useRef(flushProgress);
  flushRef.current = flushProgress;

  // Gently shift watermark position every 8 seconds to deter cropping/recording
  useEffect(() => {
    const spots = [
      { top: 14, left: 68 },
      { top: 68, left: 10 },
      { top: 18, left: 12 },
      { top: 64, left: 62 },
    ];
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % spots.length;
      const next = spots[i];
      if (next) setWmPos(next);
    }, 8000);
    return () => window.clearInterval(id);
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // Initialize chromeless IFrame player (NO external controls, logo, or share buttons)
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setStatus("idle");
    setCurrentTime(initialPositionSeconds > 0 ? initialPositionSeconds : 0);
    setDuration(0);
    setResumedFrom(null);
    hasResumedRef.current = false;
    initialPosRef.current = initialPositionSeconds;
    lastKnownPosRef.current = initialPositionSeconds;
    lastKnownDurRef.current = 0;
    pendingDeltaRef.current = 0;
    lastSampleTimeRef.current = null;

    function mount() {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
      }
      hostRef.current.innerHTML = "";
      const target = document.createElement("div");
      hostRef.current.appendChild(target);

      playerRef.current = new window.YT.Player(target, {
        videoId: youtubeId,
        playerVars: {
          controls: 0, // Hide native controls & bottom logo bar completely!
          disablekb: 1, // Disable external shortcut leakage
          fs: 0, // Use our own wrapper fullscreen (keeps shield + watermark active)
          rel: 0, // No external channel suggestions
          modestbranding: 1,
          iv_load_policy: 3,
          playsinline: 1,
          cc_load_policy: 0,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            setReady(true);
            const dur = e.target.getDuration?.() ?? 0;
            if (dur > 0) {
              setDuration(dur);
              lastKnownDurRef.current = dur;
            }
            // Auto-resume from exact spot student left off (unless very start or very end)
            const resumeAt = initialPosRef.current;
            if (!hasResumedRef.current && resumeAt > 3 && (dur <= 0 || resumeAt < dur - 5)) {
              hasResumedRef.current = true;
              e.target.seekTo(resumeAt, true);
              setCurrentTime(resumeAt);
              setResumedFrom(resumeAt);
              window.setTimeout(() => setResumedFrom(null), 5000);
            }
          },
          onStateChange: (e) => {
            if (cancelled) return;
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            if (e.data === 1) {
              window.clearTimeout(waitRef.current);
              setStatus("playing");
              const t = playerRef.current?.getCurrentTime?.() ?? 0;
              const dur = playerRef.current?.getDuration?.() ?? 0;
              lastSampleTimeRef.current = t;
              if (dur > 0) {
                setDuration(dur);
                lastKnownDurRef.current = dur;
              }
            } else if (e.data === 2) {
              setStatus("paused");
              lastSampleTimeRef.current = null;
              const t = playerRef.current?.getCurrentTime?.() ?? 0;
              if (t > 0) lastKnownPosRef.current = t;
              flushRef.current(true);
            } else if (e.data === 0) {
              setStatus("ended");
              lastSampleTimeRef.current = null;
              const dur = playerRef.current?.getDuration?.() ?? lastKnownDurRef.current;
              if (dur > 0) {
                lastKnownPosRef.current = dur;
                lastKnownDurRef.current = dur;
              }
              flushRef.current(true);
            }
          },
          onError: (e) => {
            if (cancelled) return;
            setProblem(
              e.data === 101 || e.data === 150
                ? "This video may not be played here. The teacher should allow embedding for it on YouTube."
                : e.data === 100
                  ? "This video was removed or is private. Please tell your teacher."
                  : "This video cannot be played. Please tell your teacher.",
            );
          },
        },
      });
    }

    if (window.YT?.Player) {
      mount();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        mount();
      };
      if (!document.getElementById("tca-media-engine")) {
        const script = document.createElement("script");
        script.id = "tca-media-engine";
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = () => {
          script.remove();
          setProblem("The video could not be loaded. Check your internet and open the page again.");
        };
        document.body.appendChild(script);
      }
    }

    const onVis = () => {
      if (document.visibilityState === "hidden") flushRef.current(true);
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      flushRef.current(true);
      window.clearTimeout(waitRef.current);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [youtubeId]);

  // Poll playback progress while playing; count ONLY real played seconds (ignore seek jumps)
  const isSeekingRef = useRef(false);
  useEffect(() => {
    if (status !== "playing") return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const t = p.getCurrentTime?.() ?? 0;
      const d = p.getDuration?.() ?? 0;
      if (!isSeekingRef.current) {
        setCurrentTime(t);
        lastKnownPosRef.current = t;
        const prev = lastSampleTimeRef.current;
        if (prev !== null) {
          const diff = t - prev;
          // Normal playback advances ~0.5–1.0s (up to ~2x speed). Ignore seek jumps > 3s!
          if (diff > 0 && diff <= 3) {
            pendingDeltaRef.current += diff;
          }
        }
        lastSampleTimeRef.current = t;
      }
      if (d > 0) {
        setDuration(d);
        lastKnownDurRef.current = d;
      }
      flushRef.current(false);
    }, 500);
    return () => window.clearInterval(id);
  }, [status]);

  function togglePlay() {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (status === "playing") {
      p.pauseVideo();
    } else {
      if (status === "ended") p.seekTo(0, true);
      p.playVideo();
      window.clearTimeout(waitRef.current);
      waitRef.current = window.setTimeout(() => setUncovered(true), 2500);
    }
  }

  function handleSeekChange(e: React.ChangeEvent<HTMLInputElement>) {
    setCurrentTime(Number(e.target.value));
  }

  function commitSeek(val: number) {
    isSeekingRef.current = false;
    const p = playerRef.current;
    if (!p || !ready) return;
    p.seekTo(val, true);
    setCurrentTime(val);
    lastKnownPosRef.current = val;
    lastSampleTimeRef.current = val;
    flushRef.current(true);
  }

  function toggleMute() {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (p.isMuted()) {
      p.unMute();
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  }

  function cycleSpeed() {
    const p = playerRef.current;
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    const rate = SPEED_OPTIONS[nextIdx] ?? 1;
    setSpeedIdx(nextIdx);
    if (p && ready) p.setPlaybackRate(rate);
  }

  async function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (isFullscreen) {
      setIsFullscreen(false);
    } else {
      try {
        await el.requestFullscreen();
      } catch {
        // iPhones have no full screen for page parts: fill the window instead
        setIsFullscreen(true);
      }
    }
  }

  const speed = SPEED_OPTIONS[speedIdx] ?? 1;

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "bg-slate-950 select-none overflow-hidden flex flex-col",
        isFullscreen ? "fixed inset-0 z-50 h-dvh w-full" : "relative w-full",
      )}
    >
      {/* Video Frame Area */}
      <div className={cn("relative w-full overflow-hidden", isFullscreen ? "flex-1" : "aspect-video")}>
        {/* Slightly scaled iframe so edge logos/titles are clipped cleanly out of view */}
        <div
          ref={hostRef}
          className={cn(
            "absolute inset-0 w-full h-full scale-[1.01] [&_iframe]:w-full [&_iframe]:h-full",
            !uncovered && "pointer-events-none",
          )}
        />

        {/* Full Transparent Interaction Shield: blocks right-click, hover titles, share & source links */}
        {!uncovered && (
          <button
            type="button"
            onClick={togglePlay}
            onContextMenu={(e) => e.preventDefault()}
            aria-label={status === "playing" ? "Pause lecture" : "Play lecture"}
            className="absolute inset-0 z-10 cursor-pointer bg-transparent border-0 outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-inset"
          />
        )}

        {/* Branded Idle / Pause Overlay — completely hides native pause title & related videos */}
        {!uncovered && !problem && (status === "idle" || status === "paused") && (
          <button
            type="button"
            onClick={togglePlay}
            onContextMenu={(e) => e.preventDefault()}
            className="absolute inset-0 z-20 bg-gradient-to-br from-[#07172c] via-[#0b2545] to-[#133e87] flex flex-col items-center justify-center gap-2 sm:gap-4 text-white p-3 sm:p-6 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-inset"
          >
            <div className="size-14 sm:size-18 rounded-full bg-amber-500 hover:bg-amber-400 text-academy-navy shadow-2xl flex items-center justify-center transition transform hover:scale-105">
              <Play className="w-8 h-8 ml-1 fill-academy-navy" />
            </div>
            <div className="text-center max-w-md space-y-1">
              <p className="text-[11px] uppercase tracking-[0.2em] text-amber-300 font-bold">
                The Century Academy Player
              </p>
              <p className="font-display text-lg sm:text-xl font-bold line-clamp-2">{lessonTitle}</p>
              <p className="text-xs text-blue-100/80">
                {ready ? (status === "paused" ? "Click to resume lecture" : "Click to start lecture") : "Loading protected stream…"}
              </p>
            </div>
          </button>
        )}

        {/* Branded End Overlay — completely hides native end-screen suggestions */}
        {problem && (
          <div role="alert" className="absolute inset-0 z-20 grid place-items-center bg-[#07172c] p-6 text-center text-sm text-white">
            {problem}
          </div>
        )}

        {status === "ended" && !problem && (
          <div className="absolute inset-0 z-20 bg-gradient-to-br from-[#07172c] to-[#0b2545] flex flex-col items-center justify-center gap-2 sm:gap-3 text-white p-3 sm:p-6 text-center">
            <CheckCircle2 className="hidden sm:block w-14 h-14 text-emerald-400" />
            <h3 className="font-display text-lg sm:text-2xl font-bold">Lecture finished</h3>
            <p className="text-sm text-blue-100/80 max-w-md">
              If this lecture has an assignment, you find it below the video.
            </p>
            <button
              type="button"
              onClick={togglePlay}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-academy-navy px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Rewatch Lecture
            </button>
          </div>
        )}

        {/* Dynamic Shifting Anti-Leak Student Watermark */}
        <div
          className="pointer-events-none absolute z-30 rounded-md bg-black/40 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/65 transition-all duration-1000"
          style={{ top: `${wmPos.top}%`, left: `${wmPos.left}%` }}
        >
          {watermarkText}
        </div>
        {resumedFrom !== null && (
          <div className="pointer-events-none absolute left-3 top-3 z-30 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-semibold text-amber-300 shadow">
            Resumed from {formatTime(resumedFrom)}
          </div>
        )}
      </div>

      {/* Custom Century Academy Controls Bar (ZERO external branding!) */}
      <div className="relative z-30 bg-[#07172c] border-t border-white/10 px-2 sm:px-4 py-1.5 flex flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-3 text-white">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!ready}
          className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
          aria-label={status === "playing" ? "Pause" : "Play"}
        >
          {status === "playing" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>

        <span className="mr-auto text-[11px] font-mono text-blue-100/90 tabular-nums shrink-0 sm:mr-0">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>

        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 100}
          value={Math.min(currentTime, duration > 0 ? duration : 100)}
          onPointerDown={() => {
            isSeekingRef.current = true;
          }}
          onChange={handleSeekChange}
          onPointerUp={(e) => commitSeek(Number(e.currentTarget.value))}
          onKeyUp={(e) => commitSeek(Number(e.currentTarget.value))}
          onBlur={(e) => {
            if (isSeekingRef.current) commitSeek(Number(e.currentTarget.value));
          }}
          disabled={!ready || duration <= 0}
          className="order-first h-6 w-full min-w-0 accent-amber-500 sm:order-none sm:w-auto sm:flex-1 cursor-pointer"
          aria-label="Seek lecture"
        />

        <button
          type="button"
          onClick={cycleSpeed}
          className="h-9 min-w-10 shrink-0 px-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold tabular-nums cursor-pointer"
          title="Playback speed"
        >
          {speed}x
        </button>

        <button
          type="button"
          onClick={toggleMute}
          className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-white/10 transition cursor-pointer"
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-white/10 transition cursor-pointer"
          aria-label="Toggle fullscreen"
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>

        <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-emerald-300 font-semibold pl-1">
          <Shield className="w-3 h-3" /> Academy Player
        </span>
      </div>
    </div>
  );
}
