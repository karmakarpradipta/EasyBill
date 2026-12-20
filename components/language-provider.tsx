"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  getMessages,
  type Language,
  LANGUAGE_COOKIE_NAME,
  type Messages,
  normalizeLanguage,
} from "@/lib/i18n";
import { toaster } from "@/components/ui/toaster";

interface LanguageContextValue {
  language: Language;
  t: Messages;
  isUpdating: boolean;
  setLanguage: (nextLanguage: Language) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function writeLanguageCookie(lang: Language) {
  document.cookie = `${LANGUAGE_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
}

export function LanguageProvider({
  initialLanguage,
  persistToDb = true,
  children,
}: {
  initialLanguage?: string | null;
  persistToDb?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const normalizedInitial = normalizeLanguage(initialLanguage);
  const [overrideLanguage, setOverrideLanguage] = useState<{
    base: Language;
    value: Language;
  } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const language =
    overrideLanguage && overrideLanguage.base === normalizedInitial
      ? overrideLanguage.value
      : normalizedInitial;

  useEffect(() => {
    document.documentElement.lang = language;
    writeLanguageCookie(language);
  }, [language]);

  const setLanguage = useCallback(
    async (nextLanguage: Language) => {
      if (nextLanguage === language) return;

      const previous = language;
      setOverrideLanguage({ base: normalizedInitial, value: nextLanguage });
      writeLanguageCookie(nextLanguage);

      if (!persistToDb) {
        router.refresh();
        return;
      }

      setIsUpdating(true);
      try {
        const { error } = await authClient.updateUser({
          language: nextLanguage,
        });

        if (error) {
          setOverrideLanguage({ base: normalizedInitial, value: previous });
          writeLanguageCookie(previous);
          const fallbackMessages = getMessages(previous);
          toaster.create({
            title: fallbackMessages.settings.languageUpdateFailed,
            description: error.message,
            type: "error",
          });
          return;
        }

        const nextMessages = getMessages(nextLanguage);
        toaster.create({
          title: nextMessages.settings.languageUpdated,
          type: "success",
        });
        router.refresh();
      } catch (err) {
        setOverrideLanguage({ base: normalizedInitial, value: previous });
        writeLanguageCookie(previous);
        const fallbackMessages = getMessages(previous);
        toaster.create({
          title: fallbackMessages.settings.languageUpdateFailed,
          description: err instanceof Error ? err.message : undefined,
          type: "error",
        });
      } finally {
        setIsUpdating(false);
      }
    },
    [language, normalizedInitial, persistToDb, router],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      t: getMessages(language),
      isUpdating,
      setLanguage,
    }),
    [language, isUpdating, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: "en",
      t: getMessages("en"),
      isUpdating: false,
      setLanguage: async () => {},
    };
  }
  return ctx;
}
