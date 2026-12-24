import { and, asc, desc, eq, sql } from "drizzle-orm";
import { recordAuditLog } from "@/lib/audit";
import { getDb } from "@/lib/database/client";
import {
  agentDefinitions,
  companies,
  companyAgents,
  companyGoals,
  onboardingAnswers,
  onboardingSessions,
} from "@/lib/database/schema/index";
import { createCompanyForUser, getUserCompany } from "./create-company";
import {
  finishOnboarding,
  getCompanyProducts,
  updateProfileStep,
} from "./profile";
import {
  categoryForChallenge,
  nextQuestion,
  parseFoundedYear,
  splitOfferIntoProducts,
  stageForKey,
  type AnsweredEntry,
  type QuestionKey,
} from "@/modules/orchestrator/onboarding";
import {
  extractOnboardingFields,
  findQuestionDef,
  generateOrchestratorReply,
} from "@/modules/orchestrator/llm";

/**
 * Persistance de l'onboarding conversationnel :
 * transcript (onboarding_answers) + extraction structurée (profil, produits, objectifs)
 * appliquée à chaque réponse, jamais inventée.
 */

export type OnboardingSessionRow = typeof onboardingSessions.$inferSelect;
export type OnboardingAnswerRow = typeof onboardingAnswers.$inferSelect;

