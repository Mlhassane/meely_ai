import { boolean, index, pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { timestamps } from "./shared";

/** Départements alignés sur modules/agents (Department). */
export const departmentEnum = pgEnum("department", [
  "marketing",
  "finance",
  "sales",
  "operations",
]);

/** Catalogue global des métiers IA (Mira, Nadiya, Adam, Samir…). Aucun company_id : définition partagée. */
export const agentDefinitions = pgTable("agent_definitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  department: departmentEnum("department").notNull(),
  role: text("role").notNull(),
  instructions: text("instructions"),
  ...timestamps(),
});

/** Compétences attachées à une définition (niveau catalogue). */
export const agentCapabilities = pgTable(
  "agent_capabilities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    definitionId: uuid("definition_id")
      .notNull()
      .references(() => agentDefinitions.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    description: text("description"),
    ...timestamps(),
  },
  (table) => [uniqueIndex("agent_capabilities_definition_label_idx").on(table.definitionId, table.label)],
);

/**
 * Instance d'un agent pour une entreprise.
 * Mira existe dans plusieurs entreprises, mais chaque entreprise a SA propre instance,
 * son propre contexte et ses propres données (jamais de fuite inter-tenant).
 */
export const companyAgents = pgTable(
  "company_agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    definitionId: uuid("definition_id")
      .notNull()
      .references(() => agentDefinitions.id),
    displayName: text("display_name"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("company_agents_company_definition_idx").on(table.companyId, table.definitionId),
    index("company_agents_company_idx").on(table.companyId),
  ],
);

/** Autorisations individuelles d'une instance d'agent (permissions lib/permissions). */
export const agentPermissions = pgTable(
  "agent_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("agent_permissions_agent_permission_idx").on(table.companyAgentId, table.permission),
    index("agent_permissions_company_idx").on(table.companyId),
  ],
);
