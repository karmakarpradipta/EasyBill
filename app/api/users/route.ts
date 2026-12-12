import { handleInfiniteListGet } from "@/lib/api-list";
import { queryUsersPage } from "@/lib/master-lists-query";
import { parseInfiniteLimit, parseListSearchParams } from "@/lib/pagination";

export async function GET(request: Request) {
  return handleInfiniteListGet(
    request,
    ({ rawParams, cursor, rawLimit, lang }) => {
      const { q } = parseListSearchParams(rawParams);
      return queryUsersPage({
        q,
        cursor,
        limit: parseInfiniteLimit(rawLimit),
        lang,
      });
    },
  );
}
