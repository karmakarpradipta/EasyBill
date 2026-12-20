"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import Decimal from "decimal.js";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  billCounters,
  billItems,
  bills,
  businessProfile,
  customers,
  markets,
  productPackUnits,
  products,
  units,
} from "@/db/schema";
import {
  getBillDetail,
  getBillsDetailByIds,
  type BillDetail,
} from "@/lib/bill-form-data";
import {
  getBusinessProfileSummary,
  type BusinessProfileData,
} from "@/lib/business-profile";
import { DomainValidationError, getPgErrorCode } from "@/lib/db-errors";
import {
  calculateBillLine,
  calculateBillTotals,
  MAX_MONEY_AMOUNT,
} from "@/lib/money";
import { isValidCalendarDate } from "@/lib/pagination";
import { getSession } from "@/lib/session";
import { MAX_NUMERIC_INPUT_LENGTH, normalizeOptionalText } from "@/lib/validation";
import { restoreTrashItems } from "@/server/trash";

const billItemInputSchema = z
  .object({
    productId: z.string().uuid("Select a valid product.").nullable(),
    legacyBillItemId: z.string().uuid().optional().nullable(),
    packUnitId: z.string().uuid().nullable(),
    quantity: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
    rate: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
    discountType: z.enum(["none", "flat", "percent"]),
    discountValue: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
  })
  .refine((item) => Boolean(item.productId || item.legacyBillItemId), {
    message: "Select a valid product.",
  });

const billFieldsSchema = z.object({
  deliveryDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid delivery date."),
  customerId: z.string().uuid("Please select a customer."),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer.")
    .optional()
    .nullable(),
  items: z
    .array(billItemInputSchema)
    .min(1, "Add at least one product row to the bill.")
    .max(100, "A single bill can have at most 100 items."),
});

const updateBillSchema = billFieldsSchema.extend({
  id: z.string().uuid("Invalid bill ID."),
});

const billIdSchema = z.object({
  id: z.string().uuid("Invalid bill ID."),
});

export type BillFormSubmitInput = z.input<typeof billFieldsSchema>;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function revalidateBillRelatedPaths(billIds?: string | string[]) {
  updateTag("dashboard-overview");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/bills/loadsheet");
  revalidatePath("/dashboard/trash");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/markets");
  revalidatePath("/dashboard/products", "layout");
  revalidatePath("/dashboard/units");
  const ids = Array.isArray(billIds) ? billIds : billIds ? [billIds] : [];
  for (const billId of ids) {
    revalidatePath(`/dashboard/bills/${billId}`);
    revalidatePath(`/dashboard/bills/${billId}/edit`);
  }
}

