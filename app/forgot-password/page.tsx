import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Skeleton } from "@chakra-ui/react";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/forms/forgot-password-form";
import { LanguageProvider } from "@/components/language-provider";
import {
  getMessages,
  LANGUAGE_COOKIE_NAME,
  normalizeLanguage,
} from "@/lib/i18n";
import { getSession } from "@/lib/session";

async function ForgotPasswordContent() {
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
        <ForgotPasswordForm />
      </AuthShell>
    </LanguageProvider>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <AuthShell>
          <Skeleton h="72" w="full" rounded="xl" />
        </AuthShell>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
