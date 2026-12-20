"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { bills, customers, markets } from "@/db/schema";
import { DomainValidationError, getPgErrorCode } from "@/lib/db-errors";
import { getSession } from "@/lib/session";
import { MAX_EMAIL_LENGTH, normalizeOptionalText } from "@/lib/validation";

type ActionResult = { success: true } | { success: false; message: string };

const customerFieldsSchema = z.object({
  marketId: z.string().uuid("Please select a market."),
  name: z
    .string()
    .trim()
    .min(1, "Customer name is required.")
    .max(150, "Customer name must be 150 characters or fewer."),
  nameBn: z
    .string()
    .trim()
    .max(150, "Bengali name must be 150 characters or fewer.")
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .max(40, "Phone number must be 40 characters or fewer.")
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .max(MAX_EMAIL_LENGTH, "Email address is too long.")
    .refine(
      (val) => val.length === 0 || z.string().email().safeParse(val).success,
      "Please enter a valid email address.",
    )
    .optional()
    .nullable(),
  address: z
    .string()
    .trim()
    .max(500, "Address must be 500 characters or fewer.")
    .optional()
    .nullable(),
  addressBn: z
    .string()
    .trim()
    .max(500, "Bengali address must be 500 characters or fewer.")
    .optional()
    .nullable(),
});

const updateCustomerSchema = customerFieldsSchema.extend({
  id: z.string().uuid("Invalid customer ID."),
});

const deleteCustomerSchema = z.object({
  id: z.string().uuid("Invalid customer ID."),
});

function revalidateCustomerPaths() {
  updateTag("customers");
  updateTag("dashboard-overview");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/bills", "layout");
  revalidatePath("/dashboard/markets");
  revalidatePath("/dashboard/products", "layout");
  revalidatePath("/dashboard/units");
  revalidatePath("/dashboard/trash");
}

export async function createCustomer(input: {
  marketId: string;
  name: string;
  nameBn?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  addressBn?: string | null;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = customerFieldsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid customer details.",
    };
  }

  try {
    await db.transaction(async (tx) => {
      const [market] = await tx
        .select({
          id: markets.id,
          isSoftDeleted: markets.isSoftDeleted,
        })
        .from(markets)
        .where(eq(markets.id, parsed.data.marketId))
        .for("share")
        .limit(1);

      if (!market || market.isSoftDeleted) {
        throw new DomainValidationError("Selected market was not found.");
      }

      await tx.insert(customers).values({
        marketId: parsed.data.marketId,
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        phone: normalizeOptionalText(parsed.data.phone),
        email: normalizeOptionalText(parsed.data.email),
        address: normalizeOptionalText(parsed.data.address),
        addressBn: normalizeOptionalText(parsed.data.addressBn),
      });
    });
    revalidateCustomerPaths();
    return { success: true };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A customer with this name already exists in the selected market.",
      };
    }
    console.error("[customers] Failed to create customer:", error);
    return { success: false, message: "Could not create customer." };
  }
}

export async function updateCustomer(input: {
  id: string;
  marketId: string;
  name: string;
  nameBn?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  addressBn?: string | null;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = updateCustomerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid customer details.",
    };
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const [market] = await tx
        .select({ id: markets.id, isSoftDeleted: markets.isSoftDeleted })
        .from(markets)
        .where(eq(markets.id, parsed.data.marketId))
        .for("share")
        .limit(1);

      if (!market || market.isSoftDeleted) {
        throw new DomainValidationError("Selected market was not found.");
      }

      return tx
        .update(customers)
        .set({
          marketId: parsed.data.marketId,
          name: parsed.data.name,
          nameBn: normalizeOptionalText(parsed.data.nameBn),
          phone: normalizeOptionalText(parsed.data.phone),
          email: normalizeOptionalText(parsed.data.email),
          address: normalizeOptionalText(parsed.data.address),
          addressBn: normalizeOptionalText(parsed.data.addressBn),
        })
        .where(
          and(
            eq(customers.id, parsed.data.id),
            eq(customers.isSoftDeleted, false),
          ),
        )
        .returning({ id: customers.id });
    });

    if (updated.length === 0) {
      return { success: false, message: "Customer not found." };
    }

    revalidateCustomerPaths();
    return { success: true };
  } catch (error) {
    if (error instanceof DomainValidationError) {
      return { success: false, message: error.message };
    }
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A customer with this name already exists in the selected market.",
      };
    }
    console.error("[customers] Failed to update customer:", error);
    return { success: false, message: "Could not update customer." };
  }
}

export async function deleteCustomer(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = deleteCustomerSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid customer ID." };
  }

  const now = new Date();
  try {
    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .update(customers)
        .set({
          isSoftDeleted: true,
          deletedAt: now,
          deletedByParentId: null,
        })
        .where(
          and(
            eq(customers.id, parsed.data.id),
            eq(customers.isSoftDeleted, false),
          ),
        )
        .returning({ id: customers.id });

      if (rows.length === 0) {
        return [];
      }

      await tx
        .update(bills)
        .set({
          isSoftDeleted: true,
          deletedAt: now,
          deletedByParentId: parsed.data.id,
        })
        .where(
          and(
            eq(bills.customerId, parsed.data.id),
            eq(bills.isSoftDeleted, false),
          ),
        );

      return rows;
    });

    if (updated.length === 0) {
      return { success: false, message: "Customer not found." };
    }

    revalidateCustomerPaths();
    return { success: true };
  } catch (error) {
    console.error("[customers] Failed to delete customer:", error);
    return { success: false, message: "Could not delete customer." };
  }
}
