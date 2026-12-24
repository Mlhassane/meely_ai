/**
 * Moteur de conversation d'onboarding de l'Orchestrateur (déterministe, sans LLM pour l'instant).
 * Même interface demain avec un LLM : questions séquencées, extraction structurée, jamais d'invention.
 */

export type QuestionKey =
  | "welcome_activity"
  | "company_name"
  | "sector"
  | "offer"
  | "location"
  | "founded"
  | "team_size"
  | "challenge"
  | "challenge_detail"
  | "team_config"
  | "review";

export type QuestionKind = "text" | "challenge" | "team" | "review";

export interface QuestionDef {
  key: QuestionKey;
  stage: number;
  kind: QuestionKind;
  skippable: boolean;
  placeholder: string;
}

export const STAGE_TITLES = [
  "Bienvenue",
  "Découverte",
  "Objectifs",
  "Équipe IA",
  "Vérification",
  "Votre entreprise",
] as const;

export const QUESTION_SEQUENCE: readonly QuestionDef[] = [
  {
    key: "welcome_activity",
    stage: 1,
    kind: "text",
    skippable: true,
    placeholder: "Ex. Je vends des meubles design en ligne…",
  },
  {
    key: "company_name",
    stage: 2,
    kind: "text",
    skippable: false,
    placeholder: "Le nom de votre entreprise",
  },
  {
    key: "sector",
    stage: 2,
    kind: "text",
    skippable: true,
    placeholder: "Ex. Mobilier / décoration",
  },
  {
    key: "offer",
    stage: 2,
    kind: "text",
    skippable: true,
    placeholder: "Ex. Chaises et tables en chêne massif, livraison 10 jours…",
  },
  {
    key: "location",
    stage: 2,
    kind: "text",
    skippable: true,
    placeholder: "Ex. Lyon et vente en ligne partout en France",
  },
  {
    key: "founded",
    stage: 2,
    kind: "text",
    skippable: true,
    placeholder: "Ex. 2021",
  },
  {
    key: "team_size",
    stage: 2,
    kind: "text",
    skippable: true,
    placeholder: "Ex. 3 personnes",
  },
  {
    key: "challenge",
    stage: 3,
    kind: "challenge",
    skippable: true,
    placeholder: "Ou décrivez votre défi avec vos mots…",
  },
  {
    key: "challenge_detail",
    stage: 3,
    kind: "text",
    skippable: true,
    placeholder: "Quelques précisions…",
  },
  {
    key: "team_config",
    stage: 4,
    kind: "team",
    skippable: false,
    placeholder: "",
  },
  {
    key: "review",
    stage: 5,
    kind: "review",
    skippable: false,
    placeholder: "",
  },
];

export const CHALLENGE_OPTIONS = [
  { label: "Trouver davantage de clients", category: "acquisition" },
  { label: "Augmenter les ventes", category: "sales" },
  { label: "Mieux gérer les finances", category: "finance" },
  { label: "Organiser les opérations", category: "operations" },
  { label: "Développer la visibilité", category: "visibility" },
  { label: "Autre chose", category: "other" },
] as const;

export function categoryForChallenge(text: string): string {
  const normalized = text.toLowerCase();
  for (const option of CHALLENGE_OPTIONS) {
    if (normalized === option.label.toLowerCase()) return option.category;
  }
  if (/client|prospect|acqui/.test(normalized)) return "acquisition";
  if (/vente|chiffre|commande/.test(normalized)) return "sales";
  if (/financ|argent|trésorerie|budget|facture/.test(normalized)) return "finance";
  if (/organis|opération|processus|temps/.test(normalized)) return "operations";
  if (/visibilité|marketing|image|réseaux/.test(normalized)) return "visibility";
  return "other";
}

export function parseFoundedYear(text: string): number | null {
  const match = text.match(/\b(19|20)\d{2}\b/);
  return match ? Number.parseInt(match[0], 10) : null;
}

