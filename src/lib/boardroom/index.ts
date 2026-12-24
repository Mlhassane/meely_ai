import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getDb } from "@/lib/database/client";
import {
  agentDefinitions,
  boardroomDecisions,
  boardroomMessages,
  boardroomParticipants,
  boardroomProposals,
  boardroomSessions,
  companyAgents,
  companyMembers,
} from "@/lib/database/schema/index";
import type { Department } from "@/modules/agents";

export type BoardroomSessionStatusValue =
  | "DRAFT"
  | "ANALYZING"
  | "DISCUSSING"
  | "AWAITING_CEO_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export interface BoardroomParticipantRow {
  companyAgentId: string;
  slug: string;
  name: string;
  department: Department;
}

export interface BoardroomMessageRow {
  id: string;
  senderCompanyAgentId: string | null;
  senderName: string | null;
  senderSlug: string | null;
  messageType: string;
  content: string;
  createdAt: Date;
}

export interface BoardroomProposalRow {
  id: string;
  title: string;
  content: string;
  status: string;
  createdAt: Date;
}

export interface BoardroomDecisionRow {
  id: string;
  decision: string;
  rationale: string | null;
  createdAt: Date;
}

const uuidSchema = z.string().uuid();

export interface BoardroomSessionDetail {
  id: string;
  missionId: string | null;
  idea: string;
  status: BoardroomSessionStatusValue;
  createdAt: Date;
  participants: BoardroomParticipantRow[];
  messages: BoardroomMessageRow[];
  proposals: BoardroomProposalRow[];
  decisions: BoardroomDecisionRow[];
}

export interface BoardroomSessionSummary {
  id: string;
  missionId: string | null;
  idea: string;
  status: BoardroomSessionStatusValue;
  createdAt: Date;
}

export async function createBoardroomSession(input: {
  companyId: string;
  userId: string;
  idea: string;
  participantCompanyAgentIds: readonly string[];
}): Promise<string> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ userId: companyMembers.userId })
      .from(companyMembers)
      .where(
        and(
          eq(companyMembers.companyId, input.companyId),
          eq(companyMembers.userId, input.userId),
        ),
      )
      .limit(1);
    if (!membership) throw new Error("L'utilisateur n'est pas membre de cette entreprise.");

    const participantIds = [...new Set(input.participantCompanyAgentIds)];
    if (participantIds.length > 0) {
      const participants = await tx
        .select({ id: companyAgents.id })
        .from(companyAgents)
        .where(
          and(
            eq(companyAgents.companyId, input.companyId),
            inArray(companyAgents.id, participantIds),
            eq(companyAgents.isActive, true),
          ),
        );
      if (participants.length !== participantIds.length) {
        throw new Error("Un participant Boardroom est inconnu, inactif ou appartient à une autre entreprise.");
      }
    }

    const [session] = await tx
      .insert(boardroomSessions)
      .values({
        companyId: input.companyId,
        idea: input.idea.trim(),
        status: "ANALYZING",
        createdByUserId: input.userId,
      })
      .returning();
    if (!session) throw new Error("Création de la session Boardroom échouée");

    if (participantIds.length > 0) {
      await tx.insert(boardroomParticipants).values(
        participantIds.map((companyAgentId) => ({
          companyId: input.companyId,
          sessionId: session.id,
          companyAgentId,
          invitedByUserId: input.userId,
        })),
      );
    }
    return session.id;
  });
}

export async function setBoardroomSessionStatus(input: {
  companyId: string;
  sessionId: string;
  status: BoardroomSessionStatusValue;
}): Promise<void> {
  const db = getDb();
  await db
    .update(boardroomSessions)
    .set({ status: input.status })
    .where(
      and(eq(boardroomSessions.id, input.sessionId), eq(boardroomSessions.companyId, input.companyId)),
    );
}

export async function addBoardroomMessage(input: {
  companyId: string;
  sessionId: string;
  senderCompanyAgentId: string | null;
  senderUserId?: string | null;
  messageType:
    | "REQUEST_INFORMATION"
    | "REQUEST_ANALYSIS"
    | "SHARE_FINDING"
    | "REQUEST_REVIEW"
    | "CHALLENGE_PROPOSAL"
    | "SUBMIT_DELIVERABLE"
    | "REPORT_BLOCKER"
    | "REQUEST_APPROVAL";
  content: string;
  correlationId: string;
}): Promise<void> {
  const db = getDb();
  await db.insert(boardroomMessages).values({
    companyId: input.companyId,
    sessionId: input.sessionId,
    senderCompanyAgentId: input.senderCompanyAgentId,
    senderUserId: input.senderUserId ?? null,
    messageType: input.messageType,
    content: input.content,
    correlationId: input.correlationId,
  });
}

