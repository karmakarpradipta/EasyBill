import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getMessages, normalizeLanguage } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import {
  getUniversalTrashTree,
  parseTrashFilterParams,
} from "@/lib/trash";
import { UniversalTrashManager } from "@/components/universal-trash-manager";

async function TrashContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, rawParams] = await Promise.all([
    requireSession(),
    searchParamsPromise,
  ]);
  const lang = normalizeLanguage(session.user.language);
  getMessages(lang);

  const { q, type, fromDate, toDate } = parseTrashFilterParams(rawParams);
  const { rootNodes, totalCount } = await getUniversalTrashTree({
    lang,
    q,
    type,
    fromDate,
    toDate,
  });

  return (
    <UniversalTrashManager
      rootNodes={rootNodes}
      totalCount={totalCount}
      query={q}
      typeFilter={type}
      fromDate={fromDate}
      toDate={toDate}
    />
  );
}

export default function TrashPage({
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
      <TrashContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
