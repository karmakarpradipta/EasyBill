import Decimal from "decimal.js";

const DECIMAL_INPUT_REGEX = /^(?:\d+|\d*\.\d+)$/;

const integerFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

export const MAX_MONEY_AMOUNT = new Decimal("999999999999.99");

/**
 * Formats a numeric currency string/number as Indian Rupees (`₹1,250.00`)
 * with exact integer grouping (preserving paise on large sums without float drift).
 */
export function formatInr(value: string | number): string {
  try {
    const dec = new Decimal(value || 0);
    if (!dec.isFinite()) return "₹0.00";
    const isNeg = dec.isNegative();
    const absFixed = dec.abs().toFixed(2);
    const [intPart = "0", fracPart = "00"] = absFixed.split(".");
    const formattedInt = integerFormatter.format(BigInt(intPart));
    return `${isNeg ? "-" : ""}₹${formattedInt}.${fracPart}`;
  } catch {
    return "₹0.00";
  }
}

/**
 * Formats a `numeric(14,3)` database quantity without trailing `.000` noise
 * (e.g., `"12.000"` -> `"12"`, `"1.250"` -> `"1.25"`).
 */
export function formatQuantity(value: string | number): string {
  try {
    return new Decimal(value).toString();
  } catch {
    return String(value);
  }
}

/**
 * Validates and normalizes a non-negative decimal input string for PostgreSQL
 * `numeric` columns using exact `Decimal` precision.
 */
export function parseDecimalInput(
  rawValue: string,
  options: {
    scale: number;
    maxIntegerDigits: number;
    allowZero?: boolean;
  },
): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed || !DECIMAL_INPUT_REGEX.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new Decimal(trimmed);
    if (!parsed.isFinite() || parsed.isNegative()) {
      return null;
    }
    if (!options.allowZero && parsed.isZero()) {
      return null;
    }
    if (parsed.decimalPlaces() > options.scale) {
      return null;
    }
    const [intPart = "0"] = parsed.toFixed(options.scale).split(".");
    if (intPart.length > options.maxIntegerDigits) {
      return null;
    }
    return parsed.toFixed(options.scale);
  } catch {
    return null;
  }
}

/**
 * Calculates `quantityInBase * baseRate` rounded half-up to 2 decimal places
 * for auto-prefilling pack rates without JS float errors.
 */