async function resolveAndValidateBillPayload(
  tx: Tx,
  data: z.infer<typeof billFieldsSchema>,
  options: {
    isCreate: boolean;
    existingBillId?: string;
    existingCustomerId?: string;
    existingProductIds?: Set<string>;
    existingPackIds?: Set<string>;
  },
) {
  if (!isValidCalendarDate(data.deliveryDate)) {
    throw new DomainValidationError("Enter a valid delivery date.");
  }

  const [customerRow] = await tx
    .select({
      id: customers.id,
      name: customers.name,
      nameBn: customers.nameBn,
      phone: customers.phone,
      address: customers.address,
      addressBn: customers.addressBn,
      isSoftDeleted: customers.isSoftDeleted,
      marketId: markets.id,
      marketName: markets.name,
      marketNameBn: markets.nameBn,
      marketIsSoftDeleted: markets.isSoftDeleted,
    })
    .from(customers)
    .innerJoin(markets, eq(customers.marketId, markets.id))
    .where(eq(customers.id, data.customerId))
    .for("share")
    .limit(1);

  if (!customerRow) {
    throw new DomainValidationError("Selected customer was not found.");
  }
  const customerAllowedWhileTrashed =
    !options.isCreate && options.existingCustomerId === customerRow.id;
  if (
    !customerAllowedWhileTrashed &&
    (customerRow.isSoftDeleted || customerRow.marketIsSoftDeleted)
  ) {
    throw new DomainValidationError(
      "Selected customer or market is in Trash.",
    );
  }

  const productIds = Array.from(
    new Set(
      data.items
        .map((item) => item.productId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const legacyItemIds = Array.from(
    new Set(
      data.items
        .filter((item) => !item.productId && item.legacyBillItemId)
        .map((item) => item.legacyBillItemId as string),
    ),
  );
  const packUnitIds = Array.from(
    new Set(
      data.items
        .map((item) => item.packUnitId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const productRows =
    productIds.length > 0
      ? await tx
          .select({
            id: products.id,
            name: products.name,
            nameBn: products.nameBn,
            isSoftDeleted: products.isSoftDeleted,
            baseUnitName: units.name,
            baseUnitNameBn: units.nameBn,
            baseUnitSymbol: units.symbol,
            baseUnitAllowDecimal: units.allowDecimal,
            baseUnitIsSoftDeleted: units.isSoftDeleted,
          })
          .from(products)
          .innerJoin(units, eq(products.baseUnitId, units.id))
          .where(inArray(products.id, productIds))
          .for("share")
      : [];

  const legacyItemRows =
    legacyItemIds.length > 0 && options.existingBillId
      ? await tx
          .select({
            id: billItems.id,
            productId: billItems.productId,
            packUnitId: billItems.packUnitId,
            productName: billItems.productName,
            productNameBn: billItems.productNameBn,
            unitName: billItems.unitName,
            unitNameBn: billItems.unitNameBn,
            baseUnitName: billItems.baseUnitName,
            baseUnitNameBn: billItems.baseUnitNameBn,
            baseUnitSymbol: billItems.baseUnitSymbol,
            conversionFactorSnapshot: billItems.conversionFactorSnapshot,
          })
          .from(billItems)
          .where(
            and(
              eq(billItems.billId, options.existingBillId),
              inArray(billItems.id, legacyItemIds),
              isNull(billItems.productId),
            ),
          )
      : [];

  const packRows =
    packUnitIds.length > 0
      ? await tx
          .select({
            id: productPackUnits.id,
            productId: productPackUnits.productId,
            name: productPackUnits.name,
            nameBn: productPackUnits.nameBn,
            quantityInBase: productPackUnits.quantityInBase,
            isSoftDeleted: productPackUnits.isSoftDeleted,
          })
          .from(productPackUnits)
          .where(inArray(productPackUnits.id, packUnitIds))
          .for("share")
      : [];

  const productMap = new Map(productRows.map((row) => [row.id, row]));
  const legacyItemMap = new Map(legacyItemRows.map((row) => [row.id, row]));
  const packMap = new Map(packRows.map((row) => [row.id, row]));

  const resolvedItems = data.items.map((item, idx) => {
    if (!item.productId) {
      const legacy = item.legacyBillItemId
        ? legacyItemMap.get(item.legacyBillItemId)
        : undefined;
      if (!legacy) {
        throw new DomainValidationError(
          `Row ${idx + 1}: Selected product was not found.`,
        );
      }
      const computed = calculateBillLine({
        quantity: item.quantity,
        rate: item.rate,
        discountType: item.discountType,
        discountValue: item.discountValue,
        allowDecimalQuantity: true,
      });
      if (!computed) {
        throw new DomainValidationError(
          `Row ${idx + 1}: Check quantity, rate, or discount values for "${legacy.productName}".`,
        );
      }
      return {
        position: idx + 1,
        productId: legacy.productId,
        packUnitId: legacy.packUnitId,
        productName: legacy.productName,
        productNameBn: legacy.productNameBn ?? null,
        unitName: legacy.unitName,
        unitNameBn: legacy.unitNameBn ?? null,
        baseUnitName: legacy.baseUnitName ?? null,
        baseUnitNameBn: legacy.baseUnitNameBn ?? null,
        baseUnitSymbol: legacy.baseUnitSymbol ?? null,
        conversionFactorSnapshot: legacy.conversionFactorSnapshot,
        ...computed,
      };
    }

    const product = productMap.get(item.productId);
    if (!product) {
      throw new DomainValidationError(
        `Row ${idx + 1}: Selected product was not found.`,
      );
    }
    const productAllowedWhileTrashed =
      !options.isCreate && Boolean(options.existingProductIds?.has(product.id));
    if (
      !productAllowedWhileTrashed &&
      (product.isSoftDeleted || product.baseUnitIsSoftDeleted)
    ) {
      throw new DomainValidationError(
        `Row ${idx + 1}: "${product.name}" is in Trash.`,
      );
    }

    let unitName = product.baseUnitName;
    let unitNameBn = product.baseUnitNameBn ?? null;
    let allowDecimalQuantity = product.baseUnitAllowDecimal;
    let conversionFactorSnapshot = "1.000";

    if (item.packUnitId) {
      const pack = packMap.get(item.packUnitId);
      if (!pack || pack.productId !== product.id) {
        throw new DomainValidationError(
          `Row ${idx + 1}: Selected pack unit does not belong to "${product.name}".`,
        );
      }
      const packAllowedWhileDeleted =
        !options.isCreate && Boolean(options.existingPackIds?.has(pack.id));
      if (!packAllowedWhileDeleted && pack.isSoftDeleted) {
        throw new DomainValidationError(
          `Row ${idx + 1}: Selected pack unit "${pack.name}" is no longer active.`,
        );
      }
      unitName = pack.name;
      unitNameBn = pack.nameBn ?? null;
      allowDecimalQuantity = true;
      conversionFactorSnapshot = pack.quantityInBase;
    }

    const computed = calculateBillLine({
      quantity: item.quantity,
      rate: item.rate,
      discountType: item.discountType,
      discountValue: item.discountValue,
      allowDecimalQuantity,
    });
    if (!computed) {
      throw new DomainValidationError(
        `Row ${idx + 1}: Check quantity, rate, or discount values for "${product.name}".`,
      );
    }

    return {
      position: idx + 1,
      productId: product.id,
      packUnitId: item.packUnitId,
      productName: product.name,
      productNameBn: product.nameBn ?? null,
      unitName,
      unitNameBn,
      baseUnitName: product.baseUnitName,
      baseUnitNameBn: product.baseUnitNameBn ?? null,
      baseUnitSymbol: product.baseUnitSymbol ?? null,
      conversionFactorSnapshot,
      ...computed,
    };
  });

  const totals = calculateBillTotals(resolvedItems);
  if (
    new Decimal(totals.subtotal).gt(MAX_MONEY_AMOUNT) ||
    new Decimal(totals.totalDiscount).gt(MAX_MONEY_AMOUNT) ||
    new Decimal(totals.totalAmount).gt(MAX_MONEY_AMOUNT)
  ) {
    throw new DomainValidationError(
      "Bill total exceeds maximum supported amount.",
    );
  }

  return {
    customerRow,
    resolvedItems,
    totals,
  };
}

export async function createBill(
  input: BillFormSubmitInput,
): Promise<
  | { success: true; id: string; billNumber: string }
  | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = billFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill details.",
    };
  }

  const data = parsed.data;
  const calendarYear = Number(data.deliveryDate.slice(0, 4));
  const billMonthNum = Number(data.deliveryDate.slice(5, 7));
  // Indian Financial Year (April–March): 2026 covers Apr 2026 – Mar 2027.
  const billYear = billMonthNum >= 4 ? calendarYear : calendarYear - 1;
  const fyStartShort = String(billYear).slice(-2);
  const fyEndShort = String(billYear + 1).slice(-2);

  try {
    const created = await db.transaction(async (tx) => {
      const { customerRow, resolvedItems, totals } =
        await resolveAndValidateBillPayload(tx, data, { isCreate: true });
      const profileRows = await tx
        .select({ billPrefix: businessProfile.billPrefix })
        .from(businessProfile)
        .where(eq(businessProfile.id, 1))
        .limit(1);

      const profile = profileRows[0];

      const rawPrefix = (profile?.billPrefix || "INV")
        .trim()
        .replace(/[^A-Za-z0-9]/g, "")
        .toUpperCase()
        .slice(0, 4);
      const prefix = rawPrefix || "INV";

      const [counter] = await tx
        .insert(billCounters)
        .values({ year: billYear, lastNumber: 1 })
        .onConflictDoUpdate({
          target: billCounters.year,
          set: { lastNumber: sql`${billCounters.lastNumber} + 1` },
        })
        .returning({ lastNumber: billCounters.lastNumber });

      const sequence = counter.lastNumber;
      const paddedSequence = String(sequence).padStart(5, "0");
      const billNumber = `${prefix}-${fyStartShort}${fyEndShort}-${paddedSequence}`;

      const [insertedBill] = await tx
        .insert(bills)
        .values({
          billNumber,
          billYear,
          sequence,
          deliveryDate: data.deliveryDate,
          customerId: customerRow.id,
          marketId: customerRow.marketId,
          customerName: customerRow.name,
          customerNameBn: customerRow.nameBn ?? null,
          customerPhone: customerRow.phone,
          customerAddress: customerRow.address,
          customerAddressBn: customerRow.addressBn ?? null,
          marketName: customerRow.marketName,
          marketNameBn: customerRow.marketNameBn ?? null,
          subtotal: totals.subtotal,
          totalDiscount: totals.totalDiscount,
          totalAmount: totals.totalAmount,
          notes: normalizeOptionalText(data.notes),
        })
        .returning({ id: bills.id, billNumber: bills.billNumber });

      await tx.insert(billItems).values(
        resolvedItems.map((item) => ({
          billId: insertedBill.id,
          ...item,
        })),
      );

      return insertedBill;
    });

    revalidateBillRelatedPaths(created.id);
    return { success: true, id: created.id, billNumber: created.billNumber };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23503") {
      return {
        success: false,
        message: "A referenced customer, product, or pack unit is no longer available.",
      };
    }
    console.error("[bills] Failed to create bill:", error);
    return { success: false, message: "Could not create bill." };
  }
}

export async function updateBill(
  input: BillFormSubmitInput & { id: string },
): Promise<
  { success: true; id: string } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateBillSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill details.",
    };
  }

  const data = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: bills.id,
          isSoftDeleted: bills.isSoftDeleted,
          customerId: bills.customerId,
        })
        .from(bills)
        .where(eq(bills.id, data.id))
        .for("update")
        .limit(1);

      if (!existing) {
        throw new DomainValidationError("Bill not found.");
      }
      if (existing.isSoftDeleted) {
        throw new DomainValidationError("Restore the bill before editing it.");
      }

      const existingItems = await tx
        .select({
          productId: billItems.productId,
          packUnitId: billItems.packUnitId,
        })
        .from(billItems)
        .where(eq(billItems.billId, data.id));

      const existingProductIds = new Set(
        existingItems
          .map((item) => item.productId)
          .filter((id): id is string => Boolean(id)),
      );
      const existingPackIds = new Set(
        existingItems
          .map((item) => item.packUnitId)
          .filter((id): id is string => Boolean(id)),
      );

      const { customerRow, resolvedItems, totals } =
        await resolveAndValidateBillPayload(tx, data, {
          isCreate: false,
          existingBillId: data.id,
          existingCustomerId: existing.customerId,
          existingProductIds,
          existingPackIds,
        });

      const updatedRows = await tx
        .update(bills)
        .set({
          deliveryDate: data.deliveryDate,
          customerId: customerRow.id,
          marketId: customerRow.marketId,
          customerName: customerRow.name,
          customerNameBn: customerRow.nameBn ?? null,
          customerPhone: customerRow.phone,
          customerAddress: customerRow.address,
          customerAddressBn: customerRow.addressBn ?? null,
          marketName: customerRow.marketName,
          marketNameBn: customerRow.marketNameBn ?? null,
          subtotal: totals.subtotal,
          totalDiscount: totals.totalDiscount,
          totalAmount: totals.totalAmount,
          notes: normalizeOptionalText(data.notes),
        })
        .where(and(eq(bills.id, data.id), eq(bills.isSoftDeleted, false)))
        .returning({ id: bills.id });

      if (updatedRows.length === 0) {
        throw new DomainValidationError("Restore the bill before editing it.");
      }

      await tx.delete(billItems).where(eq(billItems.billId, data.id));

      await tx.insert(billItems).values(
        resolvedItems.map((item) => ({
          billId: data.id,
          ...item,
        })),
      );
    });

    revalidateBillRelatedPaths(data.id);
    return { success: true, id: data.id };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    const pgCode = getPgErrorCode(error);
    if (pgCode === "23503") {
      return {
        success: false,
        message: "A referenced customer, product, or pack unit is no longer available.",
      };
    }
    if (pgCode === "23505") {
      return {
        success: false,
        message: "This bill was updated concurrently. Please try again.",
      };
    }
    console.error("[bills] Failed to update bill:", error);
    return { success: false, message: "Could not update bill." };
  }
}

