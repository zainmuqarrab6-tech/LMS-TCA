import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "@/lib/utils";

export const inputCls =
  "w-full h-11 rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-academy-royal focus:ring-2 focus:ring-academy-royal/20";
export const areaCls = inputCls.replace("h-11", "min-h-24").replace("px-3", "p-3");
export const primaryBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-academy-navy hover:bg-academy-navy-light text-white px-4 text-sm font-semibold transition cursor-pointer disabled:opacity-60";
export const plainBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white hover:bg-slate-50 px-4 text-sm font-semibold text-academy-navy cursor-pointer disabled:opacity-60";
export const dangerBtn =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-60";

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 space-y-1 ${className ?? ""}`}>
      <span className="block text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function PageTitle({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold text-academy-navy sm:text-3xl">{title}</h1>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </div>
  );
}

/** Loading, failed or empty. A failed load must never look like "nothing there". */
export function ListState({
  query,
  empty,
}: {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown };
  empty: string;
}) {
  if (query.isError) {
    return (
      <div className="space-y-3 p-8 text-center text-sm text-rose-700">
        <p>This could not be loaded.</p>
        <button type="button" className={plainBtn} onClick={() => void query.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <p className="p-8 text-center text-sm text-muted-foreground">{query.isPending ? "Loading…" : empty}</p>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-white shadow-2xl outline-none sm:inset-x-4 sm:bottom-auto sm:top-[5dvh] sm:mx-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border p-4">
            <Dialog.Title className="min-w-0 pt-2 font-display text-lg font-bold leading-tight text-academy-navy break-words">
              {title}
            </Dialog.Title>
            <Dialog.Close
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-slate-100"
              aria-label="Close"
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Runs a save. Shows its result, or the reason why it failed. Returns whether it worked. */
export async function save(work: () => Promise<unknown>, done: string | null, failed: string): Promise<boolean> {
  try {
    await work();
    if (done) toast.success(done);
    return true;
  } catch (err) {
    toast.error(errorText(err, failed), { duration: 8000 });
    if (err instanceof Error && err.message === "UNAUTHORIZED") window.location.assign("/login");
    return false;
  }
}
