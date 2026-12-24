export type BoardroomSessionStatus =
  | "DRAFT"
  | "ANALYZING"
  | "DISCUSSING"
  | "AWAITING_CEO_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export interface BoardroomSession {
  id: string;
  companyId: string;
  idea: string;
  status: BoardroomSessionStatus;
  participantSlugs: readonly string[];
  createdAt: string;
}
