import { pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { users } from "./users";
import { createdOnly, timestamps } from "./shared";

/** Cycle de vie aligné sur modules/missions (agent.md §9). */
export const missionStatusEnum = pgEnum("mission_status", [
  "CREATED",
  "UNDERSTANDING",
  "CONTEXT_RETRIEVAL",
  "PLANNING",
  "ASSIGNED",
  "IN_PROGRESS",
  "REVIEW",
  "AWAITING_APPROVAL",
  "EXECUTION",
  "COMPLETED",
  "NEEDS_CLARIFICATION",
  "BLOCKED",
  "FAILED",
  "CANCELLED",
]);

export const taskStatusEnum = pgEnum("task_status", [
  "TODO",
  "IN_PROGRESS",
  "REVIEW",
  "COMPLETED",
  "BLOCKED",
  "FAILED",
  "CANCELLED",
]);

export const taskExecutionStatusEnum = pgEnum("task_execution_status", [
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
]);

export const deliverableKindEnum = pgEnum("deliverable_kind", [
  "document",
  "report",
  "file",
  "other",
]);

export const missions = pgTable(
  "missions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    objective: text("objective").notNull(),
    status: missionStatusEnum("status").notNull().default("CREATED"),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
    dueAt: timestamp("due_at", { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    index("missions_company_idx").on(table.companyId),
    index("missions_company_status_idx").on(table.companyId, table.status),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    missionId: uuid("mission_id")
      .notNull()
      .references(() => missions.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatusEnum("status").notNull().default("TODO"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    index("tasks_company_idx").on(table.companyId),
    index("tasks_mission_idx").on(table.missionId),
  ],
);

/** Attribution d'une tâche à des instances d'agents (plusieurs agents possibles par tâche). */
export const taskAssignments = pgTable(
  "task_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    assignedByUserId: uuid("assigned_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("task_assignments_task_agent_idx").on(table.taskId, table.companyAgentId),
    index("task_assignments_company_idx").on(table.companyId),
  ],
);

/** Dépendance : `task` bloque tant que `depends_on_task` n'est pas terminée. */
export const taskDependencies = pgTable(
  "task_dependencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    dependsOnTaskId: uuid("depends_on_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    ...createdOnly(),
  },
  (table) => [
    uniqueIndex("task_dependencies_pair_idx").on(table.taskId, table.dependsOnTaskId),
    index("task_dependencies_company_idx").on(table.companyId),
  ],
);

/** Tentatives d'exécution d'une tâche — base de la reprise après interruption (§9). */
export const taskExecutions = pgTable(
  "task_executions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    status: taskExecutionStatusEnum("status").notNull().default("RUNNING"),
    result: text("result"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ...createdOnly(),
  },
  (table) => [
    index("task_executions_company_idx").on(table.companyId),
    index("task_executions_task_idx").on(table.taskId),
  ],
);

export const missionDeliverables = pgTable(
  "mission_deliverables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    missionId: uuid("mission_id")
      .notNull()
      .references(() => missions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    producedByCompanyAgentId: uuid("produced_by_company_agent_id").references(
      () => companyAgents.id,
      { onDelete: "set null" },
    ),
    kind: deliverableKindEnum("kind").notNull().default("document"),
    title: text("title").notNull(),
    content: text("content"),
    storageRef: text("storage_ref"),
    ...timestamps(),
  },
  (table) => [
    index("mission_deliverables_company_idx").on(table.companyId),
    index("mission_deliverables_mission_idx").on(table.missionId),
  ],
);
