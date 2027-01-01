import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { PaymentAccountsCard } from "@/components/PaymentAccountsCard";
import { Field, areaCls, inputCls, primaryBtn, save } from "@/components/ui";
import { getPaymentSettingsFn, savePaymentSettingsFn } from "@/lib/batch-fns";
import type { PaymentSettings } from "@/lib/types";

const EMPTY_SETTINGS: PaymentSettings = {
  jazzcashEnabled: true,
  jazzcashTitle: "",
  jazzcashNumber: "",
  easypaisaEnabled: true,
  easypaisaTitle: "",
  easypaisaNumber: "",
  bankEnabled: true,
  bankName: "",
  bankTitle: "",
  bankAccount: "",
  bankIban: "",
  campusNote: "",
  whatsappNumber: "+92 313 8272600",
};

export function PaymentSettingsTab() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ["payment-settings"],
    queryFn: () => getPaymentSettingsFn(),
  });
  const [form, setForm] = useState<PaymentSettings>(EMPTY_SETTINGS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!settingsQuery.data) return;
    const d = settingsQuery.data;
    setForm({
      jazzcashEnabled: d.jazzcashEnabled,
      jazzcashTitle: d.jazzcashTitle ?? "",
      jazzcashNumber: d.jazzcashNumber ?? "",
      easypaisaEnabled: d.easypaisaEnabled,
      easypaisaTitle: d.easypaisaTitle ?? "",
      easypaisaNumber: d.easypaisaNumber ?? "",
      bankEnabled: d.bankEnabled,
      bankName: d.bankName ?? "",
      bankTitle: d.bankTitle ?? "",
      bankAccount: d.bankAccount ?? "",
      bankIban: d.bankIban ?? "",
      campusNote: d.campusNote ?? "",
      whatsappNumber: d.whatsappNumber ?? "",
    });
  }, [settingsQuery.data]);

  const set = <K extends keyof PaymentSettings>(key: K, value: PaymentSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await save(
      () => savePaymentSettingsFn({ data: form }),
      "Payment accounts saved! Website & LMS students now see these exact details.",
      "Could not save payment settings.",
    );
    setBusy(false);
    if (ok) await queryClient.invalidateQueries({ queryKey: ["payment-settings"] });
  }

  return (
    <div className="space-y-6">
      <form className="lms-card space-y-6 p-4 sm:p-6" onSubmit={handleSubmit}>
        <div>
          <h2 className="font-display text-lg font-bold text-academy-navy">Global Fee Payment Accounts</h2>
          <p className="text-xs text-muted-foreground">
            Changes saved here appear immediately on the Website admissions form, LMS enrollment page, and student payment popup.
          </p>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-rose-700">JazzCash Account</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.jazzcashEnabled}
                onChange={(e) => set("jazzcashEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account Title">
              <input maxLength={120} placeholder="e.g. Muhammad Zain" className={inputCls} value={form.jazzcashTitle ?? ""} onChange={(e) => set("jazzcashTitle", e.target.value)} />
            </Field>
            <Field label="JazzCash Number">
              <input maxLength={40} placeholder="e.g. 0300-1234567" className={inputCls} value={form.jazzcashNumber ?? ""} onChange={(e) => set("jazzcashNumber", e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-emerald-700">EasyPaisa Account</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.easypaisaEnabled}
                onChange={(e) => set("easypaisaEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account Title">
              <input maxLength={120} placeholder="e.g. Muhammad Zain" className={inputCls} value={form.easypaisaTitle ?? ""} onChange={(e) => set("easypaisaTitle", e.target.value)} />
            </Field>
            <Field label="EasyPaisa Number">
              <input maxLength={40} placeholder="e.g. 0345-1234567" className={inputCls} value={form.easypaisaNumber ?? ""} onChange={(e) => set("easypaisaNumber", e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-academy-royal">Bank Account Transfer</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={form.bankEnabled}
                onChange={(e) => set("bankEnabled", e.target.checked)}
              />
              Enabled for students
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bank Name">
              <input maxLength={120} placeholder="e.g. Meezan Bank / HBL" className={inputCls} value={form.bankName ?? ""} onChange={(e) => set("bankName", e.target.value)} />
            </Field>
            <Field label="Account Title">
              <input maxLength={120} placeholder="e.g. The Century Academy" className={inputCls} value={form.bankTitle ?? ""} onChange={(e) => set("bankTitle", e.target.value)} />
            </Field>
            <Field label="Account Number">
              <input maxLength={80} placeholder="e.g. 01020304050607" className={inputCls} value={form.bankAccount ?? ""} onChange={(e) => set("bankAccount", e.target.value)} />
            </Field>
            <Field label="IBAN (optional)">
              <input maxLength={60} placeholder="e.g. PK00MEZN0001020304050607" className={inputCls} value={form.bankIban ?? ""} onChange={(e) => set("bankIban", e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp Number for Fee Confirmation">
            <input maxLength={40} placeholder="+92 313 8272600" className={inputCls} value={form.whatsappNumber ?? ""} onChange={(e) => set("whatsappNumber", e.target.value)} />
          </Field>
          <Field label="Campus Office Payment Note" className="sm:col-span-2">
            <textarea rows={2} maxLength={500} className={areaCls} value={form.campusNote ?? ""} onChange={(e) => set("campusNote", e.target.value)} />
          </Field>
        </div>

        <button type="submit" disabled={busy || settingsQuery.isLoading} className={primaryBtn}>
          <Save className="size-4" />
          {busy ? "Saving…" : "Save Payment Accounts"}
        </button>
      </form>

      <div className="lms-card space-y-3 p-4 sm:p-6">
        <h3 className="font-display text-base font-bold text-academy-navy">Live Student Preview</h3>
        <PaymentAccountsCard settings={form} />
      </div>
    </div>
  );
}
