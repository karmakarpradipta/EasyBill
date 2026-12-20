import { cache } from "react";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

function isUnauthorizedApiError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as { statusCode?: unknown; status?: unknown };
  return record.statusCode === 401 || record.status === "UNAUTHORIZED";
}

/**
 * Fetches the active Better Auth session from the provided headers, treating
 * `401` refresh races as signed-out (`null`) and normalizing infrastructure
 * errors into plain `Error` instances safe for RSC serialization.
 */
export async function getSessionFromHeaders(requestHeaders: Headers) {
  await io();
  try {
    return await auth.api.getSession({
      headers: requestHeaders,
    });
  } catch (error) {
    if (isUnauthorizedApiError(error)) {
      return null;
    }

    console.error("[session] Failed to verify session:", error);
    throw new Error(
      "Unable to verify your session right now. Please try again.",
    );
  }
}

export const getSession = cache(async () => {
  return getSessionFromHeaders(await headers());
});

export async function requireSession() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}
