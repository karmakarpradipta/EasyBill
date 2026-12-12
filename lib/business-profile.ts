import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { businessProfile } from "@/db/schema";

export interface BusinessProfileData {
  businessName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoData: string | null;
  logoMimeType: string | null;
  billPrefix: string;
  billLanguage: "en" | "bn";
}

/**
 * Fetches the singleton business profile row (`id = 1`), creating it with
 * schema defaults on first access.
 */
export async function getOrCreateBusinessProfile(): Promise<BusinessProfileData> {
  await db
    .insert(businessProfile)
    .values({ id: 1 })
    .onConflictDoNothing({ target: businessProfile.id });

  const [row] = await db
    .select({
      businessName: businessProfile.businessName,
      address: businessProfile.address,
      phone: businessProfile.phone,
      email: businessProfile.email,
      logoData: businessProfile.logoData,
      logoMimeType: businessProfile.logoMimeType,
      billPrefix: businessProfile.billPrefix,
      billLanguage: businessProfile.billLanguage,
    })
    .from(businessProfile)
    .where(eq(businessProfile.id, 1))
    .limit(1);

  return row;
}
