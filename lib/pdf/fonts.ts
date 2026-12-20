import { Font } from "@react-pdf/renderer";
import { hyphenatePdfWord } from "@/lib/bill-cash-memo";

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

  Font.registerHyphenationCallback(hyphenatePdfWord);

  fontsRegistered = true;
}
