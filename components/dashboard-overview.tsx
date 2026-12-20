"use client";

import NextLink from "next/link";
import {
  Alert,
  Button,
  Card,
  Heading,
  HStack,
  IconButton,
  Link,
  SimpleGrid,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { ArrowRight, Eye, Plus } from "lucide-react";
import { formatMessage } from "@/lib/i18n";
import type { ProductRateRow } from "@/lib/master-lists-query";
import { formatInr } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { QuickRateUpdateCard } from "@/components/quick-rate-update-card";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { Tooltip } from "@/components/ui/tooltip";

export interface RecentBillRow {
  id: string;
  billNumber: string;
  deliveryDateLabel: string;
  customerName: string;
  marketName: string;
  totalAmount: string;
}

export interface DashboardOverviewData {
  userName: string;
  activeBillsCount: number;
  activeCustomersCount: number;
  activeProductsCount: number;
  activeUnitsCount: number;
  activeMarketsCount: number;
  recentBills: RecentBillRow[];
  rateProducts: ProductRateRow[];
}

export function DashboardOverview({
  data,
}: {
  data: DashboardOverviewData;
}) {
  const { t } = useLanguage();

  const missingSteps = [
    {
      missing: data.activeUnitsCount === 0,
      href: "/dashboard/units",
      label: t.dashboard.setupUnits,
    },
    {
      missing: data.activeMarketsCount === 0,
      href: "/dashboard/markets",
      label: t.dashboard.setupMarkets,
    },
    {
      missing: data.activeProductsCount === 0,
      href: "/dashboard/products",
      label: t.dashboard.setupProducts,
    },
    {
      missing: data.activeCustomersCount === 0,
      href: "/dashboard/customers",
      label: t.dashboard.setupCustomers,
    },
  ].filter((step) => step.missing);

  return (
    <PageShell
      header={
        <PageHeader
          title={formatMessage(t.dashboard.welcome, { name: data.userName })}
          actions={
            <Button asChild size="lg">
              <NextLink href="/dashboard/bills/new">
                <Plus size={18} />
                {t.dashboard.newBill}
              </NextLink>
            </Button>
          }
        />
      }
    >

      {missingSteps.length > 0 && (
        <Alert.Root status="info" size="md">
          <Alert.Indicator />
          <Stack gap="3" w="full">
            <Alert.Title textStyle="sm">{t.dashboard.setupTitle}</Alert.Title>
            <HStack gap="2" wrap="wrap">
              {missingSteps.map((step) => (
                <Button
                  key={step.href}
                  asChild
                  variant="outline"
                  size="sm"
                  bg="bg.panel"
                >
                  <NextLink href={step.href}>{step.label}</NextLink>
                </Button>
              ))}
            </HStack>
          </Stack>
        </Alert.Root>
      )}

      <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
        <Card.Root variant="outline" bg="bg.panel">
          <Card.Body>
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">
                {t.dashboard.activeBills}
              </Text>
              <Text textStyle="2xl" fontWeight="bold">
                {data.activeBillsCount}
              </Text>
            </Stack>
          </Card.Body>
        </Card.Root>

        <Card.Root variant="outline" bg="bg.panel">
          <Card.Body>
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">
                {t.dashboard.activeMarkets}
              </Text>
              <Text textStyle="2xl" fontWeight="bold">
                {data.activeMarketsCount}
              </Text>
            </Stack>
          </Card.Body>
        </Card.Root>

        <Card.Root variant="outline" bg="bg.panel">
          <Card.Body>
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">
                {t.dashboard.activeCustomers}
              </Text>
              <Text textStyle="2xl" fontWeight="bold">
                {data.activeCustomersCount}
              </Text>
            </Stack>
          </Card.Body>
        </Card.Root>

        <Card.Root variant="outline" bg="bg.panel">
          <Card.Body>
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">
                {t.dashboard.activeProducts}
              </Text>
              <Text textStyle="2xl" fontWeight="bold">
                {data.activeProductsCount}
              </Text>
            </Stack>
          </Card.Body>
        </Card.Root>
      </SimpleGrid>

      <QuickRateUpdateCard products={data.rateProducts} />

      <Stack gap="4">
        <HStack justify="space-between" align="center">
          <Heading as="h2" size="lg">
            {t.dashboard.recentBillsTitle}
          </Heading>
          <Button asChild variant="ghost" size="sm">
            <NextLink href="/dashboard/bills">
              {t.dashboard.viewAllBills}
              <ArrowRight size={16} />
            </NextLink>
          </Button>
        </HStack>

        <Table.ScrollArea p="px">
          <Table.Root
            size="lg"
            variant="outline"
            interactive
            stickyHeader
            bg="bg.panel"
          >
            <Table.Header bg="bg.emphasized">
              <Table.Row>
                <Table.ColumnHeader>{t.bills.colBillNo}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colDate}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colCustomer}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colMarket}</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.bills.colTotal}
                </Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.recentBills.length === 0 ? (
                <TableEmptyRow
                  colSpan={6}
                  size="sm"
                  message={t.dashboard.noRecentBills}
                />
              ) : (
                data.recentBills.map((bill) => (
                  <Table.Row key={bill.id}>
                    <Table.Cell>
                      <Link
                        asChild
                        fontWeight="semibold"
                        textStyle="lg"
                        color="fg"
                      >
                        <NextLink href={`/dashboard/bills/${bill.id}`}>
                          {bill.billNumber}
                        </NextLink>
                      </Link>
                    </Table.Cell>
                    <Table.Cell>
                      <Text textStyle="lg" color="fg.muted">
                        {bill.deliveryDateLabel}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text fontWeight="medium" textStyle="lg">
                        {bill.customerName}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text textStyle="lg" color="fg.muted">
                        {bill.marketName}
                      </Text>
                    </Table.Cell>
                    <Table.Cell textAlign="end">
                      <Text fontWeight="semibold" textStyle="lg">
                        {formatInr(bill.totalAmount)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell textAlign="end">
                      <Tooltip content={t.bills.viewPrint}>
                        <IconButton
                          asChild
                          variant="ghost"
                          size="md"
                          aria-label={t.bills.viewPrint}
                        >
                          <NextLink href={`/dashboard/bills/${bill.id}`}>
                            <Eye size={16} />
                          </NextLink>
                        </IconButton>
                      </Tooltip>
                    </Table.Cell>
                  </Table.Row>
                ))
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>
      </Stack>
    </PageShell>
  );
}
