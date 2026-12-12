import { Suspense } from "react";
import { Center, Spinner, Text } from "@chakra-ui/react";
import { requireSession } from "@/lib/session";
import { DashboardShell } from "@/components/dashboard-shell";
import { LanguageProvider } from "@/components/language-provider";

async function DashboardAuthGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  return (
    <LanguageProvider initialLanguage={session.user.language}>
      <DashboardShell
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
      >
        {children}
      </DashboardShell>
    </LanguageProvider>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <Center minH="100svh" gap="2">
          <Spinner size="sm" />
          <Text fontSize="sm" color="fg.muted">
            Loading dashboard...
          </Text>
        </Center>
      }
    >
      <DashboardAuthGate>{children}</DashboardAuthGate>
    </Suspense>
  );
}
