export type Department = "marketing" | "finance" | "sales" | "operations";

export interface AgentDefinition {
  slug: string;
  name: string;
  department: Department;
  role: string;
  responsibilities: readonly string[];
}

export type AgentMessageType =
  | "REQUEST_INFORMATION"
  | "REQUEST_ANALYSIS"
  | "SHARE_FINDING"
  | "REQUEST_REVIEW"
  | "CHALLENGE_PROPOSAL"
  | "SUBMIT_DELIVERABLE"
  | "REPORT_BLOCKER"
  | "REQUEST_APPROVAL";

export interface AgentMessage {
  senderSlug: string;
  recipientSlug: string;
  companyId: string;
  missionId?: string;
  type: AgentMessageType;
  content: string;
  evidence?: readonly string[];
  correlationId: string;
  createdAt: string;
}
