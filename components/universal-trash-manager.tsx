"use client";

import { useMemo, useState, useTransition } from "react";
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ActionBar,
  Badge,
  Box,
  Button,
  Checkmark,
  CloseButton,
  Highlight,
  HStack,
  IconButton,
  Link,
  Menu,
  Portal,
  Select,
  Stack,
  Text,
  TreeView,
  createListCollection,
  createTreeCollection,
  useTreeViewContext,
  useTreeViewNodeContext,
} from "@chakra-ui/react";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Contact,
  EllipsisVertical,
  Eye,
  MapPin,
  Package,
  ReceiptText,
  RotateCcw,
  Scale,
  SearchX,
  Trash2,
} from "lucide-react";
import {
  emptyUniversalTrash,
  permanentDeleteTrashItems,
  previewTrashPermanentDelete,
  restoreTrashItems,
  type TrashItemRef,
} from "@/server/trash";
import { formatMessage } from "@/lib/i18n";
import type {
  TrashItemType,
  TrashTreeNode,
  TrashTypeFilter,
} from "@/lib/trash";
import { useLanguage } from "@/components/language-provider";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RangeDatePicker } from "@/components/ui/date-picker";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

const TYPE_COLOR_MAP: Record<TrashItemType, string> = {
  bill: "blue",
  customer: "purple",
  product: "teal",
  unit: "orange",
  market: "cyan",
};

function TrashEntityIcon({ type }: { type: TrashItemType }) {
  switch (type) {
    case "bill":
      return <ReceiptText size={16} />;
    case "customer":
      return <Contact size={16} />;
    case "product":
      return <Package size={16} />;
    case "unit":
      return <Scale size={16} />;
    case "market":
      return <MapPin size={16} />;
  }
}

function TreeNodeCheckbox({ ariaLabel }: { ariaLabel: string }) {
  const nodeState = useTreeViewNodeContext();
  return (
    <TreeView.NodeCheckbox
      aria-label={ariaLabel}
      onClick={(e) => e.stopPropagation()}
    >
      <Checkmark
        bg={{
          base: "bg",
          _checked: "colorPalette.solid",
          _indeterminate: "colorPalette.solid",
        }}
        size="sm"
        checked={nodeState.checked === true}
        indeterminate={nodeState.checked === "indeterminate"}
      />
    </TreeView.NodeCheckbox>
  );
}

function ExpandCollapseAllButton({
  expandLabel,
  collapseLabel,
}: {
  expandLabel: string;
  collapseLabel: string;
}) {
  const tree = useTreeViewContext();
  const branchValues = tree.collection.getBranchValues();
  if (branchValues.length === 0) return null;

  const isAllExpanded =
    branchValues.length > 0 &&
    branchValues.every((val) => tree.expandedValue.includes(val));

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={() => (isAllExpanded ? tree.collapse() : tree.expand())}
    >
      {isAllExpanded ? (
        <>
          <ChevronsDownUp size={15} />
          {collapseLabel}
        </>
      ) : (
        <>
          <ChevronsUpDown size={15} />
          {expandLabel}
        </>
      )}
    </Button>
  );
}

function collectAllBranchKeys(nodes: TrashTreeNode[]): string[] {
  const keys: string[] = [];
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      keys.push(node.key);
      keys.push(...collectAllBranchKeys(node.children));
    }
  }
  return keys;
}

