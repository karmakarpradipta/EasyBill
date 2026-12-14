import { Suspense } from "react";
import NextLink from "next/link";
import {
  Button,
  Separator,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getOrCreateBusinessProfile } from "@/lib/business-profile";
import { getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BusinessProfileForm } from "@/components/forms/business-profile-form";
import { ThemeSelector } from "@/components/ui/color-mode";
import { LanguageSelector } from "@/components/ui/language-selector";
import { PageSection } from "@/components/ui/page-section";

async function SettingsContent() {
  const [session, profile] = await Promise.all([
    requireSession(),
    getOrCreateBusinessProfile(),
  ]);
  const t = getMessages(session.user.language);

  return (
    <PageShell header={<PageHeader title={t.settings.title} />} gap="12">

      <PageSection
        title={t.settings.appearanceTitle}
        description={t.settings.appearanceDescription}
      >
        <ThemeSelector />
      </PageSection>

      <Separator />

      <PageSection
        title={t.settings.languageTitle}
        description={t.settings.languageDescription}
      >
        <LanguageSelector />
      </PageSection>

      <Separator />

      <PageSection
        title={t.businessProfile.sectionTitle}
        description={t.businessProfile.sectionDescription}
      >
        <BusinessProfileForm initialProfile={profile} />
      </PageSection>

      <Separator />

      <PageSection
        title={t.settings.accountTitle}
        description={t.settings.accountDescription}
      >
        <Stack gap="4" align="flex-start">
          <Stack gap="2">
            <Text textStyle="md">
              <Text as="span" color="fg.muted">
                {t.settings.nameField}{" "}
              </Text>
              <Text as="span" fontWeight="medium">
                {session.user.name}
              </Text>
            </Text>
            <Text textStyle="md">
              <Text as="span" color="fg.muted">
                {t.settings.emailField}{" "}
              </Text>
              <Text as="span" fontWeight="medium">
                {session.user.email}
              </Text>
            </Text>
          </Stack>

          <Button asChild variant="outline" size="md">
            <NextLink href="/dashboard/profile">
              {t.settings.editProfile}
            </NextLink>
          </Button>
        </Stack>
      </PageSection>
    </PageShell>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="40" />
          <Skeleton h="24" w="full" />
          <Separator />
          <Skeleton h="24" w="full" />
        </Stack>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