const billIdsSchema = z
  .array(z.string().uuid("Invalid bill ID."))
  .min(1, "Select at least one bill.")
  .max(100, "Select at most 100 bills at once.");

export async function softDeleteBill(
  id: string,
): Promise<{ success: true } | { success: false; message: string }> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = billIdSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid bill ID." };
  }

  try {
    const updated = await db
      .update(bills)
      .set({ isSoftDeleted: true, deletedAt: new Date() })
      .where(and(eq(bills.id, parsed.data.id), eq(bills.isSoftDeleted, false)))
      .returning({ id: bills.id });

    if (updated.length === 0) {
      return { success: false, message: "Bill not found." };
    }

    revalidateBillRelatedPaths(parsed.data.id);
    return { success: true };
  } catch (error) {
    console.error("[bills] Failed to delete bill:", error);
    return { success: false, message: "Could not delete bill." };
  }
}

export async function softDeleteBills(
  ids: string[],
): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const uniqueIds = Array.from(new Set(ids));
  const parsed = billIdsSchema.safeParse(uniqueIds);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill selection.",
    };
  }

  try {
    const updated = await db
      .update(bills)
      .set({ isSoftDeleted: true, deletedAt: new Date() })
      .where(
        and(inArray(bills.id, parsed.data), eq(bills.isSoftDeleted, false)),
      )
      .returning({ id: bills.id });

    if (updated.length === 0) {
      return { success: false, message: "No matching active bills found." };
    }

    revalidateBillRelatedPaths(updated.map((row) => row.id));
    return { success: true, count: updated.length };
  } catch (error) {
    console.error("[bills] Failed to delete bills:", error);
    return { success: false, message: "Could not delete selected bills." };
  }
}

