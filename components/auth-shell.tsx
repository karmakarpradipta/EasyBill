import NextLink from "next/link";
import { Center, Flex, Link, Stack, Text } from "@chakra-ui/react";
import { GalleryVerticalEndIcon } from "lucide-react";

export function AuthShell({
  appName = "EasyBill",
  children,
}: {
  appName?: string;
  children: React.ReactNode;
}) {
  return (
    <Flex
      minH="100svh"
      direction="column"
      align="center"
      justify="center"
      bg="bg.muted"
      p={{ base: 6, md: 10 }}
    >
      <Stack w="full" maxW="lg" gap="7">
        <Link
          asChild
          alignSelf="center"
          display="flex"
          alignItems="center"
          gap="3"
          fontWeight="medium"
          textDecoration="none"
        >
          <NextLink href="/">
            <Center
              boxSize="9"
              rounded="md"
              bg="colorPalette.solid"
              color="colorPalette.contrast"
            >
              <GalleryVerticalEndIcon size={20} />
            </Center>
            <Text fontWeight="semibold" textStyle="xl">
              {appName}
            </Text>
          </NextLink>
        </Link>
        {children}
      </Stack>
    </Flex>
  );
}
