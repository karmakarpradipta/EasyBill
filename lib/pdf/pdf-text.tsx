import type { ComponentProps, ReactNode } from "react";
import { Text } from "@react-pdf/renderer";
import { BENGALI_CHAR_REGEX } from "@/lib/i18n";

const BENGALI_SPLIT_REGEX = /([\u0980-\u09FF]+)/g;

type PdfTextProps = Extract<
  ComponentProps<typeof Text>,
  { children?: ReactNode }
>;

function renderMixedRuns(text: string): ReactNode {
  if (!BENGALI_CHAR_REGEX.test(text)) {
    return text;
  }

  return text.split(BENGALI_SPLIT_REGEX).map((part, index) => {
    if (!part) return null;
    const isBengali = BENGALI_CHAR_REGEX.test(part);
    return (
      <Text
        key={index}
        style={
          isBengali
            ? { fontFamily: "NotoSansBengali", letterSpacing: 0 }
            : { fontFamily: "NotoSans" }
        }
      >
        {part}
      </Text>
    );
  });
}

function hasBengaliText(node: ReactNode): boolean {
  if (typeof node === "string") {
    return BENGALI_CHAR_REGEX.test(node);
  }
  if (Array.isArray(node)) {
    return node.some(hasBengaliText);
  }
  return false;
}

function mapPdfChildren(node: ReactNode): ReactNode {
  if (typeof node === "string") {
    return renderMixedRuns(node);
  }
  if (typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map((child, idx) => (
      <Text key={idx}>{mapPdfChildren(child)}</Text>
    ));
  }
  return node;
}

/**
 * Renders PDF text with automatic run-level font switching between `NotoSansBengali`
 * for Bengali script (`U+0980..U+09FF`) and `NotoSans` for INR (`₹`), Latin, and `0-9`.
 */
export function PdfText({ children, style, ...rest }: PdfTextProps) {
  // Zero out letterSpacing on Bengali runs so textkit never adds xAdvance
  // gaps after zero-advance conjunct marks or vowel signs.
  const baseStyle: PdfTextProps["style"] = [
    { fontFamily: "NotoSans" },
    style,
    hasBengaliText(children) ? { letterSpacing: 0 } : undefined,
  ];

  return (
    <Text style={baseStyle} {...rest}>
      {mapPdfChildren(children)}
    </Text>
  );
}
