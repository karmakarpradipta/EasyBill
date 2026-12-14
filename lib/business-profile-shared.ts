import { normalizeLanguage, type Language } from "@/lib/i18n";

export interface BusinessProfileData {
  businessName: string | null;
  businessNameBn: string | null;
  address: string | null;
  addressBn: string | null;
  phone: string | null;
  email: string | null;
  logoData: string | null;
  logoMimeType: string | null;
  billPrefix: string;
  billLanguage: Language;
}

/**
 * Resolves a bilingual business profile field (`businessName` or `address`) for
 * the target language, falling back to whichever language is populated.
 */
export function resolveBusinessProfileText(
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