export async function restoreBill(
  id: string,
): Promise<{ success: true } | { success: false; message: string }> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = billIdSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid bill ID." };
  }

  const res = await restoreTrashItems([{ type: "bill", id: parsed.data.id }]);
  if (!res.success) {
    return res;
  }

  return { success: true };
}

export async function restoreBills(
  ids: string[],
): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const uniqueIds = Array.from(new Set(ids));
  const parsed = billIdsSchema.safeParse(uniqueIds);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill selection.",
    };
  }

  const matchingTrashed = await db
    .select({ id: bills.id })
    .from(bills)
    .where(and(inArray(bills.id, parsed.data), eq(bills.isSoftDeleted, true)));

  if (matchingTrashed.length === 0) {
    return { success: false, message: "No matching bills found in trash." };
  }

  const res = await restoreTrashItems(
    matchingTrashed.map((row) => ({ type: "bill" as const, id: row.id })),
  );
  if (!res.success) {
    return res;
  }

  return { success: true, count: res.count };
}

export async function permanentDeleteBills(
  ids: string[],
): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const uniqueIds = Array.from(new Set(ids));
  const parsed = billIdsSchema.safeParse(uniqueIds);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill selection.",
    };
  }

  try {
    const deletedIds = await db.transaction(async (tx) => {
      const targetRows = await tx
        .select({ id: bills.id })
        .from(bills)
        .where(
          and(inArray(bills.id, parsed.data), eq(bills.isSoftDeleted, true)),
        );

      const targetIds = targetRows.map((row) => row.id);
      if (targetIds.length === 0) {
        return [];
      }

      // Explicitly delete all child bill_items first, then the parent bills.
      await tx.delete(billItems).where(inArray(billItems.billId, targetIds));
      await tx.delete(bills).where(inArray(bills.id, targetIds));

      return targetIds;
    });

    if (deletedIds.length === 0) {
      return { success: false, message: "No matching bills found in trash." };
    }

    revalidateBillRelatedPaths(deletedIds);
    return { success: true, count: deletedIds.length };
  } catch (error) {
    console.error("[bills] Failed to permanently delete bills:", error);
    return {
      success: false,
      message: "Could not permanently delete bills.",
    };
  }
}

