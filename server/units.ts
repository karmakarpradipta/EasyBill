"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { products, units } from "@/db/schema";
import { getPgErrorCode } from "@/lib/db-errors";
import { getSession } from "@/lib/session";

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

const setUnitActiveSchema = z.object({
  id: z.string().uuid("Invalid unit ID."),
  isActive: z.boolean(),
});

const deleteUnitSchema = z.object({
  id: z.string().uuid("Invalid unit ID."),
});

type ActionResult = { success: true } | { success: false; message: string };

function normalizeSymbol(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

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
      symbol: normalizeSymbol(parsed.data.symbol),
      nameBn: normalizeSymbol(parsed.data.nameBn),
      allowDecimal: parsed.data.allowDecimal,
    });
    revalidatePath("/dashboard/units");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A unit with this name already exists.",
      };
    }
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
        symbol: normalizeSymbol(parsed.data.symbol),
        nameBn: normalizeSymbol(parsed.data.nameBn),
        allowDecimal: parsed.data.allowDecimal,
      })
      .where(eq(units.id, parsed.data.id))
      .returning({ id: units.id });

    if (updated.length === 0) {
      return { success: false, message: "Unit not found." };
    }

    revalidatePath("/dashboard/units");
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

export async function setUnitActive(input: {
  id: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = setUnitActiveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  const updated = await db
    .update(units)
    .set({ isActive: parsed.data.isActive })
    .where(eq(units.id, parsed.data.id))
    .returning({ id: units.id });

  if (updated.length === 0) {
    return { success: false, message: "Unit not found." };
  }

  revalidatePath("/dashboard/units");
  return { success: true };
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

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/bills/new");
  revalidatePath("/dashboard/trash");
  return { success: true };
}
