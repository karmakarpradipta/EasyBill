"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, or } from "drizzle-orm";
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
import { getPgErrorCode } from "@/lib/db-errors";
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
  .min(1, "Select at least one item.");

export interface TrashItemRef {
  type: TrashItemType;
  id: string;
}

function revalidateAllDashboardPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/bills/new");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/products");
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
        const billParents = await tx
          .select({ customerId: bills.customerId, marketId: bills.marketId })
          .from(bills)
          .where(inArray(bills.id, billIds));
        for (const row of billParents) {
          parentCustomerIds.add(row.customerId);
          parentMarketIds.add(row.marketId);
        }
      }

      if (parentCustomerIds.size > 0) {
        const custParents = await tx
          .select({ marketId: customers.marketId })
          .from(customers)
          .where(inArray(customers.id, Array.from(parentCustomerIds)));
        for (const row of custParents) {
          parentMarketIds.add(row.marketId);
        }
      }

      if (productIds.length > 0) {
        const prodParents = await tx
          .select({ baseUnitId: products.baseUnitId })
          .from(products)
          .where(inArray(products.id, productIds));
        for (const row of prodParents) {
          parentUnitIds.add(row.baseUnitId);
        }
      }

      // 2. Restore units (+ products cascade-deleted with selected units)
      if (parentUnitIds.size > 0) {
        const restoredUnits = await tx
          .update(units)
          .set({
            isSoftDeleted: false,
            deletedAt: null,
            deletedByParentId: null,
          })
          .where(
            and(
              inArray(units.id, Array.from(parentUnitIds)),
              eq(units.isSoftDeleted, true),
            ),
          )
          .returning({ id: units.id });
        countRestored += restoredUnits.length;
      }

      if (unitIds.length > 0 || productIds.length > 0) {
        const prodConditions = [];
        if (productIds.length > 0) {
          prodConditions.push(inArray(products.id, productIds));
        }
        if (unitIds.length > 0) {
          prodConditions.push(inArray(products.deletedByParentId, unitIds));
        }
        const restoredProds = await tx
          .update(products)
          .set({
            isSoftDeleted: false,
            deletedAt: null,
            deletedByParentId: null,
          })
          .where(and(eq(products.isSoftDeleted, true), or(...prodConditions)))
          .returning({ id: products.id });
        countRestored += restoredProds.length;
      }

      // 3. Restore markets
      if (parentMarketIds.size > 0) {
        const restoredMarkets = await tx
          .update(markets)
          .set({
            isSoftDeleted: false,
            deletedAt: null,
            deletedByParentId: null,
          })
          .where(
            and(
              inArray(markets.id, Array.from(parentMarketIds)),
              eq(markets.isSoftDeleted, true),
            ),
          )
          .returning({ id: markets.id });
        countRestored += restoredMarkets.length;
      }

      // 4. Restore customers (selected, bill parents, or cascade-deleted with selected markets)
      if (parentCustomerIds.size > 0 || marketIds.length > 0) {
        const custConditions = [];
        if (parentCustomerIds.size > 0) {
          custConditions.push(
            inArray(customers.id, Array.from(parentCustomerIds)),
          );
        }
        if (marketIds.length > 0) {
          custConditions.push(inArray(customers.deletedByParentId, marketIds));
        }
        const restoredCustomers = await tx
          .update(customers)
          .set({
            isSoftDeleted: false,
            deletedAt: null,
            deletedByParentId: null,
          })
          .where(and(eq(customers.isSoftDeleted, true), or(...custConditions)))
          .returning({ id: customers.id });
        countRestored += restoredCustomers.length;
      }

      // 5. Restore bills (selected, or cascade-deleted with selected customers/markets)
      const parentCascadeIds = [...marketIds, ...customerIds];
      if (billIds.length > 0 || parentCascadeIds.length > 0) {
        const billConditions = [];
        if (billIds.length > 0) {
          billConditions.push(inArray(bills.id, billIds));
        }
        if (parentCascadeIds.length > 0) {
          billConditions.push(inArray(bills.deletedByParentId, parentCascadeIds));
        }
        const restoredBills = await tx
          .update(bills)
          .set({
            isSoftDeleted: false,
            deletedAt: null,
            deletedByParentId: null,
          })
          .where(and(eq(bills.isSoftDeleted, true), or(...billConditions)))
          .returning({ id: bills.id });
        countRestored += restoredBills.length;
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
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Could not restore items.",
    };
  }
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

  const refs = parsed.data;
  const marketIds = refs.filter((r) => r.type === "market").map((r) => r.id);
  const customerIds = refs
    .filter((r) => r.type === "customer")
    .map((r) => r.id);
  const billIds = refs.filter((r) => r.type === "bill").map((r) => r.id);
  const unitIds = refs.filter((r) => r.type === "unit").map((r) => r.id);
  const productIds = refs.filter((r) => r.type === "product").map((r) => r.id);

  try {
    const deletedCount = await db.transaction(async (tx) => {
      let totalDeleted = 0;

      // 1. Validate trashed parents & collect cascading customers/bills
      const trashedMarkets =
        marketIds.length > 0
          ? (
              await tx
                .select({ id: markets.id })
                .from(markets)
                .where(
                  and(
                    inArray(markets.id, marketIds),
                    eq(markets.isSoftDeleted, true),
                  ),
                )
            ).map((r) => r.id)
          : [];

      const trashedCustomers =
        customerIds.length > 0
          ? (
              await tx
                .select({ id: customers.id })
                .from(customers)
                .where(
                  and(
                    inArray(customers.id, customerIds),
                    eq(customers.isSoftDeleted, true),
                  ),
                )
            ).map((r) => r.id)
          : [];

      const marketCustomerRows =
        trashedMarkets.length > 0
          ? await tx
              .select({ id: customers.id })
              .from(customers)
              .where(inArray(customers.marketId, trashedMarkets))
          : [];

      const allCustomerIdsToDelete = Array.from(
        new Set([
          ...trashedCustomers,
          ...marketCustomerRows.map((c) => c.id),
        ]),
      );

      const trashedBills =
        billIds.length > 0
          ? (
              await tx
                .select({ id: bills.id })
                .from(bills)
                .where(
                  and(
                    inArray(bills.id, billIds),
                    eq(bills.isSoftDeleted, true),
                  ),
                )
            ).map((r) => r.id)
          : [];

      const cascadeBillConds = [];
      if (trashedMarkets.length > 0) {
        cascadeBillConds.push(inArray(bills.marketId, trashedMarkets));
      }
      if (allCustomerIdsToDelete.length > 0) {
        cascadeBillConds.push(
          inArray(bills.customerId, allCustomerIdsToDelete),
        );
      }
      const cascadeBillRows =
        cascadeBillConds.length > 0
          ? await tx
              .select({ id: bills.id })
              .from(bills)
              .where(or(...cascadeBillConds))
          : [];

      const allBillIdsToDelete = Array.from(
        new Set([...trashedBills, ...cascadeBillRows.map((b) => b.id)]),
      );

      // 2. Delete bill_items -> bills -> customers -> markets
      if (allBillIdsToDelete.length > 0) {
        await tx
          .delete(billItems)
          .where(inArray(billItems.billId, allBillIdsToDelete));
        const deletedBills = await tx
          .delete(bills)
          .where(inArray(bills.id, allBillIdsToDelete))
          .returning({ id: bills.id });
        totalDeleted += deletedBills.length;
      }

      if (allCustomerIdsToDelete.length > 0) {
        const deletedCustomers = await tx
          .delete(customers)
          .where(inArray(customers.id, allCustomerIdsToDelete))
          .returning({ id: customers.id });
        totalDeleted += deletedCustomers.length;
      }

      if (trashedMarkets.length > 0) {
        const deletedMarkets = await tx
          .delete(markets)
          .where(inArray(markets.id, trashedMarkets))
          .returning({ id: markets.id });
        totalDeleted += deletedMarkets.length;
      }

      // 3. Delete products (+ unit cascade products) -> units
      // (bill_items.product_id & pack_unit_id become NULL via ON DELETE SET NULL, preserving snapshots)
      const trashedUnits =
        unitIds.length > 0
          ? (
              await tx
                .select({ id: units.id })
                .from(units)
                .where(
                  and(inArray(units.id, unitIds), eq(units.isSoftDeleted, true)),
                )
            ).map((r) => r.id)
          : [];

      const trashedProducts =
        productIds.length > 0
          ? (
              await tx
                .select({ id: products.id })
                .from(products)
                .where(
                  and(
                    inArray(products.id, productIds),
                    eq(products.isSoftDeleted, true),
                  ),
                )
            ).map((r) => r.id)
          : [];

      const unitProductRows =
        trashedUnits.length > 0
          ? await tx
              .select({ id: products.id })
              .from(products)
              .where(inArray(products.baseUnitId, trashedUnits))
          : [];

      const allProductIdsToDelete = Array.from(
        new Set([
          ...trashedProducts,
          ...unitProductRows.map((p) => p.id),
        ]),
      );

      if (allProductIdsToDelete.length > 0) {
        await tx
          .delete(productPackUnits)
          .where(inArray(productPackUnits.productId, allProductIdsToDelete));
        const deletedProducts = await tx
          .delete(products)
          .where(inArray(products.id, allProductIdsToDelete))
          .returning({ id: products.id });
        totalDeleted += deletedProducts.length;
      }

      if (trashedUnits.length > 0) {
        const deletedUnits = await tx
          .delete(units)
          .where(inArray(units.id, trashedUnits))
          .returning({ id: units.id });
        totalDeleted += deletedUnits.length;
      }

      return totalDeleted;
    });

    if (deletedCount === 0) {
      return { success: false, message: "No matching items found in Trash." };
    }

    revalidateAllDashboardPaths();
    return { success: true, count: deletedCount };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Could not permanently delete selected items.",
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

  return permanentDeleteTrashItems(allItems);
}
