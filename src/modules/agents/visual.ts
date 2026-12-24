import type { Department } from "./types";

/** Identité visuelle et libellés partagés des quatre agents (UI uniquement). */
export const AGENT_COLORS: Record<string, string> = {
  mira: "#7c5cff",
  nadiya: "#149a6c",
  adam: "#2b6cb0",
  samir: "#b7791f",
  zeinab: "#d9468f",
};

export const AGENT_DEPARTMENT_LABELS: Record<Department, string> = {
  marketing: "Marketing & Communication",
  finance: "Finance & Comptabilité",
  sales: "Ventes & Développement",
  operations: "Opérations & Administration",
};

export function agentAccent(slug: string): string {
  return AGENT_COLORS[slug] ?? "#52525b";
}

export function agentInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}
