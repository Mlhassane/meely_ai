import { boolean, jsonb, pgEnum, pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents, departmentEnum } from "./agents";
import { users } from "./users";
import { missions, tasks } from "./missions";
import { createdOnly, timestamps } from "./shared";

/** Statuts alignés sur modules/approvals. */
export const approvalStatusEnum = pgEnum("approval_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
  "FAILED",
]);

export const approvalDecisionEnum = pgEnum("approval_decision", ["APPROVED", "REJECTED"]);

export const toolExecutionStatusEnum = pgEnum("tool_execution_status", [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "BLOCKED",
]);

/** Demande d'autorisation pour une action sensible (agent.md §10). */
export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    missionId: uuid("mission_id").references(() => missions.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    requestingCompanyAgentId: uuid("requesting_company_agent_id")
      .notNull()
      .references(() => companyAgents.id),
    action: text("action").notNull(),
    requiredPermission: text("required_permission").notNull(),
    status: approvalStatusEnum("status").notNull().default("PENDING"),
    executionResult: text("execution_result"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    index("approval_requests_company_idx").on(table.companyId),
    index("approval_requests_company_status_idx").on(table.companyId, table.status),
  ],
);

/** Décisions humaines sur les demandes — historique des approbations. */
export const approvalDecisions = pgTable(
  "approval_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    approvalId: uuid("approval_id")
      .notNull()
      .references(() => approvalRequests.id, { onDelete: "cascade" }),
    decision: approvalDecisionEnum("decision").notNull(),
    rationale: text("rationale"),
    decidedByUserId: uuid("decided_by_user_id")
      .notNull()
      .references(() => users.id),
    ...createdOnly(),
  },
  (table) => [
    index("approval_decisions_company_idx").on(table.companyId),
    index("approval_decisions_approval_idx").on(table.approvalId),
  ],
);

/** Catalogue global des outils contrôlés (agent.md §13). Aucun company_id : définition partagée. */
export const toolDefinitions = pgTable("tool_definitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  inputSchema: jsonb("input_schema").$type<Record<string, unknown>>(),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  department: departmentEnum("department"),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps(),
});

/** Journal d'exécution des outils — tout appel est tracé (input, output, statut). */
export const toolExecutions = pgTable(
  "tool_executions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    toolId: uuid("tool_id")
      .notNull()
      .references(() => toolDefinitions.id),
    companyAgentId: uuid("company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    missionId: uuid("mission_id").references(() => missions.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    approvalId: uuid("approval_id").references(() => approvalRequests.id, {
      onDelete: "set null",
    }),
    status: toolExecutionStatusEnum("status").notNull().default("PENDING"),
    input: jsonb("input").$type<Record<string, unknown>>(),
    output: jsonb("output").$type<Record<string, unknown>>(),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ...createdOnly(),
  },
  (table) => [
    index("tool_executions_company_idx").on(table.companyId),
    index("tool_executions_tool_idx").on(table.toolId),
  ],
);
