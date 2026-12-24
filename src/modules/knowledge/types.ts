export type KnowledgeSourceKind = "document" | "business_record" | "decision" | "external";

export interface KnowledgeDocument {
  id: string;
  companyId: string;
  title: string;
  sourceKind: KnowledgeSourceKind;
  sourceRef?: string;
  createdAt: string;
}

export interface KnowledgeFact {
  id: string;
  companyId: string;
  documentId?: string;
  /** Fait vérifié uniquement : jamais une hypothèse silencieuse (agent.md §7). */
  statement: string;
  createdAt: string;
}
