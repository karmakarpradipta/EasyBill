import { handleInfiniteListGet } from "@/lib/api-list";
import { queryProductsPage } from "@/lib/master-lists-query";
import { parseInfiniteLimit, parseListSearchParams } from "@/lib/pagination";

export async function GET(request: Request) {
  return handleInfiniteListGet(request, ({ rawParams, cursor, rawLimit }) => {
    const { q, status } = parseListSearchParams(rawParams);
    return queryProductsPage({
      q,
      status,
      cursor,
      limit: parseInfiniteLimit(rawLimit),
    });
  });
}
