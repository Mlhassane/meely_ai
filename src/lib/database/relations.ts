import { relations } from "drizzle-orm";
import {
  users,
  sessions,
  accounts,
  companies,
  companyProfiles,
  companyMembers,
  products,
  onboardingSessions,
  onboardingAnswers,
  companyGoals,
  agentDefinitions,
  agentCapabilities,
  companyAgents,
  agentPermissions,
  conversations,
  conversationParticipants,
  messages,
  messageAttachments,
  missions,
  tasks,
  taskAssignments,
  taskDependencies,
  taskExecutions,
  missionDeliverables,
  boardroomSessions,
  boardroomParticipants,
  boardroomMessages,
  boardroomProposals,
  boardroomVotes,
  boardroomDecisions,
  companyMemory,
  agentMemory,
  missionMemory,
  knowledgeSources,
  knowledgeDocuments,
  knowledgeChunks,
  approvalRequests,
  approvalDecisions,
  toolDefinitions,
  toolExecutions,
  auditLogs,
} from "./schema/index";

/** Relations Drizzle (requêtes relationnelles db.query). Les FK restent la source de vérité. */

export const usersRelations = relations(users, ({ many }) => ({
  companyMembers: many(companyMembers),
  sessions: many(sessions),
  accounts: many(accounts),
  createdConversations: many(conversations, { relationName: "conversationCreator" }),
  createdMissions: many(missions, { relationName: "missionCreator" }),
  createdBoardroomSessions: many(boardroomSessions, { relationName: "boardroomCreator" }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const companiesRelations = relations(companies, ({ one, many }) => ({
  profile: one(companyProfiles, { fields: [companies.id], references: [companyProfiles.companyId] }),
  members: many(companyMembers),
  products: many(products),
  onboardingSessions: many(onboardingSessions),
  companyGoals: many(companyGoals),
  companyAgents: many(companyAgents),
  conversations: many(conversations),
  missions: many(missions),
  boardroomSessions: many(boardroomSessions),
  companyMemory: many(companyMemory),
  knowledgeSources: many(knowledgeSources),
  knowledgeDocuments: many(knowledgeDocuments),
  approvalRequests: many(approvalRequests),
  auditLogs: many(auditLogs),
}));

export const companyProfilesRelations = relations(companyProfiles, ({ one }) => ({
  company: one(companies, { fields: [companyProfiles.companyId], references: [companies.id] }),
}));

export const companyMembersRelations = relations(companyMembers, ({ one }) => ({
  company: one(companies, { fields: [companyMembers.companyId], references: [companies.id] }),
  user: one(users, { fields: [companyMembers.userId], references: [users.id] }),
}));

export const agentDefinitionsRelations = relations(agentDefinitions, ({ many }) => ({
  capabilities: many(agentCapabilities),
  companyAgents: many(companyAgents),
}));

export const agentCapabilitiesRelations = relations(agentCapabilities, ({ one }) => ({
  definition: one(agentDefinitions, {
    fields: [agentCapabilities.definitionId],
    references: [agentDefinitions.id],
  }),
}));

export const companyAgentsRelations = relations(companyAgents, ({ one, many }) => ({
  company: one(companies, { fields: [companyAgents.companyId], references: [companies.id] }),
  definition: one(agentDefinitions, {
    fields: [companyAgents.definitionId],
    references: [agentDefinitions.id],
  }),
  permissions: many(agentPermissions),
  memories: many(agentMemory),
  taskAssignments: many(taskAssignments),
  boardroomParticipations: many(boardroomParticipants),
  boardroomMessages: many(boardroomMessages),
}));

export const agentPermissionsRelations = relations(agentPermissions, ({ one }) => ({
  company: one(companies, { fields: [agentPermissions.companyId], references: [companies.id] }),
  companyAgent: one(companyAgents, {
    fields: [agentPermissions.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  company: one(companies, { fields: [conversations.companyId], references: [companies.id] }),
  creator: one(users, {
    fields: [conversations.createdByUserId],
    references: [users.id],
    relationName: "conversationCreator",
  }),
  participants: many(conversationParticipants),
  messages: many(messages),
}));

export const conversationParticipantsRelations = relations(conversationParticipants, ({ one }) => ({
  company: one(companies, {
    fields: [conversationParticipants.companyId],
    references: [companies.id],
  }),
  conversation: one(conversations, {
    fields: [conversationParticipants.conversationId],
    references: [conversations.id],
  }),
  user: one(users, { fields: [conversationParticipants.userId], references: [users.id] }),
  companyAgent: one(companyAgents, {
    fields: [conversationParticipants.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  company: one(companies, { fields: [messages.companyId], references: [companies.id] }),
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  senderUser: one(users, { fields: [messages.senderUserId], references: [users.id] }),
  senderAgent: one(companyAgents, {
    fields: [messages.senderCompanyAgentId],
    references: [companyAgents.id],
  }),
  attachments: many(messageAttachments),
}));

export const messageAttachmentsRelations = relations(messageAttachments, ({ one }) => ({
  message: one(messages, { fields: [messageAttachments.messageId], references: [messages.id] }),
}));

export const missionsRelations = relations(missions, ({ one, many }) => ({
  company: one(companies, { fields: [missions.companyId], references: [companies.id] }),
  creator: one(users, {
    fields: [missions.createdByUserId],
    references: [users.id],
    relationName: "missionCreator",
  }),
  tasks: many(tasks),
  deliverables: many(missionDeliverables),
  memories: many(missionMemory),
  boardroomSessions: many(boardroomSessions),
  approvalRequests: many(approvalRequests),
  toolExecutions: many(toolExecutions),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  company: one(companies, { fields: [tasks.companyId], references: [companies.id] }),
  mission: one(missions, { fields: [tasks.missionId], references: [missions.id] }),
  assignments: many(taskAssignments),
  executions: many(taskExecutions),
  deliverables: many(missionDeliverables),
  dependencies: many(taskDependencies, { relationName: "dependentTask" }),
  prerequisites: many(taskDependencies, { relationName: "prerequisiteTask" }),
}));

export const taskAssignmentsRelations = relations(taskAssignments, ({ one }) => ({
  task: one(tasks, { fields: [taskAssignments.taskId], references: [tasks.id] }),
  companyAgent: one(companyAgents, {
    fields: [taskAssignments.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const taskDependenciesRelations = relations(taskDependencies, ({ one }) => ({
  task: one(tasks, {
    fields: [taskDependencies.taskId],
    references: [tasks.id],
    relationName: "dependentTask",
  }),
  dependsOnTask: one(tasks, {
    fields: [taskDependencies.dependsOnTaskId],
    references: [tasks.id],
    relationName: "prerequisiteTask",
  }),
}));

export const taskExecutionsRelations = relations(taskExecutions, ({ one }) => ({
  task: one(tasks, { fields: [taskExecutions.taskId], references: [tasks.id] }),
  companyAgent: one(companyAgents, {
    fields: [taskExecutions.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const missionDeliverablesRelations = relations(missionDeliverables, ({ one }) => ({
  mission: one(missions, { fields: [missionDeliverables.missionId], references: [missions.id] }),
  task: one(tasks, { fields: [missionDeliverables.taskId], references: [tasks.id] }),
  producedByAgent: one(companyAgents, {
    fields: [missionDeliverables.producedByCompanyAgentId],
    references: [companyAgents.id],
  }),
}));

export const boardroomSessionsRelations = relations(boardroomSessions, ({ one, many }) => ({
  company: one(companies, { fields: [boardroomSessions.companyId], references: [companies.id] }),
  mission: one(missions, { fields: [boardroomSessions.missionId], references: [missions.id] }),
  creator: one(users, {
    fields: [boardroomSessions.createdByUserId],
    references: [users.id],
    relationName: "boardroomCreator",
  }),
  participants: many(boardroomParticipants),
  messages: many(boardroomMessages),
  proposals: many(boardroomProposals),
  decisions: many(boardroomDecisions),
}));

export const boardroomParticipantsRelations = relations(boardroomParticipants, ({ one }) => ({
  session: one(boardroomSessions, {
    fields: [boardroomParticipants.sessionId],
    references: [boardroomSessions.id],
  }),
  companyAgent: one(companyAgents, {
    fields: [boardroomParticipants.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const boardroomMessagesRelations = relations(boardroomMessages, ({ one }) => ({
  session: one(boardroomSessions, {
    fields: [boardroomMessages.sessionId],
    references: [boardroomSessions.id],
  }),
  senderAgent: one(companyAgents, {
    fields: [boardroomMessages.senderCompanyAgentId],
    references: [companyAgents.id],
  }),
  senderUser: one(users, { fields: [boardroomMessages.senderUserId], references: [users.id] }),
}));

export const boardroomProposalsRelations = relations(boardroomProposals, ({ one, many }) => ({
  session: one(boardroomSessions, {
    fields: [boardroomProposals.sessionId],
    references: [boardroomSessions.id],
  }),
  votes: many(boardroomVotes),
  decisions: many(boardroomDecisions),
}));

export const boardroomVotesRelations = relations(boardroomVotes, ({ one }) => ({
  session: one(boardroomSessions, {
    fields: [boardroomVotes.sessionId],
    references: [boardroomSessions.id],
  }),
  proposal: one(boardroomProposals, {
    fields: [boardroomVotes.proposalId],
    references: [boardroomProposals.id],
  }),
  companyAgent: one(companyAgents, {
    fields: [boardroomVotes.companyAgentId],
    references: [companyAgents.id],
  }),
}));

export const boardroomDecisionsRelations = relations(boardroomDecisions, ({ one }) => ({
  session: one(boardroomSessions, {
    fields: [boardroomDecisions.sessionId],
    references: [boardroomSessions.id],
  }),
  proposal: one(boardroomProposals, {
    fields: [boardroomDecisions.proposalId],
    references: [boardroomProposals.id],
  }),
  decidedBy: one(users, {
    fields: [boardroomDecisions.decidedByUserId],
    references: [users.id],
  }),
}));

export const companyMemoryRelations = relations(companyMemory, ({ one }) => ({
  company: one(companies, { fields: [companyMemory.companyId], references: [companies.id] }),
}));

export const agentMemoryRelations = relations(agentMemory, ({ one }) => ({
  company: one(companies, { fields: [agentMemory.companyId], references: [companies.id] }),
  companyAgent: one(companyAgents, {
    fields: [agentMemory.companyAgentId],
    references: [companyAgents.id],
  }),
  mission: one(missions, { fields: [agentMemory.missionId], references: [missions.id] }),
}));

export const missionMemoryRelations = relations(missionMemory, ({ one }) => ({
  company: one(companies, { fields: [missionMemory.companyId], references: [companies.id] }),
  mission: one(missions, { fields: [missionMemory.missionId], references: [missions.id] }),
}));

export const knowledgeSourcesRelations = relations(knowledgeSources, ({ one, many }) => ({
  company: one(companies, { fields: [knowledgeSources.companyId], references: [companies.id] }),
  documents: many(knowledgeDocuments),
}));

export const knowledgeDocumentsRelations = relations(knowledgeDocuments, ({ one, many }) => ({
  company: one(companies, { fields: [knowledgeDocuments.companyId], references: [companies.id] }),
  source: one(knowledgeSources, {
    fields: [knowledgeDocuments.sourceId],
    references: [knowledgeSources.id],
  }),
  chunks: many(knowledgeChunks),
}));

export const knowledgeChunksRelations = relations(knowledgeChunks, ({ one }) => ({
  document: one(knowledgeDocuments, {
    fields: [knowledgeChunks.documentId],
    references: [knowledgeDocuments.id],
  }),
}));

export const approvalRequestsRelations = relations(approvalRequests, ({ one, many }) => ({
  company: one(companies, { fields: [approvalRequests.companyId], references: [companies.id] }),
  mission: one(missions, { fields: [approvalRequests.missionId], references: [missions.id] }),
  task: one(tasks, { fields: [approvalRequests.taskId], references: [tasks.id] }),
  requestingAgent: one(companyAgents, {
    fields: [approvalRequests.requestingCompanyAgentId],
    references: [companyAgents.id],
  }),
  decisions: many(approvalDecisions),
  toolExecutions: many(toolExecutions),
}));

export const approvalDecisionsRelations = relations(approvalDecisions, ({ one }) => ({
  approval: one(approvalRequests, {
    fields: [approvalDecisions.approvalId],
    references: [approvalRequests.id],
  }),
  decidedBy: one(users, {
    fields: [approvalDecisions.decidedByUserId],
    references: [users.id],
  }),
}));

export const toolDefinitionsRelations = relations(toolDefinitions, ({ many }) => ({
  executions: many(toolExecutions),
}));

export const toolExecutionsRelations = relations(toolExecutions, ({ one }) => ({
  tool: one(toolDefinitions, { fields: [toolExecutions.toolId], references: [toolDefinitions.id] }),
  companyAgent: one(companyAgents, {
    fields: [toolExecutions.companyAgentId],
    references: [companyAgents.id],
  }),
  mission: one(missions, { fields: [toolExecutions.missionId], references: [missions.id] }),
  approval: one(approvalRequests, {
    fields: [toolExecutions.approvalId],
    references: [approvalRequests.id],
  }),
}));

export const onboardingSessionsRelations = relations(onboardingSessions, ({ one, many }) => ({
  company: one(companies, { fields: [onboardingSessions.companyId], references: [companies.id] }),
  user: one(users, { fields: [onboardingSessions.userId], references: [users.id] }),
  answers: many(onboardingAnswers),
  goals: many(companyGoals),
}));

export const onboardingAnswersRelations = relations(onboardingAnswers, ({ one }) => ({
  session: one(onboardingSessions, {
    fields: [onboardingAnswers.sessionId],
    references: [onboardingSessions.id],
  }),
  company: one(companies, { fields: [onboardingAnswers.companyId], references: [companies.id] }),
}));

export const companyGoalsRelations = relations(companyGoals, ({ one }) => ({
  company: one(companies, { fields: [companyGoals.companyId], references: [companies.id] }),
  sourceSession: one(onboardingSessions, {
    fields: [companyGoals.sourceSessionId],
    references: [onboardingSessions.id],
  }),
}));

export const productsRelations = relations(products, ({ one }) => ({
  company: one(companies, { fields: [products.companyId], references: [companies.id] }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  company: one(companies, { fields: [auditLogs.companyId], references: [companies.id] }),
  actorUser: one(users, { fields: [auditLogs.actorUserId], references: [users.id] }),
  actorAgent: one(companyAgents, {
    fields: [auditLogs.actorCompanyAgentId],
    references: [companyAgents.id],
  }),
}));
