"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { rateLimit, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sendWelcomeEmail } from "@/lib/email";
import { strongPasswordSchema } from "@/lib/password";
import { deleteProfileImageObject, extractUserAvatarKey } from "@/lib/s3-client";
import { getSession } from "@/lib/session";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters."),
  email: z.string().trim().email("Please enter a valid email address."),
  password: strongPasswordSchema,
});

const SIGN_IN_WINDOW_MS = 60_000;
const SIGN_IN_MAX_ATTEMPTS = 8;

async function checkSignInRateLimit(key: string): Promise<boolean> {
  const now = Date.now();
  const [existing] = await db
    .select({
      count: rateLimit.count,
      lastRequest: rateLimit.lastRequest,
    })
    .from(rateLimit)
    .where(eq(rateLimit.key, key))
    .limit(1);

  if (!existing || now - existing.lastRequest >= SIGN_IN_WINDOW_MS) {
    await db
      .insert(rateLimit)
      .values({
        id: crypto.randomUUID(),
        key,
        count: 1,
        lastRequest: now,
      })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: { count: 1, lastRequest: now },
      });
    return true;
  }

  if (existing.count >= SIGN_IN_MAX_ATTEMPTS) {
    return false;
  }

  await db
    .update(rateLimit)
    .set({ count: existing.count + 1, lastRequest: now })
    .where(eq(rateLimit.key, key));
  return true;
}

export const signInUser = async (
  email: string,
  password: string,
  rememberMe: boolean = false,
): Promise<{ success: true } | { success: false; message: string }> => {
  const reqHeaders = await headers();
  const normalizedEmail = email.trim().toLowerCase();
  const rawIp =
    reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip") ||
    "unknown";

  try {
    const [allowedByIp, allowedByEmail] = await Promise.all([
      checkSignInRateLimit(`signin-ip:${rawIp}`),
      normalizedEmail
        ? checkSignInRateLimit(`signin-email:${normalizedEmail}`)
        : Promise.resolve(true),
    ]);
    if (!allowedByIp || !allowedByEmail) {
      return {
        success: false,
        message: "Too many sign-in attempts. Please try again in a minute.",
      };
    }

    await auth.api.signInEmail({
      body: {
        email: normalizedEmail,
        password,
        rememberMe,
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
 * caller's active session, then sends a welcome email via Resend.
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
      await db.delete(user).where(eq(user.id, createdUser.id)).catch(() => {});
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

  if (userId === session.user.id) {
    return {
      success: false,
      message: "You cannot delete your own active account.",
    };
  }

  try {
    const [target] = await db
      .select({ id: user.id, image: user.image })
      .from(user)
      .where(eq(user.id, userId))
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