export async function addBoardroomProposal(input: {
  companyId: string;
  sessionId: string;
  title: string;
  content: string;
}): Promise<string> {
  const db = getDb();
  const [proposal] = await db
    .insert(boardroomProposals)
    .values({
      companyId: input.companyId,
      sessionId: input.sessionId,
      title: input.title,
      content: input.content,
      status: "SUBMITTED",
    })
    .returning();
  if (!proposal) throw new Error("Création de la proposition Boardroom échouée");
  return proposal.id;
}

export async function listBoardroomSessions(companyId: string): Promise<BoardroomSessionSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: boardroomSessions.id,
      missionId: boardroomSessions.missionId,
      idea: boardroomSessions.idea,
      status: boardroomSessions.status,
      createdAt: boardroomSessions.createdAt,
    })
    .from(boardroomSessions)
    .where(eq(boardroomSessions.companyId, companyId))
    .orderBy(desc(boardroomSessions.createdAt))
    .limit(50);
  return rows as BoardroomSessionSummary[];
}

export async function getBoardroomSession(
  companyId: string,
  sessionId: string,
): Promise<BoardroomSessionDetail | null> {
  if (!uuidSchema.safeParse(sessionId).success) return null;
  const db = getDb();
  const [session] = await db
    .select({
      id: boardroomSessions.id,
      missionId: boardroomSessions.missionId,
      idea: boardroomSessions.idea,
      status: boardroomSessions.status,
      createdAt: boardroomSessions.createdAt,
    })
    .from(boardroomSessions)
    .where(
      and(eq(boardroomSessions.id, sessionId), eq(boardroomSessions.companyId, companyId)),
    )
    .limit(1);
  if (!session) return null;

  const [participantRows, messageRows, proposalRows, decisionRows] = await Promise.all([
    db
      .select({
        companyAgentId: boardroomParticipants.companyAgentId,
        slug: agentDefinitions.slug,
        name: agentDefinitions.name,
        department: agentDefinitions.department,
      })
      .from(boardroomParticipants)
      .innerJoin(companyAgents, eq(boardroomParticipants.companyAgentId, companyAgents.id))
      .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
      .where(
        and(
          eq(boardroomParticipants.sessionId, sessionId),
          eq(boardroomParticipants.companyId, companyId),
        ),
      ),
    db
      .select({
        id: boardroomMessages.id,
        senderCompanyAgentId: boardroomMessages.senderCompanyAgentId,
        senderName: agentDefinitions.name,
        senderSlug: agentDefinitions.slug,
        messageType: boardroomMessages.messageType,
        content: boardroomMessages.content,
        createdAt: boardroomMessages.createdAt,
      })
      .from(boardroomMessages)
      .leftJoin(companyAgents, eq(boardroomMessages.senderCompanyAgentId, companyAgents.id))
      .leftJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
      .where(
        and(
          eq(boardroomMessages.sessionId, sessionId),
          eq(boardroomMessages.companyId, companyId),
        ),
      )
      .orderBy(asc(boardroomMessages.createdAt)),
    db
      .select({
        id: boardroomProposals.id,
        title: boardroomProposals.title,
        content: boardroomProposals.content,
        status: boardroomProposals.status,
        createdAt: boardroomProposals.createdAt,
      })
      .from(boardroomProposals)
      .where(
        and(
          eq(boardroomProposals.sessionId, sessionId),
          eq(boardroomProposals.companyId, companyId),
        ),
      )
      .orderBy(desc(boardroomProposals.createdAt)),
    db
      .select({
        id: boardroomDecisions.id,
        decision: boardroomDecisions.decision,
        rationale: boardroomDecisions.rationale,
        createdAt: boardroomDecisions.createdAt,
      })
      .from(boardroomDecisions)
      .where(
        and(
          eq(boardroomDecisions.sessionId, sessionId),
          eq(boardroomDecisions.companyId, companyId),
        ),
      )
      .orderBy(desc(boardroomDecisions.createdAt)),
  ]);

  return {
    id: session.id,
    missionId: session.missionId,
    idea: session.idea,
    status: session.status as BoardroomSessionStatusValue,
    createdAt: session.createdAt,
    participants: participantRows as BoardroomParticipantRow[],
    messages: messageRows as BoardroomMessageRow[],
    proposals: proposalRows as BoardroomProposalRow[],
    decisions: decisionRows as BoardroomDecisionRow[],
  };
}

