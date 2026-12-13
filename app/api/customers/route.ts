import { handleInfiniteListGet } from "@/lib/api-list";
import {
  parseMarketFilterParam,
  queryCustomersPage,
} from "@/lib/master-lists-query";
import { parseInfiniteLimit, parseListSearchParams } from "@/lib/pagination";

export async function GET(request: Request) {
  return handleInfiniteListGet(request, ({ rawParams, cursor, rawLimit }) => {
    const { q } = parseListSearchParams(rawParams);
    const marketId = parseMarketFilterParam(rawParams.market);
    return queryCustomersPage({
      q,
      marketId,
      cursor,
      limit: parseInfiniteLimit(rawLimit),
    });
  });
}
