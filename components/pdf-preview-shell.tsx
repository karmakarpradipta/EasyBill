"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import {
  Alert,
  Box,
  Button,
  Card,
  Center,
  Heading,
  HStack,
  IconButton,
  SimpleGrid,
  Spinner,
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
  filename,
  generatePdf,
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
  filename: string;
  generatePdf: () => Promise<Blob>;
  stats: PdfSummaryStat[];
  showPrintButton?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel: string;
}) {
  const { t } = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pdfState, setPdfState] = useState<{
    key: number;
    blobUrl: string | null;
    error: string | null;
  }>({ key: -1, blobUrl: null, error: null });

  useEffect(() => {
    if (!hasData) return;

    let cancelled = false;
    let createdUrl: string | null = null;

    void generatePdf()
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfState({ key: attempt, blobUrl: createdUrl, error: null });
      })
      .catch((error) => {
        if (cancelled) return;
        setPdfState({
          key: attempt,
          blobUrl: null,
          error:
            error instanceof Error ? error.message : t.common.pdfFailedDefault,
        });
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attempt, generatePdf, hasData, t.common.pdfFailedDefault]);

  const isGenerating = hasData && pdfState.key !== attempt;
  const blobUrl = hasData && !isGenerating ? pdfState.blobUrl : null;
  const pdfError = hasData && !isGenerating ? pdfState.error : null;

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
                disabled={!blobUrl}
                onClick={handlePrintIframe}
              >
                <Printer size={16} />
                {t.bills.printButton}
              </Button>
            )}
            {blobUrl ? (
              <>
                <Button asChild variant="outline" size="md">
                  <a href={blobUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={16} />
                    {t.loadsheet.openPdf}
                  </a>
                </Button>
                <Button asChild size="md">
                  <a href={blobUrl} download={filename}>
                    <Download size={16} />
                    {t.loadsheet.downloadPdf}
                  </a>
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" size="md" disabled>
                  <ExternalLink size={16} />
                  {t.loadsheet.openPdf}
                </Button>
                <Button type="button" size="md" loading={isGenerating} disabled>
                  <Download size={16} />
                  {t.loadsheet.downloadPdf}
                </Button>
              </>
            )}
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
            {pdfError ? (
              <Center h="full" p="6">
                <Alert.Root status="error" size="md" maxW="md">
                  <Alert.Indicator />
                  <Stack gap="2">
                    <Alert.Title textStyle="sm">
                      {t.common.pdfFailedTitle}
                    </Alert.Title>
                    <Alert.Description textStyle="xs">
                      {pdfError}
                    </Alert.Description>
                    <Box pt="1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        bg="bg.panel"
                        onClick={() => setAttempt((prev) => prev + 1)}
                      >
                        {t.common.retry}
                      </Button>
                    </Box>
                  </Stack>
                </Alert.Root>
              </Center>
            ) : !blobUrl ? (
              <Center h="full" gap="3">
                <Spinner size="sm" />
                <Text textStyle="sm" color="fg.muted">
                  {t.common.generatingPdf}
                </Text>
              </Center>
            ) : (
              <Box asChild w="full" h="full" border="0" bg="white">
                <iframe ref={iframeRef} src={blobUrl} title={title} />
              </Box>
            )}
          </Box>
        </>
      )}
    </Stack>
  );
}
