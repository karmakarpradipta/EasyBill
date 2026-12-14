"use client";

import { useMemo, useState } from "react";
import {
  Combobox,
  createListCollection,
  Portal,
  useFilter,
} from "@chakra-ui/react";

export interface SearchableComboboxItem {
  value: string;
  label: string;
  keywords?: string | null;
}

const MAX_RENDERED_ITEMS = 80;

/**
 * Shared Chakra UI v3 searchable `Combobox` with `openOnClick`, optional keyword
 * matching, `autohighlight`, clear trigger, and optional `Portal` container ref.
 */
export function SearchableCombobox({
  items,
  value,
  onValueChange,
  placeholder,
  emptyLabel,
  size = "lg",
  clearable = true,
  disabled = false,
  invalid = false,
  inputBg,
  portalRef,
  ariaLabel,
}: {
  items: SearchableComboboxItem[];
  value: string;
  onValueChange: (nextValue: string) => void;
  placeholder?: string;
  emptyLabel: string;
  size?: "sm" | "md" | "lg";
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  inputBg?: string;
  portalRef?: React.RefObject<HTMLElement | null>;
  ariaLabel?: string;
}) {
  const { contains } = useFilter({ sensitivity: "base" });

  const labelByValue = useMemo(
    () => new Map(items.map((item) => [item.value, item.label])),
    [items],
  );

  const selectedLabel = labelByValue.get(value) ?? "";
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string | null>(null);

  const inputValue = isOpen ? (searchQuery ?? selectedLabel) : selectedLabel;

  const filteredItems = useMemo(() => {
    const search = (searchQuery ?? "").trim();
    const matched = !search
      ? items
      : items.filter(
          (item) =>
            contains(item.label, search) ||
            (item.keywords ? contains(item.keywords, search) : false),
        );
    return matched.length > MAX_RENDERED_ITEMS
      ? matched.slice(0, MAX_RENDERED_ITEMS)
      : matched;
  }, [items, searchQuery, contains]);

  const collection = useMemo(
    () => createListCollection({ items: filteredItems }),
    [filteredItems],
  );

  return (
    <Combobox.Root
      size={size}
      openOnClick
      inputBehavior="autohighlight"
      collection={collection}
      value={value ? [value] : []}
      inputValue={inputValue}
      disabled={disabled}
      invalid={invalid}
      onValueChange={(details) => {
        setSearchQuery(null);
        onValueChange(details.value[0] ?? "");
      }}
      onInputValueChange={(details) => {
        setSearchQuery(details.inputValue);
      }}
      onOpenChange={(details) => {
        setIsOpen(details.open);
        if (!details.open) {
          setSearchQuery(null);
        }
      }}
    >
      <Combobox.Control>
        <Combobox.Input
          bg={inputBg}
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
        <Combobox.IndicatorGroup>
          {clearable && <Combobox.ClearTrigger />}
          <Combobox.Trigger />
        </Combobox.IndicatorGroup>
      </Combobox.Control>
      <Portal container={portalRef}>
        <Combobox.Positioner>
          <Combobox.Content
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
            shadow="lg"
          >
            <Combobox.Empty>{emptyLabel}</Combobox.Empty>
            {collection.items.map((item) => (
              <Combobox.Item key={item.value} item={item}>
                <Combobox.ItemText>{item.label}</Combobox.ItemText>
                <Combobox.ItemIndicator />
              </Combobox.Item>
            ))}
          </Combobox.Content>
        </Combobox.Positioner>
      </Portal>
    </Combobox.Root>
  );
}
