import type { Metadata } from "next";
import Link from "next/link";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import { getBoardroomSession } from "@/lib/boardroom";
import { decideBoardroomAction, retryApprovedBoardroomMissionAction } from "../actions";

export const metadata: Metadata = {
  title: "Session Boardroom",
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

const DECISION_LABELS: Record<string, string> = {
  APPROVED: "Approuvée",
  REJECTED: "Rejetée",
  MODIFICATION_REQUESTED: "Ajustements demandés",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

async function BoardroomDetail({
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
          <h1 className="text-xl font-semibold text-neutral-900">Session Boardroom</h1>
          <p className="mt-2 max-w-md text-sm text-neutral-600">
            Crée ton entreprise pour accéder à cette session.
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

  const session = await getBoardroomSession(company.id, id);
  if (!session) {
    return (
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-black/[0.06] bg-white p-8 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.2)]">
          <h1 className="text-xl font-semibold text-neutral-900">Session introuvable</h1>
          <p className="mt-2 max-w-md text-sm text-neutral-600">
            Cette session n’existe pas ou n’appartient pas à ton entreprise.
          </p>
          <Link
            href="/boardroom"
            className="mt-5 inline-flex rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700"
          >
            Retour au Boardroom
          </Link>
        </div>
      </main>
    );
  }

  const latestProposal = session.proposals[0] ?? null;
  const awaitingReview = session.status === "AWAITING_CEO_REVIEW";
  const decided = session.status === "APPROVED" || session.status === "REJECTED";

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/boardroom" className="text-sm font-medium text-violet-700 hover:underline">
        ← Toutes les sessions
      </Link>

      {error ? (
        <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">« {session.idea} »</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {new Date(session.createdAt).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
        <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
          {statusLabel(session.status)}
        </span>
      </header>

      {session.participants.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Participants</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {session.participants.map((participant) => (
              <li
                key={participant.companyAgentId}
                className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white py-1.5 pl-1.5 pr-3 text-sm text-neutral-700"
              >
                <AgentAvatar slug={participant.slug} name={participant.name} size="xs" />
                {participant.name}
                <span className="text-xs text-neutral-400">{participant.department}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {session.messages.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Analyses des agents</h2>
          <ul className="mt-3 space-y-3">
            {session.messages.map((message) => {
              const name = message.senderName ?? "Équipe";
              const slug = message.senderSlug ?? "";
              return (
                <li
                  key={message.id}
                  className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-[0_16px_40px_-16px_rgba(16,24,40,0.12)]"
                >
                  <div className="flex items-center gap-2.5">
                    {slug ? <AgentAvatar slug={slug} name={name} size="sm" /> : null}
                    <p className="text-sm font-semibold text-neutral-900">{name}</p>
                    <p className="text-xs text-neutral-400">
                      {new Date(message.createdAt).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-neutral-700">{message.content}</p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {latestProposal ? (
        <section className="mt-8 rounded-3xl border border-violet-200 bg-violet-50/60 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-neutral-900">{latestProposal.title}</h2>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-violet-800 shadow-sm">
              {latestProposal.status === "ACCEPTED"
                ? "Acceptée"
                : latestProposal.status === "REJECTED"
                  ? "Rejetée"
                  : "Soumise à ta revue"}
            </span>
          </div>
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-neutral-700">{latestProposal.content}</p>

          {awaitingReview ? (
            <form action={decideBoardroomAction} className="mt-6 space-y-3 border-t border-violet-200/70 pt-5">
              <input type="hidden" name="sessionId" value={session.id} />
              <input type="hidden" name="proposalId" value={latestProposal.id} />
              <label htmlFor="boardroom-rationale" className="block text-sm font-medium text-neutral-900">
                Commentaire (optionnel)
              </label>
              <textarea
                id="boardroom-rationale"
                name="rationale"
                rows={2}
                maxLength={1000}
                placeholder="Précise ce que tu veux ajuster, si besoin…"
                className="w-full resize-y rounded-2xl border border-violet-200 bg-white px-4 py-3 text-sm leading-relaxed text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  name="decision"
                  value="APPROVED"
                  className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700"
                >
                  Approuver
                </button>
                <button
                  type="submit"
                  name="decision"
                  value="MODIFICATION_REQUESTED"
                  className="rounded-full bg-white px-4 py-2 text-sm font-medium text-neutral-800 ring-1 ring-neutral-300 transition hover:bg-neutral-100"
                >
                  Demander des ajustements
                </button>
                <button
                  type="submit"
                  name="decision"
                  value="REJECTED"
                  className="rounded-full bg-white px-4 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200 transition hover:bg-red-50"
                >
                  Rejeter
                </button>
              </div>
            </form>
          ) : null}

          {decided ? (
            <div className="mt-5 space-y-3 border-t border-violet-200/70 pt-4">
              <p className="text-sm text-neutral-600">
                Décision prise : {statusLabel(session.status)}. La proposition est conservée dans l’historique.
              </p>
              {session.missionId ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
                  <p className="text-sm font-medium text-emerald-900">
                    Une mission a été créée et assignée à ton équipe à partir de cette proposition.
                  </p>
                  <Link
                    href={`/missions/${session.missionId}`}
                    className="inline-flex rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Voir la mission →
                  </Link>
                </div>
              ) : null}
              {session.status === "APPROVED" && !session.missionId ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3">
                  <p className="text-sm text-amber-900">
                    L’approbation est enregistrée, mais la mission n’a pas encore été créée.
                  </p>
                  <form action={retryApprovedBoardroomMissionAction} className="mt-3">
                    <input type="hidden" name="sessionId" value={session.id} />
                    <button
                      type="submit"
                      className="rounded-full bg-amber-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-800"
                    >
                      Créer ou récupérer la mission
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-4 py-6 text-sm text-neutral-500">
          Aucune proposition pour le moment.
        </p>
      )}

      {session.decisions.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Historique des décisions</h2>
          <ul className="mt-3 space-y-2">
            {session.decisions.map((decision) => (
              <li
                key={decision.id}
                className="rounded-2xl border border-black/[0.06] bg-white px-4 py-3 text-sm text-neutral-700"
              >
                <span className="font-semibold text-neutral-900">
                  {DECISION_LABELS[decision.decision] ?? decision.decision}
                </span>
                <span className="text-neutral-400">
                  {" "}
                  ·{" "}
                  {new Date(decision.createdAt).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {decision.rationale ? <span className="block mt-1 text-neutral-600">« {decision.rationale} »</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export default function BoardroomSessionPage({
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
          Chargement de la session…
        </main>
      }
    >
      <BoardroomDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
