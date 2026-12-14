import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Skeleton } from "@chakra-ui/react";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/forms/login-form";
import { LanguageProvider } from "@/components/language-provider";
import {
  getMessages,
  LANGUAGE_COOKIE_NAME,
  normalizeLanguage,
} from "@/lib/i18n";
import { getSession } from "@/lib/session";

async function LoginContent() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  const cookieStore = await cookies();
  const lang = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);
  const t = getMessages(lang);

  return (
    <LanguageProvider initialLanguage={lang} persistToDb={false}>
      <AuthShell appName={t.common.appName}>
        <LoginForm />
      </AuthShell>
    </LanguageProvider>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AuthShell>
          <Skeleton h="96" w="full" rounded="xl" />
        </AuthShell>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
