export const MAX_EMAIL_LENGTH = 254;
export const MAX_NUMERIC_INPUT_LENGTH = 32;

/**
 * Trims an optional string input and converts blank strings to `null`.
 */
export function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}
