"use client";

import { useMemo, useState } from "react";
import {
  Button,
  DatePicker,
  Flex,
  Portal,
  VStack,
  parseDate,
} from "@chakra-ui/react";
import { Calendar } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

function toDateValues(isoDates: string[]) {
  return isoDates.flatMap((iso) => {
    if (!iso) return [];
    try {
      return [parseDate(iso)];
    } catch {
      return [];
    }
  });
}

function DatePickerViews() {
  return (
    <>
      <DatePicker.View view="day">
        <DatePicker.Header />
        <DatePicker.DayTable />
      </DatePicker.View>
      <DatePicker.View view="month">
        <DatePicker.Header />
        <DatePicker.MonthTable />
      </DatePicker.View>
      <DatePicker.View view="year">
        <DatePicker.Header />
        <DatePicker.YearTable />
      </DatePicker.View>
    </>
  );
}

/**
 * Chakra UI v3 single-date picker with `openOnClick`, `en-IN` formatting,
 * optional clear trigger, and day/month/year navigation.
 */
export function SingleDatePicker({
  value,
  onValueChange,
  placeholder,
  clearable = true,
  disabled = false,
  invalid = false,
  inputBg,
  portalRef,
  ariaLabel,
}: {
  value: string;
  onValueChange: (nextIsoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  inputBg?: string;
  portalRef?: React.RefObject<HTMLElement | null>;
  ariaLabel?: string;
}) {
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD-u-nu-latn" : "en-IN";
  const parsedValue = useMemo(
    () => (value ? toDateValues([value]) : []),
    [value],
  );

  return (
    <DatePicker.Root
      size="lg"
      locale={locale}
      openOnClick
      value={parsedValue}
      disabled={disabled}
      invalid={invalid}
      onValueChange={(details) => {
        onValueChange(details.value[0]?.toString() ?? "");
      }}
    >
      <DatePicker.Control>
        <DatePicker.Input
          bg={inputBg}
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
        <DatePicker.IndicatorGroup>
          {clearable && <DatePicker.ClearTrigger />}
          <DatePicker.Trigger aria-label={ariaLabel}>
            <Calendar size={16} />
          </DatePicker.Trigger>
        </DatePicker.IndicatorGroup>
      </DatePicker.Control>
      <Portal container={portalRef}>
        <DatePicker.Positioner>
          <DatePicker.Content
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
            shadow="lg"
          >
            <DatePickerViews />
          </DatePicker.Content>
        </DatePicker.Positioner>
      </Portal>
    </DatePicker.Root>
  );
}

export interface RangeDatePickerPresetLabels {
  last7Days: string;
  last30Days: string;
  thisMonth: string;
  lastMonth: string;
  thisYear: string;
  lastYear: string;
}

const DEFAULT_PRESET_LABELS: RangeDatePickerPresetLabels = {
  last7Days: "Last 7 days",
  last30Days: "Last 30 days",
  thisMonth: "This month",
  lastMonth: "Last month",
  thisYear: "This year",
  lastYear: "Last year",
};

const RANGE_PRESET_KEYS: Array<keyof RangeDatePickerPresetLabels> = [
  "last7Days",
  "last30Days",
  "thisMonth",
  "lastMonth",
  "thisYear",
  "lastYear",
];

/**
 * Chakra UI v3 date-range picker (`selectionMode="range"`) with paired start/end
 * inputs and quick range presets. Commits `{ from, to }` once both endpoints are
 * chosen (or `{ from: d, to: d }` if closed after selecting a single date).
 */
export function RangeDatePicker({
  fromDate,
  toDate,
  onValueChange,
  fromPlaceholder = "From date",
  toPlaceholder = "To date",
  presetLabels = DEFAULT_PRESET_LABELS,
  disabled = false,
  inputBg,
  portalRef,
  ariaLabel,
}: {
  fromDate: string;
  toDate: string;
  onValueChange: (nextRange: { from: string; to: string }) => void;
  fromPlaceholder?: string;
  toPlaceholder?: string;
  presetLabels?: RangeDatePickerPresetLabels;
  disabled?: boolean;
  inputBg?: string;
  portalRef?: React.RefObject<HTMLElement | null>;
  ariaLabel?: string;
}) {
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD-u-nu-latn" : "en-IN";
  const propKey = `${fromDate}|${toDate}`;
  const [prevPropKey, setPrevPropKey] = useState(propKey);
  const [draftDates, setDraftDates] = useState<string[] | null>(null);

  if (prevPropKey !== propKey) {
    setPrevPropKey(propKey);
    setDraftDates(null);
  }

  const effectiveIsoDates = useMemo(() => {
    if (draftDates !== null) return draftDates;
    if (fromDate && toDate) return [fromDate, toDate];
    if (fromDate) return [fromDate, fromDate];
    if (toDate) return [toDate, toDate];
    return [];
  }, [draftDates, fromDate, toDate]);

  const parsedValue = useMemo(
    () => toDateValues(effectiveIsoDates),
    [effectiveIsoDates],
  );

  return (
    <DatePicker.Root
      selectionMode="range"
      size="lg"
      locale={locale}
      w="full"
      maxWidth="32rem"
      openOnClick
      value={parsedValue}
      disabled={disabled}
      onValueChange={(details) => {
        const nextIso = details.value
          .map((d) => d.toString())
          .filter(Boolean);

        if (nextIso.length === 0) {
          setDraftDates(null);
          onValueChange({ from: "", to: "" });
          return;
        }
        if (nextIso.length === 1) {
          setDraftDates(nextIso);
          return;
        }

        const [a, b] = nextIso;
        const sorted = a <= b ? [a, b] : [b, a];
        setDraftDates(null);
        onValueChange({ from: sorted[0], to: sorted[1] });
      }}
      onOpenChange={(details) => {
        if (!details.open && draftDates && draftDates.length === 1) {
          const single = draftDates[0];
          setDraftDates(null);
          onValueChange({ from: single, to: single });
        }
      }}
    >
      <DatePicker.Control>
        <DatePicker.Input
          index={0}
          bg={inputBg}
          placeholder={fromPlaceholder}
          aria-label={ariaLabel ? `${ariaLabel} (${fromPlaceholder})` : fromPlaceholder}
        />
        <DatePicker.Input
          index={1}
          bg={inputBg}
          pe="14"
          placeholder={toPlaceholder}
          aria-label={ariaLabel ? `${ariaLabel} (${toPlaceholder})` : toPlaceholder}
        />
        <DatePicker.IndicatorGroup>
          <DatePicker.ClearTrigger />
          <DatePicker.Trigger aria-label={ariaLabel}>
            <Calendar size={16} />
          </DatePicker.Trigger>
        </DatePicker.IndicatorGroup>
      </DatePicker.Control>
      <Portal container={portalRef}>
        <DatePicker.Positioner>
          <DatePicker.Content
            maxW="100dvw"
            w="fit-content"
            overflow="auto"
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
            shadow="lg"
          >
            <Flex
              px={{ base: "3", sm: "4" }}
              py={{ base: "3", sm: "4" }}
              gap={{ base: "3", sm: "6" }}
              flexDirection={{ base: "column", sm: "row" }}
            >
              <VStack
                align="stretch"
                gap={{ base: "1.5", sm: "2" }}
                minW={{ base: "full", sm: "140px" }}
                height="100%"
              >
                {RANGE_PRESET_KEYS.map((presetKey) => (
                  <DatePicker.PresetTrigger
                    key={presetKey}
                    value={presetKey}
                    asChild
                  >
                    <Button variant="surface" size="sm" width="100%">
                      {presetLabels[presetKey]}
                    </Button>
                  </DatePicker.PresetTrigger>
                ))}
              </VStack>
              <Flex direction="column" flex="1" minW={0}>
                <DatePickerViews />
              </Flex>
            </Flex>
          </DatePicker.Content>
        </DatePicker.Positioner>
      </Portal>
    </DatePicker.Root>
  );
}
