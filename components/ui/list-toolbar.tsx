"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Box,
  Button,
  HStack,
  IconButton,
  Input,
  InputGroup,
  SegmentGroup,
  Spinner,
} from "@chakra-ui/react";
import { Plus, Search, X } from "lucide-react";
import type { ListStatusFilter } from "@/lib/pagination";
import { useLanguage } from "@/components/language-provider";

const SEARCH_DEBOUNCE_MS = 400;

export function ListToolbar({
  initialQuery,
  status,
  showStatusFilter = true,
  statusLabels,
  extraFilters,
  hasExtraFilters = false,
  extraParamKeysToClear,
  searchPlaceholder,
  flexibleSearch = false,
  createLabel,
  createIcon,
  onCreate,
  rightActions,
}: {
  initialQuery: string;
  status?: ListStatusFilter;
  showStatusFilter?: boolean;
  statusLabels?: { all: string; active: string; archived: string };
  extraFilters?: React.ReactNode;
  hasExtraFilters?: boolean;
  extraParamKeysToClear?: string[];
  searchPlaceholder: string;
  flexibleSearch?: boolean;
  createLabel?: string;
  createIcon?: React.ReactNode;
  onCreate?: () => void;
  rightActions?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [isComposing, setIsComposing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setQueryInput(initialQuery);
  }

  function clearPendingTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => clearPendingTimer, []);

  function commitQuery(rawValue: string) {
    const trimmed = rawValue.trim();
    if (trimmed === initialQuery) return;

    const params = new URLSearchParams(searchParams.toString());
    if (trimmed) {
      params.set("q", trimmed);
    } else {
      params.delete("q");
    }
    params.delete("page");
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function scheduleQuery(nextValue: string) {
    clearPendingTimer();
    timerRef.current = setTimeout(() => {
      commitQuery(nextValue);
    }, SEARCH_DEBOUNCE_MS);
  }

  function handleClear() {
    clearPendingTimer();
    setQueryInput("");
    commitQuery("");
  }

  function handleClearAllFilters() {
    clearPendingTimer();
    setQueryInput("");

    const params = new URLSearchParams(searchParams.toString());
    params.delete("q");
    params.delete("status");
    params.delete("page");
    for (const key of extraParamKeysToClear ?? []) {
      params.delete(key);
    }
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  const hasActiveFilters =
    initialQuery.length > 0 ||
    (showStatusFilter && !!status && status !== "all") ||
    hasExtraFilters;

  function updateStatus(nextStatus: ListStatusFilter) {
    clearPendingTimer();
    const params = new URLSearchParams(searchParams.toString());
    if (nextStatus === "all") {
      params.delete("status");
    } else {
      params.set("status", nextStatus);
    }
    params.delete("page");
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  return (
    <HStack justify="space-between" gap="4" wrap="wrap">
      <HStack gap="3" wrap="wrap" flex="1" minW="0">
        <Box
          flex={flexibleSearch ? { base: "1 1 100%", lg: "1 1 200px" } : undefined}
          w={flexibleSearch ? { base: "full", lg: "auto" } : { base: "full", md: "sm" }}
          minW={flexibleSearch ? { lg: "48" } : undefined}
        >
          <InputGroup
            startElement={
              isPending ? <Spinner size="xs" /> : <Search size={18} />
            }
            endElement={
              queryInput ? (
                <IconButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label={t.common.clearSearch}
                  title={t.common.clearSearch}
                  onClick={handleClear}
                >
                  <X size={14} />
                </IconButton>
              ) : undefined
            }
          >
            <Input
              size="lg"
              bg="bg.panel"
              placeholder={searchPlaceholder}
              value={queryInput}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={(event) => {
                setIsComposing(false);
                scheduleQuery(event.currentTarget.value);
              }}
              onChange={(event) => {
                const nextValue = event.target.value;
                setQueryInput(nextValue);
                if (!isComposing) {
                  scheduleQuery(nextValue);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  clearPendingTimer();
                  commitQuery(queryInput);
                } else if (event.key === "Escape" && (queryInput || initialQuery)) {
                  event.preventDefault();
                  handleClear();
                }
              }}
            />
          </InputGroup>
        </Box>

        {extraFilters}

        {showStatusFilter && status && (
          <SegmentGroup.Root
            size="lg"
            value={status}
            onValueChange={(details) => {
              if (
                details.value === "all" ||
                details.value === "active" ||
                details.value === "archived"
              ) {
                updateStatus(details.value);
              }
            }}
          >
            <SegmentGroup.Indicator />
            <SegmentGroup.Items
              items={[
                { value: "all", label: statusLabels?.all ?? t.common.filterAll },
                {
                  value: "active",
                  label: statusLabels?.active ?? t.common.filterActive,
                },
                {
                  value: "archived",
                  label: statusLabels?.archived ?? t.common.filterArchived,
                },
              ]}
            />
          </SegmentGroup.Root>
        )}

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={isPending}
            onClick={handleClearAllFilters}
          >
            <X size={14} />
            {t.common.clearFilters}
          </Button>
        )}
      </HStack>

      {(rightActions || (onCreate && createLabel)) && (
        <HStack gap="2" wrap="wrap">
          {rightActions}
          {onCreate && createLabel && (
            <Button size="lg" onClick={onCreate}>
              {createIcon ?? <Plus size={18} />}
              {createLabel}
            </Button>
          )}
        </HStack>
      )}
    </HStack>
  );
}
