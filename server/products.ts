"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { billItems, productPackUnits, products, units } from "@/db/schema";
import { getPgErrorCode } from "@/lib/db-errors";
import { parseDecimalInput } from "@/lib/money";
import { getSession } from "@/lib/session";

type ActionResult = { success: true } | { success: false; message: string };

function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

const productFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Product name is required.")
    .max(150, "Product name must be 150 characters or fewer."),
  nameBn: z
    .string()
    .trim()
    .max(150, "Bengali name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  baseUnitId: z.string().uuid("Please select a base unit."),
  defaultRate: z.string().trim(),
});

const updateProductSchema = productFieldsSchema.extend({
  id: z.string().uuid("Invalid product ID."),
});

const setActiveSchema = z.object({
  id: z.string().uuid("Invalid record ID."),
  isActive: z.boolean(),
});

const idSchema = z.object({
  id: z.string().uuid("Invalid record ID."),
});

const packUnitFieldsSchema = z.object({
  productId: z.string().uuid("Invalid product ID."),
  name: z
    .string()
    .trim()
    .min(1, "Pack unit name is required.")
    .max(80, "Pack unit name must be 80 characters or fewer."),
  nameBn: z
    .string()
    .trim()
    .max(150, "Bengali name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  quantityInBase: z.string().trim(),
  rate: z.string().trim(),
});

const updatePackUnitSchema = packUnitFieldsSchema.extend({
  id: z.string().uuid("Invalid pack unit ID."),
});

function revalidateProductPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/bills/new");
  revalidatePath("/dashboard/trash");
}

export async function createProduct(input: {
  name: string;
  nameBn?: string | null;
  baseUnitId: string;
  defaultRate: string;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = productFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid product details.",
    };
  }

  const normalizedRate = parseDecimalInput(parsed.data.defaultRate, {
    scale: 2,
    maxIntegerDigits: 12,
    allowZero: true,
  });
  if (!normalizedRate) {
    return {
      success: false,
      message: "Enter a valid non-negative rate (up to 2 decimal places).",
    };
  }

  const [baseUnit] = await db
    .select({
      id: units.id,
      isActive: units.isActive,
      isSoftDeleted: units.isSoftDeleted,
    })
    .from(units)
    .where(eq(units.id, parsed.data.baseUnitId))
    .limit(1);

  if (!baseUnit || baseUnit.isSoftDeleted) {
    return { success: false, message: "Selected base unit was not found." };
  }

  if (!baseUnit) {
    return { success: false, message: "Selected base unit was not found." };
  }
  if (!baseUnit.isActive) {
    return {
      success: false,
      message: "Selected base unit is archived. Choose an active unit.",
    };
  }

  try {
    await db.insert(products).values({
      name: parsed.data.name,
      nameBn: normalizeOptionalText(parsed.data.nameBn),
      baseUnitId: parsed.data.baseUnitId,
      defaultRate: normalizedRate,
    });
    revalidateProductPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A product with this name already exists.",
      };
    }
    return { success: false, message: "Could not create product." };
  }
}

export async function updateProduct(input: {
  id: string;
  name: string;
  nameBn?: string | null;
  baseUnitId: string;
  defaultRate: string;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateProductSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid product details.",
    };
  }

  const normalizedRate = parseDecimalInput(parsed.data.defaultRate, {
    scale: 2,
    maxIntegerDigits: 12,
    allowZero: true,
  });
  if (!normalizedRate) {
    return {
      success: false,
      message: "Enter a valid non-negative rate (up to 2 decimal places).",
    };
  }

  const [baseUnit] = await db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.id, parsed.data.baseUnitId))
    .limit(1);

  if (!baseUnit) {
    return { success: false, message: "Selected base unit was not found." };
  }

  try {
    const updated = await db
      .update(products)
      .set({
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        baseUnitId: parsed.data.baseUnitId,
        defaultRate: normalizedRate,
      })
      .where(eq(products.id, parsed.data.id))
      .returning({ id: products.id });

    if (updated.length === 0) {
      return { success: false, message: "Product not found." };
    }

    revalidateProductPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A product with this name already exists.",
      };
    }
    return { success: false, message: "Could not update product." };
  }
}

export async function setProductActive(input: {
  id: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  const updated = await db
    .update(products)
    .set({ isActive: parsed.data.isActive })
    .where(eq(products.id, parsed.data.id))
    .returning({ id: products.id });

  if (updated.length === 0) {
    return { success: false, message: "Product not found." };
  }

  revalidatePath("/dashboard/products");
  return { success: true };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = idSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid product ID." };
  }

  const updated = await db
    .update(products)
    .set({
      isSoftDeleted: true,
      deletedAt: new Date(),
      deletedByParentId: null,
    })
    .where(
      and(eq(products.id, parsed.data.id), eq(products.isSoftDeleted, false)),
    )
    .returning({ id: products.id });

  if (updated.length === 0) {
    return { success: false, message: "Product not found." };
  }

  revalidateProductPaths();
  return { success: true };
}

