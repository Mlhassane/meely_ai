import { z } from "zod";
import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import type { AgentWorkspace } from "@/lib/conversations";
import type { OrchestrationStep } from "./types";

/**
 * Moteur de l'Orchestrateur : à partir d'un message du CEO,
 * sélectionne les agents concernés et produit un plan structuré
 * (objectif, agents requis, étapes, recommandation).
 * Pas d'invention : les agents sélectionnés sont ceux du message,
 * du catalogue, ou de la réponse LLM validée.
 */

const planSchema = z.object({
  objective: z.string().min(1),
  requiredAgents: z.array(z.string()).min(1),
  plan: z.array(z.string().min(1)).min(1).max(5),
  recommendation: z.string().min(1),
  needsClarification: z.boolean(),
});

const KEYWORD_AGENTS: Record<string, readonly string[]> = {
  trésorerie: ["nadiya"],
  solde: ["nadiya"],
  facture: ["nadiya"],
  budget: ["nadiya"],
  cash: ["nadiya"],
  campagne: ["mira"],
  pub: ["mira"],
  publicité: ["mira"],
  marketing: ["mira"],
  contenu: ["mira"],
  réseaux: ["mira"],
  prospect: ["adam"],
  pipeline: ["adam"],
  vente: ["adam"],
  commercial: ["adam"],
  tâche: ["samir"],
  deadline: ["samir"],
  planning: ["samir"],
  opération: ["samir"],
  process: ["samir"],
};

const STEP_ORDER: OrchestrationStep[] = [
  "INTENT_UNDERSTANDING",
  "CONTEXT_RETRIEVAL",
  "AGENT_SELECTION",
  "PLANNING",
  "BOARDROOM_COORDINATION",
  "DECISION_CONSOLIDATION",
];

export interface OrchestrationPlan {
  objective: string;
  requiredAgents: readonly string[];
  plan: readonly string[];
  recommendation: string;
  needsClarification: boolean;
  steps: readonly OrchestrationStep[];
}

export interface OrchestrationInput {
  message: string;
  agents: readonly AgentWorkspace[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeyword(lowerMessage: string, keyword: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(keyword)}[sx]?(?![\\p{L}\\p{N}])`, "u");
  return pattern.test(lowerMessage);
}

export function selectAgentsForMessage(input: OrchestrationInput): AgentWorkspace[] {
  const { message, agents } = input;
  const lower = message.toLowerCase();
  const slugs = new Set<string>();
  for (const [keyword, agentSlugs] of Object.entries(KEYWORD_AGENTS)) {
    if (matchesKeyword(lower, keyword)) {
      for (const slug of agentSlugs) slugs.add(slug);
    }
  }
  for (const agent of agents) {
    if (!agent.isActive) continue;
    if (matchesKeyword(lower, agent.slug.toLowerCase()) || matchesKeyword(lower, agent.name.toLowerCase())) {
      slugs.add(agent.slug);
    }
  }
  return agents.filter((agent) => agent.isActive && slugs.has(agent.slug));
}

export function buildOrchestrationPlan(input: OrchestrationInput): OrchestrationPlan {
  const selected = selectAgentsForMessage(input);
  const objective = input.message.trim();
  const selectedNames = selected.map((a) => a.name).join(", ");
  return {
    objective,
    requiredAgents: selected.map((agent) => agent.slug),
    plan: [
      "Comprendre l'objectif exprimé par le CEO",
      "Retrouver le contexte de l'entreprise",
      `Sélectionner les agents concernés (${selectedNames || "aucun"})`,
      "Proposer un plan d'action",
      "Consolider la recommandation pour le CEO",
    ],
    recommendation:
      selected.length > 0
        ? `Agents mobilisés : ${selectedNames}.`
        : "Aucun agent sélectionné pour le moment : reformule la demande avec des mots-clés métier (ex. trésorerie, campagne, prospects, tâches).",
    needsClarification: selected.length === 0,
    steps: STEP_ORDER,
  };
}

export async function planOrchestration(input: OrchestrationInput): Promise<OrchestrationPlan> {
  const activeAgents = input.agents.filter((agent) => agent.isActive);
  const activeSlugs = new Set(activeAgents.map((agent) => agent.slug));
  if (!isLlmConfigured() || activeAgents.length === 0) return buildOrchestrationPlan(input);

  const roster = activeAgents
    .map((agent) => `- ${agent.slug} (${agent.name}) — ${agent.role}`)
    .join("\n");

  try {
    const raw = await completeJson(getProvider(), [
      {
        role: "system",
        content: [
          "Tu es l'Orchestrateur de Meely.",
          "Tu transformes un message du CEO en un plan structuré d'orchestration : objectif, agents requis (uniquement parmi la liste fournie), étapes de plan, recommandation, et besoin de clarification.",
          "Ne invente jamais d'agent : chaque agent requis doit être présent dans la liste fournie.",
          "Réponds UNIQUEMENT avec un objet JSON valide.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          `Message du CEO : « ${input.message.trim()} »`,
          "",
          "Agents disponibles :",
          roster,
          "",
          "JSON attendu : {\"objective\": string, \"requiredAgents\": string[], \"plan\": string[], \"recommendation\": string, \"needsClarification\": boolean}",
        ].join("\n"),
      },
    ]);
    const parsed = planSchema.safeParse(raw);
    if (!parsed.success) return buildOrchestrationPlan(input);
    const data = parsed.data;
    const required = [...new Set(data.requiredAgents.filter((slug) => activeSlugs.has(slug)))];
    if (required.length === 0) return buildOrchestrationPlan(input);
    return {
      objective: data.objective,
      requiredAgents: required,
      plan: data.plan.slice(0, 5),
      recommendation: data.recommendation,
      needsClarification: data.needsClarification,
      steps: STEP_ORDER,
    };
  } catch (error) {
    console.error("[orchestrator] planOrchestration échouée", error);
    return buildOrchestrationPlan(input);
  }
}
