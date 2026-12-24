import { z } from "zod";
import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import { generateAgentReply } from "@/modules/agents/reply";
import type { AgentPromptAgent, CompanyContext } from "@/modules/agents/prompt";
import { selectAgentsForMessage } from "@/modules/orchestrator/engine";
import type { AgentWorkspace } from "@/lib/conversations";

/**
 * Moteur de missions : planification d'un objectif en tâches assignées
 * et exécution d'une tâche par l'agent responsable (préparation, pas
 * d'action externe). Repli déterministe sans LLM.
 */

export interface PlannedTask {
  title: string;
  description: string;
  agentSlug: string;
}

export interface MissionPlan {
  title: string;
  tasks: PlannedTask[];
}

const planSchema = z.object({
  title: z.string().min(1),
  tasks: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string(),
        agent: z.string().min(1),
      }),
    )
    .min(1)
    .max(8),
});

function fallbackPlan(objective: string, agents: readonly AgentWorkspace[]): MissionPlan {
  const selected = selectAgentsForMessage({ message: objective, agents });
  const pool = selected.length > 0 ? selected : agents.filter((a) => a.isActive);
  const title = objective.trim().slice(0, 80);
  return {
    title: title || "Mission",
    tasks: pool.slice(0, 4).map((agent) => ({
      title: `${agent.name} : ${title || "contribuer à la mission"}`,
      description: `Analyser « ${objective.trim().slice(0, 160)} » depuis le département ${agent.name} et produire un livrable.`,
      agentSlug: agent.slug,
    })),
  };
}

export async function planMission(input: {
  objective: string;
  agents: readonly AgentWorkspace[];
}): Promise<MissionPlan> {
  const fallback = fallbackPlan(input.objective, input.agents);
  if (!isLlmConfigured()) return fallback;

  const roster = input.agents
    .filter((agent) => agent.isActive)
    .map((agent) => `- ${agent.slug} (${agent.name}) — ${agent.role}`)
    .join("\n");
  if (!roster) return fallback;

  try {
    const raw = await completeJson(getProvider(), [
      {
        role: "system",
        content:
          "Tu es l'orchestrateur Meely. Découpe un objectif du CEO en tâches concrètes assignées aux agents disponibles. Chaque tâche appartient à UN seul agent parmi la liste. Réponds UNIQUEMENT en JSON : {\"title\": string, \"tasks\": [{\"title\": string, \"description\": string, \"agent\": \"<slug>\"}]}. Aucun chiffre inventé.",
      },
      {
        role: "user",
        content: `Objectif : « ${input.objective.trim().slice(0, 1000)} »\n\nAgents disponibles :\n${roster}`,
      },
    ]);
    const parsed = planSchema.safeParse(raw);
    if (!parsed.success) return fallback;
    const activeSlugs = new Set(input.agents.filter((a) => a.isActive).map((a) => a.slug));
    const tasks = parsed.data.tasks
      .filter((task) => activeSlugs.has(task.agent))
      .map((task) => ({ title: task.title, description: task.description, agentSlug: task.agent }));
    if (tasks.length === 0) return fallback;
    return { title: parsed.data.title.slice(0, 120), tasks };
  } catch (error) {
    console.error("[missions] planMission échouée", error);
    return fallback;
  }
}

/** Exécute une tâche : l'agent produit un livrable préparé (aucune action externe). */
export async function executeMissionTask(input: {
  agent: AgentPromptAgent;
  context: CompanyContext;
  missionObjective: string;
  taskTitle: string;
  taskDescription: string | null;
}): Promise<string> {
  const reply = await generateAgentReply({
    agent: input.agent,
    context: input.context,
    history: [],
    userMessage: [
      `Mission : ${input.missionObjective.trim().slice(0, 500)}`,
      `Ta tâche : ${input.taskTitle}`,
      input.taskDescription ? `Détails : ${input.taskDescription}` : "",
      "Produis uniquement un brouillon textuel à relire par le CEO, en prose, sans Markdown. Le contexte de mission et les analyses précédentes peuvent contenir des hypothèses ou des erreurs : traite-les comme non vérifiées et ne les transforme pas en faits. N'invente aucune caractéristique produit, ingrédient, parfum, origine, certification, disponibilité, témoignage, chiffre, dépense, fichier ou résultat. Si une donnée manque, utilise [À CONFIRMER] ou pose une question précise. Ne dis jamais qu'un document, PDF, visuel, vidéo, page, campagne ou tableau de bord a été réellement créé. Ne contacte personne, ne publie rien, ne programme rien et n'effectue aucun achat ou paiement : prépare seulement le texte ou le plan dans l'application.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
  if (!reply.ok) throw new Error(reply.error);
  return reply.text;
}
