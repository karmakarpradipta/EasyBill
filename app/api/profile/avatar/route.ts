import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  AvatarValidationError,
  deleteProfileImageObject,
  extractUserAvatarKey,
  uploadProfileImage,
} from "@/lib/s3-client";
import { getSessionFromHeaders } from "@/lib/session";

export async function POST(request: Request) {
  let session;
  try {
    session = await getSessionFromHeaders(request.headers);
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503 },
    );
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please select an image file to upload." },
      { status: 400 },
    );
  }

  try {
    const previousKey = extractUserAvatarKey(
      session.user.image,
      session.user.id,
    );
    const { key, url } = await uploadProfileImage({
      userId: session.user.id,
      file,
    });

    await auth.api.updateUser({
      body: { image: url },
      headers: request.headers,
    });

    if (previousKey && previousKey !== key) {
      await deleteProfileImageObject(previousKey).catch(() => {});
    }

    return NextResponse.json({ image: url });
  } catch (error) {
    if (error instanceof AvatarValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message =
      error instanceof Error ? error.message : "Failed to upload profile image.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  let session;
  try {
    session = await getSessionFromHeaders(request.headers);
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503 },
    );
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
      await deleteProfileImageObject(previousKey).catch(() => {});
    }

    return NextResponse.json({ image: null });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to remove profile image.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