export async function linkBoardroomMission(input: {
  companyId: string;
  sessionId: string;
  missionId: string;
}): Promise<void> {
  await getDb()
    .update(boardroomSessions)
    .set({ missionId: input.missionId })
    .where(
      and(
        eq(boardroomSessions.id, input.sessionId),
        eq(boardroomSessions.companyId, input.companyId),
      ),
    );
}

export type RecordDecisionResult =
  | { ok: true }
  | { ok: false; error: string };

export async function recordBoardroomDecision(input: {
  companyId: string;
  sessionId: string;
  proposalId: string | null;
  decision: "APPROVED" | "REJECTED" | "MODIFICATION_REQUESTED";
  rationale: string | null;
  decidedByUserId: string;
}): Promise<RecordDecisionResult> {
  if (!uuidSchema.safeParse(input.sessionId).success) {
    return { ok: false, error: "Session introuvable." };
  }
  if (input.proposalId && !uuidSchema.safeParse(input.proposalId).success) {
    return { ok: false, error: "Proposition invalide." };
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select({ id: boardroomSessions.id, status: boardroomSessions.status })
      .from(boardroomSessions)
      .where(
        and(
          eq(boardroomSessions.id, input.sessionId),
          eq(boardroomSessions.companyId, input.companyId),
        ),
      )
      .limit(1)
      .for("update");

    if (!session) {
      return { ok: false, error: "Session Boardroom introuvable." };
    }
    if (session.status !== "AWAITING_CEO_REVIEW") {
      return { ok: false, error: "Cette session n’est pas en attente de décision CEO." };
    }

    if (input.proposalId) {
      const [proposal] = await tx
        .select({ id: boardroomProposals.id })
        .from(boardroomProposals)
        .where(
          and(
            eq(boardroomProposals.id, input.proposalId),
            eq(boardroomProposals.sessionId, input.sessionId),
            eq(boardroomProposals.companyId, input.companyId),
          ),
        )
        .limit(1);
      if (!proposal) {
        return { ok: false, error: "Proposition introuvable pour cette session." };
      }

      await tx
        .update(boardroomProposals)
        .set({
          status:
            input.decision === "APPROVED"
              ? "ACCEPTED"
              : input.decision === "REJECTED"
                ? "REJECTED"
                : "SUBMITTED",
        })
        .where(
          and(
            eq(boardroomProposals.id, input.proposalId),
            eq(boardroomProposals.sessionId, input.sessionId),
            eq(boardroomProposals.companyId, input.companyId),
          ),
        );
    }

    const [decisionRow] = await tx
      .insert(boardroomDecisions)
      .values({
        companyId: input.companyId,
        sessionId: input.sessionId,
        proposalId: input.proposalId,
        decision: input.decision,
        rationale: input.rationale,
        decidedByUserId: input.decidedByUserId,
      })
      .returning({ id: boardroomDecisions.id });

    const nextStatus: BoardroomSessionStatusValue =
      input.decision === "APPROVED"
        ? "APPROVED"
        : input.decision === "REJECTED"
          ? "REJECTED"
          : "AWAITING_CEO_REVIEW";

    await tx
      .update(boardroomSessions)
      .set({ status: nextStatus })
      .where(
        and(
          eq(boardroomSessions.id, input.sessionId),
          eq(boardroomSessions.companyId, input.companyId),
        ),
      );

    await recordAuditLog(
      {
        companyId: input.companyId,
        actorKind: "user",
        actorUserId: input.decidedByUserId,
        action: `boardroom.decision.${input.decision.toLowerCase()}`,
        entityType: "boardroom_session",
        entityId: input.sessionId,
        metadata: {
          decisionId: decisionRow?.id ?? null,
          proposalId: input.proposalId,
          rationale: input.rationale,
        },
      },
      tx,
    );

    return { ok: true };
  });
}
