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
  logoData: null,
  logoMimeType: null,
  billPrefix: "INV",
  billLanguage: "en",
};

/**
 * Cached read-only summary of the singleton business profile (`id = 1`)
 * excluding large base64 `logoData` blobs so bills, loadsheets, and PDFs
 * never pull unnecessary image bytes or issue an `INSERT` on read.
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

  if (!row) {
    return DEFAULT_BUSINESS_PROFILE;
  }

  return {
    ...row,
    logoData: null,
    logoMimeType: null,
  };
}

/**
 * Fetches the singleton business profile row (`id = 1`), creating it with
 * schema defaults only on initial cold setup if missing.
 */
export async function getOrCreateBusinessProfile(): Promise<BusinessProfileData> {
  "use cache";
  cacheLife("hours");
  cacheTag("business-profile");

  const selectColumns = {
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
  };

  const [existing] = await db
    .select(selectColumns)
    .from(businessProfile)
    .where(eq(businessProfile.id, 1))
    .limit(1);

  if (existing) {
    return existing;
  }

  await db
    .insert(businessProfile)
    .values({ id: 1 })
    .onConflictDoNothing({ target: businessProfile.id });

  const [row] = await db
    .select(selectColumns)
    .from(businessProfile)
    .where(eq(businessProfile.id, 1))
    .limit(1);

  return row ?? DEFAULT_BUSINESS_PROFILE;
}
