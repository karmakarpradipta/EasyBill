"use client";

import { useState } from "react";
import NextLink from "next/link";
import {
  Avatar,
  Box,
  Button,
  HStack,
  IconButton,
  Menu,
  Portal,
  Stack,
  Text,
} from "@chakra-ui/react";
import { ChevronsUpDown, LogOut, User } from "lucide-react";
import { signOutUser } from "@/server/users";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

export interface DashboardUser {
  name: string;
  email: string;
  image?: string | null;
}

export function UserMenu({
  user,
  onNavigate,
  onRequestSignOut,
  placement = "top-start",
  showDetails = true,
}: {
  user: DashboardUser;
  onNavigate?: () => void;
  onRequestSignOut?: () => void;
  placement?: "top-start" | "bottom-end" | "right-end";
  showDetails?: boolean;
}) {
  const { t } = useLanguage();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const result = await signOutUser();

      if (!result.success) {
        toaster.create({
          title: t.userMenu.signOutFailedTitle,
          description: result.message || t.userMenu.signOutFailedDefault,
          type: "error",
        });
        return;
      }

      toaster.create({
        title: t.userMenu.signedOutToast,
        type: "success",
      });
      setIsSignOutConfirmOpen(false);
      onNavigate?.();
      window.location.replace("/login");
    } catch {
      toaster.create({
        title: t.userMenu.signOutFailedTitle,
        description: t.userMenu.signOutFailedDefault,
        type: "error",
      });
    } finally {
      setIsSigningOut(false);
    }
  }

  const triggerInteractionStyles = {
    _hover: { bg: { _light: "gray.800", _dark: "gray.800" } },
    _expanded: { bg: { _light: "gray.800", _dark: "gray.800" } },
    _active: { bg: { _light: "gray.800", _dark: "gray.800" } },
  };

  const avatar = (
    <Avatar.Root
      size="md"
      bg={{ _light: "gray.700", _dark: "gray.800" }}
      color={{ _light: "gray.50", _dark: "gray.100" }}
    >
      {user.image && <Avatar.Image src={user.image} alt={user.name} />}
      <Avatar.Fallback name={user.name} />
    </Avatar.Root>
  );

  return (
    <>
      <Menu.Root positioning={{ placement }}>
        <Tooltip
          content={t.userMenu.openAccountMenu}
          positioning={{ placement: "right" }}
          disabled={showDetails}
        >
          <Box as="span" display="inline-flex" w={showDetails ? "full" : "auto"}>
            <Menu.Trigger asChild>
              {showDetails ? (
                <Button
                  type="button"
                  variant="ghost"
                  w="full"
                  h="auto"
                  py="2"
                  px="2"
                  justifyContent="space-between"
                  color="inherit"
                  {...triggerInteractionStyles}
                >
                  <HStack gap="3" minW="0" flex="1">
                    {avatar}
                    <Stack gap="0" minW="0" textAlign="left">
                      <Text fontSize="md" fontWeight="medium" truncate>
                        {user.name}
                      </Text>
                      <Text
                        fontSize="sm"
                        color={{ _light: "gray.400", _dark: "gray.400" }}
                        truncate
                      >
                        {user.email}
                      </Text>
                    </Stack>
                  </HStack>
                  <ChevronsUpDown size={14} />
                </Button>
              ) : (
                <IconButton
                  aria-label={t.userMenu.openAccountMenu}
                  variant="ghost"
                  rounded="full"
                  size="md"
                  color="inherit"
                  {...triggerInteractionStyles}
                >
                  {avatar}
                </IconButton>
              )}
            </Menu.Trigger>
          </Box>
        </Tooltip>
        <Portal>
          <Menu.Positioner>
            <Menu.Content
              minW="56"
              bg={{ _light: "white", _dark: "gray.900" }}
              color="fg"
              borderWidth="1px"
              borderColor="border"
              shadow="xl"
            >
              <Menu.Item
                value="profile"
                asChild
                textStyle="md"
                py="2"
                px="3"
                _highlighted={{ bg: { _light: "gray.100", _dark: "gray.800" } }}
              >
                <NextLink href="/dashboard/profile" onClick={onNavigate}>
                  <User size={16} />
                  {t.userMenu.editProfile}
                </NextLink>
              </Menu.Item>
              <Menu.Separator bg="border" />
              <Menu.Item
                value="sign-out"
                color="fg.error"
                textStyle="md"
                py="2"
                px="3"
                _highlighted={{ bg: { _light: "red.50", _dark: "red.950" } }}
                disabled={isSigningOut}
                onClick={() => {
                  onNavigate?.();
                  if (onRequestSignOut) {
                    onRequestSignOut();
                  } else {
                    setIsSignOutConfirmOpen(true);
                  }
                }}
              >
                <LogOut size={16} />
                {t.userMenu.signOut}
              </Menu.Item>
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>

      {!onRequestSignOut && (
        <ConfirmDialog
          open={isSignOutConfirmOpen}
          onOpenChange={setIsSignOutConfirmOpen}
          title={t.userMenu.signOutModalTitle}
          description={t.userMenu.signOutConfirmText}
          cancelLabel={t.common.cancel}
          confirmLabel={
            isSigningOut ? t.userMenu.signingOut : t.userMenu.signOut
          }
          loading={isSigningOut}
          onConfirm={handleSignOut}
        />
      )}
    </>
  );
}
