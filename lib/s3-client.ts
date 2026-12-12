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

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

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
 * Validates and uploads a profile image under `profile-images/<userId>/` in
 * the Neon Object Storage bucket and returns its key and public URL.
 */
export async function uploadProfileImage({
  userId,
  file,
}: {
  userId: string;
  file: File;
}): Promise<{ key: string; url: string }> {
  const ext = ALLOWED_IMAGE_TYPES[file.type];
  if (!ext) {
    throw new AvatarValidationError(
      "Unsupported image type. Please upload a PNG, JPEG, or WebP image.",
    );
  }

  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
    throw new AvatarValidationError("Image must be 5 MB or smaller.");
  }

  const endpoint = getStorageEndpoint();
  const key = `${AVATAR_FOLDER}/${userId}/${crypto.randomUUID()}.${ext}`;
  const body = Buffer.from(await file.arrayBuffer());

  await s3.send(
    new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      Body: body,
      ContentType: file.type,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return {
    key,
    url: `${endpoint}/${STORAGE_BUCKET}/${key}`,
  };
}

/**
 * Extracts the bucket object key if `imageUrl` points to an avatar owned by `userId`.
 */
export function extractUserAvatarKey(
  imageUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!imageUrl) return null;

  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, "");
  if (!endpoint) return null;

  const prefix = `${endpoint}/${STORAGE_BUCKET}/`;
  if (!imageUrl.startsWith(prefix)) return null;

  const key = imageUrl.slice(prefix.length);
  return key.startsWith(`${AVATAR_FOLDER}/${userId}/`) ? key : null;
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
