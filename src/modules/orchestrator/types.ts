export type OrchestrationStep =
  | "INTENT_UNDERSTANDING"
  | "CONTEXT_RETRIEVAL"
  | "AGENT_SELECTION"
  | "PLANNING"
  | "BOARDROOM_COORDINATION"
  | "DECISION_CONSOLIDATION";

export interface OrchestratorRequest {
  companyId: string;
  userId: string;
  objective: string;
  requestedAgentSlugs?: readonly string[];
}