function buildNodeLookup(nodes: TrashTreeNode[]): Map<string, TrashTreeNode> {
  const map = new Map<string, TrashTreeNode>();
  const walk = (list: TrashTreeNode[]) => {
    for (const node of list) {
      map.set(node.key, node);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return map;
}

type TrashConfirmModalState =
  | {
      kind: "delete-items";
      items: TrashItemRef[];
      singleTitle?: string;
      impact: {
        selectedCount: number;
        cascadeCustomersCount: number;
        cascadeProductsCount: number;
        cascadeBillsCount: number;
      };
    }
  | {
      kind: "restore-with-parents";
      items: TrashItemRef[];
      singleTitle?: string;
      parentTitles: string[];
    }
  | { kind: "empty-trash" }
  | null;

export function UniversalTrashManager({
  rootNodes,
  totalCount,
  query,
  typeFilter,
  fromDate,
  toDate,
}: {
  rootNodes: TrashTreeNode[];
  totalCount: number;
  query: string;
  typeFilter: TrashTypeFilter;
  fromDate: string;
  toDate: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const [, startTransition] = useTransition();

  const filterKey = `${query}|${typeFilter}|${fromDate}|${toDate}`;
  const [expandedValue, setExpandedValue] = useState<string[]>(() =>
    collectAllBranchKeys(rootNodes),
  );
  const [checkedValue, setCheckedValue] = useState<string[]>([]);
  const [confirmState, setConfirmState] =
    useState<TrashConfirmModalState>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  const [prevRootNodes, setPrevRootNodes] = useState(rootNodes);
  const fullNodeMap = useMemo(() => buildNodeLookup(rootNodes), [rootNodes]);

  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPrevRootNodes(rootNodes);
    setCheckedValue([]);
    setExpandedValue(collectAllBranchKeys(rootNodes));
  } else if (prevRootNodes !== rootNodes) {
    setPrevRootNodes(rootNodes);
    const validLeafKeys = new Set<string>();
    const collectLeaves = (nodes: TrashTreeNode[]) => {
      for (const n of nodes) {
        if (!n.children || n.children.length === 0) {
          validLeafKeys.add(n.key);
        } else {
          collectLeaves(n.children);
        }
      }
    };
    collectLeaves(rootNodes);
    setCheckedValue((prev) => prev.filter((k) => validLeafKeys.has(k)));
    setExpandedValue((prev) => {
      const validBranches = new Set(collectAllBranchKeys(rootNodes));
      const kept = prev.filter((k) => validBranches.has(k));
      return kept.length > 0 ? kept : Array.from(validBranches);
    });
  }

  function replaceSearchParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  const trimmedQuery = query.trim();
  const hasFilters =
    trimmedQuery.length > 0 ||
    typeFilter !== "all" ||
    fromDate.length > 0 ||
    toDate.length > 0;

  const collection = useMemo(
    () =>
      createTreeCollection<TrashTreeNode>({
        nodeToValue: (node) => node.key,
        nodeToString: (node) => node.title,
        rootNode: {
          key: "ROOT",
          id: "ROOT",
          type: "market",
          title: "",
          subtitle: "",
          amountLabel: null,
          deletedAtIso: "",
          deletedAtLabel: "",
          parentKey: null,
          isCascadeDeleted: false,
          cascadeChildCount: 0,
          totalDescendantCount: 0,
          dependencyCounts: { customers: 0, products: 0, bills: 0 },
          children: rootNodes,
        },
      }),
    [rootNodes],
  );

  // Resolve checked top-most nodes (checking a parent selects the whole parent only when no trashed descendants are hidden by active filters)
  const selectedTopNodes = useMemo(() => {
    if (checkedValue.length === 0) return [] as TrashTreeNode[];
    const checkedSet = new Set(checkedValue);

    const getFullLeafKeys = (node: TrashTreeNode): string[] => {
      if (!node.children || node.children.length === 0) return [node.key];
      return node.children.flatMap(getFullLeafKeys);
    };

    const isNodeFullyChecked = (node: TrashTreeNode): boolean => {
      const fullNode = fullNodeMap.get(node.key) ?? node;
      if (fullNode.hasHiddenChildren) return false;
      const leaves = getFullLeafKeys(fullNode);
      return leaves.length > 0 && leaves.every((k) => checkedSet.has(k));
    };

    const result: TrashTreeNode[] = [];
    const collectSelected = (nodes: TrashTreeNode[]) => {
      for (const node of nodes) {
        if (isNodeFullyChecked(node)) {
          result.push(node);
        } else if (node.children && node.children.length > 0) {
          collectSelected(node.children);
        }
      }
    };
    collectSelected(rootNodes);
    return result;
  }, [checkedValue, fullNodeMap, rootNodes]);

  function getTypeLabel(type: TrashItemType): string {
    switch (type) {
      case "bill":
        return t.trash.typeBill;
      case "customer":
        return t.trash.typeCustomer;
      case "product":
        return t.trash.typeProduct;
      case "unit":
        return t.trash.typeUnit;
      case "market":
        return t.trash.typeMarket;
    }
  }

  function formatAncestorsForNodes(nodes: TrashTreeNode[]): string[] {
    const selectedKeySet = new Set(nodes.map((n) => n.key));
    const parentTitles: string[] = [];
    const seenParentKeys = new Set<string>();

    for (const node of nodes) {
      let curKey = node.parentKey;
      while (curKey) {
        if (selectedKeySet.has(curKey)) break;
        const parentNode = fullNodeMap.get(curKey);
        if (!parentNode) break;
        if (!seenParentKeys.has(parentNode.key)) {
          seenParentKeys.add(parentNode.key);
          parentTitles.push(
            `${parentNode.title} (${getTypeLabel(parentNode.type)})`,
          );
        }
        curKey = parentNode.parentKey;
      }
    }
    return parentTitles;
  }

  async function executeRestore(refs: TrashItemRef[]) {
    setIsMutating(true);
    try {
      const res = await restoreTrashItems(refs);

      if (!res.success) {
        toaster.create({
          title: t.trash.restoreFailedTitle,
          description: res.message,
          type: "error",
        });
        return;
      }

      toaster.create({
        title: formatMessage(t.trash.restoredToast, { count: res.count }),
        type: "success",
      });
      setCheckedValue([]);
      setConfirmState(null);
      router.refresh();
    } catch {
      toaster.create({
        title: t.trash.restoreFailedTitle,
        description: t.common.errorDescription,
        type: "error",
      });
    } finally {
      setIsMutating(false);
    }
  }

  function handleRestoreRequest(nodes: TrashTreeNode[], singleTitle?: string) {
    if (nodes.length === 0) return;
    const refs: TrashItemRef[] = nodes.map((n) => ({ type: n.type, id: n.id }));
    const missingParents = formatAncestorsForNodes(nodes);

    if (missingParents.length > 0) {
      setConfirmState({
        kind: "restore-with-parents",
        items: refs,
        singleTitle,
        parentTitles: missingParents,
      });
      return;
    }

    if (nodes.length === 1) {
      setRestoringKey(nodes[0].key);
      void executeRestore(refs).finally(() => setRestoringKey(null));
      return;
    }

    void executeRestore(refs);
  }

  async function openPermanentDeleteModal(
    refs: TrashItemRef[],
    singleTitle?: string,
  ) {
    if (refs.length === 0) return;
    setIsLoadingPreview(true);
    try {
      const impact = await previewTrashPermanentDelete(refs);
      if ("error" in impact && impact.error) {
        toaster.create({
          title: t.trash.permanentDeleteFailedTitle,
          description: impact.error,
          type: "error",
        });
        return;
      }
      setConfirmState({
        kind: "delete-items",
        items: refs,
        singleTitle,
        impact,
      });
    } catch {
      toaster.create({
        title: t.trash.permanentDeleteFailedTitle,
        description: t.common.errorDescription,
        type: "error",
      });
    } finally {
      setIsLoadingPreview(false);
    }
  }

  async function handleConfirmModal() {
    if (!confirmState) return;

    if (confirmState.kind === "restore-with-parents") {
      await executeRestore(confirmState.items);
      return;
    }

    setIsMutating(true);
    try {
      if (confirmState.kind === "empty-trash") {
        const res = await emptyUniversalTrash();
        if (!res.success) {
          toaster.create({
            title: t.trash.permanentDeleteFailedTitle,
            description: res.message,
            type: "error",
          });
          return;
        }
        toaster.create({
          title: formatMessage(t.trash.emptyTrashSuccessToast, {
            count: res.count,
          }),
          type: "success",
        });
        setCheckedValue([]);
        setConfirmState(null);
        router.refresh();
        return;
      }

      const res = await permanentDeleteTrashItems(confirmState.items);

      if (!res.success) {
        toaster.create({
          title: t.trash.permanentDeleteFailedTitle,
          description: res.message,
          type: "error",
        });
        return;
      }

      toaster.create({
        title:
          confirmState.items.length === 1
            ? t.trash.permanentDeletedSingleToast
            : formatMessage(t.trash.permanentDeletedBulkToast, {
                count: res.count,
              }),
        type: "success",
      });
      setCheckedValue([]);
      setConfirmState(null);
      router.refresh();
    } catch {
      toaster.create({
        title: t.trash.permanentDeleteFailedTitle,
        description: t.common.errorDescription,
        type: "error",
      });
    } finally {
      setIsMutating(false);
    }
  }

  function renderRowTitleAndBadges(node: TrashTreeNode) {
    const titleContent = (
      <Highlight
        query={trimmedQuery ? [trimmedQuery] : []}
        styles={{ bg: "yellow.subtle" }}
      >
        {node.title}
      </Highlight>
    );

    const inner = (
      <HStack minW="0" gap="2" wrap="wrap" align="center">
        <Box color="fg.muted" flexShrink={0} display="inline-flex">
          <TrashEntityIcon type={node.type} />
        </Box>

        {node.type === "bill" ? (
          <Link
            asChild
            fontWeight="semibold"
            textStyle="md"
            color="fg"
            onClick={(e) => e.stopPropagation()}
          >
            <NextLink href={`/dashboard/bills/${node.id}`}>
              {titleContent}
            </NextLink>
          </Link>
        ) : (
          <Text fontWeight="semibold" textStyle="md" truncate>
            {titleContent}
          </Text>
        )}

        <Badge size="sm" colorPalette={TYPE_COLOR_MAP[node.type]}>
          {getTypeLabel(node.type)}
        </Badge>

        {node.type === "bill" && node.amountLabel && (
          <Text textStyle="sm" color="fg.muted" fontWeight="medium">
            {node.amountLabel}
          </Text>
        )}

        {node.totalDescendantCount > 0 && (
          <Text textStyle="xs" color="fg.muted">
            {formatMessage(t.trash.treeIncludesCount, {
              count: node.totalDescendantCount,
            })}
          </Text>
        )}

        {node.parentKey && !node.isCascadeDeleted && (
          <Badge size="sm" variant="outline" colorPalette="gray">
            {t.trash.deletedSeparatelyBadge}
          </Badge>
        )}
      </HStack>
    );

    return inner;
  }

  const confirmDialogProps = (() => {
    if (!confirmState) {
      return {
        title: "",
        description: "",
        confirmLabel: "",
        confirmColorPalette: "red",
      };
    }

    if (confirmState.kind === "restore-with-parents") {
      const parentsList = confirmState.parentTitles.join(", ");
      return {
        title: t.trash.restoreWithParentModalTitle,
        description: confirmState.singleTitle
          ? formatMessage(t.trash.restoreWithParentSingleText, {
              title: confirmState.singleTitle,
              parents: parentsList,
            })
          : formatMessage(t.trash.restoreWithParentBulkText, {
              count: confirmState.items.length,
              parents: parentsList,
            }),
        confirmLabel: t.trash.restoreWithParentConfirmButton,
        confirmColorPalette: "blue",
      };
    }

    if (confirmState.kind === "empty-trash") {
      return {
        title: t.trash.emptyTrashModalTitle,
        description: formatMessage(t.trash.emptyTrashConfirmText, {
          count: totalCount,
        }),
        confirmLabel: t.trash.emptyTrashButton,
        confirmColorPalette: "red",
      };
    }

    const { impact, singleTitle } = confirmState;
    const cascadeParts: string[] = [];
    if (impact.cascadeCustomersCount > 0) {
      cascadeParts.push(
        formatMessage(t.trash.impactCustomers, {
          count: impact.cascadeCustomersCount,
        }),
      );
    }
    if (impact.cascadeProductsCount > 0) {
      cascadeParts.push(
        formatMessage(t.trash.impactProducts, {
          count: impact.cascadeProductsCount,
        }),
      );
    }
    if (impact.cascadeBillsCount > 0) {
      cascadeParts.push(
        formatMessage(t.trash.impactBills, {
          count: impact.cascadeBillsCount,
        }),
      );
    }

    const hasCascade = cascadeParts.length > 0;
    const description = singleTitle
      ? hasCascade
        ? formatMessage(t.trash.permanentDeleteSingleCascadeText, {
            title: singleTitle,
            cascade: cascadeParts.join(", "),
          })
        : formatMessage(t.trash.permanentDeleteSingleText, {
            title: singleTitle,
          })
      : hasCascade
        ? formatMessage(t.trash.permanentDeleteBulkCascadeText, {
            count: impact.selectedCount,
            cascade: cascadeParts.join(", "),
          })
        : formatMessage(t.trash.permanentDeleteBulkText, {
            count: impact.selectedCount,
          });

    return {
      title: t.trash.permanentDeleteModalTitle,
      description,
      confirmLabel: t.bills.permanentDeleteButton,
      confirmColorPalette: "red",
    };
  })();

  const typeCollection = useMemo(
    () =>
      createListCollection({
        items: [
          { value: "all", label: t.common.filterAll },
          { value: "bill", label: t.trash.typeBills },
          { value: "customer", label: t.trash.typeCustomers },
          { value: "product", label: t.trash.typeProducts },
          { value: "unit", label: t.trash.typeUnits },
          { value: "market", label: t.trash.typeMarkets },
        ],
      }),
    [t],
  );

  const allLeafKeysInView = useMemo(() => {
    const keys: string[] = [];
    const walk = (list: TrashTreeNode[]) => {
      for (const n of list) {
        if (!n.children || n.children.length === 0) {
          keys.push(n.key);
        } else {
          walk(n.children);
        }
      }
    };
    walk(rootNodes);
    return keys;
  }, [rootNodes]);

  const isAllSelected =
    allLeafKeysInView.length > 0 &&
    allLeafKeysInView.every((k) => checkedValue.includes(k));
  const isSomeSelected =
    checkedValue.length > 0 && !isAllSelected && allLeafKeysInView.length > 0;

  return (
    <PageShell
      pb={selectedTopNodes.length > 0 ? "20" : undefined}
      header={
        <PageHeader
          title={t.trash.title}
          actions={
            totalCount > 0 ? (
              <Button
                type="button"
                variant="outline"
                colorPalette="red"
                size="lg"
                onClick={() => setConfirmState({ kind: "empty-trash" })}
              >
                <Trash2 size={16} />
                {t.trash.emptyTrashButton}
              </Button>
            ) : undefined
          }
        />
      }
    >

      <ListToolbar
        initialQuery={query}
        hasExtraFilters={
          typeFilter !== "all" || fromDate.length > 0 || toDate.length > 0
        }
        extraParamKeysToClear={["type", "from", "to"]}
        extraFilters={
          <>
            <Box w={{ base: "full", sm: "72", xl: "80" }} maxW="32rem">
              <RangeDatePicker
                fromDate={fromDate}
                toDate={toDate}
                onValueChange={(nextRange) => {
                  setCheckedValue([]);
                  replaceSearchParams({
                    from: nextRange.from,
                    to: nextRange.to,
                  });
                }}
                fromPlaceholder={t.bills.dateFromPlaceholder}
                toPlaceholder={t.bills.dateToPlaceholder}
                presetLabels={{
                  last7Days: t.bills.presetLast7Days,
                  last30Days: t.bills.presetLast30Days,
                  thisMonth: t.bills.presetThisMonth,
                  lastMonth: t.bills.presetLastMonth,
                  thisYear: t.bills.presetThisYear,
                  lastYear: t.bills.presetLastYear,
                }}
                inputBg="bg.panel"
                ariaLabel={t.bills.colDeletedAt}
              />
            </Box>

            <Box w={{ base: "full", sm: "48", xl: "52" }}>
              <Select.Root
                collection={typeCollection}
                size="lg"
                value={[typeFilter]}
                onValueChange={(details) => {
                  const nextType =
                    (details.value[0] as TrashTypeFilter | undefined) ?? "all";
                  setCheckedValue([]);
                  replaceSearchParams({
                    type: nextType === "all" ? "" : nextType,
                  });
                }}
              >
                <Select.HiddenSelect />
                <Select.Control>
                  <Select.Trigger bg="bg.panel" aria-label={t.trash.colType}>
                    <Select.ValueText />
                  </Select.Trigger>
                  <Select.IndicatorGroup>
                    <Select.Indicator />
                  </Select.IndicatorGroup>
                </Select.Control>
                <Portal>
                  <Select.Positioner>
                    <Select.Content
                      bg={{ _light: "white", _dark: "gray.900" }}
                      borderWidth="1px"
                      borderColor="border"
                      shadow="lg"
                    >
                      {typeCollection.items.map((item) => (
                        <Select.Item key={item.value} item={item}>
                          <Select.ItemText>{item.label}</Select.ItemText>
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Positioner>
                </Portal>
              </Select.Root>
            </Box>
          </>
        }
        searchPlaceholder={t.trash.searchPlaceholder}
        flexibleSearch
      />

      <Box>
        {rootNodes.length === 0 ? (
          <Box py="12" px="6" textAlign="center">
            <Stack align="center" gap="2" color="fg.muted">
              {hasFilters && <SearchX size={28} />}
              <Text textStyle="md">
                {hasFilters
                  ? t.trash.emptyFiltered
                  : t.bills.trashEmptyDefault}
              </Text>
            </Stack>
          </Box>
        ) : (
          <TreeView.Root
            collection={collection}
            expandedValue={expandedValue}
            onExpandedChange={(details) =>
              setExpandedValue(details.expandedValue)
            }
            checkedValue={checkedValue}
            onCheckedChange={(details) =>
              setCheckedValue(details.checkedValue)
            }
            expandOnClick={false}
            animateContent
            size="md"
            variant="subtle"
          >
            <HStack
              justify="space-between"
              align="center"
              px="2"
              py="2"
              borderBottomWidth="1px"
              wrap="wrap"
              gap="3"
            >
              <HStack gap="3">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  px="1"
                  onClick={() =>
                    setCheckedValue(isAllSelected ? [] : allLeafKeysInView)
                  }
                >
                  <Checkmark
                    bg={{
                      base: "bg",
                      _checked: "colorPalette.solid",
                      _indeterminate: "colorPalette.solid",
                    }}
                    size="sm"
                    checked={isAllSelected}
                    indeterminate={isSomeSelected}
                  />
                  <Text textStyle="sm" fontWeight="semibold">
                    {t.trash.selectAllAria}
                  </Text>
                </Button>
              </HStack>

              <ExpandCollapseAllButton
                expandLabel={t.trash.expandAll}
                collapseLabel={t.trash.collapseAll}
              />
            </HStack>

            <TreeView.Tree pt="2">
              <TreeView.Node<TrashTreeNode>
                indentGuide={<TreeView.BranchIndentGuide />}
                render={({ node, nodeState }) => {
                  const rowMenu = (
                    <Menu.Root positioning={{ placement: "bottom-end" }}>
                      <Tooltip content={t.common.actions}>
                        <Box as="span" display="inline-flex">
                          <Menu.Trigger asChild>
                            <IconButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t.common.actions}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <EllipsisVertical size={16} />
                            </IconButton>
                          </Menu.Trigger>
                        </Box>
                      </Tooltip>
                      <Portal>
                        <Menu.Positioner>
                          <Menu.Content
                            minW="48"
                            bg={{ _light: "white", _dark: "gray.900" }}
                            color="fg"
                            borderWidth="1px"
                            borderColor="border"
                            shadow="lg"
                          >
                            {node.type === "bill" && (
                              <Menu.Item
                                value="view"
                                asChild
                                textStyle="sm"
                                py="2"
                                px="3"
                                _highlighted={{
                                  bg: {
                                    _light: "gray.100",
                                    _dark: "gray.800",
                                  },
                                }}
                              >
                                <NextLink href={`/dashboard/bills/${node.id}`}>
                                  <Eye size={16} />
                                  {t.bills.viewPrint}
                                </NextLink>
                              </Menu.Item>
                            )}

                            <Menu.Item
                              value="restore"
                              textStyle="sm"
                              py="2"
                              px="3"
                              disabled={restoringKey === node.key}
                              _highlighted={{
                                bg: {
                                  _light: "gray.100",
                                  _dark: "gray.800",
                                },
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRestoreRequest([node], node.title);
                              }}
                            >
                              <RotateCcw size={16} />
                              {t.common.restore}
                            </Menu.Item>

                            <Menu.Separator bg="border" />

                            <Menu.Item
                              value="permanent-delete"
                              color="fg.error"
                              textStyle="sm"
                              py="2"
                              px="3"
                              _highlighted={{
                                bg: {
                                  _light: "red.50",
                                  _dark: "red.950",
                                },
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                void openPermanentDeleteModal(
                                  [{ type: node.type, id: node.id }],
                                  node.title,
                                );
                              }}
                            >
                              <Trash2 size={16} />
                              {t.bills.permanentDeleteButton}
                            </Menu.Item>
                          </Menu.Content>
                        </Menu.Positioner>
                      </Portal>
                    </Menu.Root>
                  );

                  const rowRightMeta = (
                    <HStack gap="2" flexShrink={0} ms="auto">
                      <Text
                        textStyle="sm"
                        color="fg.muted"
                        whiteSpace="nowrap"
                      >
                        {node.deletedAtLabel}
                      </Text>
                      {rowMenu}
                    </HStack>
                  );

                  const checkboxAriaLabel = formatMessage(
                    t.trash.selectItemAria,
                    { title: node.title },
                  );

                  if (nodeState.isBranch) {
                    return (
                      <TreeView.BranchControl minH="11" pr="2">
                        <TreeNodeCheckbox ariaLabel={checkboxAriaLabel} />
                        <TreeView.BranchTrigger
                          aria-label={node.title}
                          display="inline-flex"
                          alignItems="center"
                        >
                          <TreeView.BranchIndicator asChild>
                            <ChevronRight size={16} />
                          </TreeView.BranchIndicator>
                        </TreeView.BranchTrigger>
                        <TreeView.BranchText asChild minW="0">
                          {renderRowTitleAndBadges(node)}
                        </TreeView.BranchText>
                        {rowRightMeta}
                      </TreeView.BranchControl>
                    );
                  }

                  return (
                    <TreeView.Item minH="11" pr="2">
                      <TreeNodeCheckbox ariaLabel={checkboxAriaLabel} />
                      <Box w="4" flexShrink={0} />
                      <TreeView.ItemText asChild minW="0">
                        {renderRowTitleAndBadges(node)}
                      </TreeView.ItemText>
                      {rowRightMeta}
                    </TreeView.Item>
                  );
                }}
              />
            </TreeView.Tree>
          </TreeView.Root>
        )}
      </Box>

      <ActionBar.Root
        open={selectedTopNodes.length > 0}
        closeOnInteractOutside={false}
        onOpenChange={(details) => {
          if (!details.open) {
            setCheckedValue([]);
          }
        }}
      >
        <Portal>
          <ActionBar.Positioner>
            <ActionBar.Content
              flexWrap="wrap"
              maxW="calc(100vw - 2rem)"
              justifyContent="center"
              gap="2"
            >
              <ActionBar.SelectionTrigger>
                {formatMessage(t.bills.selectedCountLabel, {
                  count: selectedTopNodes.length,
                })}
              </ActionBar.SelectionTrigger>
              <ActionBar.Separator />

              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={isMutating && !confirmState}
                onClick={() => handleRestoreRequest(selectedTopNodes)}
              >
                <RotateCcw size={16} />
                {t.bills.restoreSelectedButton}
              </Button>

              <Button
                type="button"
                size="sm"
                colorPalette="red"
                loading={isLoadingPreview}
                onClick={() =>
                  void openPermanentDeleteModal(
                    selectedTopNodes.map((n) => ({ type: n.type, id: n.id })),
                  )
                }
              >
                <Trash2 size={16} />
                {t.bills.permanentDeleteButton}
              </Button>

              <Tooltip content={t.common.close}>
                <ActionBar.CloseTrigger asChild>
                  <CloseButton size="sm" aria-label={t.common.close} />
                </ActionBar.CloseTrigger>
              </Tooltip>
            </ActionBar.Content>
          </ActionBar.Positioner>
        </Portal>
      </ActionBar.Root>

      <ConfirmDialog
        open={!!confirmState}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmDialogProps.title}
        description={confirmDialogProps.description}
        cancelLabel={t.common.cancel}
        confirmLabel={confirmDialogProps.confirmLabel}
        confirmColorPalette={confirmDialogProps.confirmColorPalette}
        loading={isMutating}
        onConfirm={() => void handleConfirmModal()}
      />
    </PageShell>
  );
}
