import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Center, Spinner, Text } from "@chakra-ui/react";
import { getSession } from "@/lib/session";

async function HomeRedirect() {
  const session = await getSession();

  redirect(session ? "/dashboard" : "/login");
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <Center minH="100svh" gap="2">
          <Spinner size="sm" />
          <Text fontSize="sm" color="fg.muted">
            Redirecting...
          </Text>
        </Center>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