async function validatePackFields(input: {
  productId: string;
  quantityInBase: string;
  rate: string;
}) {
  const [row] = await db
    .select({
      productId: products.id,
      allowDecimal: units.allowDecimal,
    })
    .from(products)
    .innerJoin(units, eq(products.baseUnitId, units.id))
    .where(eq(products.id, input.productId))
    .limit(1);

  if (!row) {
    return { ok: false as const, message: "Product not found." };
  }

  const normalizedQty = parseDecimalInput(input.quantityInBase, {
    scale: row.allowDecimal ? 3 : 0,
    maxIntegerDigits: 11,
    allowZero: false,
  });
  if (!normalizedQty) {
    return {
      ok: false as const,
      message: row.allowDecimal
        ? "Enter a valid positive quantity (up to 3 decimal places)."
        : "This product's base unit only allows whole-number quantities.",
    };
  }

  const normalizedRate = parseDecimalInput(input.rate, {
    scale: 2,
    maxIntegerDigits: 12,
    allowZero: true,
  });
  if (!normalizedRate) {
    return {
      ok: false as const,
      message: "Enter a valid non-negative pack rate (up to 2 decimal places).",
    };
  }

  return { ok: true as const, normalizedQty, normalizedRate };
}

export async function createPackUnit(input: {
  productId: string;
  name: string;
  nameBn?: string | null;
  quantityInBase: string;
  rate: string;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = packUnitFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid pack unit details.",
    };
  }

  const validated = await validatePackFields(parsed.data);
  if (!validated.ok) {
    return { success: false, message: validated.message };
  }

  try {
    await db.insert(productPackUnits).values({
      productId: parsed.data.productId,
      name: parsed.data.name,
      nameBn: normalizeOptionalText(parsed.data.nameBn),
      quantityInBase: validated.normalizedQty,
      rate: validated.normalizedRate,
    });
    revalidatePath("/dashboard/products");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A pack unit with this name already exists for this product.",
      };
    }
    return { success: false, message: "Could not create pack unit." };
  }
}

export async function updatePackUnit(input: {
  id: string;
  productId: string;
  name: string;
  nameBn?: string | null;
  quantityInBase: string;
  rate: string;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updatePackUnitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid pack unit details.",
    };
  }

  const validated = await validatePackFields(parsed.data);
  if (!validated.ok) {
    return { success: false, message: validated.message };
  }

  try {
    const updated = await db
      .update(productPackUnits)
      .set({
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        quantityInBase: validated.normalizedQty,
        rate: validated.normalizedRate,
      })
      .where(
        and(
          eq(productPackUnits.id, parsed.data.id),
          eq(productPackUnits.productId, parsed.data.productId),
        ),
      )
      .returning({ id: productPackUnits.id });

    if (updated.length === 0) {
      return { success: false, message: "Pack unit not found." };
    }

    revalidatePath("/dashboard/products");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A pack unit with this name already exists for this product.",
      };
    }
    return { success: false, message: "Could not update pack unit." };
  }
}

export async function setPackUnitActive(input: {
  id: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  const updated = await db
    .update(productPackUnits)
    .set({ isActive: parsed.data.isActive })
    .where(eq(productPackUnits.id, parsed.data.id))
    .returning({ id: productPackUnits.id });

  if (updated.length === 0) {
    return { success: false, message: "Pack unit not found." };
  }

  revalidatePath("/dashboard/products");
  return { success: true };
}

export async function deletePackUnit(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = idSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid pack unit ID." };
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(billItems)
    .where(eq(billItems.packUnitId, parsed.data.id));

  if (total > 0) {
    return {
      success: false,
      message: "This pack unit is used in bills and cannot be deleted. Archive it instead.",
    };
  }

  try {
    const deleted = await db
      .delete(productPackUnits)
      .where(eq(productPackUnits.id, parsed.data.id))
      .returning({ id: productPackUnits.id });

    if (deleted.length === 0) {
      return { success: false, message: "Pack unit not found." };
    }

    revalidatePath("/dashboard/products");
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23503") {
      return {
        success: false,
        message: "This pack unit is used in bills and cannot be deleted. Archive it instead.",
      };
    }
    return { success: false, message: "Could not delete pack unit." };
  }
}
