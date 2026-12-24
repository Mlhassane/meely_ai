export const BOARDROOM_STEPS = [
  "Idea Submission",
  "Intent Analysis",
  "Company Context Retrieval",
  "Agent Selection",
  "Independent Analysis",
  "Internal Discussion",
  "Cross-Department Review",
  "Proposal Consolidation",
  "CEO Review",
  "Execution Planning",
] as const;

export type BoardroomStep = (typeof BOARDROOM_STEPS)[number];
