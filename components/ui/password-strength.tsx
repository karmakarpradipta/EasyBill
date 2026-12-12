"use client";

import { HStack, Progress, Stack, Text } from "@chakra-ui/react";
import { Check, Circle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { getPasswordStrength, PASSWORD_RULES } from "@/lib/password";

/**
 * Pure Chakra UI v3 password strength meter and live requirement checklist.
 */
export function PasswordStrength({ password }: { password: string }) {
  const { t } = useLanguage();
  const { score, total, strengthKey, colorPalette } =
    getPasswordStrength(password);
  const percent = (score / total) * 100;

  return (
    <Stack gap="2.5" w="full" pt="1">
      <Stack gap="1.5">
        <HStack justify="space-between">
          <Text textStyle="xs" color="fg.muted">
            {t.passwordStrength.label}
          </Text>
          {password.length > 0 && (
            <Text
              textStyle="xs"
              fontWeight="semibold"
              color={`${colorPalette}.fg`}
            >
              {t.passwordStrength[strengthKey]}
            </Text>
          )}
        </HStack>
        <Progress.Root
          value={password.length > 0 ? percent : 0}
          max={100}
          size="xs"
          colorPalette={password.length > 0 ? colorPalette : "gray"}
        >
          <Progress.Track>
            <Progress.Range />
          </Progress.Track>
        </Progress.Root>
      </Stack>

      <Stack gap="1">
        {PASSWORD_RULES.map((rule) => {
          const passed = rule.test(password);
          return (
            <HStack
              key={rule.id}
              gap="2"
              color={passed ? "green.fg" : "fg.muted"}
            >
              {passed ? <Check size={14} /> : <Circle size={14} />}
              <Text textStyle="sm">{t.passwordStrength.rules[rule.id]}</Text>
            </HStack>
          );
        })}
      </Stack>
    </Stack>
  );
}
