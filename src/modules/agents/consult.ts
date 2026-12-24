import { z } from "zod";
import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import type { ChatMessage } from "@/lib/ai/types";
import type { AgentWorkspace } from "@/lib/conversations";
import { DEPARTMENT_LABELS, type AgentPromptAgent } from "./prompt";

export interface ConsultDecision {
  target: AgentWorkspace;
  question: string;
}

const decisionSchema = z.object({
  ask: z.boolean(),
  agent: z.string().optional(),
  question: z.string().optional(),
});

/**
 * Détecte une demande explicite du CEO de consulter un collègue
 * (« demande à Nadiya… », « vois avec la comptable… ») et formule la question.
 * Renvoie null si ce n'est pas le cas ; ne lève jamais d'exception.
 */
export async function decideConsultation(input: {
  agent: AgentPromptAgent;
  colleagues: readonly AgentWorkspace[];
  userMessage: string;
}): Promise<ConsultDecision | null> {
  const colleagues = input.colleagues.filter(
    (colleague) => colleague.slug !== input.agent.slug && colleague.isActive,
  );
  if (!isLlmConfigured() || colleagues.length === 0) return null;

  const roster = colleagues
    .map(
      (colleague) =>
        `- ${colleague.name} (slug: ${colleague.slug}) — ${DEPARTMENT_LABELS[colleague.department]}`,
    )
    .join("\n");

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: [
        `Tu analyses un message du CEO adressé à ${input.agent.name} (${DEPARTMENT_LABELS[input.agent.department]}).`,
        `Collègues disponibles :\n${roster}`,
        "",
        "Détermine si le CEO demande explicitement de consulter, interroger ou transmettre une question à un collègue. Uniquement si le message contient un marqueur de consultation ('demande à', 'regarde avec', 'interroge', 'peux demander', 'contacte'). Si le message contient plutôt un mot de rôle seul (comptable, Adam, les ventes…), le CEO parle à l'agent actuel, pas à un collègue. Le collègue peut alors être désigné par son prénom ou son rôle : comptable / comptabilité / finance / trésorerie / factures → finance ; commercial / ventes / prospects / clients → sales ; marketing / contenus / réseaux sociaux → marketing ; opérations / tâches / planning / administratif → operations.",
        "Réponds uniquement en JSON : {\"ask\": boolean, \"agent\": \"<slug>\", \"question\": \"<question précise en français>\"}.",
        "Règles :",
        "- ask=true uniquement pour une demande explicite de consultation d'un collègue, même formulée sans prénom (marqueur du type « demande à… », « regarde avec… »). Un mot de rôle seul ne suffit pas.",
        "- La question doit être autonome, précise, et ne jamais inventer de chiffre ni de donnée.",
        "- Si aucune consultation n'est demandée, réponds {\"ask\": false}.",
        "Exemples :",
        "- « demande à la comptable » → {\"ask\": true, \"agent\": \"nadiya\", \"question\": \"Quel est le solde de trésorerie disponible et quelles dépenses sont engagées ce mois-ci ?\"}",
        "- « tu peux voir avec Adam pour les prospects ? » → {\"ask\": true, \"agent\": \"adam\", \"question\": \"Quel est l'état actuel du pipeline de prospects et quelles actions sont en cours ?\"}",
        "- « prépare moi une campagne » → {\"ask\": false}",
      ].join("\n"),
    },
    { role: "user", content: input.userMessage },
  ];

  try {
    const raw = await completeJson(getProvider(), messages);
    const parsed = decisionSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.ask) return null;

    const target = colleagues.find((colleague) => colleague.slug === parsed.data.agent);
    const question = parsed.data.question?.trim();
    if (!target || !question) return null;

    return { target, question };
  } catch (error) {
    console.error("[agents] décision de consultation échouée", error);
    return null;
  }
}
