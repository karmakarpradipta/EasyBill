"use client";

import { useRef } from "react";
import NextLink from "next/link";
import {
  Alert,
  Box,
  Button,
  Card,
  Heading,
  HStack,
  IconButton,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { ArrowLeft, Download, ExternalLink, Printer } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

export interface PdfSummaryStat {
  label: string;
  value: string | number;
}

export function PdfPreviewShell({
  backHref = "/dashboard/bills",
  title,
  subtitle,
  hasData,
  inlinePdfUrl,
  downloadPdfUrl,
  stats,
  showPrintButton = false,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
}: {
  backHref?: string;
  title: string;
  subtitle?: string;
  hasData: boolean;
  inlinePdfUrl: string;
  downloadPdfUrl: string;
  stats: PdfSummaryStat[];
  showPrintButton?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel: string;
}) {
  const { t } = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  function handlePrintIframe() {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  }

  return (
    <Stack gap="6" w="full">
      <HStack justify="space-between" align="center" wrap="wrap" gap="3">
        <HStack gap="2" align="center">
          <IconButton
            asChild
            variant="ghost"
            size="md"
            aria-label={t.common.back}
            title={t.common.back}
          >
            <NextLink href={backHref}>
              <ArrowLeft size={20} />
            </NextLink>
          </IconButton>
          <Stack gap="0.5">
            <Heading as="h1" size="2xl">
              {title}
            </Heading>
            {subtitle && (
              <Text textStyle="sm" color="fg.muted">
                {subtitle}
              </Text>
            )}
          </Stack>
        </HStack>

        {hasData && (
          <HStack gap="2" wrap="wrap">
            {showPrintButton && (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={handlePrintIframe}
              >
                <Printer size={16} />
                {t.bills.printButton}
              </Button>
            )}
            <Button asChild variant="outline" size="md">
              <a
                href={inlinePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} />
                {t.loadsheet.openPdf}
              </a>
            </Button>
            <Button asChild size="md">
              <a href={downloadPdfUrl}>
                <Download size={16} />
                {t.loadsheet.downloadPdf}
              </a>
            </Button>
          </HStack>
        )}
      </HStack>

      {!hasData ? (
        <Alert.Root status="warning" size="md">
          <Alert.Indicator />
          <Stack gap="2">
            <Alert.Title textStyle="sm">{emptyTitle}</Alert.Title>
            <Alert.Description textStyle="xs">
              {emptyDescription}
            </Alert.Description>
            <Box pt="1">
              <Button asChild size="sm" variant="outline" bg="bg.panel">
                <NextLink href={backHref}>{emptyActionLabel}</NextLink>
              </Button>
            </Box>
          </Stack>
        </Alert.Root>
      ) : (
        <>
          {stats.length > 0 && (
            <SimpleGrid columns={{ base: 1, sm: stats.length }} gap="4">
              {stats.map((stat) => (
                <Card.Root key={stat.label} variant="outline" bg="bg.panel">
                  <Card.Body py="3" px="4">
                    <Text textStyle="xs" color="fg.muted">
                      {stat.label}
                    </Text>
                    <Text textStyle="xl" fontWeight="bold">
                      {stat.value}
                    </Text>
                  </Card.Body>
                </Card.Root>
              ))}
            </SimpleGrid>
          )}

          <Box
            borderWidth="1px"
            rounded="lg"
            overflow="hidden"
            bg="bg.panel"
            h={{ base: "70svh", md: "calc(100svh - 16rem)" }}
            minH="520px"
          >
            <Box asChild w="full" h="full" border="0" bg="white">
              <iframe
                ref={iframeRef}
                src={inlinePdfUrl}
                title={title}
              />
            </Box>
          </Box>
        </>
      )}
    </Stack>
  );
}
