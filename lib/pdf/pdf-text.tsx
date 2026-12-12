import type { ComponentProps, ReactNode } from "react";
import { Text } from "@react-pdf/renderer";

const BENGALI_SPLIT_REGEX = /([\u0980-\u09FF]+)/g;
const BENGALI_CHAR_REGEX = /[\u0980-\u09FF]/;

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
        style={{ fontFamily: isBengali ? "NotoSansBengali" : "NotoSans" }}
      >
        {part}
      </Text>
    );
  });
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
  const baseStyle: PdfTextProps["style"] = style
    ? [{ fontFamily: "NotoSans" }, style]
    : { fontFamily: "NotoSans" };

  return (
    <Text style={baseStyle} {...rest}>
      {mapPdfChildren(children)}
    </Text>
  );
}
