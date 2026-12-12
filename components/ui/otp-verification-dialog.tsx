"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  HStack,
  IconButton,
  PinInput,
  Portal,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { formatMessage } from "@/lib/i18n";

const RESEND_COOLDOWN_SECONDS = 60;

function OtpDialogBody({
  email,
  onVerify,
  onResend,
  onClose,
}: {
  email: string;
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleComplete(code: string) {
    if (isVerifying) return;
    setError(null);
    setIsVerifying(true);
    try {
      await onVerify(code);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t.otpDialog.invalidCodeDefault,
      );
      setOtp("");
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResendClick() {
    setError(null);
    setIsResending(true);
    try {
      await onResend();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setOtp("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t.otpDialog.resendFailedDefault,
      );
    } finally {
      setIsResending(false);
    }
  }

  return (
    <>
      <Dialog.Header
        px="4"
        py="4"
        borderBottomWidth="1px"
        alignItems="center"
      >
        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t.common.back}
          disabled={isVerifying}
          onClick={onClose}
        >
          <ArrowLeft size={18} />
        </IconButton>
        <Dialog.Title flex="1" textAlign="center" textStyle="lg">
          {t.otpDialog.title}
        </Dialog.Title>
        <Box boxSize="9" />
      </Dialog.Header>

      <Dialog.Body px="6" py="8">
        <Stack gap="6" align="center" textAlign="center">
          <Stack gap="1">
            <Text textStyle="md" color="fg.muted">
              {t.otpDialog.sentTo}
            </Text>
            <Text textStyle="lg" fontWeight="semibold">
              {email}
            </Text>
          </Stack>

          <PinInput.Root
            otp
            autoFocus
            size="xl"
            disabled={isVerifying}
            invalid={!!error}
            value={Array.from({ length: 6 }, (_, i) => otp[i] ?? "")}
            onValueChange={(details) => {
              setOtp(details.valueAsString);
              if (error) setError(null);
            }}
            onValueComplete={(details) => void handleComplete(details.valueAsString)}
          >
            <PinInput.HiddenInput />
            <PinInput.Control gap="2.5">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <PinInput.Input key={index} index={index} rounded="lg" />
              ))}
            </PinInput.Control>
          </PinInput.Root>

          {error && (
            <Text textStyle="sm" color="fg.error">
              {error}
            </Text>
          )}

          {isVerifying ? (
            <HStack gap="2" color="fg.muted">
              <Spinner size="sm" />
              <Text textStyle="md">{t.otpDialog.verifying}</Text>
            </HStack>
          ) : cooldown > 0 ? (
            <Text textStyle="md" color="fg.muted">
              {formatMessage(t.otpDialog.resendIn, { seconds: cooldown })}
            </Text>
          ) : (
            <Button
              type="button"
              variant="plain"
              size="md"
              fontWeight="semibold"
              loading={isResending}
              onClick={handleResendClick}
            >
              {t.otpDialog.resendCode}
            </Button>
          )}
        </Stack>
      </Dialog.Body>
    </>
  );
}

/**
 * Minimal Chakra UI dialog matching the OTP verification modal flow.
 */
export function OtpVerificationDialog({
  open,
  onOpenChange,
  email,
  onVerify,
  onResend,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<void>;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      placement="center"
      size="md"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="4">
          <Dialog.Content rounded="2xl" overflow="hidden">
            {open && (
              <OtpDialogBody
                email={email}
                onVerify={onVerify}
                onResend={onResend}
                onClose={() => onOpenChange(false)}
              />
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
