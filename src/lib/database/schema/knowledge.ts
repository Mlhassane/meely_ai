import { integer, jsonb, pgEnum, pgTable, text, uniqueIndex, uuid, index, vector } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { users } from "./users";
import { timestamps } from "./shared";

export const knowledgeSourceKindEnum = pgEnum("knowledge_source_kind", [
  "document",
  "website",
  "business_record",
  "external",
]);

export const knowledgeDocumentStatusEnum = pgEnum("knowledge_document_status", [
  "PENDING",
  "INDEXED",
  "FAILED",
]);

/** Dimension du modèle d'embedding — à aligner sur le provider choisi (1536 = défaut usuel). */
export const EMBEDDING_DIMENSIONS = 1536;

export const knowledgeSources = pgTable(
  "knowledge_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    kind: knowledgeSourceKindEnum("kind").notNull(),
    name: text("name").notNull(),
    uri: text("uri"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (table) => [index("knowledge_sources_company_idx").on(table.companyId)],
);

export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => knowledgeSources.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    storageRef: text("storage_ref"),
    mimeType: text("mime_type"),
    status: knowledgeDocumentStatusEnum("status").notNull().default("PENDING"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (table) => [
    index("knowledge_documents_company_idx").on(table.companyId),
    index("knowledge_documents_source_idx").on(table.sourceId),
  ],
);

/**
 * Fragments indexés pour la recherche vectorielle (pgvector).
 * TODO : index HNSW/IVFFlat sur `embedding` une fois le modèle d'embedding figé.
 */
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("knowledge_chunks_document_index_idx").on(table.documentId, table.chunkIndex),
    index("knowledge_chunks_company_idx").on(table.companyId),
  ],
);

/**
 * Faits d'entreprise énoncés par le CEO en conversation (montants, décisions,
 * contraintes…). Source de vérité partagée par tous les agents, prioritaire
 * sur le profil d'onboarding en cas de mise à jour. Une clé = un fait courant ;
 * la valeur est écrasée lors d'une nouvelle mention.
 */
export const knowledgeFacts = pgTable(
  "knowledge_facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    value: text("value").notNull(),
    source: text("source").notNull().default("conversation"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("knowledge_facts_company_key_idx").on(table.companyId, table.key),
    index("knowledge_facts_company_idx").on(table.companyId),
  ],
);
