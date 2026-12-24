import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { getUserCompany } from "@/lib/companies";
import { listAgentWorkspaces } from "@/lib/conversations";
import { listBoardroomSessions } from "@/lib/boardroom";
import { BOARDROOM_STEPS } from "@/modules/boardroom";
import { startBoardroomAction } from "./actions";

export const metadata: Metadata = {
  title: "AI Boardroom",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  ANALYZING: "Analyse en cours",
  DISCUSSING: "Discussion",
  AWAITING_CEO_REVIEW: "En attente de ta revue",
  APPROVED: "Approuvée",
  REJECTED: "Rejetée",
  CANCELLED: "Annulée",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

async function BoardroomHome({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, user] = await Promise.all([searchParams, requireUser()]);
  const company = await getUserCompany(user.id);

  if (!company) {
    return (
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">AI Boardroom</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-600">
            Crée ton entreprise pour réunir ton équipe IA autour d’une idée et obtenir une proposition
            consolidée à valider.
          </p>
          <Link
            href="/onboarding"
            className="mt-5 inline-flex rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Créer mon entreprise
          </Link>
        </div>
      </main>
    );
  }

  const [team, sessions] = await Promise.all([
    listAgentWorkspaces(company.id),
    listBoardroomSessions(company.id),
  ]);
  const activeTeam = team.filter((agent) => agent.isActive);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-violet-600">AI Boardroom</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-900">
            Réunis ton équipe autour d’une idée
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-600">
            Chaque agent analyse l’idée depuis son département, l’orchestrateur consolide une proposition,
            et tu valides (ou demandes des ajustements) avant exécution.
          </p>
        </div>
      </header>

      <ol className="mt-6 flex flex-wrap gap-1.5" aria-label="Étapes du Boardroom">
        {BOARDROOM_STEPS.map((step, index) => (
          <li
            key={step}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-2.5 py-1 text-xs font-medium text-neutral-600"
          >
            <span className="text-violet-600">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>

      {error ? (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <section className="mt-6 rounded-3xl border border-black/[0.06] bg-white p-6 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)] sm:p-8">
        <h2 className="text-lg font-semibold text-neutral-900">Nouvelle session</h2>
        <form action={startBoardroomAction} className="mt-4 space-y-5">
          <div>
            <label htmlFor="boardroom-idea" className="text-sm font-medium text-neutral-900">
              Ton idée
            </label>
            <textarea
              id="boardroom-idea"
              name="idea"
              required
              rows={4}
              maxLength={2000}
              placeholder="Ex. Lancer une campagne Ads de 50 $ pour promouvoir notre nouvelle offre…"
              className="mt-2 w-full resize-y rounded-2xl border border-neutral-200 px-4 py-3 text-sm leading-relaxed text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-neutral-900">
              Agents invités <span className="font-normal text-neutral-500">(aucun sélection = auto par ton idée)</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {activeTeam.map((agent) => {
                return (
                  <label
                    key={agent.slug}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-neutral-50 py-1.5 pl-1.5 pr-3 text-sm text-neutral-700 transition hover:bg-white has-checked:border-violet-500 has-checked:bg-violet-50 has-checked:text-violet-900"
                  >
                    <input type="checkbox" name="agents" value={agent.slug} className="peer sr-only" />
                    <AgentAvatar slug={agent.slug} name={agent.name} size="xs" />
                    {agent.name}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <button
            type="submit"
            className="inline-flex rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Lancer la session
          </button>
        </form>
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold text-neutral-900">Sessions précédentes</h2>
        {sessions.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-4 py-6 text-sm text-neutral-500">
            Aucune session pour le moment. Lance ta première idée ci-dessus.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-black/[0.06] rounded-3xl border border-black/[0.06] bg-white shadow-[0_16px_40px_-16px_rgba(16,24,40,0.15)]">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link
                  href={`/boardroom/${session.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-neutral-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-neutral-900">{session.idea}</span>
                    <span className="mt-0.5 block text-xs text-neutral-500">
                      {new Date(session.createdAt).toLocaleDateString("fr-FR", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {session.missionId ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                        Mission liée
                      </span>
                    ) : null}
                    <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-800">
                      {statusLabel(session.status)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function BoardroomPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-6 py-16 text-sm text-neutral-500">
          Chargement du Boardroom…
        </main>
      }
    >
      <BoardroomHome searchParams={searchParams} />
    </Suspense>
  );
}
