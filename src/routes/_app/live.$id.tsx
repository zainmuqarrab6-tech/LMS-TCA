import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send } from "lucide-react";
import { ListState, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getLiveMessagesFn, joinLiveClassFn, sendLiveMessageFn, type LiveVisit } from "@/lib/portal-fns";
import { cn, errorText } from "@/lib/utils";

export const Route = createFileRoute("/_app/live/$id")({
  component: LivePage,
});

interface JitsiApi {
  addListener: (event: string, listener: () => void) => void;
  dispose: () => void;
}
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi;
  }
}

function LivePage() {
  const id = Number(Route.useParams().id);
  const visit = useQuery({
    queryKey: ["live-visit", id],
    queryFn: () => joinLiveClassFn({ data: { id } }),
    // Asking again would give a new pass and start the running video again
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link to="/live-classes" className={cn(plainBtn, "shrink-0")} aria-label="Back to live classes">
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="min-w-0 break-words font-display text-lg font-bold text-academy-navy">{visit.data?.title ?? "Live class"}</h1>
      </div>
      {visit.data?.room ? (
        <Room room={visit.data.room} />
      ) : visit.data?.youtubeId ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="aspect-video h-fit min-w-0 overflow-hidden rounded-2xl bg-black lg:col-span-2">
            <iframe
              title={visit.data.title}
              src={`https://www.youtube-nocookie.com/embed/${visit.data.youtubeId}?autoplay=1&playsinline=1&rel=0`}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="size-full"
            />
          </div>
          <Chat id={id} />
        </div>
      ) : (
        <div className="lms-card">
          {visit.isError ? (
            <p role="alert" className="p-8 text-center text-sm">
              {errorText(visit.error, "The class could not be opened. Please try again.")}
            </p>
          ) : (
            <ListState query={visit} empty="" />
          )}
        </div>
      )}
    </div>
  );
}

function Room({ room }: { room: NonNullable<LiveVisit["room"]> }) {
  const navigate = useNavigate();
  const place = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let api: JitsiApi | null = null;
    let left = false;
    const start = () => {
      if (left || api || !place.current || !window.JitsiMeetExternalAPI) return;
      api = new window.JitsiMeetExternalAPI("8x8.vc", {
        roomName: `${room.appId}/${room.room}`,
        jwt: room.jwt,
        parentNode: place.current,
        width: "100%",
        height: "100%",
        configOverwrite: {
          startWithAudioMuted: true,
          startWithVideoMuted: true,
          // Phones stay in the LMS and are not sent to an app
          disableDeepLinking: true,
          deeplinking: { disabled: true },
          disableInviteFunctions: true,
        },
      });
      api.addListener("readyToClose", () => void navigate({ to: "/live-classes" }));
    };
    let script: HTMLScriptElement | null = null;
    if (window.JitsiMeetExternalAPI) start();
    else {
      script = document.createElement("script");
      script.src = `https://8x8.vc/${room.appId}/external_api.js`;
      script.async = true;
      script.onload = start;
      script.onerror = () => setFailed(true);
      document.head.appendChild(script);
    }
    return () => {
      left = true;
      api?.dispose();
      script?.remove();
    };
  }, [room, navigate]);
  return failed ? (
    <p role="alert" className="lms-card p-8 text-center text-sm">
      The video room could not be loaded. Please check your internet connection and open the page again.
    </p>
  ) : (
    <div ref={place} className="h-[calc(100dvh-11rem)] min-h-96 overflow-hidden rounded-2xl bg-slate-900" />
  );
}

function Chat({ id }: { id: number }) {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement | null>(null);
  const messages = useQuery({
    queryKey: ["live-messages", id],
    queryFn: () => getLiveMessagesFn({ data: { id } }),
    refetchInterval: 5000,
  });
  const last = messages.data?.at(-1)?.id;
  const didInitScroll = useRef(false);
  useEffect(() => {
    const el = list.current;
    if (!el || !last) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 80;
    if (!didInitScroll.current || nearBottom) {
      el.scrollTo({ top: el.scrollHeight });
      didInitScroll.current = true;
    }
  }, [last]);
  return (
    <section className="lms-card flex h-[26rem] min-w-0 flex-col p-4 lg:h-[32rem]">
      <h2 className="font-display text-base font-bold text-academy-navy">Questions in this class</h2>
      <div ref={list} aria-live="polite" className="min-h-0 flex-1 space-y-2 overflow-y-auto py-3">
        {!messages.data?.length ? (
          <ListState query={messages} empty="No messages yet." />
        ) : (
          messages.data.map((m) => (
            <div key={m.id} className={cn("rounded-xl px-3 py-2 text-sm", m.isMine ? "bg-blue-50" : "bg-slate-100")}>
              <p className="break-words text-xs font-bold text-academy-royal">
                {m.name}
                {m.isTeacher && " (teacher)"}
              </p>
              <p className="whitespace-pre-line break-words">{m.message}</p>
            </div>
          ))
        )}
      </div>
      {user.role !== "parent" && (
        <form
          className="flex gap-2 border-t border-border pt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const ok = await save(() => sendLiveMessageFn({ data: { id, message: text } }), null, "Your message could not be sent.");
            if (ok) setText("");
            await queryClient.invalidateQueries({ queryKey: ["live-messages", id] });
            setBusy(false);
          }}
        >
          <input aria-label="Your message" placeholder="Ask a question" maxLength={500} className={cn(inputCls, "min-w-0 flex-1")} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={busy || !text.trim()} className={cn(primaryBtn, "shrink-0")} aria-label="Send">
            <Send className="size-4" />
          </button>
        </form>
      )}
    </section>
  );
}
