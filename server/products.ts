"use server";

import { revalidatePath, updateTag } from "next/cache";
import Decimal from "decimal.js";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { productPackUnits, products, units } from "@/db/schema";
import { DomainValidationError, getPgErrorCode } from "@/lib/db-errors";
import {
  calculatePackRate,
  MAX_MONEY_AMOUNT,
  parseDecimalInput,
} from "@/lib/money";
import { getSession } from "@/lib/session";
import { MAX_NUMERIC_INPUT_LENGTH, normalizeOptionalText } from "@/lib/validation";

type ActionResult = { success: true } | { success: false; message: string };

type UpdateProductRateResult =
  | {
      success: true;
      defaultRate: string;
      updatedPackCount: number;
      updatedPacks: Array<{ id: string; rate: string }>;
    }
  | { success: false; message: string };

class PackRateOverflowError extends Error {
  constructor() {
    super(
      "Updated rate causes one or more pack unit rates to exceed the maximum allowed amount.",
    );
  }
}

class ProductNotFoundError extends Error {
  constructor() {
    super("Product not found.");
  }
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
  defaultRate: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
});

const updateProductSchema = productFieldsSchema.extend({
  id: z.string().uuid("Invalid product ID."),
});

const updateProductRateSchema = z.object({
  id: z.string().uuid("Invalid product ID."),
  defaultRate: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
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
  quantityInBase: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
  rate: z.string().trim().max(MAX_NUMERIC_INPUT_LENGTH),
});

const updatePackUnitSchema = packUnitFieldsSchema.extend({
  id: z.string().uuid("Invalid pack unit ID."),
});

function revalidateProductPaths(productId?: string) {
  updateTag("products");
  updateTag("dashboard-overview");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/rates");
  if (productId) {
    revalidatePath(`/dashboard/products/${productId}`);
  }
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/bills", "layout");
  revalidatePath("/dashboard/trash");
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function recalculatePackRatesForProduct(
  tx: DbTransaction,
  productId: string,
  newBaseRate: string,
): Promise<Array<{ id: string; rate: string }>> {
  const activePacks = await tx
    .select({
      id: productPackUnits.id,
      quantityInBase: productPackUnits.quantityInBase,
    })
    .from(productPackUnits)
    .where(
      and(
        eq(productPackUnits.productId, productId),
        eq(productPackUnits.isSoftDeleted, false),
      ),
    );

  if (activePacks.length === 0) {
    return [];
  }

  const updatedPacks: Array<{ id: string; rate: string }> = [];
  for (const pack of activePacks) {
    const recalculated = calculatePackRate(pack.quantityInBase, newBaseRate);
    if (!recalculated || new Decimal(recalculated).gt(MAX_MONEY_AMOUNT)) {
      throw new PackRateOverflowError();
    }
    await tx
      .update(productPackUnits)
      .set({ rate: recalculated })
      .where(eq(productPackUnits.id, pack.id));
    updatedPacks.push({ id: pack.id, rate: recalculated });
  }

  return updatedPacks;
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

  try {
    await db.transaction(async (tx) => {
      const [baseUnit] = await tx
        .select({
          id: units.id,
          isSoftDeleted: units.isSoftDeleted,
        })
        .from(units)
        .where(eq(units.id, parsed.data.baseUnitId))
        .for("share")
        .limit(1);

      if (!baseUnit || baseUnit.isSoftDeleted) {
        throw new DomainValidationError("Selected base unit was not found.");
      }

      await tx.insert(products).values({
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        baseUnitId: parsed.data.baseUnitId,
        defaultRate: normalizedRate,
      });
    });
    revalidateProductPaths();
    return { success: true };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A product with this name already exists.",
      };
    }
    console.error("[products] Failed to create product:", error);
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

  try {
    await db.transaction(async (tx) => {
      const [baseUnit] = await tx
        .select({
          id: units.id,
          isSoftDeleted: units.isSoftDeleted,
          allowDecimal: units.allowDecimal,
        })
        .from(units)
        .where(eq(units.id, parsed.data.baseUnitId))
        .for("share")
        .limit(1);

      if (!baseUnit || baseUnit.isSoftDeleted) {
        throw new DomainValidationError("Selected base unit was not found.");
      }

      const [existing] = await tx
        .select({
          id: products.id,
          defaultRate: products.defaultRate,
        })
        .from(products)
        .where(
          and(eq(products.id, parsed.data.id), eq(products.isSoftDeleted, false)),
        )
        .for("update")
        .limit(1);

      if (!existing) {
        throw new ProductNotFoundError();
      }

      if (!baseUnit.allowDecimal) {
        const packRows = await tx
          .select({ quantityInBase: productPackUnits.quantityInBase })
          .from(productPackUnits)
          .where(
            and(
              eq(productPackUnits.productId, parsed.data.id),
              eq(productPackUnits.isSoftDeleted, false),
            ),
          );
        const hasFractionalPack = packRows.some(
          (pack) =>
            !parseDecimalInput(pack.quantityInBase, {
              scale: 0,
              maxIntegerDigits: 11,
              allowZero: false,
            }),
        );
        if (hasFractionalPack) {
          throw new DomainValidationError(
            "Cannot switch to a whole-number unit while fractional pack quantities exist.",
          );
        }
      }

      await tx
        .update(products)
        .set({
          name: parsed.data.name,
          nameBn: normalizeOptionalText(parsed.data.nameBn),
          baseUnitId: parsed.data.baseUnitId,
          defaultRate: normalizedRate,
        })
        .where(eq(products.id, parsed.data.id));

      if (!new Decimal(existing.defaultRate).eq(normalizedRate)) {
        await recalculatePackRatesForProduct(tx, parsed.data.id, normalizedRate);
      }
    });

    revalidateProductPaths(parsed.data.id);
    return { success: true };
  } catch (error) {
    if (
      error instanceof DomainValidationError ||
      error instanceof ProductNotFoundError ||
      error instanceof PackRateOverflowError
    ) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A product with this name already exists.",
      };
    }
    console.error("[products] Failed to update product:", error);
    return { success: false, message: "Could not update product." };
  }
}

export async function updateProductRate(input: {
  id: string;
  defaultRate: string;
}): Promise<UpdateProductRateResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateProductRateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid product rate.",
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

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: products.id,
          defaultRate: products.defaultRate,
        })
        .from(products)
        .where(
          and(eq(products.id, parsed.data.id), eq(products.isSoftDeleted, false)),
        )
        .limit(1);

      if (!existing) {
        throw new ProductNotFoundError();
      }

      const rateChanged = !new Decimal(existing.defaultRate).eq(normalizedRate);

      await tx
        .update(products)
        .set({ defaultRate: normalizedRate })
        .where(eq(products.id, parsed.data.id));

      const updatedPacks = rateChanged
        ? await recalculatePackRatesForProduct(tx, parsed.data.id, normalizedRate)
        : [];

      return {
        defaultRate: normalizedRate,
        updatedPackCount: updatedPacks.length,
        updatedPacks,
      };
    });

    revalidateProductPaths(parsed.data.id);
    return {
      success: true,
      defaultRate: result.defaultRate,
      updatedPackCount: result.updatedPackCount,
      updatedPacks: result.updatedPacks,
    };
  } catch (error) {
    if (
      error instanceof ProductNotFoundError ||
      error instanceof PackRateOverflowError
    ) {
      return { success: false, message: error.message };
    }
    return { success: false, message: "Could not update product rate." };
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
