"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { products, units } from "@/db/schema";
import { getPgErrorCode } from "@/lib/db-errors";
import { getSession } from "@/lib/session";
import { normalizeOptionalText } from "@/lib/validation";

const unitFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Unit name is required.")
    .max(80, "Unit name must be 80 characters or fewer."),
  symbol: z
    .string()
    .trim()
    .max(20, "Symbol must be 20 characters or fewer.")
    .optional()
    .nullable(),
  nameBn: z
    .string()
    .trim()
    .max(150, "Bengali name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  allowDecimal: z.boolean(),
});

const updateUnitSchema = unitFieldsSchema.extend({
  id: z.string().uuid("Invalid unit ID."),
});

const deleteUnitSchema = z.object({
  id: z.string().uuid("Invalid unit ID."),
});

function revalidateUnitPaths() {
  updateTag("units");
  updateTag("products");
  updateTag("dashboard-overview");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/products", "layout");
  revalidatePath("/dashboard/rates");
  revalidatePath("/dashboard/bills", "layout");
  revalidatePath("/dashboard/trash");
}

type ActionResult = { success: true } | { success: false; message: string };

export async function createUnit(input: {
  name: string;
  symbol?: string | null;
  nameBn?: string | null;
  allowDecimal: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = unitFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid unit details.",
    };
  }

  try {
    await db.insert(units).values({
      name: parsed.data.name,
      symbol: normalizeOptionalText(parsed.data.symbol),
      nameBn: normalizeOptionalText(parsed.data.nameBn),
      allowDecimal: parsed.data.allowDecimal,
    });
    revalidateUnitPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A unit with this name already exists.",
      };
    }
    console.error("[units] Failed to create unit:", error);
    return { success: false, message: "Could not create unit." };
  }
}

export async function updateUnit(input: {
  id: string;
  name: string;
  symbol?: string | null;
  nameBn?: string | null;
  allowDecimal: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateUnitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid unit details.",
    };
  }

  try {
    const updated = await db
      .update(units)
      .set({
        name: parsed.data.name,
        symbol: normalizeOptionalText(parsed.data.symbol),
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        allowDecimal: parsed.data.allowDecimal,
      })
      .where(and(eq(units.id, parsed.data.id), eq(units.isSoftDeleted, false)))
      .returning({ id: units.id });

    if (updated.length === 0) {
      return { success: false, message: "Unit not found." };
    }

    revalidateUnitPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A unit with this name already exists.",
      };
    }
    return { success: false, message: "Could not update unit." };
  }
}

export async function deleteUnit(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = deleteUnitSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid unit ID." };
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(units)
      .set({
        isSoftDeleted: true,
        deletedAt: now,
        deletedByParentId: null,
      })
      .where(and(eq(units.id, parsed.data.id), eq(units.isSoftDeleted, false)))
      .returning({ id: units.id });

    if (rows.length === 0) {
      return [];
    }

    await tx
      .update(products)
      .set({
        isSoftDeleted: true,
        deletedAt: now,
        deletedByParentId: parsed.data.id,
      })
      .where(
        and(
          eq(products.baseUnitId, parsed.data.id),
          eq(products.isSoftDeleted, false),
        ),
      );

    return rows;
  });

  if (updated.length === 0) {
    return { success: false, message: "Unit not found." };
  }

  revalidateUnitPaths();
  return { success: true };
}
