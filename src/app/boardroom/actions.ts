"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies";
import { listAgentWorkspaces } from "@/lib/conversations";
import {
  addBoardroomMessage,
  addBoardroomProposal,
  createBoardroomSession,
  getBoardroomSession,
  recordBoardroomDecision,
  setBoardroomSessionStatus,
} from "@/lib/boardroom";
import { loadCompanyContext } from "@/modules/agents/context";
import {
  analyzeIdeaWithAgent,
  consolidateProposal,
  reviewAcrossDepartments,
  type BoardroomAnalysis,
} from "@/modules/boardroom/engine";
import { createPlannedMission } from "@/modules/missions/create";
import { selectAgentsForMessage } from "@/modules/orchestrator/engine";

const MAX_IDEA_CHARS = 2000;
const uuidSchema = z.string().uuid();
const decisionSchema = z.enum(["APPROVED", "REJECTED", "MODIFICATION_REQUESTED"]);

/** Démarre une session Boardroom : analyses indépendantes, revue, consolidation. */
export async function startBoardroomAction(formData: FormData) {
  const idea = String(formData.get("idea") ?? "").trim();
  const invitedSlugs = formData
    .getAll("agents")
    .map((value) => String(value).trim())
    .filter(Boolean);

  if (idea.length === 0) {
    redirect(`/boardroom?error=${encodeURIComponent("Décris une idée pour lancer la session.")}`);
  }
  if (idea.length > MAX_IDEA_CHARS) {
    redirect(`/boardroom?error=${encodeURIComponent("Ton idée est trop longue (2000 caractères maximum).")}`);
  }

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "boardroom:convene");
  if (!access.ok) {
    redirect(`/boardroom?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;

  const team = await listAgentWorkspaces(company.id);
  const active = team.filter((agent) => agent.isActive);
  let selected = active.filter((agent) => invitedSlugs.includes(agent.slug));
  if (selected.length === 0) {
    selected = selectAgentsForMessage({ message: idea, agents: active });
  }
  if (selected.length === 0) {
    redirect(
      `/boardroom?error=${encodeURIComponent("Sélectionne au moins un agent actif, ou précise ton idée (ex. trésorerie, campagne, prospects, tâches).")}`,
    );
  }

  const context = await loadCompanyContext(company.id, company.name);
  const sessionId = await createBoardroomSession({
    companyId: company.id,
    userId: user.id,
    idea,
    participantCompanyAgentIds: selected.map((agent) => agent.companyAgentId),
  });
  const correlationId = `boardroom-${sessionId}`;

  try {
    const analyses: BoardroomAnalysis[] = [];
    for (const agent of selected) {
      const text = await analyzeIdeaWithAgent(
        {
          slug: agent.slug,
          name: agent.name,
          role: agent.role,
          department: agent.department,
          capabilities: agent.capabilities,
        },
        context,
        idea,
      );
      if (text) {
        analyses.push({ slug: agent.slug, name: agent.name, text });
        await addBoardroomMessage({
          companyId: company.id,
          sessionId,
          senderCompanyAgentId: agent.companyAgentId,
          messageType: "SHARE_FINDING",
          content: text,
          correlationId,
        });
      }
    }

    await setBoardroomSessionStatus({ companyId: company.id, sessionId, status: "DISCUSSING" });
    const review = await reviewAcrossDepartments(idea, analyses);
    const draft = await consolidateProposal(idea, analyses, review);
    const proposalContent =
      draft.actions.length > 0 && !draft.content.includes("Actions proposées")
        ? `${draft.content}\n\nActions proposées :\n- ${draft.actions.join("\n- ")}`
        : draft.content;
    await addBoardroomProposal({
      companyId: company.id,
      sessionId,
      title: draft.title,
      content: proposalContent,
    });
    await setBoardroomSessionStatus({
      companyId: company.id,
      sessionId,
      status: "AWAITING_CEO_REVIEW",
    });

    await recordAuditLog({
      companyId: company.id,
      actorKind: "user",
      actorUserId: user.id,
      action: "boardroom.session_started",
      entityType: "boardroom_session",
      entityId: sessionId,
      metadata: {
        participants: selected.map((agent) => agent.slug),
        analysesCount: analyses.length,
      },
    });
  } catch (error) {
    console.error("[boardroom] exécution de session échouée", error);
    await setBoardroomSessionStatus({
      companyId: company.id,
      sessionId,
      status: "CANCELLED",
    }).catch(() => undefined);
    redirect(
      `/boardroom/${sessionId}?error=${encodeURIComponent("La session n’a pas pu se terminer. Vérifie la configuration IA et relance une session.")}`,
    );
  }

  revalidatePath("/boardroom");
  revalidatePath("/dashboard");
  redirect(`/boardroom/${sessionId}`);
}

/** Décision CEO sur la proposition (approbation + création de mission, rejet, ou ajustements). */
export async function decideBoardroomAction(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const proposalIdRaw = String(formData.get("proposalId") ?? "").trim();
  const decisionRaw = String(formData.get("decision") ?? "").trim();
  const rationale = String(formData.get("rationale") ?? "").trim().slice(0, 1000) || null;

  if (!uuidSchema.safeParse(sessionId).success) {
    redirect(`/boardroom?error=${encodeURIComponent("Session Boardroom invalide.")}`);
  }
  if (proposalIdRaw && !uuidSchema.safeParse(proposalIdRaw).success) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent("Proposition Boardroom invalide.")}`);
  }
  const parsedDecision = decisionSchema.safeParse(decisionRaw);
  if (!parsedDecision.success) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent("Décision CEO invalide.")}`);
  }
  const decision = parsedDecision.data;

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "approvals:decide");
  if (!access.ok) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;

  const result = await recordBoardroomDecision({
    companyId: company.id,
    sessionId,
    proposalId: proposalIdRaw || null,
    decision,
    rationale,
    decidedByUserId: user.id,
  });
  if (!result.ok) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent(result.error)}`);
  }

  if (decision === "APPROVED") {
    const session = await getBoardroomSession(company.id, sessionId);
    if (session && !session.missionId) {
      const team = await listAgentWorkspaces(company.id);
      const participantSlugs = new Set(session.participants.map((p) => p.slug));
      const participantAgents = team.filter((a) => a.isActive && participantSlugs.has(a.slug));
      const candidateAgents = participantAgents.length > 0 ? participantAgents : team;
      const latestProposal = session.proposals[0];
      const objective = latestProposal
        ? `${session.idea}\n\nProposition approuvée (${latestProposal.title}) :\n${latestProposal.content}`
        : session.idea;

      if (candidateAgents.some((a) => a.isActive)) {
        await createPlannedMission({
          companyId: company.id,
          userId: user.id,
          objective: objective.slice(0, 2000),
          agents: candidateAgents,
          source: { kind: "boardroom", boardroomSessionId: sessionId },
        });
      }
    }
  }

  revalidatePath(`/boardroom/${sessionId}`);
  revalidatePath("/boardroom");
  revalidatePath("/missions");
  revalidatePath("/dashboard");
  redirect(`/boardroom/${sessionId}`);
}

