"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  chakra,
  Dialog,
  Field,
  HStack,
  IconButton,
  Input,
  Portal,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { Trash2, X } from "lucide-react";
import { createDashboardUser, deleteDashboardUser } from "@/server/users";
import { formatMessage } from "@/lib/i18n";
import { createStrongPasswordSchema } from "@/lib/password";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrength } from "@/components/ui/password-strength";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import type { DashboardUserRow } from "@/lib/master-lists-query";

export type { DashboardUserRow };

interface CreateUserValues {
  name: string;
  email: string;
  password: string;
}

export function UsersManager({
  initialUsers,
  initialNextCursor,
  initialHasMore,
  currentUserId,
  query,
}: {
  initialUsers: DashboardUserRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  currentUserId: string;
  query: string;
}) {
  const router = useRouter();
  const { t } = useLanguage();

  const {
    items: loadedUsers,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<DashboardUserRow>({
    initialItems: initialUsers,
    initialNextCursor,
    initialHasMore,
    filterKey: query,
    apiPath: "/api/users",
    queryParams: { q: query },
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<DashboardUserRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const createUserFormSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(2, t.validation.nameMin),
        email: z.string().trim().email(t.validation.invalidEmail),
        password: createStrongPasswordSchema(t.validation),
      }),
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const watchedPassword = useWatch({ control, name: "password" });

  function handleCreateOpenChange(open: boolean) {
    if (!open && isSubmitting) return;
    setIsCreateOpen(open);
    if (!open) {
      setCreateError(null);
      reset();
    }
  }

  async function onCreateSubmit(values: CreateUserValues) {
    setCreateError(null);
    const result = await createDashboardUser(values);

    if (!result.success) {
      setCreateError(result.message);
      toaster.create({
        title: t.users.createFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.users.createdToast,
      description: result.emailWarning
        ? formatMessage(t.users.userCreatedEmailWarning, {
            warning: result.emailWarning,
          })
        : formatMessage(t.users.userCreatedEmailSent, { email: values.email }),
      type: result.emailWarning ? "warning" : "success",
    });

    handleCreateOpenChange(false);
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!userToDelete) return;
    setIsDeleting(true);
    const result = await deleteDashboardUser(userToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      toaster.create({
        title: t.users.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.users.deletedToast,
      type: "success",
    });
    setUserToDelete(null);
    router.refresh();
  }

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        searchPlaceholder={t.users.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={() => setIsCreateOpen(true)}
      />

      <Stack gap="4">
        <Table.ScrollArea p="px">
          <Table.Root size="lg" variant="outline" interactive stickyHeader bg="bg.panel">
            <Table.Header bg="bg.emphasized">
              <Table.Row>
                <Table.ColumnHeader>{t.users.colUser}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.users.colEmail}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.users.colCreated}</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.users.colActions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedUsers.length === 0 ? (
                <TableEmptyRow
                  colSpan={4}
                  message={query ? t.users.noUsersMatch : t.users.noUsersFound}
                />
              ) : (
                loadedUsers.map((item) => {
                  const isSelf = item.id === currentUserId;
                  return (
                    <Table.Row key={item.id}>
                      <Table.Cell>
                        <HStack gap="3">
                          <Avatar.Root size="md">
                            {item.image && (
                              <Avatar.Image src={item.image} alt={item.name} />
                            )}
                            <Avatar.Fallback name={item.name} />
                          </Avatar.Root>
                          <HStack gap="2">
                            <Text fontWeight="medium" textStyle="lg">
                              {item.name}
                            </Text>
                            {isSelf && (
                              <Badge colorPalette="gray" size="lg">
                                {t.users.youBadge}
                              </Badge>
                            )}
                          </HStack>
                        </HStack>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" color="fg.muted">
                          {item.email}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" color="fg.muted">
                          {item.createdLabel}
                        </Text>
                      </Table.Cell>
                      <Table.Cell textAlign="end">
                        <Tooltip
                          content={t.common.delete}
                          disabled={isSelf}
                        >
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            colorPalette="red"
                            aria-label={formatMessage(t.users.deleteUserAria, {
                              name: item.name,
                            })}
                            disabled={isSelf}
                            onClick={() => setUserToDelete(item)}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </Tooltip>
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>

        <InfiniteScrollFooter
          itemCount={loadedUsers.length}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          sentinelRef={sentinelRef}
          onLoadMore={() => void loadMore()}
        />
      </Stack>

      <Dialog.Root
        open={isCreateOpen}
        onOpenChange={(details) => handleCreateOpenChange(details.open)}
        placement="center"
        scrollBehavior="inside"
        size="lg"
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner p="4">
            <Dialog.Content rounded="xl">
              <Dialog.Header
                px="6"
                py="4"
                borderBottomWidth="1px"
                alignItems="center"
                justifyContent="space-between"
              >
                <Dialog.Title textStyle="xl">
                  {t.users.createModalTitle}
                </Dialog.Title>
                <Tooltip content={t.common.close}>
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t.common.close}
                    disabled={isSubmitting}
                    onClick={() => handleCreateOpenChange(false)}
                  >
                    <X size={18} />
                  </IconButton>
                </Tooltip>
              </Dialog.Header>

              <chakra.form
                display="flex"
                flexDirection="column"
                flex="1 1 auto"
                minH="0"
                onSubmit={handleSubmit(onCreateSubmit)}
                noValidate
              >
                <Dialog.Body px="6" py="6">
                  <Stack gap="5">
                    <Field.Root required invalid={!!errors.name}>
                      <Field.Label textStyle="md">
                        {t.users.nameLabel}
                        <Field.RequiredIndicator />
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.users.namePlaceholder}
                        autoComplete="off"
                        {...register("name")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.name?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root required invalid={!!errors.email}>
                      <Field.Label textStyle="md">
                        {t.users.emailLabel}
                        <Field.RequiredIndicator />
                      </Field.Label>
                      <Input
                        size="lg"
                        type="email"
                        placeholder={t.users.emailPlaceholder}
                        autoComplete="off"
                        {...register("email")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.email?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root required invalid={!!errors.password}>
                      <Field.Label textStyle="md">
                        {t.users.passwordLabel}
                        <Field.RequiredIndicator />
                      </Field.Label>
                      <PasswordInput
                        size="lg"
                        placeholder={t.users.passwordPlaceholder}
                        autoComplete="new-password"
                        {...register("password")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.password?.message}
                      </Field.ErrorText>
                      <PasswordStrength password={watchedPassword ?? ""} />
                    </Field.Root>

                    <Text textStyle="sm" color="fg.muted">
                      {t.users.welcomeEmailNote}
                    </Text>

                    {createError && (
                      <Alert.Root status="error" size="md">
                        <Alert.Indicator />
                        <Alert.Title textStyle="sm">{createError}</Alert.Title>
                      </Alert.Root>
                    )}
                  </Stack>
                </Dialog.Body>

                <Dialog.Footer
                  px="6"
                  py="4"
                  borderTopWidth="1px"
                  justifyContent="flex-end"
                  gap="3"
                  flexShrink={0}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={isSubmitting}
                    onClick={() => handleCreateOpenChange(false)}
                  >
                    {t.common.cancel}
                  </Button>
                  <Button type="submit" size="lg" loading={isSubmitting}>
                    {t.users.createUserButton}
                  </Button>
                </Dialog.Footer>
              </chakra.form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={!!userToDelete}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(null);
        }}
        title={t.users.deleteModalTitle}
        description={
          userToDelete
            ? `${t.users.deleteConfirmBefore} ${userToDelete.name} (${userToDelete.email})${t.users.deleteConfirmAfter}`
            : ""
        }
        cancelLabel={t.common.cancel}
        confirmLabel={t.users.deleteButton}
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </Stack>
  );
}
