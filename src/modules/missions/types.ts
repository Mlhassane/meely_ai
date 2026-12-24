export const MISSION_STATUSES = [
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
] as const;

export type MissionStatus = (typeof MISSION_STATUSES)[number];

export interface Mission {
  id: string;
  companyId: string;
  title: string;
  objective: string;
  status: MissionStatus;
  assignedAgentSlugs: readonly string[];
  createdAt: string;
}
