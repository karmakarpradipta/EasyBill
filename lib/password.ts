import { z } from "zod";
import type { Messages } from "@/lib/i18n";

export type PasswordRuleId =
  | "length"
  | "uppercase"
  | "lowercase"
  | "number"
  | "special";

export interface PasswordRule {
  id: PasswordRuleId;
  label: string;
  test: (value: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: "length",
    label: "At least 8 characters",
    test: (value) => value.length >= 8,
  },
  {
    id: "uppercase",
    label: "One uppercase letter (A-Z)",
    test: (value) => /[A-Z]/.test(value),
  },
  {
    id: "lowercase",
    label: "One lowercase letter (a-z)",
    test: (value) => /[a-z]/.test(value),
  },
  {
    id: "number",
    label: "One number (0-9)",
    test: (value) => /\d/.test(value),
  },
  {
    id: "special",
    label: "One special character (!@#$...)",
    test: (value) => /[^A-Za-z0-9]/.test(value),
  },
];

export function createStrongPasswordSchema(
  validation?: Messages["validation"],
) {
  return z
    .string()
    .min(8, validation?.passwordMin ?? "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer.")
    .regex(
      /[A-Z]/,
      validation?.passwordUppercase ??
        "Password must include at least one uppercase letter.",
    )
    .regex(
      /[a-z]/,
      validation?.passwordLowercase ??
        "Password must include at least one lowercase letter.",
    )
    .regex(
      /\d/,
      validation?.passwordNumber ??
        "Password must include at least one number.",
    )
    .regex(
      /[^A-Za-z0-9]/,
      validation?.passwordSpecial ??
        "Password must include at least one special character.",
    );
}

export const strongPasswordSchema = createStrongPasswordSchema();

export function getPasswordStrength(password: string): {
  score: number;
  total: number;
  strengthKey: "weak" | "fair" | "good" | "strong";
  colorPalette: "red" | "orange" | "yellow" | "green";
} {
  const total = PASSWORD_RULES.length;
  const score = PASSWORD_RULES.reduce(
    (count, rule) => count + (rule.test(password) ? 1 : 0),
    0,
  );

  if (score <= 2) {
    return { score, total, strengthKey: "weak", colorPalette: "red" };
  }
  if (score === 3) {
    return { score, total, strengthKey: "fair", colorPalette: "orange" };
  }
  if (score === 4) {
    return { score, total, strengthKey: "good", colorPalette: "yellow" };
  }
  return { score, total, strengthKey: "strong", colorPalette: "green" };
}
