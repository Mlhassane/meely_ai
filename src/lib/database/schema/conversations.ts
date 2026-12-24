import { integer, pgEnum, pgTable, text, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { companyAgents } from "./agents";
import { users } from "./users";
import { createdOnly, timestamps } from "./shared";

export const participantKindEnum = pgEnum("participant_kind", ["user", "agent"]);
export const senderKindEnum = pgEnum("sender_kind", ["user", "agent", "system"]);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    title: text("title"),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [index("conversations_company_idx").on(table.companyId)],
);

/** Participants humains (user_id) et IA (company_agent_id) d'une conversation. */
export const conversationParticipants = pgTable(
  "conversation_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    kind: participantKindEnum("kind").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    companyAgentId: uuid("company_agent_id").references(() => companyAgents.id, {
      onDelete: "cascade",
    }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("conversation_participants_user_idx").on(table.conversationId, table.userId),
    uniqueIndex("conversation_participants_agent_idx").on(table.conversationId, table.companyAgentId),
    index("conversation_participants_company_idx").on(table.companyId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderKind: senderKindEnum("sender_kind").notNull(),
    senderUserId: uuid("sender_user_id").references(() => users.id, { onDelete: "set null" }),
    senderCompanyAgentId: uuid("sender_company_agent_id").references(() => companyAgents.id, {
      onDelete: "set null",
    }),
    content: text("content").notNull(),
    ...createdOnly(),
  },
  (table) => [
    index("messages_company_idx").on(table.companyId),
    index("messages_conversation_idx").on(table.conversationId),
  ],
);

export const messageAttachments = pgTable(
  "message_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type"),
    storageKey: text("storage_key").notNull(),
    sizeBytes: integer("size_bytes"),
    ...createdOnly(),
  },
  (table) => [index("message_attachments_company_idx").on(table.companyId)],
);
