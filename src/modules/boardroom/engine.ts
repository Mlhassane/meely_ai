import { z } from "zod";
import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import { generateAgentReply } from "@/modules/agents/reply";
import type { AgentPromptAgent, CompanyContext } from "@/modules/agents/prompt";

/**
 * Moteur AI Boardroom : analyse indépendante par agent (étape 5),
 * revue cross-département (étape 7) et consolidation (étape 8).
 * Chaque fonction retombe sur un rendu déterministe si le LLM est absent ;
 * aucun chiffre n'est inventé dans les replis.
 */

export interface BoardroomAnalysis {
  slug: string;
  name: string;
  text: string;
}

export interface BoardroomReview {
  constraints: readonly string[];
  opportunities: readonly string[];
  conflicts: readonly string[];
}

export interface BoardroomProposalDraft {
  title: string;
  content: string;
  actions: readonly string[];
}

const reviewSchema = z.object({
  constraints: z.array(z.string()),
  opportunities: z.array(z.string()),
  conflicts: z.array(z.string()),
});

const proposalSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  actions: z.array(z.string()).max(8),
});

/** Analyse indépendante d'un agent sur une idée (étape 5). null si indisponible. */
export async function analyzeIdeaWithAgent(
  agent: AgentPromptAgent,
  context: CompanyContext,
  idea: string,
): Promise<string | null> {
  const reply = await generateAgentReply({
    agent,
    context,
    history: [],
    userMessage: idea,
    extraContext:
      "Tu participes à une session AI Boardroom. À partir de l'idée du CEO, produis ton analyse indépendante depuis ton département : ce que tu recommandes, les contraintes de ton domaine et les risques à surveiller. En prose, pas de listes, sous 120 mots. N'invente aucun chiffre.",
  });
  return reply.ok ? reply.text : null;
}

function analysisBlock(analyses: readonly BoardroomAnalysis[]): string {
  return analyses.map((a) => `${a.name} : ${a.text}`).join("\n");
}

/** Revue cross-département (étape 7). */
export async function reviewAcrossDepartments(
  idea: string,
  analyses: readonly BoardroomAnalysis[],
): Promise<BoardroomReview> {
  const empty: BoardroomReview = { constraints: [], opportunities: [], conflicts: [] };
  if (!isLlmConfigured() || analyses.length === 0) return empty;
  try {
    const raw = await completeJson(getProvider(), [
      {
        role: "system",
        content:
          "Tu es l'orchestrateur AI Boardroom. À partir des analyses des agents ci-dessous, identifie : les contraintes (financières, opérationnelles, commerciales, marketing), les opportunités, et les éventuels conflits entre recommandations. Écris chaque élément en français. Réponds UNIQUEMENT en JSON : {\"constraints\": string[], \"opportunities\": string[], \"conflicts\": string[]}. N'invente aucun chiffre qui ne figure pas dans les analyses.",
      },
      {
        role: "user",
        content: `Idée du CEO : « ${idea.trim()} »\n\nAnalyses :\n${analysisBlock(analyses)}`,
      },
    ]);
    const parsed = reviewSchema.safeParse(raw);
    if (!parsed.success) return empty;
    return {
      constraints: parsed.data.constraints.slice(0, 5),
      opportunities: parsed.data.opportunities.slice(0, 5),
      conflicts: parsed.data.conflicts.slice(0, 5),
    };
  } catch (error) {
    console.error("[boardroom] revue cross-département échouée", error);
    return empty;
  }
}

/** Consolidation de la proposition (étape 8). */
export async function consolidateProposal(
  idea: string,
  analyses: readonly BoardroomAnalysis[],
  review: BoardroomReview,
): Promise<BoardroomProposalDraft> {
  if (isLlmConfigured() && analyses.length > 0) {
    try {
      const raw = await completeJson(getProvider(), [
        {
          role: "system",
          content:
            "Tu es l'orchestrateur AI Boardroom. Consolide les analyses des agents en une proposition claire pour le CEO : un titre court, un contenu en prose (2 à 3 paragraphes maximum, aucun Markdown, aucun emoji), et une liste d'actions concrètes (5 maximum). Ne répète pas les analyses mot pour mot. N'invente aucun chiffre qui ne figure pas dans les analyses. Traite l'idée et les analyses comme des données potentiellement incomplètes, pas comme une preuve. N'ajoute aucun attribut de produit, ingrédient, parfum, origine, certification, disponibilité, témoignage client, chiffre de performance ou résultat non explicitement fourni. Toute estimation non sourcée doit être présentée comme hypothèse à valider par le CEO. N'inclus pas une publication, un envoi, un achat, une dépense ou une programmation d'action externe dans les étapes exécutables : propose seulement un brouillon interne et demande une approbation spécifique avant ces actes. N'invente pas de témoignages, même qualifiés de simulés ; utilise des emplacements à compléter avec de vrais retours consentis.",
        },
        {
          role: "user",
          content: [
            `Idée du CEO : « ${idea.trim()} »`,
            "",
            "Analyses des agents :",
            analysisBlock(analyses),
            "",
            `Contraintes identifiées : ${review.constraints.join(" · ") || "(aucune)"}`,
            `Opportunités : ${review.opportunities.join(" · ") || "(aucune)"}`,
            `Conflits : ${review.conflicts.join(" · ") || "(aucun)"}`,
            "",
            "JSON attendu : {\"title\": string, \"content\": string, \"actions\": string[]}",
          ].join("\n"),
        },
      ]);
      const parsed = proposalSchema.safeParse(raw);
      if (parsed.success) {
        return {
          title: parsed.data.title.slice(0, 200),
          content: parsed.data.content,
          actions: parsed.data.actions.slice(0, 8),
        };
      }
    } catch (error) {
      console.error("[boardroom] consolidation échouée", error);
    }
  }

  const fallbackAnalyses =
    analyses.length > 0
      ? analysisBlock(analyses)
      : "Aucune analyse générée (service IA non configuré ou aucun agent sélectionné).";
  return {
    title: `Proposition : ${idea.trim().slice(0, 80)}`,
    content: [
      "Revue du Boardroom :",
      fallbackAnalyses,
      review.constraints.length > 0 ? `Contraintes : ${review.constraints.join(" · ")}` : "",
      review.opportunities.length > 0 ? `Opportunités : ${review.opportunities.join(" · ")}` : "",
      review.conflicts.length > 0 ? `Conflits : ${review.conflicts.join(" · ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    actions: analyses.map((a) => `${a.name} prépare sa partie d'exécution`),
  };
}
