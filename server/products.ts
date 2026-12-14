"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { productPackUnits, products, units } from "@/db/schema";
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

function revalidateProductPaths(productId?: string) {
  updateTag("products");
  updateTag("dashboard-overview");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/products");
  if (productId) {
    revalidatePath(`/dashboard/products/${productId}`);
  }
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/bills", "layout");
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
      isSoftDeleted: units.isSoftDeleted,
    })
    .from(units)
    .where(eq(units.id, parsed.data.baseUnitId))
    .limit(1);

  if (!baseUnit || baseUnit.isSoftDeleted) {
    return { success: false, message: "Selected base unit was not found." };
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
    .select({
      id: units.id,
      isSoftDeleted: units.isSoftDeleted,
      allowDecimal: units.allowDecimal,
    })
    .from(units)
    .where(eq(units.id, parsed.data.baseUnitId))
    .limit(1);

  if (!baseUnit || baseUnit.isSoftDeleted) {
    return { success: false, message: "Selected base unit was not found." };
  }

  if (!baseUnit.allowDecimal) {
    const packRows = await db
      .select({ quantityInBase: productPackUnits.quantityInBase })
      .from(productPackUnits)
      .where(
        and(
          eq(productPackUnits.productId, parsed.data.id),
          eq(productPackUnits.isSoftDeleted, false),
        ),
      );
    const hasFractionalPack = packRows.some(
      (pack) => !parseDecimalInput(pack.quantityInBase, {
        scale: 0,
        maxIntegerDigits: 11,
        allowZero: false,
      }),
    );
    if (hasFractionalPack) {
      return {
        success: false,
        message:
          "Cannot switch to a whole-number unit while fractional pack quantities exist.",
      };
    }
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
      .where(
        and(eq(products.id, parsed.data.id), eq(products.isSoftDeleted, false)),
      )
      .returning({ id: products.id });

    if (updated.length === 0) {
      return { success: false, message: "Product not found." };
    }

    revalidateProductPaths(parsed.data.id);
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

  revalidateProductPaths(parsed.data.id);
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
    .where(
      and(
        eq(products.id, input.productId),
        eq(products.isSoftDeleted, false),
        eq(units.isSoftDeleted, false),
      ),
    )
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
    revalidateProductPaths(parsed.data.productId);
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
          eq(productPackUnits.isSoftDeleted, false),
        ),
      )
      .returning({ id: productPackUnits.id });

    if (updated.length === 0) {
      return { success: false, message: "Pack unit not found." };
    }

    revalidateProductPaths(parsed.data.productId);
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

export async function deletePackUnit(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = idSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid pack unit ID." };
  }

  try {
    const deleted = await db
      .update(productPackUnits)
      .set({
        isSoftDeleted: true,
        deletedAt: new Date(),
      })
      .where(
        and(
          eq(productPackUnits.id, parsed.data.id),
          eq(productPackUnits.isSoftDeleted, false),
        ),
      )
      .returning({
        id: productPackUnits.id,
        productId: productPackUnits.productId,
      });

    if (deleted.length === 0) {
      return { success: false, message: "Pack unit not found." };
    }

    revalidateProductPaths(deleted[0].productId);
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23503") {
      return {
        success: false,
        message: "Could not delete pack unit because it is still referenced.",
      };
    }
    return { success: false, message: "Could not delete pack unit." };
  }
}
