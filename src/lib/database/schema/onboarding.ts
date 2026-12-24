import { integer, jsonb, pgEnum, pgTable, text, uuid, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { companies } from "./companies";
import { users } from "./users";
import { createdOnly, timestamps } from "./shared";

export const onboardingStatusEnum = pgEnum("onboarding_status", [
  "IN_PROGRESS",
  "COMPLETED",
  "ABANDONED",
]);

export const companyGoalStatusEnum = pgEnum("company_goal_status", [
  "ACTIVE",
  "COMPLETED",
  "ABANDONED",
]);

/**
 * Sessions d'onboarding conversationnel (Orchestrateur) — progression reprenable.
 * company_id est nullable : l'entreprise n'est créée qu'à la question « nom ».
 * Une seule session ACTIVE par utilisateur (index unique partiel).
 */
export const onboardingSessions = pgTable(
  "onboarding_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currentStage: integer("current_stage").notNull().default(1),
    status: onboardingStatusEnum("status").notNull().default("IN_PROGRESS"),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("onboarding_sessions_active_user_idx")
      .on(table.userId)
      .where(sql`${table.status} = 'IN_PROGRESS'`),
    index("onboarding_sessions_company_idx").on(table.companyId),
  ],
);

/** Réponses collectées (transcript) + faits extraits, question par question. */
export const onboardingAnswers = pgTable(
  "onboarding_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => onboardingSessions.id, { onDelete: "cascade" }),
    questionKey: text("question_key").notNull(),
    answerText: text("answer_text"),
    extracted: jsonb("extracted").$type<Record<string, unknown>>(),
    ...createdOnly(),
  },
  (table) => [
    index("onboarding_answers_session_idx").on(table.sessionId),
    index("onboarding_answers_company_idx").on(table.companyId),
  ],
);

/** Objectifs structurés de l'entreprise (issus de l'onboarding, évolutifs ensuite). */
export const companyGoals = pgTable(
  "company_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sourceSessionId: uuid("source_session_id").references(() => onboardingSessions.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category"),
    status: companyGoalStatusEnum("status").notNull().default("ACTIVE"),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (table) => [
    index("company_goals_company_status_idx").on(table.companyId, table.status),
  ],
);
