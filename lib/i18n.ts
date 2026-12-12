import en from "@/messages/en.json";
import bn from "@/messages/bn.json";

export type Language = "en" | "bn";
export type Messages = typeof en;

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

/**
 * Formats a date using short month names in English (`Dec 6, 2026`) and
 * full month names with Latin numerals in Bengali (`6 ডিসেম্বর, 2026`).
 */
export function formatDate(
  date: Date | string | number,
  value?: string | null,
): string {
  const parsed = date instanceof Date ? date : new Date(date);
  return DATE_FORMATTERS[normalizeLanguage(value)].format(parsed);
}
