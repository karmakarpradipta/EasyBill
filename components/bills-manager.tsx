"use client";

import type { BillFilterMarket, BillListRow } from "@/lib/bills-query";
import { BillsListView } from "@/components/bills-list-view";

export function BillsManager({
  initialBills,
  initialNextCursor,
  initialHasMore,
  markets,
  query,
  fromDate,
  toDate,
  selectedMarketId,
}: {
  initialBills: BillListRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  markets: BillFilterMarket[];
  query: string;
  fromDate: string;
  toDate: string;
  selectedMarketId: string;
}) {
  return (
    <BillsListView
      mode="active"
      initialBills={initialBills}
      initialNextCursor={initialNextCursor}
      initialHasMore={initialHasMore}
      markets={markets}
      query={query}
      fromDate={fromDate}
      toDate={toDate}
      selectedMarketId={selectedMarketId}
    />
  );
}
