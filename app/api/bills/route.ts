import { NextResponse } from "next/server";
import { parseBillsFilterParams, queryBillsPage } from "@/lib/bills-query";
import { normalizeLanguage } from "@/lib/i18n";
import { getSession } from "@/lib/session";

export async function GET(request: Request) {
  let session;
  try {
    session = await getSession();
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable" },
      { status: 503 },
    );
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawParams: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    rawParams[key] = value;
  });

  const { q, fromDate, toDate, marketId } = parseBillsFilterParams(rawParams);
  const trashedParam = url.searchParams.get("trashed");
  const trashed = trashedParam === "1" || trashedParam === "true";
  const cursor = url.searchParams.get("cursor");
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "", 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;

  const lang = normalizeLanguage(session.user.language);
  try {
    const result = await queryBillsPage({
      q,
      fromDate,
      toDate,
      marketId,
      trashed,
      cursor,
      limit,
      lang,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("Failed to fetch bills list:", err);
    return NextResponse.json(
      { error: "Failed to load bills." },
      { status: 500 },
    );
  }
}
