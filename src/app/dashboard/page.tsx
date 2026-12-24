import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, desc, eq } from "drizzle-orm";
import {
  ArrowRight,
  ClipboardCheck,
  MessagesSquare,
  Plus,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { getUserCompany } from "@/lib/companies";
import { computeCompletion, getCompanyProfile, getCompanyProducts } from "@/lib/companies/profile";
import {
  findAgentConversation,
  getLatestConversationMessage,
  listAgentWorkspaces,
  type AgentWorkspace,
} from "@/lib/conversations";
import { getDb } from "@/lib/database/client";
import { boardroomDecisions, missions } from "@/lib/database/schema/index";
import { AGENT_DEPARTMENT_LABELS, agentAccent } from "@/modules/agents/visual";

export const metadata: Metadata = {
  title: "Tableau de bord",
};

interface TeamAgent extends AgentWorkspace {
  preview: string | null;
  previewAt: string | null;
}

const MISSION_STATUS_FR: Record<string, { label: string; progress: number }> = {
  CREATED: { label: "Créée", progress: 8 },
  UNDERSTANDING: { label: "Compréhension", progress: 20 },
  CONTEXT_RETRIEVAL: { label: "Récupération du contexte", progress: 35 },
  PLANNING: { label: "Planification", progress: 45 },
  ASSIGNED: { label: "Assignée", progress: 55 },
  IN_PROGRESS: { label: "En cours", progress: 70 },
  REVIEW: { label: "Revue", progress: 82 },
  AWAITING_APPROVAL: { label: "En attente de validation", progress: 88 },
  EXECUTION: { label: "Exécution", progress: 95 },
  COMPLETED: { label: "Terminée", progress: 100 },
  NEEDS_CLARIFICATION: { label: "Clarification requise", progress: 30 },
  BLOCKED: { label: "Bloquée", progress: 40 },
  FAILED: { label: "Échouée", progress: 30 },
  CANCELLED: { label: "Annulée", progress: 0 },
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "À l’instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Hier";
  if (days < 7) return `Il y a ${days} j`;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
    new Date(iso),
  );
}

function userInitials(email: string): string {
  const local = email.split("@")[0] ?? "";
  const letters = local.replace(/[^a-zA-Z]/g, "");
  return (letters.slice(0, 2) || "?").toUpperCase();
}

async function loadTeam(companyId: string, userId: string): Promise<TeamAgent[]> {
  const agents = await listAgentWorkspaces(companyId);
  return Promise.all(
    agents.map(async (agent) => {
      const conversationId = await findAgentConversation({
        companyId,
        userId,
        companyAgentId: agent.companyAgentId,
      });
      const latest = conversationId
        ? await getLatestConversationMessage(conversationId, companyId)
        : null;
      return {
        ...agent,
        preview: latest?.content ?? null,
        previewAt: latest?.createdAt ?? null,
      };
    }),
  );
}

