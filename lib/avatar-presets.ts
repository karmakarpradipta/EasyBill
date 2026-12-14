export type AvatarPresetLabelKey =
  | "presetPanda"
  | "presetFox"
  | "presetRabbit"
  | "presetChicken"
  | "presetPenguin"
  | "presetMeerkat"
  | "presetGorilla";

export interface AvatarPreset {
  id: string;
  url: string;
  labelKey: AvatarPresetLabelKey;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: "panda", url: "/avatars/panda.png", labelKey: "presetPanda" },
  { id: "fox", url: "/avatars/fox.png", labelKey: "presetFox" },
  { id: "rabbit", url: "/avatars/rabbit.png", labelKey: "presetRabbit" },
  { id: "chicken", url: "/avatars/chicken.png", labelKey: "presetChicken" },
  { id: "penguin", url: "/avatars/penguin.png", labelKey: "presetPenguin" },
  { id: "meerkat", url: "/avatars/meerkat.png", labelKey: "presetMeerkat" },
  { id: "gorilla", url: "/avatars/gorilla.png", labelKey: "presetGorilla" },
] as const;

const PRESET_BY_ID = new Map(AVATAR_PRESETS.map((preset) => [preset.id, preset]));
const PRESET_URL_SET = new Set(AVATAR_PRESETS.map((preset) => preset.url));

/**
 * Looks up a built-in default profile avatar preset by ID.
 */
export function getAvatarPresetById(id: string): AvatarPreset | null {
  return PRESET_BY_ID.get(id) ?? null;
}

/**
 * Validates that an image string is strictly one of the bundled local avatar presets.
 */
export function isValidPresetAvatarUrl(
  url: string | null | undefined,
): boolean {
  return typeof url === "string" && PRESET_URL_SET.has(url);
}
