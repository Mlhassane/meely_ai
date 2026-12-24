import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { timestamps } from "./shared";

/** Rôles alignés sur lib/permissions (Role). */
export const memberRoleEnum = pgEnum("member_role", ["ceo", "admin", "member"]);

export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  ...timestamps(),
});

/** Profil détaillé issu de l'onboarding conversationnel (agent.md §8). 1 ligne par entreprise. */
export const companyProfiles = pgTable("company_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id")
    .notNull()
    .unique()
    .references(() => companies.id, { onDelete: "cascade" }),
  activity: text("activity"),
  businessModel: text("business_model"),
  description: text("description"),
  targetCustomers: text("target_customers"),
  salesChannels: text("sales_channels"),
  objectives: text("objectives"),
  websiteUrl: text("website_url"),
  defaultCurrency: text("default_currency"),
  offer: text("offer"),
  teamInfo: text("team_info"),
  financialInfo: text("financial_info"),
  operationalInfo: text("operational_info"),
  location: text("location"),
  foundedYear: integer("founded_year"),
  mainChallenge: text("main_challenge"),
  positioning: text("positioning"),
  competitors: text("competitors"),
  opportunities: text("opportunities"),
  availableBudgetAmount: numeric("available_budget_amount", { precision: 14, scale: 2 }),
  budgetCurrency: text("budget_currency"),
  /** Rempli à la validation finale du wizard — null = onboarding en cours/reprenable. */
  onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
  ...timestamps(),
});

/** Produits/services structurés (saisis à l'onboarding, source de vérité pour les agents). */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
    currency: text("currency"),
    ...timestamps(),
  },
  (table) => [index("products_company_idx").on(table.companyId)],
);

export const companyMembers = pgTable(
  "company_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("member"),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("company_members_company_user_idx").on(table.companyId, table.userId),
    index("company_members_user_idx").on(table.userId),
  ],
);
