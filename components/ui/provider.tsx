"use client";

import { ChakraProvider } from "@chakra-ui/react";
import { system } from "@/lib/theme";
import { ColorModeProvider } from "@/components/ui/color-mode";
import { EmotionRegistry } from "@/components/ui/emotion-registry";
import { Toaster } from "@/components/ui/toaster";

export function Provider({ children }: { children: React.ReactNode }) {
  return (
    <EmotionRegistry>
      <ChakraProvider value={system}>
        <ColorModeProvider>
          {children}
          <Toaster />
        </ColorModeProvider>
      </ChakraProvider>
    </EmotionRegistry>
  );
}
