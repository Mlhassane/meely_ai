import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { completeJson, getProvider, isLlmConfigured } from "@/lib/ai/provider";
import type { ChatMessage } from "@/lib/ai/types";
import { getDb } from "@/lib/database/client";
import { knowledgeFacts } from "@/lib/database/schema/index";

export interface ExtractedFact {
  key: string;
  label: string;
  value: string;
}

export interface CompanyFact extends ExtractedFact {
  updatedAt: string;
}

const factsSchema = z.object({
  facts: z
    .array(
      z.object({
        key: z.string().min(1).max(64),
        label: z.string().min(1).max(120),
        value: z.string().min(1).max(300),
        evidence: z.string().min(1).max(500),
      }),
    )
    .max(8),
});

function normalizeKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

/**
 * Extrait les faits d'entreprise durablement énoncés par le CEO dans un message
 * (trésorerie, budgets, prix, revenus, dépenses, dates, clients, décisions…).
 * Ne retient que ce qui est explicitement affirmé. Ne lève jamais d'exception.
 */
export async function extractFactsFromMessage(message: string): Promise<ExtractedFact[]> {
  if (!isLlmConfigured() || message.trim().length < 8) return [];

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: [
        "Tu extrais les faits d'entreprise énoncés EXPLICITEMENT par le CEO dans son message, pour les mémoriser dans le contexte partagé de ses agents IA.",
        "Faits à retenir : montants (trésorerie, budget, prix, revenus, dépenses, dettes), dates importantes, clients ou fournisseurs nommés, produits et stocks, effectif, décisions prises, contraintes ou plafonds, objectifs chiffrés.",
        "Réponds uniquement en JSON : {\"facts\": [{\"key\": \"<snake_case_stable>\", \"label\": \"<libellé humain en français>\", \"value\": \"<fait précis, avec montant/devise si donnés>\"}]}.",
        "Règles :",
        "- Seulement ce que le CEO affirme : jamais d'hypothèse, de question ni de souhait (« on pourrait… » n'est pas un fait).",
        "- Réutilise une clé stable et évidente (ex. treasury_balance, marketing_budget, monthly_revenue, main_product_price, launch_date) pour qu'une mise à jour écrase l'ancienne valeur.",
        "- Garde les montants tels quels (« 50 $ », « 100 USD »), sans convertir ni arrondir.",
        "- Pour chaque fait, fournis evidence comme un extrait COPIÉ À L'IDENTIQUE du message du CEO qui prouve sa valeur.",
        "- N'extrais jamais une information citée comme exemple, question, négation ou hypothèse.",
        "- Si le message ne contient aucun fait durable, réponds {\"facts\": []}.",
        "Exemples :",
        "- « On vient d'avoir 50 dollars dans la trésorerie » → {\"facts\": [{\"key\": \"treasury_balance\", \"label\": \"Trésorerie disponible\", \"value\": \"50 dollars\", \"evidence\": \"50 dollars dans la trésorerie\"}]}",
        "- « Prépare une campagne » → {\"facts\": []}",
        "- « Notre pain coûte 2 €, on en vend 200 par jour » → {\"facts\": [{\"key\": \"bread_price\", \"label\": \"Prix du pain\", \"value\": \"2 €\", \"evidence\": \"pain coûte 2 €\"}, {\"key\": \"daily_sales\", \"label\": \"Ventes quotidiennes\", \"value\": \"200 pains par jour\", \"evidence\": \"200 par jour\"}]}",
      ].join("\n"),
    },
    { role: "user", content: message },
  ];

  try {
    const raw = await completeJson(getProvider(), messages);
    const parsed = factsSchema.safeParse(raw);
    if (!parsed.success) return [];

    const seen = new Set<string>();
    const facts: ExtractedFact[] = [];
    for (const fact of parsed.data.facts) {
      const evidence = fact.evidence.trim();
      if (!message.toLocaleLowerCase().includes(evidence.toLocaleLowerCase())) continue;
      const key = normalizeKey(fact.key);
      const label = fact.label.trim();
      const value = fact.value.trim();
      if (!key || !label || !value || seen.has(key)) continue;
      seen.add(key);
      facts.push({ key, label, value });
    }
    return facts;
  } catch (error) {
    console.error("[agents] extraction de faits échouée", error);
    return [];
  }
}

/** Insère ou met à jour les faits d'une entreprise (une valeur courante par clé). */
export async function upsertCompanyFacts(
  companyId: string,
  userId: string | null,
  facts: readonly ExtractedFact[],
): Promise<void> {
  if (facts.length === 0) return;
  const db = getDb();
  for (const fact of facts) {
    await db
      .insert(knowledgeFacts)
      .values({
        companyId,
        key: fact.key,
        label: fact.label,
        value: fact.value,
        source: "conversation",
        createdByUserId: userId,
      })
      .onConflictDoUpdate({
        target: [knowledgeFacts.companyId, knowledgeFacts.key],
        set: {
          label: fact.label,
          value: fact.value,
          source: "conversation",
          createdByUserId: userId,
        },
      });
  }
}

/** Faits récents d'une entreprise, plus récents d'abord (max 30). */
export async function listCompanyFacts(companyId: string): Promise<CompanyFact[]> {
  const db = getDb();
  const rows = await db
    .select({
      key: knowledgeFacts.key,
      label: knowledgeFacts.label,
      value: knowledgeFacts.value,
      updatedAt: knowledgeFacts.updatedAt,
    })
    .from(knowledgeFacts)
    .where(eq(knowledgeFacts.companyId, companyId))
    .orderBy(desc(knowledgeFacts.updatedAt))
    .limit(30);

  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    value: row.value,
    updatedAt: row.updatedAt.toISOString(),
  }));
}
