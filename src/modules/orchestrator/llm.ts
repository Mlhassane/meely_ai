import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import {
  QUESTION_SEQUENCE,
  questionText,
  type QuestionDef,
  type QuestionKey,
} from "./onboarding";

/**
 * Couche LLM de l'Orchestrateur pour l'onboarding.
 * Deux rôles : (1) extraire les faits structurés d'une réponse libre,
 * (2) formuler la réplique suivante en langage naturel.
 * Tout échec (pas de clé, timeout, JSON invalide) retourne null :
 * l'appelant retombe sur l'extraction déterministe et les templates.
 * Aucun fait inventé : l'extraction ne reprend que ce que l'entrepreneur a dit.
 */
export interface OnboardingExtraction {
  activity?: string;
  description?: string;
  foundedYear?: number;
  category?: string;
  goalTitle?: string;
  products?: { name: string; description?: string; priceAmount?: string; currency?: string }[];
}

interface LlmContext {
  companyName?: string | null;
  challengeLabel?: string | null;
  category?: string | null;
}

const QUESTION_LABELS: Record<QuestionKey, string> = {
  welcome_activity: "Que fait votre entreprise ?",
  company_name: "Comment s'appelle votre entreprise ?",
  sector: "Dans quel secteur travaillez-vous ?",
  offer: "Quels produits ou services proposez-vous ?",
  location: "Où exercez-vous votre activité ?",
  founded: "Depuis quand existe-t-elle ?",
  team_size: "Combien de personnes travaillent avec vous ?",
  challenge: "Quel est votre plus grand défi ?",
  challenge_detail: "Précisions sur ce défi",
  team_config: "Configuration de l'équipe IA",
  review: "Vérification des informations",
};

function asCleanString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

export async function extractOnboardingFields(
  questionKey: QuestionKey,
  answerText: string,
  ctx: LlmContext = {},
): Promise<OnboardingExtraction | null> {
  if (!isLlmConfigured()) return null;
  try {
    const raw = await completeJson(getProvider(), [
      {
        role: "system",
        content:
          "Tu extrais des informations structurées depuis la réponse d'un entrepreneur à une question d'onboarding. " +
          "Réponds UNIQUEMENT avec un objet JSON. N'invente rien : ne remplis un champ que s'il est explicitement présent dans la réponse, sinon null. " +
          'Champs possibles : activity (secteur, string), description (résumé fidèle en une phrase, string), foundedYear (année entière ou null), ' +
          'category (une seule valeur parmi acquisition, sales, finance, operations, visibility, other), goalTitle (titre court du défi exprimé, string), ' +
          "products (tableau de {name, description?, priceAmount?, currency?} uniquement si des produits/services nommés sont cités).",
      },
      {
        role: "user",
        content:
          `Question posée : « ${QUESTION_LABELS[questionKey]} »\n` +
          (ctx.companyName ? `Entreprise connue : ${ctx.companyName}\n` : "") +
          `Réponse de l'entrepreneur : « ${answerText} »`,
      },
    ]);
    if (typeof raw !== "object" || raw === null) return null;
    const data = raw as Record<string, unknown>;

    const extraction: OnboardingExtraction = {};
    const activity = asCleanString(data.activity, 200);
    if (activity) extraction.activity = activity;
    const description = asCleanString(data.description, 600);
    if (description) extraction.description = description;
    const goalTitle = asCleanString(data.goalTitle, 160);
    if (goalTitle) extraction.goalTitle = goalTitle;
    const category = asCleanString(data.category, 40);
    if (category && ["acquisition", "sales", "finance", "operations", "visibility", "other"].includes(category)) {
      extraction.category = category;
    }
    if (typeof data.foundedYear === "number" && Number.isInteger(data.foundedYear)) {
      const year = data.foundedYear;
      if (year >= 1900 && year <= new Date().getFullYear() + 1) extraction.foundedYear = year;
    }
    if (Array.isArray(data.products)) {
      const products = data.products
        .slice(0, 8)
        .map((item) => {
          if (typeof item !== "object" || item === null) return null;
          const product = item as Record<string, unknown>;
          const name = asCleanString(product.name, 200);
          if (!name) return null;
          const price = asCleanString(product.priceAmount, 20);
          return {
            name,
            description: asCleanString(product.description, 500),
            priceAmount: price && /^\d+(\.\d{1,2})?$/.test(price) ? price : undefined,
            currency: asCleanString(product.currency, 3)?.toUpperCase(),
          };
        })
        .filter((product): product is NonNullable<typeof product> => product !== null);
      if (products.length > 0) extraction.products = products;
    }
    return extraction;
  } catch {
    return null;
  }
}

export async function generateOrchestratorReply(input: {
  answeredKey: QuestionKey;
  answerText: string;
  nextDef: QuestionDef | null;
  ctx?: LlmContext;
}): Promise<string | null> {
  if (!isLlmConfigured() || !input.nextDef) return null;
  try {
    const ctx = input.ctx ?? {};
    const nextTemplate = questionText(input.nextDef.key, {
      companyName: ctx.companyName ?? null,
      challengeLabel: ctx.challengeLabel ?? null,
      category: ctx.category ?? null,
    });
    const text = await getProvider().complete(
      [
        {
          role: "system",
          content:
            "Tu es l'Orchestrateur de Meely : le directeur des opérations qui accueille l'entrepreneur et constitue son équipe IA. " +
            "Tu réponds en français, ton professionnel et chaleureux, 2 à 4 phrases maximum. " +
            "Commence par accuser réception de façon personnalisée et brève (sans répéter la réponse mot pour mot), " +
            "puis pose exactement la prochaine question fournie (tu peux l'adapter naturellement, sans changer son sens). " +
            "N'invente aucun fait sur l'entreprise au-delà de ce qui a été dit.",
        },
        {
          role: "user",
          content:
            `Dernière réponse de l'entrepreneur (à « ${QUESTION_LABELS[input.answeredKey]} ») : « ${input.answerText} »\n` +
            `Prochaine question à poser : « ${nextTemplate} »`,
        },
      ],
      { temperature: 0.5, maxTokens: 300 },
    );
    const cleaned = text.trim();
    return cleaned ? cleaned.slice(0, 2000) : null;
  } catch {
    return null;
  }
}

export function findQuestionDef(key: QuestionKey): QuestionDef | undefined {
  return QUESTION_SEQUENCE.find((def) => def.key === key);
}
