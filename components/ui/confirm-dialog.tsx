"use client";

import { useRef } from "react";
import { Button, Dialog, Portal, Text } from "@chakra-ui/react";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  cancelLabel,
  confirmLabel,
  confirmColorPalette = "red",
  loading,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmColorPalette?: string;
  loading: boolean;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  return (
    <Dialog.Root
      role="alertdialog"
      open={open}
      initialFocusEl={() => cancelRef.current}
      onOpenChange={(details) => {
        if (!loading) {
          onOpenChange(details.open);
        }
      }}
      placement="center"
      size="md"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="4">
          <Dialog.Content
            rounded="xl"
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
          >
            <Dialog.Header px="6" pt="6" pb="2">
              <Dialog.Title textStyle="lg">{title}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="6" py="2">
              <Text textStyle="md" color="fg.muted">
                {description}
              </Text>
            </Dialog.Body>
            <Dialog.Footer px="6" py="4" gap="3" justifyContent="flex-end">
              <Button
                ref={cancelRef}
                type="button"
                variant="outline"
                size="md"
                disabled={loading}
                onClick={() => onOpenChange(false)}
              >
                {cancelLabel}
              </Button>
              <Button
                type="button"
                colorPalette={confirmColorPalette}
                size="md"
                loading={loading}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
