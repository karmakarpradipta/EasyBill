import { Suspense } from "react";
import { Heading, Skeleton, Stack } from "@chakra-ui/react";
import { getMessages, normalizeLanguage } from "@/lib/i18n";
import { queryUsersPage } from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { UsersManager } from "@/components/users-manager";

async function UsersContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, rawParams] = await Promise.all([
    requireSession(),
    searchParamsPromise,
  ]);
  const lang = normalizeLanguage(session.user.language);
  const t = getMessages(lang);
  const { q } = parseListSearchParams(rawParams);

  const pageData = await queryUsersPage({ q, lang });

  return (
    <Stack gap="6" w="full">
      <Heading as="h1" size="2xl">
        {t.users.title}
      </Heading>

      <UsersManager
        initialUsers={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        currentUserId={session.user.id}
        query={q}
      />
    </Stack>
  );
}

export default function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full">
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <UsersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