function SectionHeader({ title, href, action }: { title: string; href: string; action: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-xs text-zinc-500 transition hover:text-violet-300"
      >
        {action}
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

async function DashboardContent() {
  const user = await requireUser();
  const company = await getUserCompany(user.id);
  const db = getDb();

  const team = company ? await loadTeam(company.id, user.id) : [];
  const [missionCount, decisionCount, recentMissions] = company
    ? await Promise.all([
        db
          .select({ value: count() })
          .from(missions)
          .where(eq(missions.companyId, company.id))
          .then(([row]) => row?.value ?? 0),
        db
          .select({ value: count() })
          .from(boardroomDecisions)
          .where(eq(boardroomDecisions.companyId, company.id))
          .then(([row]) => row?.value ?? 0),
        db
          .select({ id: missions.id, title: missions.title, status: missions.status })
          .from(missions)
          .where(eq(missions.companyId, company.id))
          .orderBy(desc(missions.createdAt))
          .limit(4),
      ])
    : [0, 0, []];

  const profile = company ? await getCompanyProfile(company.id) : null;
  const productsCount = company ? (await getCompanyProducts(company.id)).length : 0;
  const completion = computeCompletion({
    companyName: company?.name ?? null,
    profile,
    productsCount,
  });
  const showOnboardingBanner = Boolean(company && !profile?.onboardingCompletedAt);
  const activeAgents = team.filter((agent) => agent.isActive).length;
  const activities = team
    .filter((agent) => agent.preview && agent.previewAt)
    .sort((a, b) => (a.previewAt! < b.previewAt! ? 1 : -1))
    .slice(0, 4);

  const todayLabel = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const metrics = [
    {
      label: "Agents en poste",
      value: `${String(activeAgents).padStart(2, "0")} / ${String(team.length).padStart(2, "0")}`,
      detail: company
        ? team.length > 0
          ? "Équipe prête à collaborer"
          : "Aucun agent initialisé"
        : "Créez votre entreprise",
      icon: Users,
    },
    {
      label: "Missions",
      value: String(missionCount).padStart(2, "0"),
      detail: missionCount > 0 ? "Suivies dans votre espace" : "Aucune pour l’instant",
      icon: Target,
    },
    {
      label: "Décisions Boardroom",
      value: String(decisionCount).padStart(2, "0"),
      detail: decisionCount > 0 ? "Consolidées par l’équipe" : "À venir en session",
      icon: MessagesSquare,
    },
    {
      label: "Profil complété",
      value: `${completion.percent}%`,
      detail: showOnboardingBanner ? "Onboarding à reprendre" : "Contexte partagé complet",
      icon: ClipboardCheck,
    },
  ];

  return (
    <main className="min-h-screen bg-[#09090f] text-zinc-100">
      <div className="flex">
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#09090f]/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="flex items-center gap-3">
              <div>
                <p className="text-sm font-medium text-white">
                  {company?.name ?? "Mon entreprise"}
                </p>
                <p className="text-[11px] capitalize text-zinc-500">Espace de travail</p>
              </div>
            </div>
            <span className="grid size-9 place-items-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200 ring-1 ring-white/10 lg:hidden">
              {userInitials(user.email)}
            </span>
          </header>

          <div className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8 lg:px-10">
            <section className="animate-fade-up mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 text-xs font-medium capitalize text-violet-400">{todayLabel}</p>
                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Bonjour{company ? `, bienvenue chez ${company.name}` : ""}
                </h1>
                <p className="mt-2 text-sm text-zinc-500">
                  Voici ce qui se passe dans votre entreprise aujourd’hui.
                </p>
              </div>
              <Link
                href="/missions"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white shadow-lg shadow-violet-600/20 transition hover:bg-violet-500"
              >
                <Plus className="size-4" aria-hidden />
                Nouvelle mission
              </Link>
            </section>

            {!company ? (
              <section className="animate-fade-up relative mb-7 overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-br from-[#21143c] via-[#151326] to-[#101019] p-6 sm:p-8">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-20 -top-28 size-72 rounded-full bg-violet-600/20 blur-[90px]"
                />
                <div className="relative max-w-xl">
                  <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                    Votre équipe IA vous attend
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-400">
                    Créez votre entreprise pour instancier Mira, Nadiya, Adam et Samir avec votre
                    contexte réel.
                  </p>
                  <Link
                    href="/onboarding"
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200"
                  >
                    Créer mon entreprise
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </section>
            ) : (
              <>
                {showOnboardingBanner ? (
                  <section className="animate-fade-up mb-7 rounded-2xl border border-white/[0.08] bg-[#11111a] p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="font-semibold tracking-tight text-white">
                          Profil d’entreprise à {completion.percent}%
                        </h2>
                        <p className="mt-1 max-w-xl text-sm text-zinc-500">
                          Plus vos agents connaissent votre entreprise, plus leurs analyses sont
                          fiables. Reprenez l’onboarding où vous l’avez laissé.
                        </p>
                      </div>
                      <Link
                        href="/onboarding"
                        className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500"
                      >
                        Continuer l’onboarding
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </div>
                    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                        style={{ width: `${completion.percent}%` }}
                      />
                    </div>
                  </section>
                ) : null}

                <section className="animate-fade-up relative mb-7 overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-br from-[#21143c] via-[#151326] to-[#101019] p-6 sm:p-8">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-20 -top-28 size-72 rounded-full bg-violet-600/20 blur-[90px]"
                  />
                  <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
                    <div className="max-w-xl">
                      <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/10 px-3 py-1.5 text-[11px] text-violet-200">
                        <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden />
                        Votre équipe IA est disponible
                      </span>
                      <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                        Que souhaitez-vous accomplir ?
                      </h2>
                      <p className="mt-2 max-w-lg text-sm leading-6 text-zinc-400">
                        Décrivez un objectif. Votre orchestrateur identifiera les agents compétents
                        et organisera le travail.
                      </p>
                      <Link
                        href="/boardroom"
                        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200"
                      >
                        Donner un objectif à l’équipe
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </div>
                    <div className="hidden min-w-[210px] md:block">
                      <div className="flex -space-x-3">
                        {team.map((agent) => (
                          <AgentAvatar
                            key={agent.slug}
                            slug={agent.slug}
                            name={agent.name}
                            size="lg"
                            className="rounded-full border-[3px] border-[#171329]"
                          />
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-zinc-400">
                        <span className="font-semibold text-white">{team.length} experts IA</span>{" "}
                        à votre disposition
                      </p>
                    </div>
                  </div>
                </section>

                <section className="mb-9 grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {metrics.map((metric, index) => (
                    <div
                      key={metric.label}
                      style={{ animationDelay: `${index * 70}ms` }}
                      className="animate-fade-up rounded-2xl border border-white/[0.07] bg-[#11111a] p-4 transition hover:border-violet-500/25 sm:p-5"
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-xs text-zinc-500">{metric.label}</span>
                        <metric.icon className="size-[17px] text-zinc-500" aria-hidden />
                      </div>
                      <p className="text-2xl font-semibold tracking-tight text-white">
                        {metric.value}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">{metric.detail}</p>
                    </div>
                  ))}
                </section>

                <section className="mb-9">
                  <SectionHeader title="Votre équipe IA" href="/agents" action="Voir toute l’équipe" />
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {team.map((agent, index) => {
                      const accent = agentAccent(agent.slug);
                      return (
                        <Link
                          key={agent.slug}
                          href={`/agents/${agent.slug}`}
                          style={{ animationDelay: `${index * 70}ms` }}
                          className="animate-fade-up group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#11111a] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-violet-500/30 hover:bg-[#151522]"
                        >
                          <span
                            aria-hidden
                            className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-35"
                            style={{ backgroundColor: accent }}
                          />
                          <div className="relative mb-4 flex items-center justify-between">
                            <AgentAvatar slug={agent.slug} name={agent.name} size="lg" />
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium ${
                                agent.isActive
                                  ? "bg-emerald-500/10 text-emerald-400"
                                  : "bg-zinc-500/10 text-zinc-400"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${agent.isActive ? "bg-emerald-400" : "bg-zinc-500"}`}
                                aria-hidden
                              />
                              {agent.isActive ? "En poste" : "En pause"}
                            </span>
                          </div>
                          <h3 className="relative text-sm font-semibold text-white">{agent.name}</h3>
                          <p className="relative mt-1 text-[11px] text-zinc-500">
                            {AGENT_DEPARTMENT_LABELS[agent.department]}
                          </p>
                          <div className="relative mt-5 border-t border-white/[0.06] pt-3">
                            <p className="line-clamp-2 text-[11px] leading-5 text-zinc-400">
                              {agent.preview ??
                                (agent.isActive
                                  ? "Prêt à discuter — lancez la conversation."
                                  : "En pause pour le moment.")}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                  {team.length === 0 ? (
                    <p className="mt-3 text-sm text-zinc-500">
                      Aucun agent instancié — avez-vous lancé{" "}
                      <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-xs">pnpm db:seed</code>{" "}
                      sur cette base ?
                    </p>
                  ) : null}
                </section>

                <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
                  <div className="rounded-2xl border border-white/[0.07] bg-[#11111a] p-5 sm:p-6">
                    <SectionHeader title="Missions récentes" href="/missions" action="Toutes les missions" />
                    {recentMissions.length > 0 ? (
                      <div className="space-y-5">
                        {recentMissions.map((mission) => {
                          const meta = MISSION_STATUS_FR[mission.status] ?? {
                            label: mission.status,
                            progress: 0,
                          };
                          return (
                            <Link
                              key={mission.id}
                              href={`/missions/${mission.id}`}
                              className="block rounded-xl p-2 -mx-2 transition hover:bg-white/[0.03]"
                            >
                              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                <p className="text-sm font-medium text-white">{mission.title}</p>
                                <span className="w-fit rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] text-zinc-400">
                                  {meta.label}
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                                  style={{ width: `${meta.progress}%` }}
                                />
                              </div>
                              <p className="mt-2 text-right text-[10px] text-zinc-500">
                                {meta.progress}%
                              </p>
                            </Link>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed text-zinc-500">
                        Aucune mission pour l’instant. Créez-en une depuis le Boardroom ou présentez
                        directement un objectif à votre équipe.
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#11111a] p-5 sm:p-6">
                    <SectionHeader title="Activité récente" href="/agents" action="Historique" />
                    {activities.length > 0 ? (
                      <div className="space-y-5">
                        {activities.map((activity) => (
                          <Link
                            key={activity.slug}
                            href={`/agents/${activity.slug}`}
                            className="group flex gap-3"
                          >
                            <AgentAvatar slug={activity.slug} name={activity.name} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-xs leading-5 text-zinc-300">
                                <span className="font-semibold text-white group-hover:text-violet-200">
                                  {activity.name}
                                </span>{" "}
                                <span className="text-zinc-500">· dernier échange</span>
                                <span className="block truncate text-zinc-400">
                                  « {activity.preview} »
                                </span>
                              </p>
                              <p className="mt-1 text-[10px] text-zinc-600">
                                {activity.previewAt ? relativeTime(activity.previewAt) : ""}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed text-zinc-500">
                        Aucun échange pour l’instant. Discutez avec un agent pour voir son activité
                        récente ici.
                      </p>
                    )}
                  </div>
                </section>

                <section className="mt-6 rounded-2xl border border-white/[0.07] bg-[#11111a] p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-4">
                      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-violet-500/10 text-violet-300">
                        <MessagesSquare className="size-[22px]" aria-hidden />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">AI Boardroom</p>
                        <p className="mt-1 max-w-xl text-xs leading-5 text-zinc-500">
                          Vos agents peuvent se réunir, confronter leurs analyses et construire des
                          recommandations communes.
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/boardroom"
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-xs font-medium text-zinc-300 transition hover:border-violet-400/40 hover:text-white"
                    >
                      Accéder au Boardroom
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </div>
                </section>

                <p className="mt-8 flex items-center justify-center gap-1.5 text-[11px] text-zinc-600">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Vos agents préparent, vous validez toute action externe.
                </p>
              </>
            )}

            <footer className="mt-10 border-t border-white/[0.06] py-5 text-center text-[10px] text-zinc-600">
              Votre entreprise IA · Espace de travail
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#09090f] px-6 py-16 text-sm text-zinc-500" aria-hidden>
          <div className="mx-auto max-w-[1400px] space-y-4">
            <div className="h-8 w-64 animate-pulse rounded-xl bg-white/[0.05]" />
            <div className="h-44 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-28 animate-pulse rounded-2xl bg-white/[0.04]" />
              ))}
            </div>
          </div>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
