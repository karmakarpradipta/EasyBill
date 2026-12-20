"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Box, Button, HStack, Spinner, Text } from "@chakra-ui/react";
import { formatMessage } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";
import { toaster } from "@/components/ui/toaster";

export interface InfinitePageResponse<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface PendingTailRefresh {
  cursor: string;
  limit: number;
  seq: number;
}

/**
 * Shared client hook for server-backed keyset infinite scroll lists.
 * Syncs with SSR `initialItems` when filters change or after `router.refresh()`,
 * preserving deep-scrolled rows across in-page mutations.
 */
export function useInfiniteList<T extends { id: string }>({
  initialItems,
  initialNextCursor,
  initialHasMore,
  filterKey,
  apiPath,
  queryParams,
  loadMoreFailedTitle,
}: {
  initialItems: T[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  filterKey: string;
  apiPath: string;
  queryParams: Record<string, string>;
  loadMoreFailedTitle?: string;
}) {
  const { t } = useLanguage();
  const [items, setItems] = useState<T[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  const [prevInitialItems, setPrevInitialItems] = useState(initialItems);
  const [tailSeq, setTailSeq] = useState(0);
  const [pendingTailRefresh, setPendingTailRefresh] =
    useState<PendingTailRefresh | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestEpochRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const baseParams = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (value) {
      baseParams.set(key, value);
    }
  }
  const baseQueryString = baseParams.toString();

  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPrevInitialItems(initialItems);
    setItems(initialItems);
    setNextCursor(initialNextCursor);
    setHasMore(initialHasMore);
    setIsLoadingMore(false);
    setPendingTailRefresh(null);
  } else if (prevInitialItems !== initialItems) {
    setPrevInitialItems(initialItems);
    setNextCursor(initialNextCursor);
    setHasMore(initialHasMore);
    setIsLoadingMore(false);

    const extraCount = items.length - initialItems.length;
    if (extraCount > 0 && initialHasMore && initialNextCursor) {
      const initialIds = new Set(initialItems.map((item) => item.id));
      const temporaryTail = items.filter((item) => !initialIds.has(item.id));
      setItems([...initialItems, ...temporaryTail]);
      const nextSeq = tailSeq + 1;
      setTailSeq(nextSeq);
      setPendingTailRefresh({
        cursor: initialNextCursor,
        limit: extraCount,
        seq: nextSeq,
      });
    } else {
      setItems(initialItems);
      setPendingTailRefresh(null);
    }
  }

  useEffect(() => {
    requestEpochRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, [filterKey, initialItems]);

  const resolvedErrorTitle = loadMoreFailedTitle ?? t.common.loadMoreFailedTitle;

  useEffect(() => {
    if (!pendingTailRefresh) return;

    let cancelled = false;
    const epoch = requestEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    void (async () => {
      try {
        const accumulated: T[] = [];
        const seen = new Set(initialItems.map((item) => item.id));
        let cursor: string | null = pendingTailRefresh.cursor;
        let hasMoreRows = true;

        while (
          accumulated.length < pendingTailRefresh.limit &&
          cursor &&
          hasMoreRows &&
          !cancelled &&
          epoch === requestEpochRef.current
        ) {
          const chunkLimit = Math.min(
            100,
            pendingTailRefresh.limit - accumulated.length,
          );
          const params = new URLSearchParams(baseQueryString);
          params.set("cursor", cursor);
          params.set("limit", String(chunkLimit));

          const response = await fetch(`${apiPath}?${params.toString()}`, {
            signal: controller.signal,
            cache: "no-store",
          });
          if (!response.ok) {
            throw new Error("Failed to refresh list tail.");
          }

          const data = (await response.json()) as InfinitePageResponse<T>;
          if (cancelled || epoch !== requestEpochRef.current) return;

          for (const item of data.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              accumulated.push(item);
            }
          }
          cursor = data.nextCursor;
          hasMoreRows = data.hasMore;
        }

        if (cancelled || epoch !== requestEpochRef.current) return;

        setItems([...initialItems, ...accumulated]);
        setNextCursor(cursor);
        setHasMore(hasMoreRows);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!cancelled && epoch === requestEpochRef.current) {
          toaster.create({
            title: resolvedErrorTitle,
            type: "error",
          });
        }
      } finally {
        if (!cancelled && epoch === requestEpochRef.current) {
          setPendingTailRefresh((current) =>
            current?.seq === pendingTailRefresh.seq ? null : current,
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    apiPath,
    baseQueryString,
    initialItems,
    pendingTailRefresh,
    resolvedErrorTitle,
  ]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || !nextCursor) return;

    const epoch = requestEpochRef.current;
    setPendingTailRefresh(null);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoadingMore(true);

    try {
      const params = new URLSearchParams(baseQueryString);
      params.set("cursor", nextCursor);

      const response = await fetch(`${apiPath}?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Failed to load more items.");
      }

      const data = (await response.json()) as InfinitePageResponse<T>;
      if (epoch !== requestEpochRef.current) return;

      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const incoming = data.items.filter((item) => !seen.has(item.id));
        return incoming.length > 0 ? [...prev, ...incoming] : prev;
      });
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (epoch === requestEpochRef.current) {
        toaster.create({
          title: resolvedErrorTitle,
          type: "error",
        });
      }
    } finally {
      if (epoch === requestEpochRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [
    apiPath,
    baseQueryString,
    hasMore,
    isLoadingMore,
    nextCursor,
    resolvedErrorTitle,
  ]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loadMore]);

  return {
    items,
    setItems,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  };
}

/**
 * Footer sentinel UI for infinite-scrolled tables, showing spinner,
 * fallback Load more button, or total loaded count summary.
 */
export function InfiniteScrollFooter({
  itemCount,
  hasMore,
  isLoadingMore,
  sentinelRef,
  onLoadMore,
  loadingLabel,
  loadMoreLabel,
  allLoadedTemplate,
}: {
  itemCount: number;
  hasMore: boolean;
  isLoadingMore: boolean;
  sentinelRef: RefObject<HTMLDivElement | null>;
  onLoadMore: () => void;
  loadingLabel?: string;
  loadMoreLabel?: string;
  allLoadedTemplate?: string;
}) {
  const { t } = useLanguage();
  if (itemCount === 0) return null;

  return (
    <Box ref={sentinelRef} py="2" textAlign="center">
      {isLoadingMore ? (
        <HStack justify="center" gap="2" color="fg.muted">
          <Spinner size="sm" />
          <Text textStyle="sm">{loadingLabel ?? t.common.loadingMore}</Text>
        </HStack>
      ) : hasMore ? (
        <Button type="button" variant="outline" size="sm" onClick={onLoadMore}>
          {loadMoreLabel ?? t.common.loadMoreButton}
        </Button>
      ) : (
        <Text textStyle="sm" color="fg.muted">
          {formatMessage(allLoadedTemplate ?? t.common.allLoadedCount, {
            count: itemCount,
          })}
        </Text>
      )}
    </Box>
  );
}
