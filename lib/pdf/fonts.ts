import path from "node:path";
import { Font } from "@react-pdf/renderer";

let fontsRegistered = false;

/**
 * Registers static Noto Sans and Noto Sans Bengali TTF fonts once on the server
 * so INR (`₹`), Latin/digits (`0-9`), and Bengali text render cleanly in PDFs.
 */
export function registerPdfFonts(): void {
  if (fontsRegistered) return;

  const notoSansDir = path.join(
    process.cwd(),
    "node_modules",
    "@expo-google-fonts",
    "noto-sans",
  );
  const notoBengaliDir = path.join(
    process.cwd(),
    "node_modules",
    "@expo-google-fonts",
    "noto-sans-bengali",
  );

  Font.register({
    family: "NotoSans",
    fonts: [
      {
        src: path.join(notoSansDir, "400Regular", "NotoSans_400Regular.ttf"),
        fontWeight: 400,
      },
      {
        src: path.join(notoSansDir, "700Bold", "NotoSans_700Bold.ttf"),
        fontWeight: 700,
      },
    ],
  });

  Font.register({
    family: "NotoSansBengali",
    fonts: [
      {
        src: path.join(
          notoBengaliDir,
          "400Regular",
          "NotoSansBengali_400Regular.ttf",
        ),
        fontWeight: 400,
      },
      {
        src: path.join(
          notoBengaliDir,
          "700Bold",
          "NotoSansBengali_700Bold.ttf",
        ),
        fontWeight: 700,
      },
    ],
  });

  // Disable automatic mid-word hyphenation across mixed English/Bengali product names.
  Font.registerHyphenationCallback((word) => [word]);

  fontsRegistered = true;
}

/**
 * `@react-pdf/renderer` only embeds PNG and JPEG images; omit legacy WebP or
 * unrecognized data URLs safely instead of failing PDF generation.
 */
export function getSafePdfLogoData(logoData: string | null | undefined): string | null {
  if (!logoData) return null;
  if (
    logoData.startsWith("data:image/png;base64,") ||
    logoData.startsWith("data:image/jpeg;base64,")
  ) {
    return logoData;
  }
  return null;
}
