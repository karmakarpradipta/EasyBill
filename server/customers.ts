"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { bills, customers, markets } from "@/db/schema";
import { getPgErrorCode } from "@/lib/db-errors";
import { getSession } from "@/lib/session";

type ActionResult = { success: true } | { success: false; message: string };

function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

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
});

const updateCustomerSchema = customerFieldsSchema.extend({
  id: z.string().uuid("Invalid customer ID."),
});

const setCustomerActiveSchema = z.object({
  id: z.string().uuid("Invalid customer ID."),
  isActive: z.boolean(),
});

const deleteCustomerSchema = z.object({
  id: z.string().uuid("Invalid customer ID."),
});

function revalidateCustomerPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/bills/new");
  revalidatePath("/dashboard/markets");
  revalidatePath("/dashboard/trash");
}

export async function createCustomer(input: {
  marketId: string;
  name: string;
  nameBn?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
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

  const [market] = await db
    .select({
      id: markets.id,
      isActive: markets.isActive,
      isSoftDeleted: markets.isSoftDeleted,
    })
    .from(markets)
    .where(eq(markets.id, parsed.data.marketId))
    .limit(1);

  if (!market || market.isSoftDeleted) {
    return { success: false, message: "Selected market was not found." };
  }

  if (!market) {
    return { success: false, message: "Selected market was not found." };
  }
  if (!market.isActive) {
    return {
      success: false,
      message: "Selected market is archived. Choose an active market.",
    };
  }

  try {
    await db.insert(customers).values({
      marketId: parsed.data.marketId,
      name: parsed.data.name,
      nameBn: normalizeOptionalText(parsed.data.nameBn),
      phone: normalizeOptionalText(parsed.data.phone),
      email: normalizeOptionalText(parsed.data.email),
      address: normalizeOptionalText(parsed.data.address),
    });
    revalidateCustomerPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A customer with this name already exists in the selected market.",
      };
    }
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

  const [market] = await db
    .select({ id: markets.id })
    .from(markets)
    .where(eq(markets.id, parsed.data.marketId))
    .limit(1);

  if (!market) {
    return { success: false, message: "Selected market was not found." };
  }

  try {
    const updated = await db
      .update(customers)
      .set({
        marketId: parsed.data.marketId,
        name: parsed.data.name,
        nameBn: normalizeOptionalText(parsed.data.nameBn),
        phone: normalizeOptionalText(parsed.data.phone),
        email: normalizeOptionalText(parsed.data.email),
        address: normalizeOptionalText(parsed.data.address),
      })
      .where(eq(customers.id, parsed.data.id))
      .returning({ id: customers.id });

    if (updated.length === 0) {
      return { success: false, message: "Customer not found." };
    }

    revalidateCustomerPaths();
    return { success: true };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return {
        success: false,
        message: "A customer with this name already exists in the selected market.",
      };
    }
    return { success: false, message: "Could not update customer." };
  }
}

export async function setCustomerActive(input: {
  id: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = setCustomerActiveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }

  const updated = await db
    .update(customers)
    .set({ isActive: parsed.data.isActive })
    .where(eq(customers.id, parsed.data.id))
    .returning({ id: customers.id });

  if (updated.length === 0) {
    return { success: false, message: "Customer not found." };
  }

  revalidatePath("/dashboard/customers");
  return { success: true };
}

export async function deleteCustomer(id: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Unauthorized" };

  const parsed = deleteCustomerSchema.safeParse({ id });
  if (!parsed.success) {
    return { success: false, message: "Invalid customer ID." };
  }

  const now = new Date();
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
}
