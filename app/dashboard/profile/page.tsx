import { Suspense } from "react";
import { Heading, Skeleton, Stack } from "@chakra-ui/react";
import { getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { ProfileForm } from "@/components/forms/profile-form";

async function ProfileContent() {
  const session = await requireSession();
  const t = getMessages(session.user.language);

  return (
    <Stack gap="6" w="full">
      <Heading as="h1" size="2xl">
        {t.profile.title}
      </Heading>

      <ProfileForm
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
      />
    </Stack>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full">
          <Skeleton h="8" w="40" />
          <Skeleton h="48" w="full" />
        </Stack>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
