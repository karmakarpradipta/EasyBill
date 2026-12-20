import NextLink from "next/link";
import { Button, Center, Heading, Stack, Text } from "@chakra-ui/react";

export default function NotFound() {
  return (
    <Center minH="100vh" px="6" bg="bg">
      <Stack gap="4" align="center" textAlign="center" maxW="md">
        <Heading as="h1" size="3xl" color="fg.muted">
          404
        </Heading>
        <Heading as="h2" size="lg">
          Page not found
        </Heading>
        <Text color="fg.muted" textStyle="sm">
          The page or record you are looking for does not exist or may have been moved.
        </Text>
        <Button asChild size="md">
          <NextLink href="/dashboard">Back to dashboard</NextLink>
        </Button>
      </Stack>
    </Center>
  );
}
