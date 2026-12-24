export type ApprovalStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "EXECUTED"
  | "FAILED";

export interface ApprovalRequest {
  id: string;
  companyId: string;
  missionId?: string;
  requestingAgentSlug: string;
  action: string;
  requiredPermission: string;
  approverUserId?: string;
  status: ApprovalStatus;
  executionResult?: string;
  createdAt: string;
}
