import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAvatarPresetById } from "@/lib/avatar-presets";
import {
  AvatarValidationError,
  deleteProfileImageObject,
  extractUserAvatarKey,
  MAX_AVATAR_BYTES,
  uploadProfileImage,
} from "@/lib/s3-client";
import { getSessionFromHeaders } from "@/lib/session";

const MAX_MULTIPART_OVERHEAD_BYTES = 128 * 1024;
const presetPayloadSchema = z.object({
  presetId: z.string().trim().min(1),
});

function isSameOriginMutation(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return secFetchSite === "same-origin";
  }

  try {
    const requestOrigin = new URL(request.url).origin;
    return origin === requestOrigin;
  } catch {
    return false;
  }
}

async function authorizeAvatarMutation(request: Request) {
  if (!isSameOriginMutation(request)) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  let session;
  try {
    session = await getSessionFromHeaders(request.headers);
  } catch {
    return {
      error: NextResponse.json(
        { error: "Service temporarily unavailable." },
        { status: 503 },
      ),
    };
  }
  if (!session) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { session };
}

export async function POST(request: Request) {
  const authCheck = await authorizeAvatarMutation(request);
  if ("error" in authCheck) {
    return authCheck.error;
  }
  const { session } = authCheck;

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_AVATAR_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
    ) {
      return NextResponse.json(
        { error: "Image must be 5 MB or smaller." },
        { status: 413 },
      );
    }
  } else {
    return NextResponse.json(
      { error: "Content-Length header is required." },
      { status: 411 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid upload payload." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please select an image file to upload." },
      { status: 400 },
    );
  }

  let uploadedKey: string | null = null;
  try {
    const previousKey = extractUserAvatarKey(
      session.user.image,
      session.user.id,
    );
    const { key, url } = await uploadProfileImage({
      userId: session.user.id,
      file,
    });
    uploadedKey = key;

    await auth.api.updateUser({
      body: { image: url },
      headers: request.headers,
    });

    if (previousKey && previousKey !== key) {
      await deleteProfileImageObject(previousKey).catch((err) => {
        console.error("[avatar] Failed to delete previous avatar object:", err);
      });
    }

    return NextResponse.json({ image: url });
  } catch (error) {
    if (uploadedKey) {
      await deleteProfileImageObject(uploadedKey).catch((err) => {
        console.error("[avatar] Failed to clean up orphaned upload:", err);
      });
    }

    if (error instanceof AvatarValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[avatar] Upload failed:", error);
    return NextResponse.json(
      { error: "Failed to upload profile image." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const authCheck = await authorizeAvatarMutation(request);
  if ("error" in authCheck) {
    return authCheck.error;
  }
  const { session } = authCheck;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid avatar preset request." },
      { status: 400 },
    );
  }

  const parsed = presetPayloadSchema.safeParse(rawBody);
  const preset = parsed.success
    ? getAvatarPresetById(parsed.data.presetId)
    : null;
  if (!preset) {
    return NextResponse.json(
      { error: "Please choose a valid default profile picture." },
      { status: 400 },
    );
  }

  try {
    const previousKey = extractUserAvatarKey(
      session.user.image,
      session.user.id,
    );

    await auth.api.updateUser({
      body: { image: preset.url },
      headers: request.headers,
    });

    if (previousKey) {
      await deleteProfileImageObject(previousKey).catch((err) => {
        console.error("[avatar] Failed to delete previous avatar object:", err);
      });
    }

    return NextResponse.json({ image: preset.url });
  } catch (error) {
    console.error("[avatar] Preset update failed:", error);
    return NextResponse.json(
      { error: "Failed to update profile image." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const authCheck = await authorizeAvatarMutation(request);
  if ("error" in authCheck) {
    return authCheck.error;
  }
  const { session } = authCheck;

  try {
    const previousKey = extractUserAvatarKey(
      session.user.image,
      session.user.id,
    );

    await auth.api.updateUser({
      body: { image: null },
      headers: request.headers,
    });

    if (previousKey) {
      await deleteProfileImageObject(previousKey).catch((err) => {
        console.error("[avatar] Failed to delete avatar object:", err);
      });
    }

    return NextResponse.json({ image: null });
  } catch (error) {
    console.error("[avatar] Removal failed:", error);
    return NextResponse.json(
      { error: "Failed to remove profile image." },
      { status: 500 },
    );
  }
}
