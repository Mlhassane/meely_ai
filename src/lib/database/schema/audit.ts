import { jsonb, pgEnum, pgTable, text, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { users } from "./users";
import { createdOnly } from "./shared";

export const actorKindEnum = pgEnum("actor_kind", ["user", "agent", "system"]);

/**
 * Journal d'audit — toute action importante (agent.md §15).
 * Immuable : pas d'updated_at. entity_id est polymorphe (pas de FK).
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    actorKind: actorKindEnum("actor_kind").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorCompanyAgentId: uuid("actor_company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ...createdOnly(),
  },
  (table) => [
    index("audit_logs_company_created_idx").on(table.companyId, table.createdAt),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  ],
);