/**
 * Fetches full bill details and business profile for client-side PDF rendering.
 */
export async function getBillPdfData(
  id: string,
): Promise<
  | { success: true; bill: BillDetail; businessProfile: BusinessProfileData }
  | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = billIdSchema.safeParse({ id });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill ID.",
    };
  }

  try {
    const [bill, businessProfile] = await Promise.all([
      getBillDetail(parsed.data.id),
      getBusinessProfileSummary(),
    ]);

    if (!bill) {
      return { success: false, message: "Bill not found." };
    }

    return { success: true, bill, businessProfile };
  } catch (error) {
    console.error("[bills] Failed to load bill PDF data:", error);
    return {
      success: false,
      message: "Could not load bill details.",
    };
  }
}

/**
 * Fetches full bill details and business profile for client-side batch PDF printing.
 */
export async function getBillsBatchPdfData(
  ids: string[],
): Promise<
  | { success: true; bills: BillDetail[]; businessProfile: BusinessProfileData }
  | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const uniqueIds = Array.from(new Set(ids));
  const parsed = billIdsSchema.safeParse(uniqueIds);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill selection.",
    };
  }

  try {
    const [billDetails, businessProfile] = await Promise.all([
      getBillsDetailByIds(parsed.data),
      getBusinessProfileSummary(),
    ]);

    if (billDetails.length === 0) {
      return { success: false, message: "No matching bills found." };
    }

    return { success: true, bills: billDetails, businessProfile };
  } catch (error) {
    console.error("[bills] Failed to load batch PDF bills:", error);
    return {
      success: false,
      message: "Could not load bills.",
    };
  }
}
