import { Check, Copy, Landmark, MessageCircle, Smartphone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { PaymentSettings } from "@/lib/types";
import { cn } from "@/lib/utils";

export function enabledPaymentMethods(settings: PaymentSettings | null | undefined): ("JazzCash" | "EasyPaisa" | "Bank Transfer")[] {
  if (!settings) return ["JazzCash", "EasyPaisa", "Bank Transfer"];
  const list: ("JazzCash" | "EasyPaisa" | "Bank Transfer")[] = [];
  if (settings.jazzcashEnabled) list.push("JazzCash");
  if (settings.easypaisaEnabled) list.push("EasyPaisa");
  if (settings.bankEnabled) list.push("Bank Transfer");
  return list.length > 0 ? list : ["JazzCash", "EasyPaisa", "Bank Transfer"];
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(label ? `${label} copied!` : "Copied!");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy automatically.");
    }
  }
  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-academy-navy transition hover:bg-slate-50"
      title="Copy"
    >
      {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3 text-slate-500" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function PaymentAccountsCard({
  settings,
  selectedMethod,
  extraInstructions,
}: {
  settings: PaymentSettings | null | undefined;
  selectedMethod?: string;
  extraInstructions?: string | null;
}) {
  const hasJazzCash = Boolean(settings?.jazzcashEnabled && (settings.jazzcashNumber || settings.jazzcashTitle));
  const hasEasyPaisa = Boolean(settings?.easypaisaEnabled && (settings.easypaisaNumber || settings.easypaisaTitle));
  const hasBank = Boolean(
    settings?.bankEnabled && (settings.bankAccount || settings.bankIban || settings.bankName || settings.bankTitle),
  );
  const anyAccount = hasJazzCash || hasEasyPaisa || hasBank;

  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs">
      <p className="font-bold text-academy-navy">Fee Payment Accounts</p>

      {anyAccount && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {hasJazzCash && (
            <div
              className={cn(
                "space-y-1 rounded-xl border bg-white p-3",
                selectedMethod === "JazzCash" ? "border-rose-400 ring-1 ring-rose-300" : "border-border",
              )}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-rose-700">
                <Smartphone className="size-3.5" /> JazzCash
              </p>
              {settings?.jazzcashTitle && (
                <p className="font-semibold text-academy-navy">{settings.jazzcashTitle}</p>
              )}
              {settings?.jazzcashNumber && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">{settings.jazzcashNumber}</span>
                  <CopyButton value={settings.jazzcashNumber} label="JazzCash number" />
                </div>
              )}
            </div>
          )}

          {hasEasyPaisa && (
            <div
              className={cn(
                "space-y-1 rounded-xl border bg-white p-3",
                selectedMethod === "EasyPaisa" ? "border-emerald-400 ring-1 ring-emerald-300" : "border-border",
              )}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-700">
                <Smartphone className="size-3.5" /> EasyPaisa
              </p>
              {settings?.easypaisaTitle && (
                <p className="font-semibold text-academy-navy">{settings.easypaisaTitle}</p>
              )}
              {settings?.easypaisaNumber && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">{settings.easypaisaNumber}</span>
                  <CopyButton value={settings.easypaisaNumber} label="EasyPaisa number" />
                </div>
              )}
            </div>
          )}

          {hasBank && (
            <div
              className={cn(
                "space-y-1 rounded-xl border bg-white p-3 sm:col-span-2",
                selectedMethod === "Bank Transfer" ? "border-academy-royal ring-1 ring-academy-royal/30" : "border-border",
              )}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-academy-royal">
                <Landmark className="size-3.5" /> Bank Transfer{settings?.bankName ? ` — ${settings.bankName}` : ""}
              </p>
              {settings?.bankTitle && (
                <p className="font-semibold text-academy-navy">Account Title: {settings.bankTitle}</p>
              )}
              {settings?.bankAccount && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">Acc: {settings.bankAccount}</span>
                  <CopyButton value={settings.bankAccount} label="Account number" />
                </div>
              )}
              {settings?.bankIban && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="break-all font-mono text-[11px] font-semibold text-slate-700">
                    IBAN: {settings.bankIban}
                  </span>
                  <CopyButton value={settings.bankIban} label="IBAN" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!anyAccount && (
        <p className="rounded-lg bg-white/80 p-2.5 text-slate-700">
          Online account numbers have not been added yet — please check the campus office / WhatsApp instructions below.
        </p>
      )}

      {settings?.campusNote && (
        <p className="whitespace-pre-line break-words leading-relaxed text-blue-950">{settings.campusNote}</p>
      )}

      {settings?.whatsappNumber && (
        <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
          <MessageCircle className="size-3.5 shrink-0" />
          WhatsApp for fee confirmation: <span className="font-mono">{settings.whatsappNumber}</span>
        </p>
      )}

      {extraInstructions && extraInstructions.trim() !== (settings?.campusNote ?? "").trim() && (
        <p className="whitespace-pre-line break-words rounded-lg border border-blue-200 bg-white/70 p-2.5 text-slate-700">
          {extraInstructions}
        </p>
      )}
    </div>
  );
}
