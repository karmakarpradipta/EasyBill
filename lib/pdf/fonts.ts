import { Font } from "@react-pdf/renderer";

let fontsRegistered = false;

function getPublicFontUrl(filename: string): string {
  if (typeof window !== "undefined") {
    return `${window.location.origin}/fonts/${filename}`;
  }
  return `/fonts/${filename}`;
}

/**
 * Registers static Noto Sans and Noto Sans Bengali TTF fonts once in the
 * browser so INR (`₹`), Latin/digits (`0-9`), and Bengali text render cleanly.
 */
export function registerPdfFonts(): void {
  if (fontsRegistered) return;

  Font.register({
    family: "NotoSans",
    fonts: [
      {
        src: getPublicFontUrl("NotoSans-Regular.ttf"),
        fontWeight: 400,
      },
      {
        src: getPublicFontUrl("NotoSans-Bold.ttf"),
        fontWeight: 700,
      },
    ],
  });

  Font.register({
    family: "NotoSansBengali",
    fonts: [
      {
        src: getPublicFontUrl("NotoSansBengali-Regular.ttf"),
        fontWeight: 400,
      },
      {
        src: getPublicFontUrl("NotoSansBengali-Bold.ttf"),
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
