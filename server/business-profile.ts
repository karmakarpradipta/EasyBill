"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { businessProfile } from "@/db/schema";
import type { BusinessProfileData } from "@/lib/business-profile";
import { getSession } from "@/lib/session";
import { MAX_EMAIL_LENGTH, normalizeOptionalText } from "@/lib/validation";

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
    .max(MAX_EMAIL_LENGTH, "Email address is too long.")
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
  let session;
  try {
    session = await getSession();
  } catch (error) {
    console.error("[business-profile] Session check failed:", error);
    return { success: false, message: "Service temporarily unavailable." };
  }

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
  const values = {
    businessName: normalizeOptionalText(data.businessName),
    businessNameBn: normalizeOptionalText(data.businessNameBn),
    address: normalizeOptionalText(data.address),
    addressBn: normalizeOptionalText(data.addressBn),
    phone: normalizeOptionalText(data.phone),
    email: normalizeOptionalText(data.email),
    billPrefix: data.billPrefix,
    billLanguage: data.billLanguage,
  };

  try {
    const [updated] = await db
      .insert(businessProfile)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({
        target: businessProfile.id,
        set: values,
      })
      .returning({
        businessName: businessProfile.businessName,
        businessNameBn: businessProfile.businessNameBn,
        address: businessProfile.address,
        addressBn: businessProfile.addressBn,
        phone: businessProfile.phone,
        email: businessProfile.email,
        billPrefix: businessProfile.billPrefix,
        billLanguage: businessProfile.billLanguage,
      });

    updateTag("business-profile");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/bills", "layout");

    return { success: true, profile: updated };
  } catch (error) {
    console.error("[business-profile] Failed to update profile:", error);
    return { success: false, message: "Could not save business details." };
  }
}
