"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies";
import {
  buildAnswersMap,
  finishOnboardingConversation,
  getActiveOnboardingSession,
  getOnboardingAnswers,
  saveOnboardingTeamConfig,
  submitOnboardingAnswer,
  type OnboardingSessionRow,
} from "@/lib/companies/onboarding";
import { nextQuestion, type QuestionDef } from "@/modules/orchestrator/onboarding";

export interface OnboardingActionResult {
  error?: string;
}

async function currentQuestion(): Promise<{
  session: OnboardingSessionRow;
  def: QuestionDef;
} | null> {
  const user = await requireUser();
  const session = await getActiveOnboardingSession(user.id);
  if (!session) return null;
  const answers = buildAnswersMap(await getOnboardingAnswers(session.id));
  const def = nextQuestion(answers);
  return def ? { session, def } : null;
}

/** Réponse libre à la question courante (déterminée serveur, jamais par le client). */
export async function submitAnswerAction(
  text: string,
): Promise<OnboardingActionResult> {
  const parsed = z.string().trim().min(1, "Écrivez une réponse ou passez cette question.").max(4000).safeParse(text);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Réponse invalide." };

  const current = await currentQuestion();
  if (!current || (current.def.kind !== "text" && current.def.kind !== "challenge")) {
    return { error: "Cette étape se valide avec le contrôle proposé." };
  }
  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "company:write");
  if (!access.ok && access.reason === "forbidden") {
    return { error: access.error };
  }
  await submitOnboardingAnswer(user.id, current.session, current.def.key, parsed.data);
  revalidatePath("/onboarding");
  return {};
}

/** Passe la question courante sans rien enregistrer comme fait. */
export async function skipQuestionAction(): Promise<OnboardingActionResult> {
  const current = await currentQuestion();
  if (!current) return { error: "Aucune question en cours." };
  if (!current.def.skippable) {
    return { error: "Cette question est nécessaire pour continuer." };
  }
  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "company:write");
  if (!access.ok && access.reason === "forbidden") {
    return { error: access.error };
  }
  await submitOnboardingAnswer(user.id, current.session, current.def.key, null);
  revalidatePath("/onboarding");
  return {};
}

/** Étape équipe : enregistre les activations choisies puis avance vers la revue. */
export async function saveTeamConfigAction(
  entries: { slug: string; isActive: boolean }[],
): Promise<OnboardingActionResult> {
  const parsed = z
    .array(z.object({ slug: z.string().min(1), isActive: z.boolean() }))
    .min(1)
    .max(20)
    .safeParse(entries);
  if (!parsed.success) return { error: "Configuration d’équipe invalide." };

  const current = await currentQuestion();
  if (!current || current.def.key !== "team_config") {
    return { error: "L’étape équipe n’est pas en cours." };
  }
  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "agents:write");
  if (!access.ok) {
    return { error: access.error };
  }
  await saveOnboardingTeamConfig(user.id, current.session, parsed.data);
  revalidatePath("/onboarding");
  return {};
}

/** Confirmation de la revue : session terminée, dashboard ensuite. */
export async function finishOnboardingAction(): Promise<void> {
  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "company:write");
  if (!access.ok && access.reason === "forbidden") {
    redirect("/dashboard");
  }
  const session = await getActiveOnboardingSession(user.id);
  if (session) {
    await finishOnboardingConversation(user.id, session);
  }
  redirect("/dashboard");
}