/** Découpe une réponse libre en noms de produits (analyse à vérifier par l'utilisateur en revue). */
export function splitOfferIntoProducts(text: string): string[] {
  const segments = text
    .split(/[\n;•]+|[,]+|\s+et\s+/)
    .map((segment) => segment.replace(/^[-–]\s*/, "").trim().replace(/\.$/, ""))
    .filter((segment) => segment.length >= 2 && segment.split(/\s+/).length <= 6);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const segment of segments) {
    const key = segment.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(segment);
    if (result.length >= 8) break;
  }
  return result;
}

const AGENT_ORDER_BY_CATEGORY: Record<string, readonly string[]> = {
  acquisition: ["adam", "mira", "nadiya", "samir"],
  sales: ["adam", "mira", "nadiya", "samir"],
  finance: ["nadiya", "samir", "adam", "mira"],
  operations: ["samir", "nadiya", "adam", "mira"],
  visibility: ["mira", "adam", "nadiya", "samir"],
  other: ["adam", "mira", "nadiya", "samir"],
};

export function recommendedAgentOrder(category: string): readonly string[] {
  return AGENT_ORDER_BY_CATEGORY[category] ?? AGENT_ORDER_BY_CATEGORY.other;
}

export function stageForKey(key: QuestionKey): number {
  return QUESTION_SEQUENCE.find((def) => def.key === key)?.stage ?? 5;
}

export interface AnsweredEntry {
  skipped: boolean;
}

/** Première question sans réponse (challenge_detail est auto-passée si le défi est absent/passé). */
export function nextQuestion(
  answers: ReadonlyMap<QuestionKey, AnsweredEntry>,
): QuestionDef | null {
  for (const def of QUESTION_SEQUENCE) {
    if (answers.has(def.key)) continue;
    if (def.key === "challenge_detail") {
      const challenge = answers.get("challenge");
      if (!challenge || challenge.skipped) continue;
    }
    return def;
  }
  return null;
}

export interface QuestionContext {
  firstName?: string;
  companyName?: string | null;
  challengeLabel?: string | null;
  category?: string | null;
}

const AGENT_NAMES: Record<string, string> = {
  mira: "Mira",
  nadiya: "Nadiya",
  adam: "Adam",
  samir: "Samir",
};

export function questionText(key: QuestionKey, ctx: QuestionContext): string {
  const firstName = ctx.firstName ? ` ${ctx.firstName}` : "";
  switch (key) {
    case "welcome_activity":
      return `Bonjour${firstName} ! Bienvenue dans votre nouvelle entreprise IA.\n\nAvant de constituer votre équipe, j'aimerais comprendre votre activité, vos objectifs et votre façon de travailler.\n\nCommençons simplement : que fait votre entreprise ?`;
    case "company_name":
      return "Comment s'appelle votre entreprise ?";
    case "sector":
      return "Dans quel secteur travaillez-vous ?";
    case "offer":
      return "Quels produits ou services proposez-vous ?";
    case "location":
      return "Où exercez-vous votre activité ?";
    case "founded":
      return "Depuis quand existe-t-elle ? Une année suffit (ex. 2021), ou dites-moi « je ne sais pas ».";
    case "team_size":
      return "Combien de personnes travaillent avec vous ?";
    case "challenge":
      return "Quel est actuellement votre plus grand défi ?";
    case "challenge_detail":
      return "Pouvez-vous m'en dire plus sur ce défi ?";
    case "team_config": {
      const order = recommendedAgentOrder(ctx.category ?? "other");
      const first = AGENT_NAMES[order[0]] ?? "Adam";
      const second = AGENT_NAMES[order[1]] ?? "Mira";
      const companyPart = ctx.companyName ? ` pour ${ctx.companyName}` : "";
      const challengePart = ctx.challengeLabel
        ? `\n\nD'après ce que vous m'avez expliqué, votre priorité est : « ${ctx.challengeLabel} ».`
        : "";
      return `Voici l'équipe que je prépare pour votre entreprise${companyPart} : ${order.map((slug) => AGENT_NAMES[slug] ?? slug).join(", ")}.${challengePart}\n\nJe recommande de commencer par ${first} et ${second} — les quatre sont disponibles dès maintenant, vous décidez qui est actif.`;
    }
    case "review":
      return "Voici ce que j'ai compris de votre entreprise. Vérifiez attentivement : ce qui est encore inconnu le restera jusqu'à ce que vous me le disiez — je n'invente rien.";
  }
}
