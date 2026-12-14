import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export const s3 = new S3Client({ forcePathStyle: true });

export const STORAGE_BUCKET =
  process.env.NEON_STORAGE_BUCKET || "easybill-bucket";
export const AVATAR_FOLDER = "profile-images";
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const AVATAR_KEY_REGEX =
  /^profile-images\/[^/]+\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

type DetectedImageFormat = {
  ext: "jpg" | "png" | "webp";
  mime: "image/jpeg" | "image/png" | "image/webp";
};

function detectImageFormat(buf: Buffer): DetectedImageFormat | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

function getStorageEndpoint(): string {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, "");
  if (!endpoint) {
    throw new Error("AWS_ENDPOINT_URL_S3 is not configured.");
  }
  return endpoint;
}

export class AvatarValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AvatarValidationError";
  }
}

/**
 * Validates image size and binary signature (PNG, JPEG, WebP), then uploads to
 * `profile-images/<userId>/` in Neon Object Storage with safe Content-Disposition.
 */
export async function uploadProfileImage({
  userId,
  file,
}: {
  userId: string;
  file: File;
}): Promise<{ key: string; url: string }> {
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
    throw new AvatarValidationError("Image must be 5 MB or smaller.");
  }

  const body = Buffer.from(await file.arrayBuffer());
  if (body.length === 0 || body.length > MAX_AVATAR_BYTES) {
    throw new AvatarValidationError("Image must be 5 MB or smaller.");
  }

  const detected = detectImageFormat(body);
  if (!detected) {
    throw new AvatarValidationError(
      "Unsupported image type. Please upload a valid PNG, JPEG, or WebP image.",
    );
  }

  const endpoint = getStorageEndpoint();
  const key = `${AVATAR_FOLDER}/${userId}/${crypto.randomUUID()}.${detected.ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      Body: body,
      ContentType: detected.mime,
      ContentDisposition: "attachment",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return {
    key,
    url: `${endpoint}/${STORAGE_BUCKET}/${key}`,
  };
}

/**
 * Extracts and validates the bucket object key if `imageUrl` points strictly
 * to an avatar owned by `userId` in the configured S3 bucket.
 */
export function extractUserAvatarKey(
  imageUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!imageUrl) return null;

  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, "");
  if (!endpoint) return null;

  try {
    const endpointUrl = new URL(endpoint);
    const parsed = new URL(imageUrl);
    if (parsed.origin !== endpointUrl.origin) return null;

    const bucketPrefix = `/${STORAGE_BUCKET}/`;
    if (!parsed.pathname.startsWith(bucketPrefix)) return null;

    const key = parsed.pathname.slice(bucketPrefix.length);
    if (
      !key.startsWith(`${AVATAR_FOLDER}/${userId}/`) ||
      !AVATAR_KEY_REGEX.test(key)
    ) {
      return null;
    }

    return key;
  } catch {
    return null;
  }
}

/**
 * Deletes a previously uploaded avatar object from the Neon Object Storage bucket.
 */
export async function deleteProfileImageObject(key: string): Promise<void> {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
    }),
  );
}
