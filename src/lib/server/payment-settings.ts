import * as input from "../input";
import type { PaymentSettings } from "../types";
import { dbExec, dbQuery } from "./db";

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  jazzcashEnabled: true,
  jazzcashTitle: null,
  jazzcashNumber: null,
  easypaisaEnabled: true,
  easypaisaTitle: null,
  easypaisaNumber: null,
  bankEnabled: true,
  bankName: null,
  bankTitle: null,
  bankAccount: null,
  bankIban: null,
  campusNote:
    "Pay at Campus Office (P54 Usman Colony, Near Maqsooda Zia Hospital, Sargodha Road, Faisalabad) or contact WhatsApp +92 313 8272600 for JazzCash / EasyPaisa / Bank Account details. Your batch lectures will unlock as soon as the office confirms your fee payment.",
  whatsappNumber: "+92 313 8272600",
};

interface PaymentSettingsRow {
  jazzcash_enabled: number;
  jazzcash_title: string | null;
  jazzcash_number: string | null;
  easypaisa_enabled: number;
  easypaisa_title: string | null;
  easypaisa_number: string | null;
  bank_enabled: number;
  bank_name: string | null;
  bank_title: string | null;
  bank_account: string | null;
  bank_iban: string | null;
  campus_note: string | null;
  whatsapp_number: string | null;
}

export async function getPaymentSettings(
  tx?: Parameters<typeof dbQuery>[2],
): Promise<PaymentSettings> {
  const [row] = await dbQuery<PaymentSettingsRow>(
    "SELECT * FROM payment_settings WHERE id = 1 LIMIT 1",
    [],
    tx ?? null,
  );
  if (!row) return { ...DEFAULT_PAYMENT_SETTINGS };
  return {
    jazzcashEnabled: Boolean(Number(row.jazzcash_enabled)),
    jazzcashTitle: row.jazzcash_title,
    jazzcashNumber: row.jazzcash_number,
    easypaisaEnabled: Boolean(Number(row.easypaisa_enabled)),
    easypaisaTitle: row.easypaisa_title,
    easypaisaNumber: row.easypaisa_number,
    bankEnabled: Boolean(Number(row.bank_enabled)),
    bankName: row.bank_name,
    bankTitle: row.bank_title,
    bankAccount: row.bank_account,
    bankIban: row.bank_iban,
    campusNote: row.campus_note,
    whatsappNumber: row.whatsapp_number,
  };
}

export async function savePaymentSettings(data: Partial<PaymentSettings>): Promise<PaymentSettings> {
  const jazzcashEnabled = data.jazzcashEnabled ? 1 : 0;
  const jazzcashTitle = input.optionalText(data.jazzcashTitle, "JazzCash account title", 120);
  const jazzcashNumber = input.optionalText(data.jazzcashNumber, "JazzCash account number", 40);
  const easypaisaEnabled = data.easypaisaEnabled ? 1 : 0;
  const easypaisaTitle = input.optionalText(data.easypaisaTitle, "EasyPaisa account title", 120);
  const easypaisaNumber = input.optionalText(data.easypaisaNumber, "EasyPaisa account number", 40);
  const bankEnabled = data.bankEnabled ? 1 : 0;
  const bankName = input.optionalText(data.bankName, "Bank name", 120);
  const bankTitle = input.optionalText(data.bankTitle, "Bank account title", 120);
  const bankAccount = input.optionalText(data.bankAccount, "Bank account number", 80);
  const bankIban = input.optionalText(data.bankIban, "Bank IBAN", 60);
  const campusNote = input.optionalText(data.campusNote, "Campus office note", 500);
  const whatsappNumber = input.optionalText(data.whatsappNumber, "WhatsApp number", 40);

  await dbExec(
    `INSERT INTO payment_settings (
       id, jazzcash_enabled, jazzcash_title, jazzcash_number,
       easypaisa_enabled, easypaisa_title, easypaisa_number,
       bank_enabled, bank_name, bank_title, bank_account, bank_iban,
       campus_note, whatsapp_number
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       jazzcash_enabled = VALUES(jazzcash_enabled),
       jazzcash_title = VALUES(jazzcash_title),
       jazzcash_number = VALUES(jazzcash_number),
       easypaisa_enabled = VALUES(easypaisa_enabled),
       easypaisa_title = VALUES(easypaisa_title),
       easypaisa_number = VALUES(easypaisa_number),
       bank_enabled = VALUES(bank_enabled),
       bank_name = VALUES(bank_name),
       bank_title = VALUES(bank_title),
       bank_account = VALUES(bank_account),
       bank_iban = VALUES(bank_iban),
       campus_note = VALUES(campus_note),
       whatsapp_number = VALUES(whatsapp_number)`,
    [
      jazzcashEnabled,
      jazzcashTitle,
      jazzcashNumber,
      easypaisaEnabled,
      easypaisaTitle,
      easypaisaNumber,
      bankEnabled,
      bankName,
      bankTitle,
      bankAccount,
      bankIban,
      campusNote,
      whatsappNumber,
    ],
  );

  return getPaymentSettings();
}

export function formatPaymentInstructions(settings: PaymentSettings): string {
  const lines: string[] = [];
  if (settings.jazzcashEnabled && (settings.jazzcashNumber || settings.jazzcashTitle)) {
    lines.push(
      `JazzCash: ${settings.jazzcashNumber ?? "—"}${settings.jazzcashTitle ? ` (${settings.jazzcashTitle})` : ""}`,
    );
  }
  if (settings.easypaisaEnabled && (settings.easypaisaNumber || settings.easypaisaTitle)) {
    lines.push(
      `EasyPaisa: ${settings.easypaisaNumber ?? "—"}${settings.easypaisaTitle ? ` (${settings.easypaisaTitle})` : ""}`,
    );
  }
  if (settings.bankEnabled && (settings.bankAccount || settings.bankIban || settings.bankName)) {
    const parts = [
      settings.bankName,
      settings.bankTitle ? `Title: ${settings.bankTitle}` : null,
      settings.bankAccount ? `Acc: ${settings.bankAccount}` : null,
      settings.bankIban ? `IBAN: ${settings.bankIban}` : null,
    ].filter(Boolean);
    lines.push(`Bank Transfer: ${parts.join(" | ")}`);
  }
  if (settings.campusNote) {
    lines.push(settings.campusNote);
  }
  if (settings.whatsappNumber && !settings.campusNote?.includes(settings.whatsappNumber)) {
    lines.push(`WhatsApp: ${settings.whatsappNumber}`);
  }
  return lines.join("\n");
}
