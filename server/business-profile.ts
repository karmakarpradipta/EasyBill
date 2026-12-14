"use server";

import { revalidatePath, updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { businessProfile } from "@/db/schema";
import type { BusinessProfileData } from "@/lib/business-profile";
import { getSession } from "@/lib/session";

const MAX_LOGO_DATA_LENGTH = 280_000;
const LOGO_DATA_URL_REGEX =
  /^data:(image\/(?:png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/;

function toNullableTrimmed(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

const updateBusinessProfileSchema = z.object({
  businessName: z
    .string()
    .trim()
    .max(150, "Business name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  businessNameBn: z
    .string()
    .trim()
    .max(150, "Bengali business name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  address: z
    .string()
    .trim()
    .max(500, "Address must be 500 characters or fewer.")
    .optional()
    .nullable(),
  addressBn: z
    .string()
    .trim()
    .max(500, "Bengali address must be 500 characters or fewer.")
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .max(40, "Phone number must be 40 characters or fewer.")
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || z.string().email().safeParse(val).success,
      "Please enter a valid email address.",
    )
    .optional()
    .nullable(),
  billPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Bill prefix is required.")
    .max(4, "Bill prefix must be 4 characters or fewer.")
    .regex(/^[A-Za-z0-9]+$/, "Bill prefix can only contain letters and numbers."),
  billLanguage: z.enum(["en", "bn"]),
  logoData: z
    .string()
    .max(MAX_LOGO_DATA_LENGTH, "Logo image is too large.")
    .regex(LOGO_DATA_URL_REGEX, "Logo must be a valid PNG, JPEG, or WebP image.")
    .nullable(),
});

export type UpdateBusinessProfileInput = z.input<
  typeof updateBusinessProfileSchema
>;

export async function updateBusinessProfile(
  input: UpdateBusinessProfileInput,
): Promise<
  | { success: true; profile: BusinessProfileData }
  | { success: false; message: string }
> {
  const session = await getSession();

  if (!session) {
    return { success: false, message: "Unauthorized" };
  }

  const parsed = updateBusinessProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid business details.",
    };
  }

  const data = parsed.data;
  const logoData = data.logoData ?? null;
  const mimeMatch = logoData ? logoData.match(LOGO_DATA_URL_REGEX) : null;
  const logoMimeType = mimeMatch?.[1] ?? null;

  const values = {
    businessName: toNullableTrimmed(data.businessName),
    businessNameBn: toNullableTrimmed(data.businessNameBn),
    address: toNullableTrimmed(data.address),
    addressBn: toNullableTrimmed(data.addressBn),
    phone: toNullableTrimmed(data.phone),
    email: toNullableTrimmed(data.email),
    billPrefix: data.billPrefix,
    billLanguage: data.billLanguage,
    logoData,
    logoMimeType,
  };

  await db
    .insert(businessProfile)
    .values({ id: 1 })
    .onConflictDoNothing({ target: businessProfile.id });

  const [updated] = await db
    .update(businessProfile)
    .set(values)
    .where(eq(businessProfile.id, 1))
    .returning({
      businessName: businessProfile.businessName,
      businessNameBn: businessProfile.businessNameBn,
      address: businessProfile.address,
      addressBn: businessProfile.addressBn,
      phone: businessProfile.phone,
      email: businessProfile.email,
      logoData: businessProfile.logoData,
      logoMimeType: businessProfile.logoMimeType,
      billPrefix: businessProfile.billPrefix,
      billLanguage: businessProfile.billLanguage,
    });

  updateTag("business-profile");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/bills", "layout");

  return { success: true, profile: updated };
}