/** Reprend la création de mission si l'approbation a été enregistrée avant une panne. */
export async function retryApprovedBoardroomMissionAction(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!uuidSchema.safeParse(sessionId).success) {
    redirect(`/boardroom?error=${encodeURIComponent("Session Boardroom invalide.")}`);
  }

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "approvals:decide");
  if (!access.ok) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;
  const session = await getBoardroomSession(company.id, sessionId);
  if (!session || session.status !== "APPROVED") {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent("Cette session n’a pas été approuvée.")}`);
  }
  if (session.missionId) redirect(`/missions/${session.missionId}`);

  const team = await listAgentWorkspaces(company.id);
  const participantSlugs = new Set(session.participants.map((participant) => participant.slug));
  const participants = team.filter((agent) => agent.isActive && participantSlugs.has(agent.slug));
  const agents = participants.length > 0 ? participants : team.filter((agent) => agent.isActive);
  if (agents.length === 0) {
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent("Aucun agent actif ne peut recevoir cette mission.")}`);
  }

  const proposal = session.proposals[0];
  const objective = proposal
    ? `${session.idea}\n\nProposition approuvée (${proposal.title}) :\n${proposal.content}`
    : session.idea;
  let missionId: string;
  try {
    ({ missionId } = await createPlannedMission({
      companyId: company.id,
      userId: user.id,
      objective: objective.slice(0, 2000),
      agents,
      source: { kind: "boardroom", boardroomSessionId: sessionId },
    }));
  } catch (error) {
    console.error("[boardroom] reprise de création de mission échouée", error);
    redirect(`/boardroom/${sessionId}?error=${encodeURIComponent("La mission n’a pas pu être créée. Tu peux réessayer.")}`);
  }
  revalidatePath(`/boardroom/${sessionId}`);
  revalidatePath("/boardroom");
  revalidatePath("/missions");
  revalidatePath("/dashboard");
  redirect(`/missions/${missionId}`);
}
