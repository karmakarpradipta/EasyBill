import { handleInfiniteListGet } from "@/lib/api-list";
import { queryMarketsPage } from "@/lib/master-lists-query";
import { parseInfiniteLimit, parseListSearchParams } from "@/lib/pagination";

export async function GET(request: Request) {
  return handleInfiniteListGet(
    request,
    ({ rawParams, cursor, rawLimit, lang }) => {
      const { q, status } = parseListSearchParams(rawParams);
      return queryMarketsPage({
        q,
        status,
        cursor,
        limit: parseInfiniteLimit(rawLimit),
        lang,
      });
    },
  );
}
