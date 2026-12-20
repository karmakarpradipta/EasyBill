"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  billItems,
  bills,
  customers,
  markets,
  productPackUnits,
  products,
  units,
} from "@/db/schema";
import { DomainValidationError, getPgErrorCode } from "@/lib/db-errors";
import { chunkArray } from "@/lib/pagination";
import { getSession } from "@/lib/session";
import {
  getPermanentDeleteImpact,
  type TrashItemType,
} from "@/lib/trash";

const trashItemRefSchema = z.object({
  type: z.enum(["bill", "customer", "product", "unit", "market"]),
  id: z.string().uuid("Invalid item ID."),
});

const trashItemsArraySchema = z
  .array(trashItemRefSchema)
  .min(1, "Select at least one item.")
  .max(500, "Select at most 500 items at once.");

export interface TrashItemRef {
  type: TrashItemType;
  id: string;
}

function revalidateAllDashboardPaths() {
  updateTag("dashboard-overview");
  updateTag("markets");
  updateTag("customers");
  updateTag("products");
  updateTag("units");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/bills", "layout");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/products", "layout");
  revalidatePath("/dashboard/rates");
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/markets");
  revalidatePath("/dashboard/trash");
}

function dedupeTrashRefs(items: TrashItemRef[]): TrashItemRef[] {
  const seen = new Set<string>();
  const out: TrashItemRef[] = [];
  for (const item of items) {
    const key = `${item.type}:${item.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export async function previewTrashPermanentDelete(items: TrashItemRef[]) {
  const session = await getSession();
  if (!session) {
    return {
      selectedCount: 0,
      cascadeCustomersCount: 0,
      cascadeProductsCount: 0,
      cascadeBillsCount: 0,
      error: "Unauthorized" as const,
    };
  }
  const unique = dedupeTrashRefs(items);
  const parsed = trashItemsArraySchema.safeParse(unique);
  if (!parsed.success) {
    return {
      selectedCount: 0,
      cascadeCustomersCount: 0,
      cascadeProductsCount: 0,
      cascadeBillsCount: 0,
      error: "Invalid selection." as const,
    };
  }
  return getPermanentDeleteImpact(parsed.data);
}

export async function restoreTrashItems(
  items: TrashItemRef[],
): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const unique = dedupeTrashRefs(items);
  const parsed = trashItemsArraySchema.safeParse(unique);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid selection.",
    };
  }

  const refs = parsed.data;
  const marketIds = refs.filter((r) => r.type === "market").map((r) => r.id);
  const customerIds = refs
    .filter((r) => r.type === "customer")
    .map((r) => r.id);
  const billIds = refs.filter((r) => r.type === "bill").map((r) => r.id);
  const unitIds = refs.filter((r) => r.type === "unit").map((r) => r.id);
  const productIds = refs.filter((r) => r.type === "product").map((r) => r.id);

  try {
    const restoredCount = await db.transaction(async (tx) => {
      let countRestored = 0;

      // 1. Collect parent markets & customers needed for selected customers/bills
      const parentMarketIds = new Set<string>(marketIds);
      const parentCustomerIds = new Set<string>(customerIds);
      const parentUnitIds = new Set<string>(unitIds);

      if (billIds.length > 0) {
        for (const chunk of chunkArray(billIds)) {
          const billParents = await tx
            .select({ customerId: bills.customerId, marketId: bills.marketId })
            .from(bills)
            .where(inArray(bills.id, chunk));
          for (const row of billParents) {
            parentCustomerIds.add(row.customerId);
            parentMarketIds.add(row.marketId);
          }
        }
      }

      // Also include parent customers/markets of bills cascade-deleted under selected markets
      // (a customer may have moved markets before the old market was deleted).
      if (marketIds.length > 0) {
        for (const chunk of chunkArray(marketIds)) {
          const cascadedBillParents = await tx
            .select({ customerId: bills.customerId, marketId: bills.marketId })
            .from(bills)
            .where(
              and(
                eq(bills.isSoftDeleted, true),
                inArray(bills.deletedByParentId, chunk),
              ),
            );
          for (const row of cascadedBillParents) {
            parentCustomerIds.add(row.customerId);
            parentMarketIds.add(row.marketId);
          }
        }
      }

      if (parentCustomerIds.size > 0) {
        for (const chunk of chunkArray(Array.from(parentCustomerIds))) {
          const custParents = await tx
            .select({ marketId: customers.marketId })
            .from(customers)
            .where(inArray(customers.id, chunk));
          for (const row of custParents) {
            parentMarketIds.add(row.marketId);
          }
        }
      }

      if (productIds.length > 0) {
        for (const chunk of chunkArray(productIds)) {
          const prodParents = await tx
            .select({ baseUnitId: products.baseUnitId })
            .from(products)
            .where(inArray(products.id, chunk));
          for (const row of prodParents) {
            parentUnitIds.add(row.baseUnitId);
          }
        }
      }

      // 2. Restore units (+ products cascade-deleted with selected units)
      if (parentUnitIds.size > 0) {
        for (const chunk of chunkArray(Array.from(parentUnitIds))) {
          const restoredUnits = await tx
            .update(units)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(and(inArray(units.id, chunk), eq(units.isSoftDeleted, true)))
            .returning({ id: units.id });
          countRestored += restoredUnits.length;
        }
      }

      if (unitIds.length > 0 || productIds.length > 0) {
        const restoredProdIds = new Set<string>();
        for (const chunk of chunkArray(productIds)) {
          const rows = await tx
            .update(products)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(eq(products.isSoftDeleted, true), inArray(products.id, chunk)),
            )
            .returning({ id: products.id });
          for (const r of rows) restoredProdIds.add(r.id);
        }
        for (const chunk of chunkArray(unitIds)) {
          const rows = await tx
            .update(products)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(
                eq(products.isSoftDeleted, true),
                inArray(products.deletedByParentId, chunk),
              ),
            )
            .returning({ id: products.id });
          for (const r of rows) restoredProdIds.add(r.id);
        }
        countRestored += restoredProdIds.size;
      }

      // 3. Restore markets
      if (parentMarketIds.size > 0) {
        for (const chunk of chunkArray(Array.from(parentMarketIds))) {
          const restoredMarkets = await tx
            .update(markets)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(inArray(markets.id, chunk), eq(markets.isSoftDeleted, true)),
            )
            .returning({ id: markets.id });
          countRestored += restoredMarkets.length;
        }
      }

      // 4. Restore customers (selected, bill parents, or cascade-deleted with selected markets)
      if (parentCustomerIds.size > 0 || marketIds.length > 0) {
        const restoredCustIds = new Set<string>();
        for (const chunk of chunkArray(Array.from(parentCustomerIds))) {
          const rows = await tx
            .update(customers)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(
                eq(customers.isSoftDeleted, true),
                inArray(customers.id, chunk),
              ),
            )
            .returning({ id: customers.id });
          for (const r of rows) restoredCustIds.add(r.id);
        }
        for (const chunk of chunkArray(marketIds)) {
          const rows = await tx
            .update(customers)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(
                eq(customers.isSoftDeleted, true),
                inArray(customers.deletedByParentId, chunk),
              ),
            )
            .returning({ id: customers.id });
          for (const r of rows) restoredCustIds.add(r.id);
        }
        countRestored += restoredCustIds.size;
      }

      // 5. Restore bills (selected, or cascade-deleted with selected customers/markets)
      const parentCascadeIds = [...marketIds, ...customerIds];
      if (billIds.length > 0 || parentCascadeIds.length > 0) {
        const restoredBillIds = new Set<string>();
        for (const chunk of chunkArray(billIds)) {
          const rows = await tx
            .update(bills)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(and(eq(bills.isSoftDeleted, true), inArray(bills.id, chunk)))
            .returning({ id: bills.id });
          for (const r of rows) restoredBillIds.add(r.id);
        }
        for (const chunk of chunkArray(parentCascadeIds)) {
          const rows = await tx
            .update(bills)
            .set({
              isSoftDeleted: false,
              deletedAt: null,
              deletedByParentId: null,
            })
            .where(
              and(
                eq(bills.isSoftDeleted, true),
                inArray(bills.deletedByParentId, chunk),
              ),
            )
            .returning({ id: bills.id });
          for (const r of rows) restoredBillIds.add(r.id);
        }
        countRestored += restoredBillIds.size;
      }

      return countRestored;
    });

    if (restoredCount === 0) {
      return { success: false, message: "No matching items found in Trash." };
    }

    revalidateAllDashboardPaths();
    return { success: true, count: restoredCount };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message:
          "Cannot restore because an active item with the same name already exists.",
      };
    }
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    console.error("[trash] Failed to restore items:", error);
    return { success: false, message: "Could not restore items." };
  }
}

async function executePermanentDeleteRefs(
  refs: TrashItemRef[],
): Promise<number> {
  const marketIds = refs.filter((r) => r.type === "market").map((r) => r.id);
  const customerIds = refs
    .filter((r) => r.type === "customer")
    .map((r) => r.id);
  const billIds = refs.filter((r) => r.type === "bill").map((r) => r.id);
  const unitIds = refs.filter((r) => r.type === "unit").map((r) => r.id);
  const productIds = refs.filter((r) => r.type === "product").map((r) => r.id);

  return db.transaction(async (tx) => {
    let totalDeleted = 0;

    // 1. Validate trashed parents & collect strictly soft-deleted cascade children
    const trashedMarkets: string[] = [];
    for (const chunk of chunkArray(marketIds)) {
      const rows = await tx
        .select({ id: markets.id })
        .from(markets)
        .where(and(inArray(markets.id, chunk), eq(markets.isSoftDeleted, true)));
      for (const r of rows) trashedMarkets.push(r.id);
    }

    const customerIdSet = new Set<string>();
    for (const chunk of chunkArray(customerIds)) {
      const rows = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(inArray(customers.id, chunk), eq(customers.isSoftDeleted, true)),
        );
      for (const r of rows) customerIdSet.add(r.id);
    }
    for (const chunk of chunkArray(trashedMarkets)) {
      const rows = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            inArray(customers.marketId, chunk),
            eq(customers.isSoftDeleted, true),
          ),
        );
      for (const r of rows) customerIdSet.add(r.id);
    }
    const allCustomerIdsToDelete = Array.from(customerIdSet);

    const billIdSet = new Set<string>();
    for (const chunk of chunkArray(billIds)) {
      const rows = await tx
        .select({ id: bills.id })
        .from(bills)
        .where(and(inArray(bills.id, chunk), eq(bills.isSoftDeleted, true)));
      for (const r of rows) billIdSet.add(r.id);
    }
    for (const chunk of chunkArray(trashedMarkets)) {
      const rows = await tx
        .select({ id: bills.id })
        .from(bills)
        .where(
          and(inArray(bills.marketId, chunk), eq(bills.isSoftDeleted, true)),
        );
      for (const r of rows) billIdSet.add(r.id);
    }
    for (const chunk of chunkArray(allCustomerIdsToDelete)) {
      const rows = await tx
        .select({ id: bills.id })
        .from(bills)
        .where(
          and(inArray(bills.customerId, chunk), eq(bills.isSoftDeleted, true)),
        );
      for (const r of rows) billIdSet.add(r.id);
    }
    const allBillIdsToDelete = Array.from(billIdSet);

    // 2. Delete bill_items -> bills -> customers -> markets (all guarded isSoftDeleted = true)
    for (const chunk of chunkArray(allBillIdsToDelete)) {
      await tx.delete(billItems).where(inArray(billItems.billId, chunk));
      const deletedBills = await tx
        .delete(bills)
        .where(and(inArray(bills.id, chunk), eq(bills.isSoftDeleted, true)))
        .returning({ id: bills.id });
      totalDeleted += deletedBills.length;
    }

    for (const chunk of chunkArray(allCustomerIdsToDelete)) {
      const deletedCustomers = await tx
        .delete(customers)
        .where(
          and(inArray(customers.id, chunk), eq(customers.isSoftDeleted, true)),
        )
        .returning({ id: customers.id });
      totalDeleted += deletedCustomers.length;
    }

    for (const chunk of chunkArray(trashedMarkets)) {
      const deletedMarkets = await tx
        .delete(markets)
        .where(and(inArray(markets.id, chunk), eq(markets.isSoftDeleted, true)))
        .returning({ id: markets.id });
      totalDeleted += deletedMarkets.length;
    }

    // 3. Delete strictly soft-deleted products (+ unit cascade products) -> units
    const trashedUnits: string[] = [];
    for (const chunk of chunkArray(unitIds)) {
      const rows = await tx
        .select({ id: units.id })
        .from(units)
        .where(and(inArray(units.id, chunk), eq(units.isSoftDeleted, true)));
      for (const r of rows) trashedUnits.push(r.id);
    }

    const productIdSet = new Set<string>();
    for (const chunk of chunkArray(productIds)) {
      const rows = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(inArray(products.id, chunk), eq(products.isSoftDeleted, true)),
        );
      for (const r of rows) productIdSet.add(r.id);
    }
    for (const chunk of chunkArray(trashedUnits)) {
      const rows = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            inArray(products.baseUnitId, chunk),
            eq(products.isSoftDeleted, true),
          ),
        );
      for (const r of rows) productIdSet.add(r.id);
    }
    const allProductIdsToDelete = Array.from(productIdSet);

    for (const chunk of chunkArray(allProductIdsToDelete)) {
      await tx
        .delete(productPackUnits)
        .where(inArray(productPackUnits.productId, chunk));
      const deletedProducts = await tx
        .delete(products)
        .where(
          and(inArray(products.id, chunk), eq(products.isSoftDeleted, true)),
        )
        .returning({ id: products.id });
      totalDeleted += deletedProducts.length;
    }

    for (const chunk of chunkArray(trashedUnits)) {
      const deletedUnits = await tx
        .delete(units)
        .where(and(inArray(units.id, chunk), eq(units.isSoftDeleted, true)))
        .returning({ id: units.id });
      totalDeleted += deletedUnits.length;
    }

    return totalDeleted;
  });
}

export async function permanentDeleteTrashItems(
  items: TrashItemRef[],
): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const unique = dedupeTrashRefs(items);
  const parsed = trashItemsArraySchema.safeParse(unique);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid selection.",
    };
  }

  try {
    const deletedCount = await executePermanentDeleteRefs(parsed.data);

    if (deletedCount === 0) {
      return { success: false, message: "No matching items found in Trash." };
    }

    revalidateAllDashboardPaths();
    return { success: true, count: deletedCount };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23503") {
      return {
        success: false,
        message:
          "Cannot permanently delete a parent item while an active child record still references it.",
      };
    }
    console.error("[trash] Failed to permanently delete items:", error);
    return {
      success: false,
      message: "Could not permanently delete selected items.",
    };
  }
}

export async function emptyUniversalTrash(): Promise<
  { success: true; count: number } | { success: false; message: string }
> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const [bRows, cRows, mRows, pRows, uRows] = await Promise.all([
    db
      .select({ id: bills.id })
      .from(bills)
      .where(eq(bills.isSoftDeleted, true)),
    db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.isSoftDeleted, true)),
    db
      .select({ id: markets.id })
      .from(markets)
      .where(eq(markets.isSoftDeleted, true)),
    db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.isSoftDeleted, true)),
    db
      .select({ id: units.id })
      .from(units)
      .where(eq(units.isSoftDeleted, true)),
  ]);

  const allItems: TrashItemRef[] = [
    ...bRows.map((r) => ({ type: "bill" as const, id: r.id })),
    ...cRows.map((r) => ({ type: "customer" as const, id: r.id })),
    ...mRows.map((r) => ({ type: "market" as const, id: r.id })),
    ...pRows.map((r) => ({ type: "product" as const, id: r.id })),
    ...uRows.map((r) => ({ type: "unit" as const, id: r.id })),
  ];

  if (allItems.length === 0) {
    return { success: false, message: "Trash is already empty." };
  }

  try {
    const deletedCount = await executePermanentDeleteRefs(allItems);
    if (deletedCount === 0) {
      return { success: false, message: "Trash is already empty." };
    }
    revalidateAllDashboardPaths();
    return { success: true, count: deletedCount };
  } catch (error) {
    if (getPgErrorCode(error) === "23503") {
      return {
        success: false,
        message:
          "Cannot permanently delete a parent item while an active child record still references it.",
      };
    }
    console.error("[trash] Failed to empty trash:", error);
    return {
      success: false,
      message: "Could not empty Trash. Please try again.",
    };
  }
}
