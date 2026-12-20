"use client";

import { useState, useSyncExternalStore } from "react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Button,
  CloseButton,
  Drawer,
  Flex,
  HStack,
  IconButton,
  Portal,
  Separator,
  Stack,
  Text,
  VisuallyHidden,
} from "@chakra-ui/react";
import {
  Contact,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  ReceiptText,
  Scale,
  Settings,
  SquareChevronLeft,
  SquareChevronRight,
  Trash2,
  Users,
} from "lucide-react";
import { signOutUser } from "@/server/users";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import { type DashboardUser, UserMenu } from "@/components/user-menu";

const SIDEBAR_COLORS = {
  bg: { _light: "gray.900", _dark: "gray.950" },
  color: { _light: "gray.50", _dark: "gray.100" },
  mutedColor: { _light: "gray.300", _dark: "gray.400" },
  borderColor: { _light: "gray.800", _dark: "gray.800" },
  hoverBg: { _light: "gray.800", _dark: "gray.800" },
  activeBg: { _light: "gray.800", _dark: "gray.800" },
};

const SIDEBAR_STORAGE_KEY = "easybill_sidebar_collapsed";
const SIDEBAR_CHANGE_EVENT = "easybill-sidebar-change";

function subscribeSidebarState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function SidebarContent({
  user,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onRequestSignOut,
}: {
  user: DashboardUser;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onRequestSignOut?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const navItems: Array<{
    label: string;
    href: string;
    icon: typeof LayoutDashboard;
    color?: { _light: string; _dark: string };
  }> = [
    { label: t.nav.dashboard, href: "/dashboard", icon: LayoutDashboard },
    { label: t.nav.bills, href: "/dashboard/bills", icon: ReceiptText },
    { label: t.nav.customers, href: "/dashboard/customers", icon: Contact },
    { label: t.nav.products, href: "/dashboard/products", icon: Package },
    { label: t.nav.dailyRates, href: "/dashboard/rates", icon: IndianRupee },
    { label: t.nav.units, href: "/dashboard/units", icon: Scale },
    { label: t.nav.markets, href: "/dashboard/markets", icon: MapPin },
    { label: t.nav.users, href: "/dashboard/users", icon: Users },
    { label: t.nav.settings, href: "/dashboard/settings", icon: Settings },
    {
      label: t.nav.trash,
      href: "/dashboard/trash",
      icon: Trash2,
      color: { _light: "red.400", _dark: "red.400" },
    },
  ];

  return (
    <Flex direction="column" h="full">
      <Flex
        align="center"
        justify={collapsed ? "center" : "space-between"}
        px={collapsed ? "2" : "4"}
        py="3"
        minH="14"
      >
        {!collapsed && (
          <Text fontWeight="semibold" fontSize="lg" truncate>
            {t.common.appName}
          </Text>
        )}
        {onToggleCollapse && (
          <Tooltip
            content={collapsed ? t.nav.expandSidebar : t.nav.collapseSidebar}
            positioning={{ placement: "right" }}
            showArrow
            openDelay={150}
            disabled={!collapsed}
          >
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              color="inherit"
              _hover={{ bg: SIDEBAR_COLORS.hoverBg }}
              aria-label={
                collapsed ? t.nav.expandSidebar : t.nav.collapseSidebar
              }
              onClick={onToggleCollapse}
            >
              {collapsed ? (
                <SquareChevronRight size={18} />
              ) : (
                <SquareChevronLeft size={18} />
              )}
            </IconButton>
          </Tooltip>
        )}
      </Flex>
      <Separator borderColor={SIDEBAR_COLORS.borderColor} />
      <Stack gap="1" p={collapsed ? "2" : "3"} flex="1">
        {navItems.map(({ label, href, icon: Icon, color }) => {
          const isActive =
            pathname === href ||
            (href !== "/dashboard" && pathname.startsWith(`${href}/`));

          return (
            <Tooltip
              key={href}
              content={label}
              positioning={{ placement: "right" }}
              showArrow
              openDelay={150}
              disabled={!collapsed}
            >
              <Button
                asChild
                variant="ghost"
                justifyContent={collapsed ? "center" : "flex-start"}
                size="xl"
                px={collapsed ? "0" : undefined}
                w="full"
                color={
                  color ??
                  (isActive
                    ? SIDEBAR_COLORS.color
                    : SIDEBAR_COLORS.mutedColor)
                }
                fontWeight={isActive ? "semibold" : "medium"}
                bg={isActive ? SIDEBAR_COLORS.activeBg : "transparent"}
                _hover={{
                  bg: SIDEBAR_COLORS.hoverBg,
                  color: color ?? SIDEBAR_COLORS.color,
                }}
                aria-label={collapsed ? label : undefined}
                onClick={onNavigate}
              >
                <NextLink
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon size={18} />
                  {!collapsed && label}
                </NextLink>
              </Button>
            </Tooltip>
          );
        })}
      </Stack>
      <Separator borderColor={SIDEBAR_COLORS.borderColor} />
      <Flex p="2" justify={collapsed ? "center" : "stretch"}>
        <UserMenu
          user={user}
          onNavigate={onNavigate}
          onRequestSignOut={onRequestSignOut}
          placement={collapsed ? "right-end" : "top-start"}
          showDetails={!collapsed}
        />
      </Flex>
    </Flex>
  );
}

export function DashboardShell({
  user,
  children,
}: {
  user: DashboardUser;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarSnapshot,
    getSidebarServerSnapshot,
  );
  const { t } = useLanguage();

  async function handleConfirmSignOut() {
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

  function toggleSidebar() {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!collapsed));
      window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }

  return (
    <Flex h="100svh" overflow="hidden" direction={{ base: "column", md: "row" }}>
      <Box
        as="aside"
        display={{ base: "none", md: "block" }}
        h="full"
        overflowY="auto"
        overflowX="hidden"
        w={collapsed ? "16" : "72"}
        transition="width 0.18s ease"
        flexShrink={0}
        borderRightWidth="1px"
        borderColor={SIDEBAR_COLORS.borderColor}
        bg={SIDEBAR_COLORS.bg}
        color={SIDEBAR_COLORS.color}
      >
        <SidebarContent
          user={user}
          collapsed={collapsed}
          onToggleCollapse={toggleSidebar}
          onRequestSignOut={() => setIsSignOutConfirmOpen(true)}
        />
      </Box>

      <Flex
        as="header"
        display={{ base: "flex", md: "none" }}
        flexShrink={0}
        align="center"
        justify="space-between"
        borderBottomWidth="1px"
        borderColor={SIDEBAR_COLORS.borderColor}
        bg={SIDEBAR_COLORS.bg}
        color={SIDEBAR_COLORS.color}
        px="4"
        py="3"
      >
        <HStack gap="2">
          <Drawer.Root
            open={open}
            onOpenChange={(details) => setOpen(details.open)}
            placement="start"
          >
            <Tooltip content={t.nav.openMenu}>
              <Box as="span" display="inline-flex">
                <Drawer.Trigger asChild>
                  <IconButton
                    aria-label={t.nav.openMenu}
                    variant="ghost"
                    size="sm"
                    color="inherit"
                    _hover={{ bg: SIDEBAR_COLORS.hoverBg }}
                    _expanded={{ bg: SIDEBAR_COLORS.hoverBg }}
                    _active={{ bg: SIDEBAR_COLORS.hoverBg }}
                  >
                    <Menu size={18} />
                  </IconButton>
                </Drawer.Trigger>
              </Box>
            </Tooltip>
            <Portal>
              <Drawer.Backdrop />
              <Drawer.Positioner>
                <Drawer.Content
                  maxW="72"
                  bg={SIDEBAR_COLORS.bg}
                  color={SIDEBAR_COLORS.color}
                >
                  <VisuallyHidden>
                    <Drawer.Title>{t.common.appName}</Drawer.Title>
                  </VisuallyHidden>
                  <Tooltip content={t.common.close}>
                    <Drawer.CloseTrigger asChild>
                      <CloseButton
                        size="sm"
                        color="inherit"
                        _hover={{ bg: SIDEBAR_COLORS.hoverBg }}
                      />
                    </Drawer.CloseTrigger>
                  </Tooltip>
                  <Drawer.Body p="0">
                    <SidebarContent
                      user={user}
                      onNavigate={() => setOpen(false)}
                      onRequestSignOut={() => setIsSignOutConfirmOpen(true)}
                    />
                  </Drawer.Body>
                </Drawer.Content>
              </Drawer.Positioner>
            </Portal>
          </Drawer.Root>
          <Text fontWeight="semibold" fontSize="md">
            {t.common.appName}
          </Text>
        </HStack>
        <UserMenu
          user={user}
          placement="bottom-end"
          showDetails={false}
          onRequestSignOut={() => setIsSignOutConfirmOpen(true)}
        />
      </Flex>

      <ConfirmDialog
        open={isSignOutConfirmOpen}
        onOpenChange={setIsSignOutConfirmOpen}
        title={t.userMenu.signOutModalTitle}
        description={t.userMenu.signOutConfirmText}
        cancelLabel={t.common.cancel}
        confirmLabel={isSigningOut ? t.userMenu.signingOut : t.userMenu.signOut}
        loading={isSigningOut}
        onConfirm={handleConfirmSignOut}
      />

      <Box
        as="main"
        flex="1"
        minW="0"
        minH="0"
        overflowY="auto"
        bg="bg.subtle"
      >
        {children}
      </Box>
    </Flex>
  );
}
