import en from "@/messages/en.json";
import bn from "@/messages/bn.json";

export type Language = "en" | "bn";
export type Messages = typeof en;

export const BENGALI_CHAR_REGEX = /[\u0980-\u09FF]/;

export const LANGUAGE_COOKIE_NAME = "easybill_lang";

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "bn", label: "বাংলা" },
] as const;

const MESSAGES: Record<Language, Messages> = { en, bn };

export function normalizeLanguage(value?: string | null): Language {
  return value === "bn" ? "bn" : "en";
}

export function getMessages(value?: string | null): Messages {
  return MESSAGES[normalizeLanguage(value)];
}

/**
 * Returns the localized display name for the active language, falling back
 * to the English `name` when `nameBn` is blank.
 */
export function getLocalizedName(
  name: string,
  nameBn: string | null | undefined,
  language?: string | null,
): string {
  if (normalizeLanguage(language) === "bn") {
    const trimmed = nameBn?.trim();
    if (trimmed) return trimmed;
  }
  return name;
}

/**
 * Returns the localized text for an optional bilingual field, falling back to
 * whichever language is populated (or `null` when both are blank).
 */
export function getLocalizedOptionalText(
  englishValue: string | null | undefined,
  bengaliValue: string | null | undefined,
  language?: string | null,
): string | null {
  const en = englishValue?.trim() || "";
  const bn = bengaliValue?.trim() || "";
  if (normalizeLanguage(language) === "bn") {
    return bn || en || null;
  }
  return en || bn || null;
}

/**
 * Returns the alternate-language name to pass into `SearchableCombobox.keywords`
 * so searching in either English or Bengali matches while displaying only one.
 */
export function getAlternateNameKeyword(
  name: string,
  nameBn: string | null | undefined,
  language?: string | null,
): string | null {
  if (normalizeLanguage(language) === "bn") {
    return name;
  }
  return nameBn?.trim() || null;
}

export function formatMessage(
  template: string,
  vars: Record<string, string | number>,
): string {
  return Object.entries(vars).reduce(
    (result, [key, val]) => result.replaceAll(`{${key}}`, String(val)),
    template,
  );
}

const DATE_FORMATTERS: Record<Language, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }),
  bn: new Intl.DateTimeFormat("bn-BD-u-nu-latn", {
    dateStyle: "long",
    timeZone: "UTC",
  }),
};

const TIMESTAMP_FORMATTERS: Record<Language, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }),
  bn: new Intl.DateTimeFormat("bn-BD-u-nu-latn", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }),
};

/**
 * Formats a calendar date (`YYYY-MM-DD`) using UTC midnight so the calendar day
 * never shifts across server/browser timezones.
 */
export function formatDate(
  date: Date | string | number,
  value?: string | null,
): string {
  const parsed = date instanceof Date ? date : new Date(date);
  return DATE_FORMATTERS[normalizeLanguage(value)].format(parsed);
}

/**
 * Formats an instant timestamp (`createdAt`, `updatedAt`, `deletedAt`) in
 * `Asia/Kolkata` (IST) so late-night operations display the local business day.
 */
export function formatTimestamp(
  date: Date | string | number,
  value?: string | null,
): string {
  const parsed = date instanceof Date ? date : new Date(date);
  return TIMESTAMP_FORMATTERS[normalizeLanguage(value)].format(parsed);
}
