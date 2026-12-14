import { after } from "next/server";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { db } from "@/db/drizzle";
import * as schema from "@/db/schema";
import { sendOtpEmail } from "@/lib/email";
import { isValidPresetAvatarUrl } from "@/lib/avatar-presets";
import { strongPasswordSchema } from "@/lib/password";
import { extractUserAvatarKey } from "@/lib/s3-client";

const ALLOWED_LANGUAGES = new Set(["en", "bn"]);

export const auth = betterAuth({
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    revokeSessionsOnPasswordReset: true,
  },
  disabledPaths: [
    "/email-otp/send-verification-otp",
    "/sign-in/email-otp",
    "/email-otp/verify-email",
    "/forget-password/email-otp",
  ],
  rateLimit: {
    enabled: true,
    storage: "database",
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
    },
  },
  user: {
    additionalFields: {
      language: {
        type: "string",
        defaultValue: "en",
        required: false,
        input: true,
      },
    },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/email-otp/reset-password") {
        const parsed = strongPasswordSchema.safeParse(ctx.body?.password);
        if (!parsed.success) {
          throw new APIError("BAD_REQUEST", {
            message:
              parsed.error.issues[0]?.message ??
              "Password does not meet security requirements.",
          });
        }
      }

      if (ctx.path === "/change-password") {
        const parsed = strongPasswordSchema.safeParse(ctx.body?.newPassword);
        if (!parsed.success) {
          throw new APIError("BAD_REQUEST", {
            message:
              parsed.error.issues[0]?.message ??
              "Password does not meet security requirements.",
          });
        }
      }

      if (ctx.path === "/update-user" && ctx.body) {
        if ("language" in ctx.body && ctx.body.language !== undefined) {
          if (
            typeof ctx.body.language !== "string" ||
            !ALLOWED_LANGUAGES.has(ctx.body.language)
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "Invalid language preference.",
            });
          }
        }

        if ("image" in ctx.body && ctx.body.image !== undefined && ctx.body.image !== null) {
          const session =
            ctx.context.session ?? (await getSessionFromCtx(ctx));
          const userId = session?.user?.id;
          const validOwnedKey =
            typeof ctx.body.image === "string" &&
            userId &&
            extractUserAvatarKey(ctx.body.image, userId);
          const validPreset =
            typeof ctx.body.image === "string" &&
            isValidPresetAvatarUrl(ctx.body.image);

          if (!validOwnedKey && !validPreset) {
            throw new APIError("BAD_REQUEST", {
              message: "Profile image must be uploaded via the avatar endpoint.",
            });
          }
        }
      }
    }),
  },
  plugins: [
    emailOTP({
      disableSignUp: true,
      storeOTP: "hashed",
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "forget-password") {
          return;
        }
        after(async () => {
          try {
            await sendOtpEmail({ to: email, otp, purpose: type });
          } catch (error) {
            console.error("[auth] Failed to send OTP email:", error);
          }
        });
      },
    }),
    nextCookies(),
  ],
});
