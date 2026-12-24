import { recordAuditLog } from "@/lib/audit";
import type { AgentWorkspace } from "@/lib/conversations";
import { getDb } from "@/lib/database/client";
import { boardroomSessions, missions, taskAssignments, tasks } from "@/lib/database/schema/index";
import { and, eq } from "drizzle-orm";
import { planMission } from "./engine";

export interface CreatePlannedMissionInput {
  companyId: string;
  userId: string;
  objective: string;
  agents: readonly AgentWorkspace[];
  source?: {
    kind: "manual" | "boardroom";
    boardroomSessionId?: string;
  };
}

/**
 * Planifie une mission via l'orchestrateur, crée les tâches assignées aux agents
 * actifs et passe la mission à ASSIGNED (ou PLANNING si aucune tâche n'est créée).
 */
export async function createPlannedMission(
  input: CreatePlannedMissionInput,
): Promise<{ missionId: string; taskCount: number }> {
  const activeAgents = input.agents.filter((agent) => agent.isActive);
  const plan = await planMission({
    objective: input.objective,
    agents: activeAgents,
  });
  const bySlug = new Map(activeAgents.map((agent) => [agent.slug, agent]));
  const db = getDb();

  return db.transaction(async (tx) => {
    if (input.source?.kind === "boardroom") {
      if (!input.source.boardroomSessionId) {
        throw new Error("L'identifiant de session Boardroom est requis.");
      }
      const [session] = await tx
        .select({ id: boardroomSessions.id, status: boardroomSessions.status, missionId: boardroomSessions.missionId })
        .from(boardroomSessions)
        .where(
          and(
            eq(boardroomSessions.id, input.source.boardroomSessionId),
            eq(boardroomSessions.companyId, input.companyId),
          ),
        )
        .limit(1)
        .for("update");
      if (!session || session.status !== "APPROVED") {
        throw new Error("La session Boardroom doit être approuvée avant de créer sa mission.");
      }
      if (session.missionId) return { missionId: session.missionId, taskCount: 0 };
    }

    const [mission] = await tx
      .insert(missions)
      .values({
        companyId: input.companyId,
        title: plan.title,
        objective: input.objective,
        status: "PLANNING",
        createdByUserId: input.userId,
      })
      .returning({ id: missions.id });
    if (!mission) throw new Error("Création de la mission échouée.");

    let createdTasks = 0;
    for (const plannedTask of plan.tasks) {
      const assignee = bySlug.get(plannedTask.agentSlug);
      if (!assignee) continue;
      const [task] = await tx
        .insert(tasks)
        .values({
          companyId: input.companyId,
          missionId: mission.id,
          title: plannedTask.title,
          description: plannedTask.description,
          status: "TODO",
        })
        .returning({ id: tasks.id });
      if (!task) throw new Error("Création d'une tâche de mission échouée.");
      await tx.insert(taskAssignments).values({
        companyId: input.companyId,
        taskId: task.id,
        companyAgentId: assignee.companyAgentId,
        assignedByUserId: input.userId,
      });
      createdTasks += 1;
    }

    if (createdTasks > 0) {
      await tx.update(missions).set({ status: "ASSIGNED" }).where(eq(missions.id, mission.id));
    }

    if (input.source?.kind === "boardroom" && input.source.boardroomSessionId) {
      await tx
        .update(boardroomSessions)
        .set({ missionId: mission.id })
        .where(
          and(
            eq(boardroomSessions.id, input.source.boardroomSessionId),
            eq(boardroomSessions.companyId, input.companyId),
          ),
        );
    }

    await recordAuditLog(
      {
        companyId: input.companyId,
        actorKind: "user",
        actorUserId: input.userId,
        action:
          input.source?.kind === "boardroom"
            ? "mission.created_from_boardroom"
            : "mission.created",
        entityType: "mission",
        entityId: mission.id,
        metadata: {
          title: plan.title,
          taskCount: createdTasks,
          ...(input.source?.boardroomSessionId
            ? { boardroomSessionId: input.source.boardroomSessionId }
            : {}),
        },
      },
      tx,
    );

    return { missionId: mission.id, taskCount: createdTasks };
  });
}
