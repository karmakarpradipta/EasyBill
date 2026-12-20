import nodemailer from "nodemailer";

type OtpPurpose =
  | "sign-in"
  | "email-verification"
  | "forget-password"
  | "change-email";

const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 465;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (!user || !pass) {
    throw new Error("SMTP_USER and SMTP_PASS must be configured.");
  }

  const host = process.env.SMTP_HOST?.trim() || DEFAULT_SMTP_HOST;
  const parsedPort = Number(process.env.SMTP_PORT || DEFAULT_SMTP_PORT);
  const port = Number.isFinite(parsedPort) ? parsedPort : DEFAULT_SMTP_PORT;
  const from = process.env.SMTP_FROM?.trim() || `EasyBill <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
}

function getEmailCopy(purpose: OtpPurpose) {
  switch (purpose) {
    case "forget-password":
      return {
        subject: "Reset your EasyBill password",
        heading: "Password reset verification code",
        description:
          "Use the 6-digit verification code below to reset your EasyBill password.",
      };
    case "email-verification":
      return {
        subject: "Verify your EasyBill email",
        heading: "Email verification code",
        description:
          "Use the 6-digit verification code below to verify your email address.",
      };
    case "change-email":
      return {
        subject: "Confirm your EasyBill email change",
        heading: "Email change verification code",
        description:
          "Use the 6-digit verification code below to confirm your new email address.",
      };
    case "sign-in":
      return {
        subject: "Your EasyBill sign-in code",
        heading: "Sign-in verification code",
        description:
          "Use the 6-digit verification code below to sign in to EasyBill.",
      };
  }
}

/**
 * Sends a 6-digit OTP email via SMTP.
 */
export async function sendOtpEmail({
  to,
  otp,
  purpose,
}: {
  to: string;
  otp: string;
  purpose: OtpPurpose;
}) {
  const { subject, heading, description } = getEmailCopy(purpose);

  await sendEmail({
    to,
    subject,
    text: `${heading}\n\n${description}\n\nCode: ${otp}\n\nThis code expires in 5 minutes. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
        <h2 style="font-size: 18px; font-weight: 600; margin: 0 0 12px;">${heading}</h2>
        <p style="font-size: 14px; line-height: 1.5; color: #4b5563; margin: 0 0 20px;">${description}</p>
        <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; text-align: center; letter-spacing: 6px; font-size: 28px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0 0 20px;">
          ${escapeHtml(otp)}
        </div>
        <p style="font-size: 12px; color: #6b7280; margin: 0;">
          This code expires in 5 minutes. If you did not request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });
}

/**
 * Sends a welcome email when a user account is created from the dashboard.
 */
export async function sendWelcomeEmail({
  to,
  name,
  loginUrl,
}: {
  to: string;
  name: string;
  loginUrl: string;
}) {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(to);
  const safeLoginUrl = escapeHtml(loginUrl);

  await sendEmail({
    to,
    subject: "Welcome to EasyBill",
    text: `Hi ${name},\n\nYour EasyBill account has been created for ${to}.\n\nYou can sign in here: ${loginUrl}\n\nIf you need to change your password later, visit your Profile page or use Forgot password on the login screen.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
        <h2 style="font-size: 18px; font-weight: 600; margin: 0 0 12px;">Welcome to EasyBill, ${safeName}</h2>
        <p style="font-size: 14px; line-height: 1.5; color: #4b5563; margin: 0 0 16px;">
          Your EasyBill account has been created for <strong>${safeEmail}</strong>.
        </p>
        <p style="font-size: 14px; line-height: 1.5; color: #4b5563; margin: 0 0 20px;">
          Sign in using the password set for your account. You can update your password anytime from your profile or via Forgot password.
        </p>
        <a href="${safeLoginUrl}" style="display: inline-block; background: #111827; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 18px; border-radius: 6px;">
          Sign in to EasyBill
        </a>
      </div>
    `,
  });
}
