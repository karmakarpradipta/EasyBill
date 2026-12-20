"use client";

import {
  Box,
  ClientOnly,
  HStack,
  IconButton,
  Menu,
  Portal,
  RadioGroup,
  Skeleton,
} from "@chakra-ui/react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";
import { useLanguage } from "@/components/language-provider";
import { Tooltip } from "@/components/ui/tooltip";

export const THEME_OPTIONS = [
  { value: "system", labelKey: "themeSystem", Icon: Monitor },
  { value: "light", labelKey: "themeLight", Icon: Sun },
  { value: "dark", labelKey: "themeDark", Icon: Moon },
] as const;

export function ColorModeProvider({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}

export function ThemeMenuButton() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useLanguage();
  const active = theme ?? "system";
  const CurrentIcon =
    theme === "system" ? Monitor : resolvedTheme === "dark" ? Moon : Sun;

  return (
    <ClientOnly fallback={<Skeleton boxSize="8" />}>
      <Menu.Root onSelect={(details) => setTheme(details.value)}>
        <Tooltip content={t.settings.changeColorTheme}>
          <Box as="span" display="inline-flex">
            <Menu.Trigger asChild>
              <IconButton
                aria-label={t.settings.changeColorTheme}
                variant="ghost"
                size="sm"
              >
                <CurrentIcon size={16} />
              </IconButton>
            </Menu.Trigger>
          </Box>
        </Tooltip>
        <Portal>
          <Menu.Positioner>
            <Menu.Content>
              {THEME_OPTIONS.map(({ value, labelKey, Icon }) => (
                <Menu.Item key={value} value={value}>
                  <HStack flex="1" gap="2">
                    <Icon size={14} />
                    <span>{t.settings[labelKey]}</span>
                  </HStack>
                  {active === value && <Check size={14} />}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
    </ClientOnly>
  );
}

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  const { t } = useLanguage();

  return (
    <ClientOnly fallback={<Skeleton h="7" w="64" />}>
      <RadioGroup.Root
        size="lg"
        value={theme ?? "system"}
        onValueChange={(details) => {
          if (details.value) {
            setTheme(details.value);
          }
        }}
      >
        <HStack gap="6" wrap="wrap">
          {THEME_OPTIONS.map(({ value, labelKey }) => (
            <RadioGroup.Item key={value} value={value} cursor="pointer">
              <RadioGroup.ItemHiddenInput />
              <RadioGroup.ItemIndicator />
              <RadioGroup.ItemText>
                <HStack gap="2">
                  <span>{t.settings[labelKey]}</span>
                </HStack>
              </RadioGroup.ItemText>
            </RadioGroup.Item>
          ))}
        </HStack>
      </RadioGroup.Root>
    </ClientOnly>
  );
}
