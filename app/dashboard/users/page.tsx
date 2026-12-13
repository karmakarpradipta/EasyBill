import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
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
    <PageShell header={<PageHeader title={t.users.title} />}>
      <UsersManager
        initialUsers={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        currentUserId={session.user.id}
        query={q}
      />
    </PageShell>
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
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <UsersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