export function calculatePackRate(
  quantityInBase: string,
  baseRate: string,
): string {
  const qty = parseDecimalInput(quantityInBase, {
    scale: 3,
    maxIntegerDigits: 11,
    allowZero: false,
  });
  const rate = parseDecimalInput(baseRate, {
    scale: 2,
    maxIntegerDigits: 12,
    allowZero: true,
  });
  if (!qty || !rate) return "";

  return new Decimal(qty)
    .times(rate)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

export type DiscountType = "none" | "flat" | "percent";

export interface ComputedBillLine {
  quantity: string;
  rate: string;
  discountType: DiscountType;
  discountValue: string;
  grossAmount: string;
  discountAmount: string;
  amount: string;
}

/**
 * Computes exact per-unit discount and line totals for a single bill item,
 * enforcing `discountAmount <= grossAmount` and `amount = grossAmount - discountAmount`.
 */
export function calculateBillLine(input: {
  quantity: string;
  rate: string;
  discountType: DiscountType;
  discountValue: string;
  allowDecimalQuantity?: boolean;
}): ComputedBillLine | null {
  const qty = parseDecimalInput(input.quantity, {
    scale: input.allowDecimalQuantity === false ? 0 : 3,
    maxIntegerDigits: 11,
    allowZero: false,
  });
  const rate = parseDecimalInput(input.rate, {
    scale: 2,
    maxIntegerDigits: 12,
    allowZero: true,
  });
  if (!qty || !rate) return null;

  const qtyDec = new Decimal(qty);
  const rateDec = new Decimal(rate);
  const grossDec = qtyDec
    .times(rateDec)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let discountValueStr = "0.00";
  let discountAmountDec = new Decimal(0);

  if (input.discountType === "flat") {
    const disc = parseDecimalInput(input.discountValue || "0", {
      scale: 2,
      maxIntegerDigits: 12,
      allowZero: true,
    });
    if (!disc) return null;
    const discDec = new Decimal(disc);
    if (discDec.gt(rateDec)) return null;
    discountValueStr = disc;
    discountAmountDec = Decimal.min(
      grossDec,
      qtyDec.times(discDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
    );
  } else if (input.discountType === "percent") {
    const disc = parseDecimalInput(input.discountValue || "0", {
      scale: 2,
      maxIntegerDigits: 3,
      allowZero: true,
    });
    if (!disc) return null;
    const discDec = new Decimal(disc);
    if (discDec.gt(100)) return null;
    discountValueStr = disc;
    discountAmountDec = Decimal.min(
      grossDec,
      grossDec
        .times(discDec)
        .div(100)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
    );
  }

  const amountDec = grossDec.minus(discountAmountDec);

  if (
    grossDec.gt(MAX_MONEY_AMOUNT) ||
    discountAmountDec.gt(MAX_MONEY_AMOUNT) ||
    amountDec.gt(MAX_MONEY_AMOUNT)
  ) {
    return null;
  }

  return {
    quantity: qty,
    rate,
    discountType: input.discountType,
    discountValue: discountValueStr,
    grossAmount: grossDec.toFixed(2),
    discountAmount: discountAmountDec.toFixed(2),
    amount: amountDec.toFixed(2),
  };
}

/**
 * Sums line-item amounts into exact `subtotal`, `totalDiscount`, and `totalAmount`.
 */
export function calculateBillTotals(
  lines: Array<{ grossAmount: string; discountAmount: string }>,
): {
  subtotal: string;
  totalDiscount: string;
  totalAmount: string;
} {
  const subtotalDec = lines.reduce(
    (sum, line) => sum.plus(line.grossAmount),
    new Decimal(0),
  );
  const totalDiscountDec = lines.reduce(
    (sum, line) => sum.plus(line.discountAmount),
    new Decimal(0),
  );
  const totalAmountDec = subtotalDec.minus(totalDiscountDec);

  return {
    subtotal: subtotalDec.toFixed(2),
    totalDiscount: totalDiscountDec.toFixed(2),
    totalAmount: totalAmountDec.toFixed(2),
  };
}

/**
 * Returns today's date string (`YYYY-MM-DD`) in India Standard Time (`Asia/Kolkata`).
 */
export function getTodayIsoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

export interface PackBreakdownInput {
  name: string;
  quantityInBase: string;
}

export interface PackBreakdownPart {
  unitName: string;
  quantity: string;
}

/**
 * Decomposes an aggregated base quantity into whole active pack units
 * (largest pack size first) plus any remaining loose base quantity.
 */
export function calculatePackBreakdown(
  totalBaseQty: string,
  packs: PackBreakdownInput[],
  baseUnitLabel: string,
): PackBreakdownPart[] {
  let remaining: Decimal;
  try {
    remaining = new Decimal(totalBaseQty || "0");
  } catch {
    return [];
  }
  if (!remaining.isFinite() || remaining.lte(0)) {
    return [];
  }

  const sortedPacks = [...packs]
    .map((p) => ({ name: p.name, size: new Decimal(p.quantityInBase) }))
    .filter((p) => p.size.isFinite() && p.size.gt(0) && !p.size.eq(1))
    .sort((a, b) => b.size.cmp(a.size));

  const parts: PackBreakdownPart[] = [];
  for (const pack of sortedPacks) {
    if (remaining.gte(pack.size)) {
      const count = remaining.divToInt(pack.size);
      if (count.gt(0)) {
        parts.push({ unitName: pack.name, quantity: count.toString() });
        remaining = remaining.mod(pack.size);
      }
    }
  }

  if (remaining.gt(0)) {
    parts.push({ unitName: baseUnitLabel, quantity: remaining.toString() });
  }

  return parts;
}

const EN_ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const EN_TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const BN_NUMBERS = [
  "শূন্য",
  "এক",
  "দুই",
  "তিন",
  "চার",
  "পাঁচ",
  "ছয়",
  "সাত",
  "আট",
  "নয়",
  "দশ",
  "এগারো",
  "বারো",
  "তেরো",
  "চৌদ্দ",
  "পনেরো",
  "ষোল",
  "সতেরো",
  "আঠারো",
  "উনিশ",
  "বিশ",
  "একুশ",
  "বাইশ",
  "তেইশ",
  "চব্বিশ",
  "পঁচিশ",
  "ছাব্বিশ",
  "সাতাশ",
  "আঠাশ",
  "ঊনত্রিশ",
  "ত্রিশ",
  "একত্রিশ",
  "বত্রিশ",
  "তেত্রিশ",
  "চৌত্রিশ",
  "পঁয়ত্রিশ",
  "ছত্রিশ",
  "সাঁইত্রিশ",
  "আটত্রিশ",
  "ঊনচল্লিশ",
  "চল্লিশ",
  "একচল্লিশ",
  "বিয়াল্লিশ",
  "তেতাল্লিশ",
  "চুয়াল্লিশ",
  "পঁয়তাল্লিশ",
  "ছেচল্লিশ",
  "সাতচল্লিশ",
  "আটচল্লিশ",
  "ঊনপঞ্চাশ",
  "পঞ্চাশ",
  "একান্ন",
  "বাহান্ন",
  "তিপ্পান্ন",
  "চুয়ান্ন",
  "পঞ্চান্ন",
  "ছাপ্পান্ন",
  "সাতান্ন",
  "আটান্ন",
  "ঊনষাট",
  "ষাট",
  "একষট্টি",
  "বাষট্টি",
  "তেষট্টি",
  "চৌষট্টি",
  "পঁয়ষট্টি",
  "ছেষট্টি",
  "সাতষট্টি",
  "আটষট্টি",
  "ঊনসত্তর",
  "সত্তর",
  "একাত্তর",
  "বাহাত্তর",
  "তিয়াত্তর",
  "চুয়াত্তর",
  "পঁচাত্তর",
  "ছিয়াত্তর",
  "সাতাত্তর",
  "আটাত্তর",
  "ঊনআশি",
  "আশি",
  "একাশি",
  "বিরাশি",
  "তিরাশি",
  "চুরাশি",
  "পঁচাশি",
  "ছিয়াশি",
  "সাতাশি",
  "আটাশি",
  "ঊননব্বই",
  "নব্বই",
  "একানব্বই",
  "বিরানব্বই",
  "তিরানব্বই",
  "চুরানব্বই",
  "পঁচানব্বই",
  "ছিয়ানব্বই",
  "সাতানব্বই",
  "আটানব্বই",
  "নিরানব্বই",
];

function twoDigitToEnglish(n: number): string {
  if (n < 20) return EN_ONES[n] ?? "";
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return ones > 0 ? `${EN_TENS[tens]} ${EN_ONES[ones]}` : EN_TENS[tens];
}

function integerToIndianEnglish(num: number): string {
  if (num === 0) return "Zero";

  const parts: string[] = [];
  const crores = Math.floor(num / 10_000_000);
  if (crores > 0) {
    parts.push(`${integerToIndianEnglish(crores)} Crore`);
  }
  const lakhs = Math.floor((num % 10_000_000) / 100_000);
  if (lakhs > 0) {
    parts.push(`${twoDigitToEnglish(lakhs)} Lakh`);
  }
  const thousands = Math.floor((num % 100_000) / 1_000);
  if (thousands > 0) {
    parts.push(`${twoDigitToEnglish(thousands)} Thousand`);
  }
  const hundreds = Math.floor((num % 1_000) / 100);
  if (hundreds > 0) {
    parts.push(`${EN_ONES[hundreds]} Hundred`);
  }
  const remainder = num % 100;
  if (remainder > 0) {
    parts.push(twoDigitToEnglish(remainder));
  }

  return parts.join(" ");
}

function integerToIndianBengali(num: number): string {
  if (num === 0) return BN_NUMBERS[0];

  const parts: string[] = [];
  const crores = Math.floor(num / 10_000_000);
  if (crores > 0) {
    parts.push(`${integerToIndianBengali(crores)} কোটি`);
  }
  const lakhs = Math.floor((num % 10_000_000) / 100_000);
  if (lakhs > 0) {
    parts.push(`${BN_NUMBERS[lakhs]} লক্ষ`);
  }
  const thousands = Math.floor((num % 100_000) / 1_000);
  if (thousands > 0) {
    parts.push(`${BN_NUMBERS[thousands]} হাজার`);
  }
  const hundreds = Math.floor((num % 1_000) / 100);
  if (hundreds > 0) {
    parts.push(`${BN_NUMBERS[hundreds]} শত`);
  }
  const remainder = num % 100;
  if (remainder > 0) {
    parts.push(BN_NUMBERS[remainder]);
  }

  return parts.join(" ");
}

/**
 * Formats a currency amount in Indian numbering words (`Crore`, `Lakh`,
 * `Thousand`, `Hundred`) for printed invoices in English or Bengali.
 */
export function formatInrInWords(
  value: string | number,
  language: "en" | "bn",
): string {
  let fixed = "0.00";
  try {
    const dec = Decimal.max(0, new Decimal(value || "0")).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP,
    );
    fixed = dec.toFixed(2);
  } catch {
    fixed = "0.00";
  }

  const [intStr, paiseStr] = fixed.split(".");
  const rupees = Number(intStr);
  const paise = Number(paiseStr);

  if (!Number.isSafeInteger(rupees)) {
    return formatInr(fixed);
  }

  if (language === "bn") {
    const rupeeWords = `${integerToIndianBengali(rupees)} টাকা`;
    if (paise > 0) {
      return `${rupeeWords} ${BN_NUMBERS[paise]} পয়সা মাত্র`;
    }
    return `${rupeeWords} মাত্র`;
  }

  const rupeeWords = `Rupees ${integerToIndianEnglish(rupees)}`;
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigitToEnglish(paise)} Paise Only`;
  }
  return `${rupeeWords} Only`;
}
