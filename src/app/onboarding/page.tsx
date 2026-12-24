import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/database/client";
import { getUserCompany } from "@/lib/companies";
import {
  buildAnswersMap,
  getOnboardingAnswers,
  getOrCreateOnboardingSession,
} from "@/lib/companies/onboarding";
import {
  computeCompletion,
  getCompanyProfile,
  getCompanyProducts,
} from "@/lib/companies/profile";
import {
  agentDefinitions,
  companyAgents,
  companyGoals,
  onboardingSessions,
} from "@/lib/database/schema/index";
import {
  QUESTION_SEQUENCE,
  STAGE_TITLES,
  categoryForChallenge,
  nextQuestion,
  questionText,
  type QuestionKey,
} from "@/modules/orchestrator/onboarding";
import { LogoMark } from "@/components/brand/meely-logo";
import {
  OnboardingChat,
  type ChatEntry,
  type ReviewView,
} from "@/components/onboarding/onboarding-chat";

export const metadata: Metadata = {
  title: "Créer votre entreprise IA · Meely",
  description: "L’Orchestrateur vous accueille et constitue votre équipe IA, étape par étape.",
  robots: { index: false, follow: false },
};

function truncate(text: string, max = 120): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function OnboardingContent() {
  const user = await requireUser();
  const db = getDb();

  const [latest] = await db
    .select({ status: onboardingSessions.status })
    .from(onboardingSessions)
    .where(eq(onboardingSessions.userId, user.id))
    .orderBy(desc(onboardingSessions.createdAt))
    .limit(1);
  if (latest?.status === "COMPLETED") redirect("/dashboard");

  const session = await getOrCreateOnboardingSession(user.id);
  const answerRows = await getOnboardingAnswers(session.id);
  const answersMap = buildAnswersMap(answerRows);
  const def = nextQuestion(answersMap);
  if (!def) redirect("/dashboard");

  const company = await getUserCompany(user.id);
  const profile = company ? await getCompanyProfile(company.id) : null;
  const productRows = company ? await getCompanyProducts(company.id) : [];
  const goals = company
    ? await db
        .select()
        .from(companyGoals)
        .where(eq(companyGoals.companyId, company.id))
        .orderBy(asc(companyGoals.sortOrder), asc(companyGoals.createdAt))
    : [];
  const teamAgents = company
    ? await db
        .select({
          slug: agentDefinitions.slug,
          name: agentDefinitions.name,
          displayName: companyAgents.displayName,
          role: agentDefinitions.role,
          isActive: companyAgents.isActive,
        })
        .from(companyAgents)
        .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
        .where(eq(companyAgents.companyId, company.id))
    : [];

  const rawByKey = new Map<QuestionKey, string | null>();
  for (const row of answerRows) rawByKey.set(row.questionKey as QuestionKey, row.answerText);
  const challengeText = rawByKey.get("challenge") ?? null;

  const ctx = {
    firstName: user.name.split(" ")[0],
    companyName: company?.name ?? null,
    challengeLabel: challengeText,
    category: challengeText ? categoryForChallenge(challengeText) : null,
  };

  const entries: ChatEntry[] = [];
  let previousReply: string | null = null;
  for (const question of QUESTION_SEQUENCE) {
    entries.push({
      id: `q-${question.key}`,
      role: "orchestrator",
      // Réplique LLM stockée lors de la réponse précédente, sinon template déterministe.
      text: previousReply ?? questionText(question.key, ctx),
    });
    const row = [...answerRows].reverse().find((r) => r.questionKey === question.key);
    previousReply =
      row && typeof row.extracted?.reply === "string" ? row.extracted.reply : null;
    if (row) {
      entries.push({
        id: `a-${row.id}`,
        role: "user",
        text: row.answerText ?? "— question passée —",
        skipped: row.answerText === null,
      });
    }
    if (question.key === def.key) break;
  }

  const completion = computeCompletion({
    companyName: company?.name ?? null,
    profile,
    productsCount: productRows.length,
  });

  let review: ReviewView | null = null;
  if (def.kind === "review") {
    const confirmed: ReviewView["confirmed"] = [];
    const push = (label: string, value: string | null | undefined) => {
      if (value?.trim()) confirmed.push({ label, value: truncate(value) });
    };
    push("Entreprise", company?.name);
    push("Secteur", profile?.activity);
    push("Modèle", profile?.businessModel);
    push("En quelques mots", profile?.description);
    push("Localisation", profile?.location);
    if (profile?.foundedYear) confirmed.push({ label: "Fondée en", value: String(profile.foundedYear) });
    push("Équipe", profile?.teamInfo);
    push("Défi principal", profile?.mainChallenge);
    if (goals.length > 0) {
      confirmed.push({ label: "Objectifs", value: goals.slice(0, 3).map((g) => g.title).join(" · ") });
    }

    const verify: ReviewView["verify"] = [];
    if (productRows.length > 0) {
      verify.push({
        label: "Produits détectés dans votre description",
        value: productRows.map((p) => p.name).join(", "),
      });
    }

    const unknown: string[] = [];
    if (!profile?.activity) unknown.push("Secteur");
    if (!profile?.offer && productRows.length === 0) unknown.push("Offre détaillée");
    if (!profile?.location) unknown.push("Localisation");
    if (!profile?.foundedYear) unknown.push("Ancienneté");
    if (!profile?.teamInfo) unknown.push("Taille d’équipe");
    if (!profile?.mainChallenge) unknown.push("Défi principal");

    review = { confirmed, verify, unknown };
  }

  const summaryRows: { label: string; value: string }[] = [
    { label: "Entreprise", value: company?.name ?? "Pas encore renseigné" },
    { label: "Secteur", value: profile?.activity ?? "Pas encore renseigné" },
    {
      label: "Offre",
      value: profile?.offer
        ? truncate(profile.offer, 90)
        : productRows.length > 0
          ? `${productRows.length} produit(s)`
          : "Pas encore renseigné",
    },
    { label: "Localisation", value: profile?.location ?? "Pas encore renseigné" },
    { label: "Défi principal", value: profile?.mainChallenge ? truncate(profile.mainChallenge, 90) : "Pas encore renseigné" },
  ];

  return (
    <div className="grid h-svh lg:grid-cols-[220px_minmax(0,1fr)_320px]">
      <aside className="hidden flex-col border-r border-black/[.08] p-5 dark:border-white/[.145] lg:flex">
        <Link href="/" className="flex items-center gap-2.5 text-base font-semibold tracking-tight">
          <LogoMark />
          Meely
        </Link>
        <ol className="mt-10 space-y-4 text-sm">
          {STAGE_TITLES.map((title, i) => {
            const stage = i + 1;
            const state = stage < def.stage ? "done" : stage === def.stage ? "current" : "todo";
            return (
              <li key={title} className="flex items-center gap-3">
                <span
                  className={`grid h-6 w-6 flex-none place-items-center rounded-full text-xs ${
                    state === "done"
                      ? "bg-[#b6f56a] font-semibold text-zinc-950"
                      : state === "current"
                        ? "bg-zinc-950 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-950"
                        : "border border-zinc-300 text-zinc-400 dark:border-zinc-700"
                  }`}
                >
                  {state === "done" ? "✓" : stage}
                </span>
                <span className={state === "current" ? "font-semibold" : state === "done" ? "" : "text-zinc-500"}>
                  {title}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="mt-auto">
          <div className="flex justify-between text-xs text-zinc-500">
            <span>Entreprise comprise</span>
            <span>{completion.percent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div className="h-full rounded-full bg-[#b6f56a]" style={{ width: `${completion.percent}%` }} />
          </div>
          <Link href="/dashboard" className="mt-4 block text-xs font-medium text-zinc-500 underline-offset-4 hover:underline">
            Terminer plus tard →
          </Link>
        </div>
      </aside>

      <section className="min-w-0">
        <OnboardingChat
          entries={entries}
          currentKind={def.kind}
          currentPlaceholder={def.placeholder}
          currentSkippable={def.skippable}
          stageTitle={STAGE_TITLES[def.stage - 1]}
          completionPercent={completion.percent}
          teamAgents={teamAgents.map((agent) => ({
            slug: agent.slug,
            name: agent.displayName ?? agent.name,
            role: agent.role,
            isActive: agent.isActive,
          }))}
          review={review}
        />
      </section>

      <aside className="hidden overflow-y-auto border-l border-black/[.08] p-6 dark:border-white/[.145] lg:block">
        <h2 className="text-sm font-semibold tracking-tight">Votre entreprise, en résumé</h2>
        <p className="mt-1 text-xs text-zinc-500">Construit à partir de vos réponses — rien n’est inventé.</p>
        <dl className="mt-5 space-y-4">
          {summaryRows.map((row) => (
            <div key={row.label}>
              <dt className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">{row.label}</dt>
              <dd className="mt-1 text-sm">{row.value}</dd>
            </div>
          ))}
        </dl>

        {goals.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Objectifs</h3>
            <ul className="mt-2 space-y-1.5">
              {goals.map((goal) => (
                <li key={goal.id} className="rounded-lg bg-[#b6f56a]/25 px-3 py-2 text-sm dark:bg-[#b6f56a]/15">
                  {goal.title}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {teamAgents.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Équipe IA</h3>
            <ul className="mt-2 space-y-2">
              {teamAgents.map((agent) => (
                <li key={agent.slug} className="flex items-center gap-2.5 text-sm">
                  <span className={`h-2 w-2 rounded-full ${agent.isActive ? "bg-[#8fce3f]" : "bg-zinc-300 dark:bg-zinc-600"}`} />
                  <span className="font-medium">{agent.displayName ?? agent.name}</span>
                  <span className="text-zinc-500">· {agent.isActive ? "actif" : "en pause"}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <main className="grid h-svh place-items-center text-sm text-zinc-500">
          L’Orchestrateur se prépare…
        </main>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
