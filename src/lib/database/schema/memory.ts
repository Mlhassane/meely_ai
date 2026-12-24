import { pgTable, text, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { missions } from "./missions";
import { timestamps } from "./shared";

/**
 * Trois mémoires distinctes (agent.md §7) :
 * - company_memory : mémoire partagée de l'entreprise (selon permissions)
 * - agent_memory   : contexte propre à chaque instance d'agent
 * - mission_memory : contexte propre à une mission
 * Règle n°7 : une mémoire ne remplace jamais les données structurées.
 */
export const companyMemory = pgTable(
  "company_memory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    title: text("title"),
    content: text("content").notNull(),
    sourceRef: text("source_ref"),
    ...timestamps(),
  },
  (table) => [index("company_memory_company_idx").on(table.companyId)],
);

export const agentMemory = pgTable(
  "agent_memory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    missionId: uuid("mission_id").references(() => missions.id, { onDelete: "set null" }),
    title: text("title"),
    content: text("content").notNull(),
    ...timestamps(),
  },
  (table) => [
    index("agent_memory_company_idx").on(table.companyId),
    index("agent_memory_agent_idx").on(table.companyAgentId),
  ],
);

export const missionMemory = pgTable(
  "mission_memory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    missionId: uuid("mission_id")
      .notNull()
      .references(() => missions.id, { onDelete: "cascade" }),
    title: text("title"),
    content: text("content").notNull(),
    ...timestamps(),
  },
  (table) => [
    index("mission_memory_company_idx").on(table.companyId),
    index("mission_memory_mission_idx").on(table.missionId),
  ],
);
