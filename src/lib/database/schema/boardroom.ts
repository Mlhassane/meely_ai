import { jsonb, pgEnum, pgTable, text, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { users } from "./users";
import { missions } from "./missions";
import { createdOnly, timestamps } from "./shared";

/** Statuts alignés sur modules/boardroom. */
export const boardroomSessionStatusEnum = pgEnum("boardroom_session_status", [
  "DRAFT",
  "ANALYZING",
  "DISCUSSING",
  "AWAITING_CEO_REVIEW",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
]);

/** Types de messages structurés (agent.md §5C). */
export const agentMessageTypeEnum = pgEnum("agent_message_type", [
  "REQUEST_INFORMATION",
  "REQUEST_ANALYSIS",
  "SHARE_FINDING",
  "REQUEST_REVIEW",
  "CHALLENGE_PROPOSAL",
  "SUBMIT_DELIVERABLE",
  "REPORT_BLOCKER",
  "REQUEST_APPROVAL",
]);

export const proposalStatusEnum = pgEnum("proposal_status", [
  "DRAFT",
  "SUBMITTED",
  "ACCEPTED",
  "REJECTED",
]);

export const votePositionEnum = pgEnum("vote_position", ["FOR", "AGAINST", "ABSTAIN"]);

export const boardroomDecisionEnum = pgEnum("boardroom_decision", [
  "APPROVED",
  "REJECTED",
  "MODIFICATION_REQUESTED",
]);

export const boardroomSessions = pgTable(
  "boardroom_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    /** Mission discutée, si la session s'y rattache (les sessions d'idéation restent autonomes). */
    missionId: uuid("mission_id").references(() => missions.id, { onDelete: "set null" }),
    idea: text("idea").notNull(),
    status: boardroomSessionStatusEnum("status").notNull().default("DRAFT"),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    index("boardroom_sessions_company_idx").on(table.companyId),
    index("boardroom_sessions_mission_idx").on(table.missionId),
  ],
);

/** Agents invités à une session (le CEO peut en ajouter, agent.md §6 étape 4). */
export const boardroomParticipants = pgTable(
  "boardroom_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => boardroomSessions.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    invitedByUserId: uuid("invited_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("boardroom_participants_session_agent_idx").on(table.sessionId, table.companyAgentId),
    index("boardroom_participants_company_idx").on(table.companyId),
  ],
);

export const boardroomMessages = pgTable(
  "boardroom_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => boardroomSessions.id, { onDelete: "cascade" }),
    senderCompanyAgentId: uuid("sender_company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    senderUserId: uuid("sender_user_id").references(() => users.id, { onDelete: "set null" }),
    messageType: agentMessageTypeEnum("message_type").notNull(),
    content: text("content").notNull(),
    evidence: jsonb("evidence").$type<string[]>().default([]),
    correlationId: text("correlation_id").notNull(),
    ...createdOnly(),
  },
  (table) => [
    index("boardroom_messages_company_idx").on(table.companyId),
    index("boardroom_messages_session_idx").on(table.sessionId),
    index("boardroom_messages_correlation_idx").on(table.correlationId),
  ],
);

/** Proposition consolidée par l'orchestrateur (étape 8), avant revue CEO (étape 9). */
export const boardroomProposals = pgTable(
  "boardroom_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => boardroomSessions.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    status: proposalStatusEnum("status").notNull().default("DRAFT"),
    ...timestamps(),
  },
  (table) => [
    index("boardroom_proposals_company_idx").on(table.companyId),
    index("boardroom_proposals_session_idx").on(table.sessionId),
  ],
);

/** Avis motivé d'un agent sur une proposition. */
export const boardroomVotes = pgTable(
  "boardroom_votes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => boardroomSessions.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => boardroomProposals.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id")
      .notNull()
      .references(() => companyAgents.id, { onDelete: "cascade" }),
    position: votePositionEnum("position").notNull(),
    rationale: text("rationale"),
    ...createdOnly(),
  },
  (table) => [
    uniqueIndex("boardroom_votes_proposal_agent_idx").on(table.proposalId, table.companyAgentId),
    index("boardroom_votes_company_idx").on(table.companyId),
  ],
);

/** Décisions CEO — historique conservé intégralement (règle métier n°4), jamais écrasées. */
export const boardroomDecisions = pgTable(
  "boardroom_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => boardroomSessions.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id").references(() => boardroomProposals.id, {
      onDelete: "set null",
    }),
    decision: boardroomDecisionEnum("decision").notNull(),
    rationale: text("rationale"),
    decidedByUserId: uuid("decided_by_user_id")
      .notNull()
      .references(() => users.id),
    ...createdOnly(),
  },
  (table) => [
    index("boardroom_decisions_company_idx").on(table.companyId),
    index("boardroom_decisions_session_idx").on(table.sessionId),
  ],
);