export async function getActiveOnboardingSession(
  userId: string,
): Promise<OnboardingSessionRow | null> {
  const [row] = await getDb()
    .select()
    .from(onboardingSessions)
    .where(
      and(
        eq(onboardingSessions.userId, userId),
        eq(onboardingSessions.status, "IN_PROGRESS"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function getOrCreateOnboardingSession(
  userId: string,
): Promise<OnboardingSessionRow> {
  const active = await getActiveOnboardingSession(userId);
  if (active) return active;
  const [row] = await getDb()
    .insert(onboardingSessions)
    .values({ userId })
    .onConflictDoNothing({
      target: onboardingSessions.userId,
      where: sql`${onboardingSessions.status} = 'IN_PROGRESS'`,
    })
    .returning();
  if (row) return row;

  // Deux rendus simultanés peuvent tous deux avoir observé l'absence de session.
  // L'index unique partiel choisit le gagnant ; l'autre récupère sa session.
  const concurrentSession = await getActiveOnboardingSession(userId);
  if (concurrentSession) return concurrentSession;
  throw new Error("La session d'onboarding n'a pas pu être créée.");
}

export async function getOnboardingAnswers(
  sessionId: string,
): Promise<OnboardingAnswerRow[]> {
  return getDb()
    .select()
    .from(onboardingAnswers)
    .where(eq(onboardingAnswers.sessionId, sessionId))
    .orderBy(asc(onboardingAnswers.createdAt), asc(onboardingAnswers.id));
}

export function buildAnswersMap(
  rows: readonly OnboardingAnswerRow[],
): Map<QuestionKey, AnsweredEntry> {
  const map = new Map<QuestionKey, AnsweredEntry>();
  for (const row of rows) {
    map.set(row.questionKey as QuestionKey, { skipped: row.answerText === null });
  }
  return map;
}

async function resolveCompanyCompanyId(
  userId: string,
  session: OnboardingSessionRow,
): Promise<string | null> {
  if (session.companyId) return session.companyId;
  const company = await getUserCompany(userId);
  return company?.id ?? null;
}

function goalTitle(text: string): string {
  const firstSentence = text.split(/[.!?\n]/)[0]?.trim() ?? text;
  return firstSentence.length > 120 ? `${firstSentence.slice(0, 117)}…` : firstSentence;
}

/** Enregistre une réponse (ou un passage) et applique l'extraction structurée correspondante. */
export async function submitOnboardingAnswer(
  userId: string,
  session: OnboardingSessionRow,
  questionKey: QuestionKey,
  answerText: string | null,
): Promise<void> {
  const db = getDb();
  const text = answerText?.trim() ? answerText.trim() : null;
  const extracted: Record<string, unknown> = { skipped: text === null };

  let companyId = await resolveCompanyCompanyId(userId, session);

  // Extraction LLM optionnelle (null sans clé Groq ou en cas d'erreur -> déterministe).
  const companyNameForLlm = companyId ? (await getUserCompany(userId))?.name ?? null : null;
  const llm = text
    ? await extractOnboardingFields(questionKey, text, { companyName: companyNameForLlm })
    : null;
  if (questionKey === "welcome_activity" && llm) {
    if (llm.description) extracted.description = llm.description;
    if (llm.activity) extracted.activity = llm.activity;
  }

  if (text) {
    if (questionKey === "company_name") {
      if (!companyId) {
        companyId = await createCompanyForUser(userId, { name: text });
        // La réponse libre d'accueil devient la description initiale, si elle existe.
        const priorAnswers = await getOnboardingAnswers(session.id);
        const welcome = priorAnswers.find((row) => row.questionKey === "welcome_activity");
        if (welcome?.answerText) {
          const welcomeDescription =
            typeof welcome.extracted?.description === "string"
              ? welcome.extracted.description
              : welcome.answerText;
          await updateProfileStep(companyId, 2, { description: welcomeDescription });
          if (typeof welcome.extracted?.activity === "string") {
            await updateProfileStep(companyId, 1, { activity: welcome.extracted.activity });
          }
        }
      } else {
        await updateProfileStep(companyId, 1, { name: text });
      }
    } else if (companyId) {
      switch (questionKey) {
        case "welcome_activity":
          await updateProfileStep(companyId, 2, { description: llm?.description ?? text });
          if (llm?.activity) {
            await updateProfileStep(companyId, 1, { activity: llm.activity });
          }
          break;
        case "sector":
          await updateProfileStep(companyId, 1, { activity: text });
          break;
        case "offer": {
          const existingProducts = await getCompanyProducts(companyId);
          const llmProducts = existingProducts.length === 0 ? llm?.products : undefined;
          const productsToInsert =
            llmProducts && llmProducts.length > 0
              ? llmProducts
              : existingProducts.length === 0
                ? splitOfferIntoProducts(text).map((name) => ({ name }))
                : [];
          if (existingProducts.length === 0) {
            await updateProfileStep(companyId, 3, { offer: text, products: productsToInsert });
          } else {
            await updateProfileStep(companyId, 3, { offer: text });
          }
          extracted.productNames = productsToInsert.map((product) => product.name);
          extracted.productSource = llmProducts && llmProducts.length > 0 ? "llm" : "heuristic";
          break;
        }
        case "location":
          await updateProfileStep(companyId, 2, { location: text });
          break;
        case "founded": {
          const year = llm?.foundedYear ?? parseFoundedYear(text);
          extracted.foundedYear = year;
          if (year !== null) {
            await updateProfileStep(companyId, 2, { foundedYear: year });
          }
          break;
        }
        case "team_size":
          await updateProfileStep(companyId, 5, { teamInfo: text });
          break;
        case "challenge": {
          const category = llm?.category ?? categoryForChallenge(text);
          extracted.category = category;
          await updateProfileStep(companyId, 2, { mainChallenge: text });
          await db.insert(companyGoals).values({
            companyId,
            sourceSessionId: session.id,
            title: llm?.goalTitle ?? goalTitle(text),
            category,
          });
          break;
        }
        case "challenge_detail": {
          const [latestGoal] = await db
            .select({ id: companyGoals.id })
            .from(companyGoals)
            .where(
              and(
                eq(companyGoals.companyId, companyId),
                eq(companyGoals.sourceSessionId, session.id),
              ),
            )
            .orderBy(desc(companyGoals.createdAt))
            .limit(1);
          if (latestGoal) {
            await db
              .update(companyGoals)
              .set({ description: text })
              .where(eq(companyGoals.id, latestGoal.id));
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // Réplique Orchestrateur personnalisée (LLM si configuré, sinon template à l'affichage).
  if (text) {
    const simulated = buildAnswersMap(await getOnboardingAnswers(session.id));
    simulated.set(questionKey, { skipped: false });
    const reply = await generateOrchestratorReply({
      answeredKey: questionKey,
      answerText: text,
      nextDef: nextQuestion(simulated),
      ctx: {
        companyName: companyNameForLlm ?? (questionKey === "company_name" ? text : null),
        challengeLabel: questionKey === "challenge" ? text : null,
        category:
          questionKey === "challenge" && typeof extracted.category === "string"
            ? extracted.category
            : null,
      },
    });
    if (reply) extracted.reply = reply;
  }

  await db.insert(onboardingAnswers).values({
    companyId,
    sessionId: session.id,
    questionKey,
    answerText: text,
    extracted,
  });

  const answers = buildAnswersMap(await getOnboardingAnswers(session.id));
  const next = nextQuestion(answers);
  await db
    .update(onboardingSessions)
    .set({
      companyId,
      currentStage: next ? stageForKey(next.key) : 5,
    })
    .where(eq(onboardingSessions.id, session.id));
}

/** Étape équipe : active/désactive les instances d'agents choisies, puis enregistre la réponse. */
export async function saveOnboardingTeamConfig(
  userId: string,
  session: OnboardingSessionRow,
  entries: readonly { slug: string; isActive: boolean }[],
): Promise<void> {
  const db = getDb();
  const companyId = await resolveCompanyCompanyId(userId, session);
  if (!companyId) throw new Error("Entreprise introuvable pour configurer l'équipe.");

  const agents = await db
    .select({ id: companyAgents.id, slug: agentDefinitions.slug })
    .from(companyAgents)
    .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
    .where(eq(companyAgents.companyId, companyId));

  const bySlug = new Map(entries.map((entry) => [entry.slug, entry.isActive]));
  for (const agent of agents) {
    const isActive = bySlug.get(agent.slug);
    if (isActive !== undefined) {
      await db
        .update(companyAgents)
        .set({ isActive })
        .where(and(eq(companyAgents.id, agent.id), eq(companyAgents.companyId, companyId)));
    }
  }

  await recordAuditLog({
    companyId,
    actorKind: "user",
    actorUserId: userId,
    action: "team.configured",
    entityType: "company",
    entityId: companyId,
    metadata: { teamConfig: Object.fromEntries(bySlug) },
  });

  const summary = agents
    .filter((agent) => bySlug.get(agent.slug) ?? true)
    .map((agent) => agent.slug)
    .join(", ");
  const summaryText = summary ? `Agents actifs : ${summary}` : "Aucun agent actif";
  const companyForCtx = await getUserCompany(userId);
  const reply = await generateOrchestratorReply({
    answeredKey: "team_config",
    answerText: summaryText,
    nextDef: findQuestionDef("review") ?? null,
    ctx: { companyName: companyForCtx?.name ?? null },
  });
  await db.insert(onboardingAnswers).values({
    companyId,
    sessionId: session.id,
    questionKey: "team_config",
    answerText: summaryText,
    extracted: {
      teamConfig: Object.fromEntries(bySlug),
      ...(reply ? { reply } : {}),
    },
  });

  const answers = buildAnswersMap(await getOnboardingAnswers(session.id));
  const next = nextQuestion(answers);
  await db
    .update(onboardingSessions)
    .set({ currentStage: next ? stageForKey(next.key) : 5 })
    .where(eq(onboardingSessions.id, session.id));
}

/** Termine la conversation : session complétée + profil validé (dashboard ensuite). */
export async function finishOnboardingConversation(
  userId: string,
  session: OnboardingSessionRow,
): Promise<void> {
  const db = getDb();
  const companyId = await resolveCompanyCompanyId(userId, session);
  await db
    .update(onboardingSessions)
    .set({ status: "COMPLETED", currentStage: 6, companyId })
    .where(eq(onboardingSessions.id, session.id));
  if (companyId) {
    const [company] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    if (company) {
      await finishOnboarding(company.id);
      await recordAuditLog({
        companyId: company.id,
        actorKind: "user",
        actorUserId: userId,
        action: "onboarding.completed",
        entityType: "company",
        entityId: company.id,
      });
    }
  }
}
