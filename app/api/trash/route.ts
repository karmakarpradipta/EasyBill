import { NextResponse } from "next/server";
import { normalizeLanguage } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import {
  getUniversalTrashTree,
  parseTrashFilterParams,
  queryUniversalTrash,
} from "@/lib/trash";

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

  const { q, type, fromDate, toDate } = parseTrashFilterParams(rawParams);
  const lang = normalizeLanguage(session.user.language);
  const mode = url.searchParams.get("mode");
  const cursor = url.searchParams.get("cursor");

  try {
    if (mode === "list" || cursor) {
      const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "", 10);
      const limit =
        Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;

      const result = await queryUniversalTrash({
        q,
        type,
        fromDate,
        toDate,
        cursor,
        limit,
        lang,
      });

      return NextResponse.json(result, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const treeResult = await getUniversalTrashTree({
      lang,
      q,
      type,
      fromDate,
      toDate,
    });

    return NextResponse.json(treeResult, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("Failed to load trash:", err);
    return NextResponse.json(
      { error: "Failed to load trash items." },
      { status: 500 },
    );
  }
}
