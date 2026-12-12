"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { bills, customers, markets } from "@/db/schema";
import { getPgErrorCode } from "@/lib/db-errors";
import { getSession } from "@/lib/session";

const marketFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Market name is required.")
    .max(120, "Market name must be 120 characters or fewer."),
  nameBn: z
    .string()
    .trim()
    .max(150, "Bengali name must be 150 characters or fewer.")
    .optional()
    .nullable(),
});

function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

const updateMarketSchema = marketFieldsSchema.extend({
  id: z.string().uuid("Invalid market ID."),
});

const setMarketActiveSchema = z.object({
  id: z.string().uuid("Invalid market ID."),
  isActive: z.boolean(),
});

const deleteMarketSchema = z.object({
  id: z.string().uuid("Invalid market ID."),
});

type ActionResult = { success: true } | { success: false; message: string };

export async function createMarket(input: {
  name: string;
  nameBn?: string | null;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = marketFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid market details.",
    };
  }

  try {
    await db.insert(markets).values({
      name: parsed.data.name,
      nameBn: normalizeOptionalText(parsed.data.nameBn),
    });
    revalidatePath("/dashboard/markets");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A market with this name already exists.",
      };
    }
    return { success: false, message: "Could not create market." };
  }
}

export async function updateMarket(input: {
  id: string;
  name: string;
  nameBn?: string | null;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateMarketSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid market details.",
    };
  }

  try {
    const updated = await db
      .update(markets)
      .set({
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
      })
      .where(eq(markets.id, parsed.data.id))
      .returning({ id: markets.id });

    if (updated.length === 0) {
      return { success: false, message: "Market not found." };
    }

    revalidatePath("/dashboard/markets");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A market with this name already exists.",
      };
    }
    return { success: false, message: "Could not update market." };
  }
}

export async function setMarketActive(input: {
  id: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = setMarketActiveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  const updated = await db
    .update(markets)
    .set({ isActive: parsed.data.isActive })
    .where(eq(markets.id, parsed.data.id))
    .returning({ id: markets.id });

  if (updated.length === 0) {
    return { success: false, message: "Market not found." };
  }

  revalidatePath("/dashboard/markets");
  return { success: true };
}

export async function deleteMarket(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = deleteMarketSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid market ID." };
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(markets)
      .set({
        isSoftDeleted: true,
        deletedAt: now,
        deletedByParentId: null,
      })
      .where(
        and(eq(markets.id, parsed.data.id), eq(markets.isSoftDeleted, false)),
      )
      .returning({ id: markets.id });

    if (rows.length === 0) {
      return [];
    }

    await tx
      .update(customers)
      .set({
        isSoftDeleted: true,
        deletedAt: now,
        deletedByParentId: parsed.data.id,
      })
      .where(
        and(
          eq(customers.marketId, parsed.data.id),
          eq(customers.isSoftDeleted, false),
        ),
      );

    await tx
      .update(bills)
      .set({
        isSoftDeleted: true,
        deletedAt: now,
        deletedByParentId: parsed.data.id,
      })
      .where(
        and(
          eq(bills.marketId, parsed.data.id),
          eq(bills.isSoftDeleted, false),
        ),
      );

    return rows;
  });

  if (updated.length === 0) {
    return { success: false, message: "Market not found." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/markets");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/trash");
  return { success: true };
}
