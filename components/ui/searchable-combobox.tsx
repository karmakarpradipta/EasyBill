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

/**
 * Shared Chakra UI v3 searchable `Combobox` with `openOnClick`, optional keyword
 * matching, clear trigger, and optional `Portal` container ref for dialogs.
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

  const selectedLabel = useMemo(
    () => items.find((item) => item.value === value)?.label ?? "",
    [items, value],
  );

  const [prevSelectedLabel, setPrevSelectedLabel] = useState(selectedLabel);
  const [inputValue, setInputValue] = useState(selectedLabel);

  if (prevSelectedLabel !== selectedLabel) {
    setPrevSelectedLabel(selectedLabel);
    setInputValue(selectedLabel);
  }

  const filteredItems = useMemo(() => {
    const search = inputValue.trim();
    if (!search || search === selectedLabel) {
      return items;
    }
    return items.filter(
      (item) =>
        contains(item.label, search) ||
        (item.keywords ? contains(item.keywords, search) : false),
    );
  }, [items, inputValue, selectedLabel, contains]);

  const collection = useMemo(
    () => createListCollection({ items: filteredItems }),
    [filteredItems],
  );

  return (
    <Combobox.Root
      size={size}
      openOnClick
      collection={collection}
      value={value ? [value] : []}
      inputValue={inputValue}
      disabled={disabled}
      invalid={invalid}
      onValueChange={(details) => {
        onValueChange(details.value[0] ?? "");
      }}
      onInputValueChange={(details) => {
        setInputValue(details.inputValue);
      }}
      onOpenChange={(details) => {
        if (!details.open) {
          setInputValue(selectedLabel);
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
          <Combobox.Content>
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
