import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import { listMissions } from "@/lib/missions";
import { createMissionAction } from "./actions";

export const metadata: Metadata = {
  title: "Missions",
};

const STATUS_LABELS: Record<string, string> = {
  CREATED: "Créée",
  UNDERSTANDING: "Compréhension",
  CONTEXT_RETRIEVAL: "Contexte",
  PLANNING: "Planification",
  ASSIGNED: "Assignée",
  IN_PROGRESS: "En cours",
  REVIEW: "En revue",
  AWAITING_APPROVAL: "En attente d'approbation",
  EXECUTION: "Exécution",
  COMPLETED: "Terminée",
  NEEDS_CLARIFICATION: "Clarification requise",
  BLOCKED: "Bloquée",
  FAILED: "Échouée",
  CANCELLED: "Annulée",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

async function MissionsHome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, user] = await Promise.all([searchParams, requireUser()]);
  const company = await getUserCompany(user.id);

  if (!company) {
    return (
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Missions</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-600">
            Crée ton entreprise pour confier des objectifs à ton équipe IA et suivre leur exécution.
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

  const missions = await listMissions(company.id);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-violet-600">Missions</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-900">Confie un objectif à ton équipe</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-600">
          L’orchestrateur découpe l’objectif en tâches assignées aux agents concernés. Chaque tâche exécutée
          produit un livrable à valider — rien n’est envoyé ni publié sans ton accord.
        </p>
      </header>

      {error ? (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <section className="mt-6 rounded-3xl border border-black/[0.06] bg-white p-6 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)] sm:p-8">
        <h2 className="text-lg font-semibold text-neutral-900">Nouvelle mission</h2>
        <form action={createMissionAction} className="mt-4 space-y-4">
          <div>
            <label htmlFor="mission-objective" className="text-sm font-medium text-neutral-900">
              Objectif
            </label>
            <textarea
              id="mission-objective"
              name="objective"
              required
              rows={3}
              maxLength={2000}
              placeholder="Ex. Préparer un premier budget marketing et vérifier que la trésorerie peut le supporter…"
              className="mt-2 w-full resize-y rounded-2xl border border-neutral-200 px-4 py-3 text-sm leading-relaxed text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
            />
          </div>
          <button
            type="submit"
            className="inline-flex rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Planifier et assigner
          </button>
        </form>
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold text-neutral-900">Missions récentes</h2>
        {missions.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-4 py-6 text-sm text-neutral-500">
            Aucune mission pour le moment. Décris un premier objectif ci-dessus.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-black/[0.06] rounded-3xl border border-black/[0.06] bg-white shadow-[0_16px_40px_-16px_rgba(16,24,40,0.15)]">
            {missions.map((mission) => {
              const pct =
                mission.totalTasks > 0 ? Math.round((mission.completedTasks / mission.totalTasks) * 100) : 0;
              return (
                <li key={mission.id}>
                  <Link
                    href={`/missions/${mission.id}`}
                    className="block px-5 py-4 transition hover:bg-neutral-50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-neutral-900">{mission.title}</span>
                        <span className="mt-0.5 block text-xs text-neutral-500">
                          {mission.completedTasks}/{mission.totalTasks} tâches ·{" "}
                          {new Date(mission.createdAt).toLocaleDateString("fr-FR", {
                            day: "numeric",
                            month: "long",
                          })}
                        </span>
                      </span>
                      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-800">
                        {statusLabel(mission.status)}
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                      <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function MissionsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-6 py-16 text-sm text-neutral-500">
          Chargement des missions…
        </main>
      }
    >
      <MissionsHome searchParams={searchParams} />
    </Suspense>
  );
}
