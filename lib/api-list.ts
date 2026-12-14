import { NextResponse } from "next/server";
import { normalizeLanguage, type Language } from "@/lib/i18n";
import { getSession } from "@/lib/session";

export interface ApiListContext {
  rawParams: Record<string, string>;
  cursor: string | null;
  rawLimit: string | null;
  lang: Language;
}

/**
 * Authenticates GET infinite-scroll API requests, normalizes search params,
 * and returns a non-cached JSON response.
 */
export async function handleInfiniteListGet<T>(
  request: Request,
  loader: (ctx: ApiListContext) => Promise<T>,
) {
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

  try {
    const payload = await loader({
      rawParams,
      cursor: url.searchParams.get("cursor"),
      rawLimit: url.searchParams.get("limit"),
      lang: normalizeLanguage(session.user.language),
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("Failed to load paginated list:", err);
    return NextResponse.json(
      { error: "Failed to load list items." },
      { status: 500 },
    );
  }
}
