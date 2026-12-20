"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { rateLimit, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sendWelcomeEmail } from "@/lib/email";
import { strongPasswordSchema } from "@/lib/password";
import { deleteProfileImageObject, extractUserAvatarKey } from "@/lib/s3-client";
import { getSession } from "@/lib/session";
import { MAX_EMAIL_LENGTH } from "@/lib/validation";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  email: z
    .string()
    .trim()
    .max(MAX_EMAIL_LENGTH, "Email address is too long.")
    .email("Please enter a valid email address."),
  password: strongPasswordSchema,
});

const signInSchema = z.object({
  email: z.string().trim().min(1).max(MAX_EMAIL_LENGTH),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
});

const userIdSchema = z.string().min(1, "Invalid user ID.").max(128);

const SIGN_IN_WINDOW_MS = 60_000;
const SIGN_IN_MAX_ATTEMPTS = 8;
const RATE_LIMIT_RETENTION_MS = 60 * 60_000;

async function checkSignInRateLimit(key: string): Promise<boolean> {
  const now = Date.now();
  const [row] = await db
    .insert(rateLimit)
    .values({
      id: crypto.randomUUID(),
      key,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${now} - ${rateLimit.lastRequest} >= ${SIGN_IN_WINDOW_MS} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        lastRequest: now,
      },
    })
    .returning({ count: rateLimit.count });

  if (Math.random() < 0.05) {
    void db
      .delete(rateLimit)
      .where(lt(rateLimit.lastRequest, now - RATE_LIMIT_RETENTION_MS))
      .catch((err) => {
        console.error("[auth] Failed to prune rate_limit rows:", err);
      });
  }

  return (row?.count ?? 0) <= SIGN_IN_MAX_ATTEMPTS;
}

export const signInUser = async (
  email: string,
  password: string,
  rememberMe: boolean = false,
): Promise<{ success: true } | { success: false; message: string }> => {
  const parsed = signInSchema.safeParse({ email, password, rememberMe });
  if (!parsed.success) {
    return { success: false, message: "Invalid email or password." };
  }

  const reqHeaders = await headers();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const rawIp =
    reqHeaders.get("x-real-ip")?.trim() ||
    forwardedFor?.split(",").at(-1)?.trim() ||
    "unknown";

  try {
    const allowedByIp = await checkSignInRateLimit(`signin-ip:${rawIp}`);
    const allowedByEmail = normalizedEmail
      ? await checkSignInRateLimit(`signin-email:${normalizedEmail}`)
      : true;
    if (!allowedByIp || !allowedByEmail) {
      return {
        success: false,
        message: "Too many sign-in attempts. Please try again in a minute.",
      };
    }

    await auth.api.signInEmail({
      body: {
        email: normalizedEmail,
        password: parsed.data.password,
        rememberMe: parsed.data.rememberMe,
      },
      headers: reqHeaders,
    });

    return { success: true };
  } catch (error) {
    const err = error as { statusCode?: number; status?: string; message?: string };
    if (err?.statusCode === 401 || err?.status === "UNAUTHORIZED") {
      return { success: false, message: "Invalid email or password." };
    }
    console.error("[auth] Sign-in failed:", error);
    return { success: false, message: "Invalid email or password." };
  }
};

export const signOutUser = async (): Promise<
  { success: true } | { success: false; message: string }
> => {
  try {
    await auth.api.signOut({
      headers: await headers(),
    });

    return { success: true };
  } catch (error) {
    console.error("[auth] Sign-out failed:", error);
    return { success: false, message: "Failed to sign out." };
  }
};

/**
 * Creates a new credential user from the dashboard without modifying the
 * caller's active session, then sends a welcome email.
 */
export const createDashboardUser = async (input: {
  name: string;
  email: string;
  password: string;
}): Promise<
  | { success: true; emailWarning: string | null }
  | { success: false; message: string }
> => {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized" };
  }

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid user details.",
    };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const ctx = await auth.$context;
    const existing = await ctx.internalAdapter.findUserByEmail(normalizedEmail);
    if (existing?.user) {
      return {
        success: false,
        message: "A user with this email already exists.",
      };
    }

    const hashedPassword = await ctx.password.hash(parsed.data.password);
    const createdUser = await ctx.internalAdapter.createUser(
      {
        email: normalizedEmail,
        name: parsed.data.name,
        emailVerified: false,
      },
      { method: "admin" },
    );

    if (!createdUser) {
      return { success: false, message: "Failed to create user." };
    }

    try {
      await ctx.internalAdapter.linkAccount({
        providerId: "credential",
        accountId: createdUser.id,
        password: hashedPassword,
        userId: createdUser.id,
      });
    } catch (linkError) {
      await db
        .delete(user)
        .where(eq(user.id, createdUser.id))
        .catch((cleanupErr) => {
          console.error(
            "[users] Failed to roll back user row after linkAccount error:",
            cleanupErr,
          );
        });
      throw linkError;
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_BASE_URL ||
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3000";
    const loginUrl = `${baseUrl.replace(/\/+$/, "")}/login`;

    let emailWarning: string | undefined;
    try {
      await sendWelcomeEmail({
        to: normalizedEmail,
        name: parsed.data.name,
        loginUrl,
      });
    } catch (mailError) {
      console.error("[users] Welcome email delivery failed:", mailError);
      emailWarning = "Welcome email could not be delivered.";
    }

    revalidatePath("/dashboard/users");

    return {
      success: true,
      emailWarning: emailWarning ?? null,
    };
  } catch (error) {
    console.error("[users] Failed to create user:", error);
    return { success: false, message: "Failed to create user." };
  }
};

/**
 * Deletes another user account from the dashboard and cleans up any stored avatar.
 */
export const deleteDashboardUser = async (
  userId: string,
): Promise<{ success: true } | { success: false; message: string }> => {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized" };
  }

  const parsedId = userIdSchema.safeParse(userId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid user ID." };
  }

  if (parsedId.data === session.user.id) {
    return {
      success: false,
      message: "You cannot delete your own active account.",
    };
  }

  try {
    const [target] = await db
      .select({ id: user.id, image: user.image })
      .from(user)
      .where(eq(user.id, parsedId.data))
      .limit(1);

    if (!target) {
      return { success: false, message: "User not found." };
    }

    const avatarKey = extractUserAvatarKey(target.image, target.id);
    await db.delete(user).where(eq(user.id, target.id));

    if (avatarKey) {
      await deleteProfileImageObject(avatarKey).catch((err) => {
        console.error("[users] Failed to delete user avatar from S3:", err);
      });
    }

    revalidatePath("/dashboard/users");
    return { success: true };
  } catch (error) {
    console.error("[users] Failed to delete user:", error);
    return { success: false, message: "Failed to delete user." };
  }
};
