
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Building2,
  MessageSquareText,
  Sparkles,
  Users,
  PauseCircle,
  Activity,
  ChevronRight,
} from "lucide-react";

import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import {
  findAgentConversation,
  getLatestConversationMessage,
  listAgentWorkspaces,
  type AgentWorkspace,
} from "@/lib/conversations";
import {
  AGENT_DEPARTMENT_LABELS,
  agentAccent,
} from "@/modules/agents/visual";

export const metadata: Metadata = {
  title: "Équipe IA",
};

interface AgentCardData extends AgentWorkspace {
  preview: string | null;
}

async function loadTeam(
  companyId: string,
  userId: string
): Promise<AgentCardData[]> {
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
      };
    })
  );
}

function SectionLabel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
      {children}
    </p>
  );
}

function AgentCard({ agent }: { agent: AgentCardData }) {
  const accent = agentAccent(agent.slug);
  const department = AGENT_DEPARTMENT_LABELS[agent.department];

  const showRole =
    agent.role.trim().toLowerCase() !== department.toLowerCase();

  return (
    <Link
      href={`/agents/${agent.slug}`}
      className="group relative flex min-h-[330px] flex-col overflow-hidden rounded-[26px] border border-neutral-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(16,24,40,0.025)] transition-all duration-300 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_22px_55px_-25px_rgba(16,24,40,0.22)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900"
    >
      {/* Decorative accent */}
      <div
        className="absolute inset-x-0 top-0 h-[2px] opacity-70 transition-opacity group-hover:opacity-100"
        style={{
          background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full opacity-[0.07] blur-3xl transition-opacity group-hover:opacity-[0.15]"
        style={{ backgroundColor: accent }}
      />

      {/* Identity */}
      <div className="relative flex items-start justify-between">
        <AgentAvatar slug={agent.slug} name={agent.name} size="xl" />

        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-semibold ${
            agent.isActive
              ? "bg-emerald-50 text-emerald-700"
              : "bg-neutral-100 text-neutral-500"
          }`}
        >
          <span className="relative flex size-1.5">
            {agent.isActive && (
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            )}
            <span
              className={`relative size-1.5 rounded-full ${
                agent.isActive ? "bg-emerald-500" : "bg-neutral-300"
              }`}
            />
          </span>
          {agent.isActive ? "En poste" : "En pause"}
        </div>
      </div>

      <div className="relative mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            {agent.name}
          </h2>

          <span
            className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
            style={{
              backgroundColor: `${accent}15`,
              color: accent,
            }}
          >
            {department}
          </span>
        </div>

        {showRole && (
          <p className="mt-1 text-xs text-neutral-500">{agent.role}</p>
        )}

        <p className="mt-3 min-h-[48px] text-sm leading-6 text-neutral-500">
          {agent.capabilities.slice(0, 3).join(" · ")}
        </p>
      </div>

      {/* Capabilities */}
      <div className="relative mt-4 flex flex-wrap gap-1.5">
        {agent.capabilities.slice(0, 3).map((capability) => (
          <span
            key={capability}
            className="rounded-lg border border-neutral-100 bg-neutral-50 px-2.5 py-1.5 text-[10px] font-medium text-neutral-500"
          >
            {capability}
          </span>
        ))}
      </div>

      {/* Latest conversation */}
      <div className="relative mt-auto pt-6">
        <div className="rounded-2xl bg-neutral-50 p-3.5 transition-colors group-hover:bg-neutral-100/80">
          <div className="mb-2 flex items-center gap-2">
            <MessageSquareText
              className="size-3.5 text-neutral-400"
              aria-hidden
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              Dernier échange
            </span>
          </div>

          <p className="line-clamp-2 min-h-10 text-xs leading-5 text-neutral-600">
            {agent.preview ??
              "Aucune conversation pour le moment. Commencez à travailler avec cet agent."}
          </p>
        </div>

        <div
          className="mt-4 flex items-center justify-between text-sm font-semibold transition-colors"
          style={{ color: accent }}
        >
          <span>Ouvrir son espace</span>
          <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
        </div>
      </div>
    </Link>
  );
}

function TeamStats({ agents }: { agents: AgentCardData[] }) {
  const active = agents.filter((agent) => agent.isActive).length;
  const paused = agents.length - active;

  const stats = [
    {
      label: "Collaborateurs",
      value: agents.length,
      icon: Users,
    },
    {
      label: "En poste",
      value: active,
      icon: Activity,
    },
    {
      label: "En pause",
      value: paused,
      icon: PauseCircle,
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-3">
      {stats.map((stat) => {
        const Icon = stat.icon;

        return (
          <div
            key={stat.label}
            className="rounded-2xl border border-neutral-200/70 bg-white p-4 sm:p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-[11px] text-neutral-500">
                {stat.label}
              </span>
              <Icon className="size-4 text-neutral-400" />
            </div>
            <p className="text-2xl font-semibold tracking-tight text-neutral-900">
              {stat.value.toString().padStart(2, "0")}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function AgentGrid({ agents }: { agents: AgentCardData[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-2">
      {agents.map((agent, index) => (
        <div
          key={agent.companyAgentId}
          className="animate-fade-up"
          style={{ animationDelay: `${index * 80}ms` }}
        >
          <AgentCard agent={agent} />
        </div>
      ))}
    </div>
  );
}

async function AgentsContent() {
  const user = await requireUser();
  const company = await getUserCompany(user.id);

  if (!company) {
    return (
      <div className="relative overflow-hidden rounded-[28px] border border-neutral-200 bg-white p-8 shadow-sm sm:p-12">
        <div className="relative max-w-xl">
          <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-violet-50 text-violet-600">
            <Sparkles className="size-5" />
          </div>

          <SectionLabel>Votre équipe</SectionLabel>

          <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">
            Votre équipe vous attend.
          </h2>

          <p className="mt-3 text-sm leading-7 text-neutral-500">
            Créez votre entreprise pour donner à Mira, Nadiya, Adam et Samir
            un contexte réel et leur permettre de travailler ensemble.
          </p>

          <Link
            href="/onboarding"
            className="mt-7 inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Créer mon entreprise
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  const team = await loadTeam(company.id, user.id);
  const activeCount = team.filter((agent) => agent.isActive).length;

  return (
    <div className="space-y-8">
      {/* Company context */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
        <span className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-2">
          <Building2 className="size-3.5" />
          <span className="font-medium text-neutral-800">{company.name}</span>
        </span>

        <span className="text-neutral-300">/</span>

        <span>{team.length} collaborateurs IA</span>
      </div>

      {/* Intro */}
      <section className="relative overflow-hidden rounded-[28px] border border-violet-200/70 bg-gradient-to-br from-[#f8f5ff] via-white to-[#f5f6ff] p-7 sm:p-9">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-28 size-72 rounded-full bg-violet-200/40 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/80 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-violet-700">
              <Sparkles className="size-3.5" />
              Votre équipe intelligente
            </div>

            <h2 className="text-2xl font-semibold leading-tight tracking-tight text-neutral-900 sm:text-3xl">
              Des expertises différentes.
              <br />
              Une vision commune.
            </h2>

            <p className="mt-4 max-w-lg text-sm leading-7 text-neutral-500">
              Vos collaborateurs IA partagent le contexte de votre entreprise,
              apportent leur propre expertise et collaborent pour atteindre
              vos objectifs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {team.slice(0, 4).map((agent) => (
              <div
                key={agent.companyAgentId}
                className="rounded-2xl border border-white bg-white p-2 shadow-sm"
              >
                <AgentAvatar
                  slug={agent.slug}
                  name={agent.name}
                  size="md"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Statistics */}
      <TeamStats agents={team} />

      {/* Agent directory */}
      <section>
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <SectionLabel>Les membres de votre entreprise</SectionLabel>
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
              Vos collaborateurs
            </h2>
            <p className="mt-2 text-sm text-neutral-500">
              Sélectionnez un agent pour accéder à son espace de travail.
            </p>
          </div>

          <span className="text-xs text-neutral-400">
            {activeCount} sur {team.length} en poste
          </span>
        </div>

        {team.length > 0 ? (
          <AgentGrid agents={team} />
        ) : (
          <div className="rounded-3xl border border-dashed border-neutral-300 bg-white p-12 text-center">
            <Users className="mx-auto size-8 text-neutral-300" />
            <p className="mt-4 text-sm font-semibold text-neutral-800">
              Aucun collaborateur affecté
            </p>
            <p className="mt-2 text-xs text-neutral-500">
              Votre équipe apparaîtra ici dès que elle sera configurée.
            </p>
          </div>
        )}
      </section>

      {/* Boardroom */}
      <section className="group flex flex-col justify-between gap-5 rounded-[24px] border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-neutral-900 text-white">
            <Users className="size-5" />
          </div>

          <div>
            <h3 className="font-semibold tracking-tight text-neutral-900">
              Le travail collectif
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-6 text-neutral-500">
              Réunissez vos agents pour analyser une situation, confronter
              leurs points de vue et construire une décision commune.
            </p>
          </div>
        </div>

        <Link
          href="/boardroom"
          className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-neutral-800 transition hover:text-violet-600"
        >
          Accéder au Boardroom
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </section>
    </div>
  );
}

function AgentsSkeleton() {
  return (
    <div className="space-y-7" aria-label="Chargement de l'équipe">
      <div className="h-48 animate-pulse rounded-[28px] bg-neutral-100" />

      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-2xl bg-neutral-100"
          />
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-[330px] animate-pulse rounded-[26px] bg-neutral-100"
          />
        ))}
      </div>
    </div>
  );
}

export default function AgentsPage() {
  return (
    <main className="relative mx-auto w-full max-w-6xl flex-1 overflow-x-clip px-5 py-10 sm:px-8 sm:py-14">
      {/* Background */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 size-[420px] rounded-full bg-violet-100/60 blur-[100px]"
      />

      <div className="relative mb-10 max-w-2xl">
        <div className="mb-5 flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
          <Sparkles className="size-3.5 text-violet-500" />
          Votre entreprise · Équipe IA
        </div>

        <h1 className="text-4xl font-semibold tracking-[-0.04em] text-neutral-900 sm:text-5xl">
          Les personnes
          <br />
          derrière vos projets.
        </h1>

        <p className="mt-5 max-w-xl text-sm leading-7 text-neutral-500 sm:text-base">
          Quatre spécialistes, quatre perspectives professionnelles et
          un contexte partagé pour faire avancer votre entreprise.
        </p>
      </div>

      <div className="relative">
        <Suspense fallback={<AgentsSkeleton />}>
          <AgentsContent />
        </Suspense>
      </div>
    </main>
  );
}
