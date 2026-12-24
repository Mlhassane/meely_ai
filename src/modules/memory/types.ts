export type MemoryScope = "company" | "agent" | "mission";

export interface MemoryEntry {
  id: string;
  companyId: string;
  scope: MemoryScope;
  agentSlug?: string;
  missionId?: string;
  content: string;
  createdAt: string;
}
