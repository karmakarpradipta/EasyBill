import NextLink from "next/link";
import { Button, Center, Heading, Stack, Text } from "@chakra-ui/react";

export default function DashboardNotFound() {
  return (
    <Center minH="60vh" px="6">
      <Stack gap="4" align="center" textAlign="center" maxW="md">
        <Heading as="h1" size="2xl" color="fg.muted">
          404
        </Heading>
        <Heading as="h2" size="md">
          Record not found
        </Heading>
        <Text color="fg.muted" textStyle="sm">
          This bill, product, or page could not be found.
        </Text>
        <Button asChild size="md">
          <NextLink href="/dashboard">Back to dashboard</NextLink>
        </Button>
      </Stack>
    </Center>
  );
}
