import type { AgentDefinition } from "./types";

export const AGENT_DEFINITIONS: readonly AgentDefinition[] = [
  {
    slug: "mira",
    name: "Mira",
    department: "marketing",
    role: "Marketing & Communication",
    responsibilities: [
      "Marketing strategy",
      "Brand positioning",
      "Content creation",
      "Social media planning",
      "Advertising strategy",
      "Campaign analysis",
    ],
  },
  {
    slug: "nadiya",
    name: "Nadiya",
    department: "finance",
    role: "Finance & Accounting",
    responsibilities: [
      "Invoice management",
      "Expense tracking",
      "Revenue tracking",
      "Financial reporting",
      "Budget analysis",
      "Cash-flow analysis",
    ],
  },
  {
    slug: "adam",
    name: "Adam",
    department: "sales",
    role: "Sales & Business Development",
    responsibilities: [
      "Prospect research",
      "Lead qualification",
      "Sales strategy",
      "Commercial proposals",
      "Customer follow-up",
      "Sales reporting",
    ],
  },
  {
    slug: "samir",
    name: "Samir",
    department: "operations",
    role: "Operations & Administration",
    responsibilities: [
      "Task organization",
      "Operational planning",
      "Document preparation",
      "Deadline tracking",
      "Project coordination",
      "Operational reporting",
    ],
  },
  {
    slug: "zeinab",
    name: "Zeinab",
    department: "operations",
    role: "Assistante de direction",
    responsibilities: [
      "Coordination de l’équipe",
      "Organisation des réunions et des priorités",
      "Suivi des tâches et des échéances",
      "Préparation de comptes rendus",
      "Centralisation des demandes du CEO",
      "Relance interne et signalement des blocages",
    ],
  },
];

export function getAgentBySlug(slug: string): AgentDefinition | undefined {
  return AGENT_DEFINITIONS.find((agent) => agent.slug === slug);
}
