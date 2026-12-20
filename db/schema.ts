import { relations, sql } from "drizzle-orm";
import {
  bigint,
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  check,
  date,
  integer,
  numeric,
  pgEnum,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    language: text("language").default("en").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("user_created_id_idx").on(table.createdAt, table.id)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (table) => [index("rate_limit_last_request_idx").on(table.lastRequest)],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

////

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const timestamps = {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

const softDeleteFields = {
  isSoftDeleted: boolean("is_soft_deleted").default(false).notNull(),
  deletedAt: timestamp("deleted_at"),
  deletedByParentId: uuid("deleted_by_parent_id"),
};

// Money: numeric(14,2). Drizzle returns numeric as string, which is what you want
// for currency (no float errors). Convert with a decimal lib when calculating.
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
// Quantities can be fractional (0.5 kg, 1.25 ltr), so 3 decimals.
const qty = (name: string) => numeric(name, { precision: 14, scale: 3 });

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const languageEnum = pgEnum("language", ["en", "bn"]);
export const discountTypeEnum = pgEnum("discount_type", [
  "none",
  "flat", // flat INR amount, per unit
  "percent", // percentage of the unit rate
]);

/* -------------------------------------------------------------------------- */
/* Settings (single row)                                                      */
/* -------------------------------------------------------------------------- */

export const businessProfile = pgTable(
  "business_profile",
  {
    // Singleton: always id = 1, enforced by the check below.
    id: integer("id").primaryKey().default(1),

    // Bill header fields. All optional; the bill only shows the ones that are filled.
    businessName: text("business_name"),
    businessNameBn: text("business_name_bn"),
    address: text("address"),
    addressBn: text("address_bn"),
    phone: text("phone"),
    email: text("email"),

    // Bill numbering. Final number = PREFIX-FY-SEQUENCE, e.g. INV-2627-00001
    billPrefix: text("bill_prefix").default("INV").notNull(),

    // Printed/PDF bill label language (dashboard UI language lives per-user on user.language)
    billLanguage: languageEnum("bill_language").default("en").notNull(),

    ...timestamps,
  },
  (table) => [
    check("business_profile_singleton", sql`${table.id} = 1`),
    check(
      "business_profile_prefix_not_blank",
      sql`length(trim(${table.billPrefix})) > 0`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/* Units (base units: piece, ltr, kg, dose ...)                               */
/* -------------------------------------------------------------------------- */

export const units = pgTable(
  "units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(), // "Litre"
    nameBn: text("name_bn"),
    symbol: text("symbol"), // "ltr"
    // Properties
    allowDecimal: boolean("allow_decimal").default(false).notNull(), // kg/ltr yes, piece no
    ...softDeleteFields,
    ...timestamps,
  },
  (table) => [
    uniqueIndex("units_name_unique")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.isSoftDeleted} = false`),
    index("units_active_name_idx")
      .on(table.name, table.id)
      .where(sql`${table.isSoftDeleted} = false`),
    index("units_trash_deleted_idx")
      .on(table.deletedAt, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("units_trash_sort_idx")
      .on(sql`coalesce(${table.deletedAt}, ${table.createdAt})`, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("units_deleted_by_parent_idx")
      .on(table.deletedByParentId)
      .where(
        sql`${table.isSoftDeleted} = true AND ${table.deletedByParentId} IS NOT NULL`,
      ),
    index("units_name_trgm_idx").using("gin", table.name.op("gin_trgm_ops")),
  ],
);

/* -------------------------------------------------------------------------- */
/* Products + pack sizes                                                      */
/* -------------------------------------------------------------------------- */

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    nameBn: text("name_bn"),
    baseUnitId: uuid("base_unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    // Default rate per ONE base unit
    defaultRate: money("default_rate").default("0").notNull(),
    ...softDeleteFields,
    ...timestamps,
  },
  (table) => [
    uniqueIndex("products_name_unique")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.isSoftDeleted} = false`),
    index("products_active_name_idx")
      .on(table.name, table.id)
      .where(sql`${table.isSoftDeleted} = false`),
    index("products_base_unit_idx").on(table.baseUnitId),
    index("products_base_unit_active_idx")
      .on(table.baseUnitId)
      .where(sql`${table.isSoftDeleted} = false`),
    index("products_trash_deleted_idx")
      .on(table.deletedAt, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("products_trash_sort_idx")
      .on(sql`coalesce(${table.deletedAt}, ${table.createdAt})`, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("products_deleted_by_parent_idx")
      .on(table.deletedByParentId)
      .where(
        sql`${table.isSoftDeleted} = true AND ${table.deletedByParentId} IS NOT NULL`,
      ),
    index("products_name_trgm_idx").using("gin", table.name.op("gin_trgm_ops")),
    check("products_rate_non_negative", sql`${table.defaultRate} >= 0`),
  ],
);

// Extra sellable units for a product, e.g. "Box" = 12 base units.
// The base unit itself is always sellable and is NOT stored here.
export const productPackUnits = pgTable(
  "product_pack_units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // "Box of 12"
    nameBn: text("name_bn"),
    quantityInBase: qty("quantity_in_base").notNull(), // 12 (base units per pack)
    // Rate for one pack. Prefill in the UI as quantityInBase * product.defaultRate.
    rate: money("rate").notNull(),
    isSoftDeleted: boolean("is_soft_deleted").default(false).notNull(),
    deletedAt: timestamp("deleted_at"),
    ...timestamps,
  },
  (table) => [
    index("pack_units_product_idx").on(table.productId),
    index("pack_units_product_active_idx")
      .on(table.productId)
      .where(sql`${table.isSoftDeleted} = false`),
    uniqueIndex("pack_units_product_name_unique")
      .on(table.productId, sql`lower(${table.name})`)
      .where(sql`${table.isSoftDeleted} = false`),
    check("pack_units_qty_positive", sql`${table.quantityInBase} > 0`),
    check("pack_units_rate_non_negative", sql`${table.rate} >= 0`),
  ],
);

/* -------------------------------------------------------------------------- */
/* Markets + customers                                                        */
/* -------------------------------------------------------------------------- */

export const markets = pgTable(
  "markets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    nameBn: text("name_bn"),
    ...softDeleteFields,
    ...timestamps,
  },
  (table) => [
    uniqueIndex("markets_name_unique")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.isSoftDeleted} = false`),
    index("markets_active_name_idx")
      .on(table.name, table.id)
      .where(sql`${table.isSoftDeleted} = false`),
    index("markets_trash_deleted_idx")
      .on(table.deletedAt, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("markets_trash_sort_idx")
      .on(sql`coalesce(${table.deletedAt}, ${table.createdAt})`, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("markets_deleted_by_parent_idx")
      .on(table.deletedByParentId)
      .where(
        sql`${table.isSoftDeleted} = true AND ${table.deletedByParentId} IS NOT NULL`,
      ),
    index("markets_name_trgm_idx").using("gin", table.name.op("gin_trgm_ops")),
  ],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    marketId: uuid("market_id")
      .notNull()
      .references(() => markets.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    nameBn: text("name_bn"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"), // single free-text box
    addressBn: text("address_bn"),
    ...softDeleteFields,
    ...timestamps,
  },
  (table) => [
    index("customers_market_idx").on(table.marketId),
    index("customers_market_active_idx")
      .on(table.marketId)
      .where(sql`${table.isSoftDeleted} = false`),
    // Same name allowed in different markets, not twice in the same market
    uniqueIndex("customers_market_name_unique")
      .on(table.marketId, sql`lower(${table.name})`)
      .where(sql`${table.isSoftDeleted} = false`),
    index("customers_active_name_idx")
      .on(table.name, table.id)
      .where(sql`${table.isSoftDeleted} = false`),
    index("customers_trash_deleted_idx")
      .on(table.deletedAt, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("customers_trash_sort_idx")
      .on(sql`coalesce(${table.deletedAt}, ${table.createdAt})`, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("customers_deleted_by_parent_idx")
      .on(table.deletedByParentId)
      .where(
        sql`${table.isSoftDeleted} = true AND ${table.deletedByParentId} IS NOT NULL`,
      ),
    index("customers_name_trgm_idx").using(
      "gin",
      table.name.op("gin_trgm_ops"),
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/* Bill number counter (restarts every Indian Financial Year: April–March)    */
/* -------------------------------------------------------------------------- */

// One row per financial year start (e.g. 2026 for Apr 2026 – Mar 2027).
// Increment atomically inside the bill-creation transaction:
//   INSERT INTO bill_counters (year, last_number) VALUES (2026, 1)
//   ON CONFLICT (year) DO UPDATE SET last_number = bill_counters.last_number + 1
//   RETURNING last_number;
// Defaults to 0 so the first bill of the financial year is 1 (INV-2627-00001).
export const billCounters = pgTable(
  "bill_counters",
  {
    year: integer("year").primaryKey(),
    lastNumber: integer("last_number").default(0).notNull(),
  },
  (table) => [
    check(
      "bill_counters_last_number_non_negative",
      sql`${table.lastNumber} >= 0`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/* Bills                                                                      */
/* -------------------------------------------------------------------------- */

export const bills = pgTable(
  "bills",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Numbering. billNumber is stored as text so a later prefix change never alters old bills.
    billNumber: text("bill_number").notNull().unique(),
    // Indian Financial Year start year (e.g. 2026 for Apr 2026 – Mar 2027)
    billYear: integer("bill_year").notNull(),
    sequence: integer("sequence").notNull(),

    deliveryDate: date("delivery_date", { mode: "string" }).notNull(),

    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    marketId: uuid("market_id")
      .notNull()
      .references(() => markets.id, { onDelete: "restrict" }),

    // Snapshots, so printed bills stay the same even if the customer/market is edited later
    customerName: text("customer_name").notNull(),
    customerNameBn: text("customer_name_bn"),
    customerPhone: text("customer_phone"),
    customerAddress: text("customer_address"),
    customerAddressBn: text("customer_address_bn"),
    marketName: text("market_name").notNull(),
    marketNameBn: text("market_name_bn"),

    // Totals (INR)
    subtotal: money("subtotal").notNull(), // total rate, before discount
    totalDiscount: money("total_discount").default("0").notNull(),
    totalAmount: money("total_amount").notNull(), // total pay amount

    notes: text("notes"),

    // Soft delete (hidden, restorable)
    ...softDeleteFields,

    ...timestamps,
  },
  (table) => [
    uniqueIndex("bills_year_sequence_unique").on(
      table.billYear,
      table.sequence,
    ),
    index("bills_delivery_date_idx").on(table.deliveryDate),
    index("bills_customer_idx").on(table.customerId),
    index("bills_customer_active_idx")
      .on(table.customerId)
      .where(sql`${table.isSoftDeleted} = false`),
    index("bills_market_delivery_date_idx").on(
      table.marketId,
      table.deliveryDate,
    ),
    index("bills_market_active_idx")
      .on(table.marketId, table.deliveryDate)
      .where(sql`${table.isSoftDeleted} = false`),
    // Fast listing of live bills only
    index("bills_active_delivery_date_idx")
      .on(table.deliveryDate, table.createdAt, table.id)
      .where(sql`${table.isSoftDeleted} = false`),
    // Fast listing of trashed bills only
    index("bills_trash_deleted_idx")
      .on(table.deletedAt, table.createdAt, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("bills_trash_sort_idx")
      .on(sql`coalesce(${table.deletedAt}, ${table.createdAt})`, table.id)
      .where(sql`${table.isSoftDeleted} = true`),
    index("bills_deleted_by_parent_idx")
      .on(table.deletedByParentId)
      .where(
        sql`${table.isSoftDeleted} = true AND ${table.deletedByParentId} IS NOT NULL`,
      ),
    index("bills_number_trgm_idx").using(
      "gin",
      table.billNumber.op("gin_trgm_ops"),
    ),
    index("bills_customer_name_trgm_idx").using(
      "gin",
      table.customerName.op("gin_trgm_ops"),
    ),
    check(
      "bills_totals_consistent",
      sql`${table.totalAmount} = ${table.subtotal} - ${table.totalDiscount}`,
    ),
    check("bills_discount_non_negative", sql`${table.totalDiscount} >= 0`),
    check("bills_subtotal_non_negative", sql`${table.subtotal} >= 0`),
    check("bills_total_non_negative", sql`${table.totalAmount} >= 0`),
  ],
);

export const billItems = pgTable(
  "bill_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    position: integer("position").notNull(), // row order on the bill

    productId: uuid("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    // null = sold in the product's base unit; otherwise a pack size (server validates pack belongs to productId)
    packUnitId: uuid("pack_unit_id").references(() => productPackUnits.id, {
      onDelete: "set null",
    }),

    // Snapshots for printing and loadsheet display
    productName: text("product_name").notNull(),
    productNameBn: text("product_name_bn"),
    unitName: text("unit_name").notNull(), // "Litre" or "Box of 12"
    unitNameBn: text("unit_name_bn"),
    baseUnitName: text("base_unit_name"),
    baseUnitNameBn: text("base_unit_name_bn"),
    baseUnitSymbol: text("base_unit_symbol"),

    quantity: qty("quantity").notNull(),
    // Snapshot of productPackUnits.quantityInBase at billing time (1 when sold in base unit)
    conversionFactorSnapshot: qty("conversion_factor_snapshot")
      .default("1")
      .notNull(),
    rate: money("rate").notNull(), // rate per one sold unit (before discount)

    // Discount is per unit only
    discountType: discountTypeEnum("discount_type").default("none").notNull(),
    discountValue: money("discount_value").default("0").notNull(), // flat INR OR percent, per the type

    grossAmount: money("gross_amount").notNull(), // quantity * rate
    discountAmount: money("discount_amount").default("0").notNull(), // total discount on this line
    amount: money("amount").notNull(), // gross - discount (what the customer pays)

    ...timestamps,
  },
  (table) => [
    uniqueIndex("bill_items_bill_position_unique").on(
      table.billId,
      table.position,
    ),
    index("bill_items_product_idx").on(table.productId),
    // Loadsheet groups by product + unit
    index("bill_items_product_unit_idx").on(table.productId, table.packUnitId),
    check("bill_items_qty_positive", sql`${table.quantity} > 0`),
    check(
      "bill_items_conversion_positive",
      sql`${table.conversionFactorSnapshot} > 0`,
    ),
    check("bill_items_rate_non_negative", sql`${table.rate} >= 0`),
    check("bill_items_discount_non_negative", sql`${table.discountValue} >= 0`),
    check("bill_items_gross_non_negative", sql`${table.grossAmount} >= 0`),
    check(
      "bill_items_discount_amount_non_negative",
      sql`${table.discountAmount} >= 0`,
    ),
    check("bill_items_amount_non_negative", sql`${table.amount} >= 0`),
    check(
      "bill_items_percent_max",
      sql`${table.discountType} <> 'percent' or ${table.discountValue} <= 100`,
    ),
    check(
      "bill_items_amount_consistent",
      sql`${table.amount} = ${table.grossAmount} - ${table.discountAmount}`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/* Relations                                                                  */
/* -------------------------------------------------------------------------- */

export const unitsRelations = relations(units, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  baseUnit: one(units, {
    fields: [products.baseUnitId],
    references: [units.id],
  }),
  packUnits: many(productPackUnits),
  billItems: many(billItems),
}));

export const productPackUnitsRelations = relations(
  productPackUnits,
  ({ one, many }) => ({
    product: one(products, {
      fields: [productPackUnits.productId],
      references: [products.id],
    }),
    billItems: many(billItems),
  }),
);

export const marketsRelations = relations(markets, ({ many }) => ({
  customers: many(customers),
  bills: many(bills),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  market: one(markets, {
    fields: [customers.marketId],
    references: [markets.id],
  }),
  bills: many(bills),
}));

export const billsRelations = relations(bills, ({ one, many }) => ({
  customer: one(customers, {
    fields: [bills.customerId],
    references: [customers.id],
  }),
  market: one(markets, {
    fields: [bills.marketId],
    references: [markets.id],
  }),
  items: many(billItems),
}));

export const billItemsRelations = relations(billItems, ({ one }) => ({
  bill: one(bills, {
    fields: [billItems.billId],
    references: [bills.id],
  }),
  product: one(products, {
    fields: [billItems.productId],
    references: [products.id],
  }),
  packUnit: one(productPackUnits, {
    fields: [billItems.packUnitId],
    references: [productPackUnits.id],
  }),
}));
