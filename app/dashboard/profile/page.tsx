import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { ProfileForm } from "@/components/forms/profile-form";

async function ProfileContent() {
  const session = await requireSession();
  const t = getMessages(session.user.language);

  return (
    <PageShell header={<PageHeader title={t.profile.title} />}>
      <ProfileForm
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
      />
    </PageShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="40" />
          <Skeleton h="48" w="full" />
        </Stack>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
