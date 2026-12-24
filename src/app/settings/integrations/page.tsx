import Link from "next/link";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getUserCompanyMembership } from "@/lib/companies/create-company";
import { getDb } from "@/lib/database/client";
import { companyAgents, agentDefinitions, integrationAccounts, integrationPermissions, integrations } from "@/lib/database/schema";
import { hasPermission } from "@/lib/permissions";
import { disconnectGmail, saveGmailAgentAccess } from "./actions";

const notice: Record<string, string> = {
  connected: "Gmail est connecté à Meely.", disconnected: "Le connecteur Gmail a été déconnecté.",
  cancelled: "La connexion Google a été annulée.", invalid_callback: "Réponse Google invalide. Réessaie.",
  expired_state: "La demande a expiré. Relance la connexion.", connection_error: "Google n’a pas pu terminer la connexion. Vérifie la configuration OAuth.",
  setup_required: "Ajoute GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans .env.local. Active Gmail API, configure le callback OAuth, puis redémarre Meely.",
};

type IntegrationsPageProps = { searchParams: Promise<{ gmail?: string; saved?: string; error?: string }> };

async function IntegrationsContent({ searchParams }: IntegrationsPageProps) {
  const user = await getCurrentUser();
  const membership = user ? await getUserCompanyMembership(user.id) : null;
  const params = await searchParams;
  const canManage = !!membership && hasPermission(membership.role, "integrations:manage");
  const db = getDb();
  const [integration] = membership ? await db.select().from(integrations).where(and(eq(integrations.companyId, membership.id), eq(integrations.provider, "gmail"))).limit(1) : [];
  const [account] = integration ? await db.select().from(integrationAccounts).where(eq(integrationAccounts.integrationId, integration.id)).limit(1) : [];
  const agents = membership ? await db.select({ id: companyAgents.id, name: agentDefinitions.name, slug: agentDefinitions.slug }).from(companyAgents)
    .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id)).where(eq(companyAgents.companyId, membership.id)).orderBy(asc(agentDefinitions.name)) : [];
  const grants = account ? await db.select().from(integrationPermissions).where(eq(integrationPermissions.integrationAccountId, account.id)) : [];
  const readAgents = new Set(grants.filter((grant) => grant.permission === "gmail:read").map((grant) => grant.companyAgentId));
  const draftAgents = new Set(grants.filter((grant) => grant.permission === "gmail:draft").map((grant) => grant.companyAgentId));
  const connected = integration?.status === "CONNECTED" && !!account;
  const canDraft = account?.grantedScopes.includes("https://www.googleapis.com/auth/gmail.compose") ?? false;

  return <main className="mx-auto max-w-4xl px-6 py-10">
    <Link href="/dashboard" className="text-sm text-zinc-500 hover:text-zinc-900">← Retour au tableau de bord</Link>
    <h1 className="mt-5 text-3xl font-semibold tracking-tight">Intégrations</h1>
    <p className="mt-2 text-zinc-600">Connecte les outils de l’entreprise et choisis quels agents peuvent y accéder.</p>
    {params.gmail && notice[params.gmail] ? <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice[params.gmail]}</p> : null}
    {params.saved ? <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Les permissions Gmail des agents ont été enregistrées.</p> : null}
    {params.error ? <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-900">Action refusée ou connecteur indisponible.</p> : null}
    <section className="mt-8 rounded-2xl border border-zinc-200 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">E-mail</div><h2 className="mt-1 text-xl font-semibold">Gmail</h2>
          <p className="mt-2 text-sm text-zinc-600">{connected ? `Connecté en tant que ${account.email}` : "Aucun compte Gmail connecté."}</p>
          <p className="mt-2 text-xs text-zinc-500">{connected ? canDraft ? "Lecture et création de brouillons." : "Lecture seule." : "La lecture et la recherche démarrent en mode lecture seule."}</p>
        </div>
        {canManage ? <div className="flex flex-wrap gap-2">
          <a href="/api/integrations/gmail/connect?mode=read" className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white">{connected ? "Reconnecter en lecture" : "Connecter Gmail"}</a>
          {connected && !canDraft ? <a href="/api/integrations/gmail/connect?mode=drafts" className="rounded-lg border px-4 py-2 text-sm font-medium">Autoriser les brouillons</a> : null}
          {connected ? <form action={disconnectGmail}><button className="rounded-lg border border-red-200 px-4 py-2 text-sm text-red-700">Déconnecter</button></form> : null}
        </div> : <p className="text-sm text-zinc-500">Seul le CEO peut gérer le connecteur.</p>}
      </div>
      {connected && canManage ? <form action={saveGmailAgentAccess} className="mt-8 border-t border-zinc-100 pt-6">
        <input type="hidden" name="accountId" value={account.id} />
        <h3 className="font-medium">Accès des agents</h3>
        <p className="mt-1 text-sm text-zinc-500">La lecture permet de rechercher et résumer les messages. Les brouillons permettent uniquement de préparer une réponse dans Gmail.</p>
        <div className="mt-4 divide-y divide-zinc-100">{agents.map((agent) => <div key={agent.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span className="font-medium">{agent.name}</span><div className="flex gap-5 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="agentId" value={agent.id} defaultChecked={readAgents.has(agent.id)} /> Lecture</label>
            <label className="flex items-center gap-2 text-zinc-600"><input type="checkbox" name="draftAgentId" value={agent.id} defaultChecked={draftAgents.has(agent.id)} disabled={!canDraft} /> Brouillons</label>
          </div>
        </div>)}</div>
        <button className="mt-4 rounded-lg bg-[#b6f56a] px-4 py-2 text-sm font-semibold text-zinc-950">Enregistrer les accès</button>
      </form> : null}
    </section>
    <p className="mt-6 text-xs leading-5 text-zinc-500">Meely ne supprime pas d’e-mails et n’envoie pas de messages. Les contenus consultés par les agents peuvent être transmis au fournisseur IA configuré pour produire une réponse ; évite d’activer l’accès pour des agents qui n’en ont pas besoin.</p>
    {!membership ? <p className="mt-4 text-sm text-zinc-500">Crée une entreprise pour configurer ses intégrations.</p> : null}
  </main>;
}

function IntegrationsLoading() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10" aria-label="Chargement des intégrations">
      <div className="h-4 w-36 animate-pulse rounded bg-zinc-200" />
      <div className="mt-6 h-9 w-56 animate-pulse rounded bg-zinc-200" />
      <div className="mt-3 h-5 w-80 max-w-full animate-pulse rounded bg-zinc-100" />
      <div className="mt-8 h-64 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
    </main>
  );
}

export default function IntegrationsPage(props: IntegrationsPageProps) {
  return (
    <Suspense fallback={<IntegrationsLoading />}>
      <IntegrationsContent {...props} />
    </Suspense>
  );
}
