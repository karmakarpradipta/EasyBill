import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";

const fontStack = "var(--font-sans), var(--font-bengali), sans-serif";

const config = defineConfig({
  theme: {
    tokens: {
      fonts: {
        heading: { value: fontStack },
        body: { value: fontStack },
        mono: { value: "var(--font-geist-mono), monospace" },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
