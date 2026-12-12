import Decimal from "decimal.js";

const DECIMAL_INPUT_REGEX = /^(?:\d+|\d*\.\d+)$/;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a numeric currency string/number as Indian Rupees (`₹1,250.00`)
 * with English numerals.
 */
export function formatInr(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value);
  return inrFormatter.format(Number.isFinite(num) ? num : 0);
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
  let remaining = new Decimal(totalBaseQty || "0");
  if (!remaining.isFinite() || remaining.lte(0)) {
    return [];
  }

  const sortedPacks = [...packs]
    .map((p) => ({ name: p.name, size: new Decimal(p.quantityInBase) }))
    .filter((p) => p.size.isFinite() && p.size.gt(1))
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
