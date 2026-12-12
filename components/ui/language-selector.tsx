"use client";

import { HStack, RadioGroup } from "@chakra-ui/react";
import { useLanguage } from "@/components/language-provider";
import { LANGUAGE_OPTIONS, normalizeLanguage } from "@/lib/i18n";

export function LanguageSelector() {
  const { language, setLanguage, isUpdating } = useLanguage();

  return (
    <RadioGroup.Root
      size="lg"
      value={language}
      disabled={isUpdating}
      onValueChange={(details) => {
        if (details.value) {
          void setLanguage(normalizeLanguage(details.value));
        }
      }}
    >
      <HStack gap="6" wrap="wrap">
        {LANGUAGE_OPTIONS.map(({ value, label }) => (
          <RadioGroup.Item key={value} value={value} cursor="pointer">
            <RadioGroup.ItemHiddenInput />
            <RadioGroup.ItemIndicator />
            <RadioGroup.ItemText>{label}</RadioGroup.ItemText>
          </RadioGroup.Item>
        ))}
      </HStack>
    </RadioGroup.Root>
  );
}
