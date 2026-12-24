import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AgentChat } from "@/components/agents/agent-chat";
import { isLlmConfigured } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import {
  findAgentConversation,
  getAgentWorkspace,
  listConversationMessages,
} from "@/lib/conversations";
import { getAgentBySlug } from "@/modules/agents";
import { loadCompanyContext } from "@/modules/agents/context";
import { buildAgentGreeting, type CompanyContext } from "@/modules/agents/prompt";

export const metadata: Metadata = {
  title: "Agent",
};

function clamp(value: string, max = 160): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** Faits du profil affichés dans la colonne « contexte partagé ». */
function buildFacts(context: CompanyContext): { label: string; value: string }[] {
  const rows: [string, string | null | undefined][] = [
    ["Activité", context.activity],
    ["Modèle économique", context.businessModel],
    ["Clients cibles", context.targetCustomers],
    ["Canaux", context.salesChannels],
    ["Objectifs", context.objectives],
    ["Défi principal", context.mainChallenge],
    ["Équipe", context.teamInfo],
  ];

  const facts = rows
    .filter(([, value]) => value !== null && value !== undefined && value.trim() !== "")
    .map(([label, value]) => ({ label, value: clamp(String(value)) }));

  if (context.facts && context.facts.length > 0) {
    for (const fact of context.facts.slice(0, 6)) {
      facts.push({ label: fact.label, value: clamp(fact.value) });
    }
  }

  if (context.products.length > 0) {
    facts.push({
      label: "Produits / services",
      value: clamp(context.products.map((product) => product.name).join(", ")),
    });
  }
  return facts;
}

async function AgentChatScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  const user = await requireUser();
  const company = await getUserCompany(user.id);

  if (!company) {
    const definition = getAgentBySlug(slug);
    return (
      <Messaging>
        <h1 className="text-xl font-semibold">
          {definition ? `${definition.name} — ${definition.role}` : "Agent"}
        </h1>
        <p className="max-w-md text-sm text-neutral-600">
          Les agents s’appuient sur le contexte de votre entreprise. Créez votre entreprise pour
          commencer à échanger avec votre équipe IA.
        </p>
        <Link
          href="/onboarding"
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700"
        >
          Créer mon entreprise
        </Link>
      </Messaging>
    );
  }

  const agent = await getAgentWorkspace(company.id, slug);
  if (!agent) {
    return (
      <Messaging>
        <h1 className="text-xl font-semibold">Cet agent n’est pas dans votre équipe</h1>
        <p className="max-w-md text-sm text-neutral-600">
          Vérifiez l’équipe disponible et choisissez un collaborateur IA actif.
        </p>
        <Link
          href="/agents"
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700"
        >
          Voir mon équipe
        </Link>
      </Messaging>
    );
  }

  const [context, conversationId] = await Promise.all([
    loadCompanyContext(company.id, company.name),
    findAgentConversation({
      companyId: company.id,
      userId: user.id,
      companyAgentId: agent.companyAgentId,
    }),
  ]);
  const messages = conversationId
    ? await listConversationMessages(conversationId, company.id)
    : [];

  const promptAgent = {
    slug: agent.slug,
    name: agent.name,
    role: agent.role,
    department: agent.department,
    capabilities: agent.capabilities,
  };

  return (
    <AgentChat
      slug={agent.slug}
      name={agent.name}
      role={agent.role}
      department={agent.department}
      isActive={agent.isActive}
      companyName={company.name}
      capabilities={agent.capabilities}
      facts={buildFacts(context)}
      messages={messages}
      greeting={buildAgentGreeting(promptAgent, context)}
      llmReady={isLlmConfigured()}
    />
  );
}

function Messaging({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="relative flex max-w-lg flex-col items-start gap-4 overflow-hidden rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full bg-violet-200/50 blur-2xl"
        />
        {children}
      </div>
    </main>
  );
}

export default function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center text-sm text-neutral-500">
            Chargement de l’agent…
          </div>
        }
      >
        <AgentChatScreen params={params} />
      </Suspense>
    </div>
  );
}
