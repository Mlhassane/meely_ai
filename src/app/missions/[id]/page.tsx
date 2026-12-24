import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import { getMission } from "@/lib/missions";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { MISSION_TRANSITIONS } from "@/modules/missions/lifecycle";
import type { MissionStatus } from "@/modules/missions/types";
import { executeTaskAction, transitionMissionAction } from "../actions";

export const metadata: Metadata = {
  title: "Mission",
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

const TASK_LABELS: Record<string, string> = {
  TODO: "À faire",
  IN_PROGRESS: "En cours",
  REVIEW: "En revue",
  COMPLETED: "Terminée",
  BLOCKED: "Bloquée",
  FAILED: "Échouée",
  CANCELLED: "Annulée",
};

const NOMINAL_PATH: MissionStatus[] = [
  "CREATED",
  "UNDERSTANDING",
  "CONTEXT_RETRIEVAL",
  "PLANNING",
  "ASSIGNED",
  "IN_PROGRESS",
  "REVIEW",
  "AWAITING_APPROVAL",
  "EXECUTION",
  "COMPLETED",
];

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

async function MissionDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }, user] = await Promise.all([params, searchParams, requireUser()]);
  const company = await getUserCompany(user.id);

  if (!company) {
    return (
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
          <h1 className="text-xl font-semibold text-neutral-900">Mission</h1>
          <p className="mt-2 max-w-md text-sm text-neutral-600">Crée ton entreprise pour accéder à cette mission.</p>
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

  const mission = await getMission(company.id, id);
  if (!mission) {
    return (
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
          <h1 className="text-xl font-semibold text-neutral-900">Mission introuvable</h1>
          <p className="mt-2 max-w-md text-sm text-neutral-600">
            Cette mission n’existe pas ou n’appartient pas à ton entreprise.
          </p>
          <Link
            href="/missions"
            className="mt-5 inline-flex rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Retour aux missions
          </Link>
        </div>
      </main>
    );
  }

  const nextStatuses = MISSION_TRANSITIONS[mission.status] ?? [];
  const currentIndex = NOMINAL_PATH.indexOf(mission.status);
  const completedTasks = mission.tasks.filter((t) => t.status === "COMPLETED").length;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/missions" className="text-sm font-medium text-violet-700 hover:underline">
        ← Toutes les missions
      </Link>

      {error ? (
        <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{mission.title}</h1>
          <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-neutral-600">
            {mission.objective}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {completedTasks}/{mission.tasks.length} tâches terminées · créée le{" "}
            {new Date(mission.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
          {statusLabel(mission.status)}
        </span>
      </header>

      <ol className="mt-6 flex flex-wrap items-center gap-1" aria-label="Progression de la mission">
        {NOMINAL_PATH.map((step, index) => {
          const isDone = currentIndex >= 0 && index < currentIndex;
          const isCurrent = step === mission.status;
          return (
            <li key={step} className="flex items-center gap-1">
              <span
                className={
                  isCurrent
                    ? "rounded-full bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-white"
                    : isDone
                      ? "rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-800"
                      : "rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-500"
                }
              >
                {statusLabel(step)}
              </span>
              {index < NOMINAL_PATH.length - 1 ? <span aria-hidden className="text-neutral-300">→</span> : null}
            </li>
          );
        })}
      </ol>

      {nextStatuses.length > 0 ? (
        <form action={transitionMissionAction} className="mt-5 flex flex-wrap items-center gap-2">
          <input type="hidden" name="missionId" value={mission.id} />
          <span className="text-sm font-medium text-neutral-700">Faire passer la mission à :</span>
          {nextStatuses.map((status) => (
            <button
              key={status}
              type="submit"
              name="to"
              value={status}
              className="rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-neutral-800 ring-1 ring-neutral-300 transition hover:bg-neutral-100"
            >
              {statusLabel(status)}
            </button>
          ))}
        </form>
      ) : null}

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Tâches</h2>
        {mission.tasks.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-4 py-6 text-sm text-neutral-500">
            Aucune tâche pour le moment.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {mission.tasks.map((task) => (
              <li
                key={task.id}
                className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.12)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900">{task.title}</p>
                    {task.description ? (
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-neutral-600">
                        {task.description}
                      </p>
                    ) : null}
                    {task.assignees.length > 0 ? (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {task.assignees.map((assignee) => (
                          <li
                            key={assignee.companyAgentId}
                            className="inline-flex items-center gap-1.5 rounded-full bg-neutral-50 py-1 pl-1 pr-2.5 text-xs font-medium text-neutral-700 ring-1 ring-black/[0.06]"
                          >
                            <AgentAvatar slug={assignee.slug} name={assignee.name} size="xs" />
                            {assignee.name}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-700">
                      {TASK_LABELS[task.status] ?? task.status}
                    </span>
                    {task.status === "TODO" || task.status === "FAILED" ? (
                      <form action={executeTaskAction}>
                        <input type="hidden" name="missionId" value={mission.id} />
                        <input type="hidden" name="taskId" value={task.id} />
                        <button
                          type="submit"
                          className="rounded-full bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-700"
                        >
                          {task.status === "FAILED" ? "Réessayer" : "Exécuter"}
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mission.deliverables.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Livrables</h2>
          <ul className="mt-3 space-y-3">
            {mission.deliverables.map((deliverable) => (
              <li
                key={deliverable.id}
                className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-neutral-900">{deliverable.title}</p>
                  <p className="text-xs text-neutral-500">
                    {deliverable.producedByName ? `par ${deliverable.producedByName} · ` : ""}
                    {new Date(deliverable.createdAt).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                {deliverable.content ? (
                  <p className="mt-3 max-h-72 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-neutral-700">
                    {deliverable.content}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export default function MissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-6 py-16 text-sm text-neutral-500">
          Chargement de la mission…
        </main>
      }
    >
      <MissionDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
