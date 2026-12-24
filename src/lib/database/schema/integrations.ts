import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { users } from "./users";
import { createdOnly, timestamps } from "./shared";

export const integrationProviderEnum = pgEnum("integration_provider", ["gmail"]);
export const integrationStatusEnum = pgEnum("integration_status", [
  "CONNECTED",
  "REAUTH_REQUIRED",
  "DISCONNECTED",
]);
export const integrationOAuthModeEnum = pgEnum("integration_oauth_mode", ["READ", "DRAFTS"]);

/** Connecteur activé au niveau de l'entreprise, extensible à d'autres fournisseurs. */
export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    provider: integrationProviderEnum("provider").notNull(),
    status: integrationStatusEnum("status").notNull().default("DISCONNECTED"),
    connectedByUserId: uuid("connected_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    connectedAt: timestamp("connected_at", { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("integrations_company_provider_idx").on(table.companyId, table.provider),
    index("integrations_company_status_idx").on(table.companyId, table.status),
  ],
);

/** Un seul compte Gmail principal par connecteur dans le MVP. */
export const integrationAccounts = pgTable(
  "integration_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    integrationId: uuid("integration_id")
      .notNull()
      .unique()
      .references(() => integrations.id, { onDelete: "cascade" }),
    providerAccountId: text("provider_account_id").notNull(),
    email: text("email").notNull(),
    grantedScopes: text("granted_scopes").array().notNull().default([]),
    ...timestamps(),
  },
  (table) => [index("integration_accounts_provider_id_idx").on(table.providerAccountId)],
);

/** Seul le refresh token est conservé, chiffré en AES-256-GCM côté serveur. */
export const integrationCredentials = pgTable("integration_credentials", {
  integrationAccountId: uuid("integration_account_id")
    .primaryKey()
    .references(() => integrationAccounts.id, { onDelete: "cascade" }),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  keyVersion: text("key_version").notNull().default("v1"),
  ...timestamps(),
});

/** Permissions Meely par agent : elles restent plus fines que les scopes Google. */
export const integrationPermissions = pgTable(
  "integration_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    integrationAccountId: uuid("integration_account_id")
      .notNull()
      .references(() => integrationAccounts.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
    ...createdOnly(),
  },
  (table) => [
    uniqueIndex("integration_permissions_account_agent_permission_idx").on(
      table.integrationAccountId,
      table.companyAgentId,
      table.permission,
    ),
    index("integration_permissions_agent_idx").on(table.companyAgentId),
  ],
);

/** Jeton OAuth à usage unique, stocké sous forme de hash pour le callback. */
export const integrationOAuthStates = pgTable(
  "integration_oauth_states",
  {
    stateHash: text("state_hash").primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: integrationProviderEnum("provider").notNull(),
    mode: integrationOAuthModeEnum("mode").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...createdOnly(),
  },
  (table) => [index("integration_oauth_states_expiry_idx").on(table.expiresAt)],
);

/** Journal d'opérations sans corps de message, destinataires ni tokens. */
export const integrationLogs = pgTable(
  "integration_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    integrationId: uuid("integration_id").references(() => integrations.id, {
      onDelete: "set null",
    }),
    integrationAccountId: uuid("integration_account_id").references(() => integrationAccounts.id, {
      onDelete: "set null",
    }),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorCompanyAgentId: uuid("actor_company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    status: text("status").notNull(),
    resourceId: text("resource_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ...createdOnly(),
  },
  (table) => [
    index("integration_logs_company_idx").on(table.companyId),
    index("integration_logs_account_created_idx").on(table.integrationAccountId, table.createdAt),
  ],
);
