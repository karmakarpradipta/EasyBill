"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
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

export const signInUser = async (
  email: string,
  password: string,
  rememberMe: boolean = false,
) => {
  try {
    await auth.api.signInEmail({
      body: {
        email,
        password,
        rememberMe,
      },
      headers: await headers(),
    });

    return { success: true, message: "Signed in successfully" };
  } catch (error) {
    const e = error as Error;
    return { success: false, message: e.message || "Failed to sign in" };
  }
};

export const signOutUser = async () => {
  try {
    await auth.api.signOut({
      headers: await headers(),
    });

    return { success: true, message: "Signed out successfully" };
  } catch (error) {
    const e = error as Error;
    return { success: false, message: e.message || "Failed to sign out" };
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
}) => {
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
      emailWarning =
        mailError instanceof Error
          ? mailError.message
          : "Welcome email could not be delivered.";
    }

    revalidatePath("/dashboard/users");

    return {
      success: true,
      message: "User created successfully",
      emailWarning,
    };
  } catch (error) {
    const e = error as Error;
    return { success: false, message: e.message || "Failed to create user." };
  }
};

/**
 * Deletes another user account from the dashboard and cleans up any stored avatar.
 */
export const deleteDashboardUser = async (userId: string) => {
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
      await deleteProfileImageObject(avatarKey).catch(() => {});
    }

    revalidatePath("/dashboard/users");
    return { success: true, message: "User deleted successfully" };
  } catch (error) {
    const e = error as Error;
    return { success: false, message: e.message || "Failed to delete user." };
  }
};
