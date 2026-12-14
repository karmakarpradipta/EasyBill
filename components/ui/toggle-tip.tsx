"use client";

import { forwardRef } from "react";
import {
  IconButton,
  type IconButtonProps,
  Popover as ChakraPopover,
  Portal,
} from "@chakra-ui/react";
import { Info } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

export interface ToggleTipProps extends ChakraPopover.RootProps {
  showArrow?: boolean;
  portalled?: boolean;
  portalRef?: React.RefObject<HTMLElement | null>;
  content?: React.ReactNode;
  contentProps?: ChakraPopover.ContentProps;
}

/**
 * Chakra UI v3 ToggleTip built on `Popover` for displaying accessible,
 * click-triggered informational hints.
 */
export const ToggleTip = forwardRef<HTMLDivElement, ToggleTipProps>(
  function ToggleTip(props, ref) {
    const {
      showArrow,
      children,
      portalled = true,
      content,
      contentProps,
      portalRef,
      ...rest
    } = props;

    return (
      <ChakraPopover.Root
        {...rest}
        positioning={{
          ...rest.positioning,
          gutter: rest.positioning?.gutter ?? 4,
        }}
      >
        <ChakraPopover.Trigger asChild>{children}</ChakraPopover.Trigger>
        <Portal disabled={!portalled} container={portalRef}>
          <ChakraPopover.Positioner>
            <ChakraPopover.Content
              width="auto"
              maxW="xs"
              px="3"
              py="2"
              textStyle="sm"
              rounded="md"
              bg={{ _light: "white", _dark: "gray.900" }}
              borderWidth="1px"
              borderColor="border"
              shadow="md"
              ref={ref}
              {...contentProps}
            >
              {showArrow && (
                <ChakraPopover.Arrow>
                  <ChakraPopover.ArrowTip />
                </ChakraPopover.Arrow>
              )}
              {content}
            </ChakraPopover.Content>
          </ChakraPopover.Positioner>
        </Portal>
      </ChakraPopover.Root>
    );
  },
);

export interface InfoTipProps extends Partial<ToggleTipProps> {
  buttonProps?: IconButtonProps | undefined;
}

export const InfoTip = forwardRef<HTMLDivElement, InfoTipProps>(
  function InfoTip(props, ref) {
    const { children, buttonProps, ...rest } = props;
    const { t } = useLanguage();

    return (
      <ToggleTip content={children} {...rest} ref={ref}>
        <IconButton
          type="button"
          variant="ghost"
          aria-label={t.common.moreInfo}
          size="xs"
          colorPalette="gray"
          color="fg.muted"
          {...buttonProps}
        >
          <Info size={16} />
        </IconButton>
      </ToggleTip>
    );
  },
);
