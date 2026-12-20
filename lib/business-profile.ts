import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { businessProfile } from "@/db/schema";
import type { BusinessProfileData } from "@/lib/business-profile-shared";
export {
  resolveBusinessProfileText,
  type BusinessProfileData,
} from "@/lib/business-profile-shared";

const DEFAULT_BUSINESS_PROFILE: BusinessProfileData = {
  businessName: null,
  businessNameBn: null,
  address: null,
  addressBn: null,
  phone: null,
  email: null,
  billPrefix: "INV",
  billLanguage: "en",
};

/**
 * Cached read-only summary of the singleton business profile (`id = 1`).
 * Never issues a write side-effect inside `"use cache"`; defaults are returned
 * until the user saves Business Profile settings.
 */
export async function getBusinessProfileSummary(): Promise<BusinessProfileData> {
  "use cache";
  cacheLife("hours");
  cacheTag("business-profile");

  const [row] = await db
    .select({
      businessName: businessProfile.businessName,
      businessNameBn: businessProfile.businessNameBn,
      address: businessProfile.address,
      addressBn: businessProfile.addressBn,
      phone: businessProfile.phone,
      email: businessProfile.email,
      billPrefix: businessProfile.billPrefix,
      billLanguage: businessProfile.billLanguage,
    })
    .from(businessProfile)
    .where(eq(businessProfile.id, 1))
    .limit(1);

  return row ?? DEFAULT_BUSINESS_PROFILE;
}
