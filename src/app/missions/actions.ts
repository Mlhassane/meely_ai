"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies";
import { listAgentWorkspaces } from "@/lib/conversations";
import {
  canTransition,
  claimTaskForExecutionRow,
  completeTaskExecutionRow,
  failTaskExecutionRow,
  getMission,
  setMissionStatusRow,
  startTaskExecutionRow,
} from "@/lib/missions";
import { MISSION_STATUSES, type MissionStatus } from "@/modules/missions";
import { createPlannedMission } from "@/modules/missions/create";
import { executeMissionTask } from "@/modules/missions/engine";
import { loadCompanyContext } from "@/modules/agents/context";

const MAX_OBJECTIVE = 2000;
const uuidSchema = z.string().uuid();

function isMissionStatus(value: string): value is MissionStatus {
  return (MISSION_STATUSES as readonly string[]).includes(value);
}

/** Crée une mission planifiée en tâches assignées. */
export async function createMissionAction(formData: FormData) {
  const objective = String(formData.get("objective") ?? "").trim();
  if (objective.length === 0) {
    redirect(`/missions?error=${encodeURIComponent("Décris un objectif pour lancer la mission.")}`);
  }
  if (objective.length > MAX_OBJECTIVE) {
    redirect(`/missions?error=${encodeURIComponent("Ton objectif est trop long (2000 caractères maximum).")}`);
  }

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "missions:create");
  if (!access.ok) {
    redirect(`/missions?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;

  const team = await listAgentWorkspaces(company.id);
  if (!team.some((agent) => agent.isActive)) {
    redirect(
      `/missions?error=${encodeURIComponent("Aucun agent actif n’est disponible pour exécuter cette mission.")}`,
    );
  }

  const { missionId } = await createPlannedMission({
    companyId: company.id,
    userId: user.id,
    objective,
    agents: team,
    source: { kind: "manual" },
  });

  revalidatePath("/missions");
  revalidatePath("/dashboard");
  redirect(`/missions/${missionId}`);
}

/** Avance le statut de la mission (transition validée par le cycle de vie). */
export async function transitionMissionAction(formData: FormData) {
  const missionId = String(formData.get("missionId") ?? "").trim();
  const toRaw = String(formData.get("to") ?? "").trim();
  if (!uuidSchema.safeParse(missionId).success) {
    redirect(`/missions?error=${encodeURIComponent("Mission invalide.")}`);
  }

  if (!isMissionStatus(toRaw)) {
    redirect(`/missions/${missionId}?error=${encodeURIComponent("Statut cible invalide.")}`);
  }

  const user = await requireUser();
  const requiredPermission =
    toRaw === "EXECUTION" || toRaw === "COMPLETED" ? "missions:approve" : "missions:create";
  const access = await requireCompanyPermission(user.id, requiredPermission);
  if (!access.ok) {
    redirect(`/missions/${missionId}?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;

  const detail = await getMission(company.id, missionId);
  if (!detail) redirect("/missions?error=" + encodeURIComponent("Mission introuvable."));
  if (!canTransition(detail.status, toRaw)) {
    redirect(`/missions/${missionId}?error=` + encodeURIComponent("Transition non autorisée à ce stade."));
    return;
  }

  await setMissionStatusRow({ companyId: company.id, missionId, status: toRaw });
  await recordAuditLog({
    companyId: company.id,
    actorKind: "user",
    actorUserId: user.id,
    action: "mission.transitioned",
    entityType: "mission",
    entityId: missionId,
    metadata: { from: detail.status, to: toRaw },
  });

  revalidatePath(`/missions/${missionId}`);
  revalidatePath("/missions");
  revalidatePath("/dashboard");
  redirect(`/missions/${missionId}`);
}

/** Exécute une tâche via l'agent assigné ; produit un livrable. */
export async function executeTaskAction(formData: FormData) {
  const missionId = String(formData.get("missionId") ?? "").trim();
  const taskId = String(formData.get("taskId") ?? "").trim();
  if (!uuidSchema.safeParse(missionId).success || !uuidSchema.safeParse(taskId).success) {
    redirect(`/missions?error=${encodeURIComponent("Identifiant de mission ou de tâche invalide.")}`);
  }

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "missions:create");
  if (!access.ok) {
    redirect(`/missions/${missionId}?error=${encodeURIComponent(access.error)}`);
  }
  const company = access.company;

  const detail = await getMission(company.id, missionId);
  const task = detail?.tasks.find((t) => t.id === taskId);
  if (!detail || !task) {
    redirect(`/missions/${missionId}?error=` + encodeURIComponent("Tâche introuvable."));
    return;
  }
  if (detail.status !== "IN_PROGRESS" && !canTransition(detail.status, "IN_PROGRESS")) {
    redirect(
      `/missions/${missionId}?error=${encodeURIComponent("Cette mission ne peut pas exécuter de tâche dans son état actuel.")}`,
    );
  }
  if (task.status !== "TODO" && task.status !== "FAILED") {
    redirect(
      `/missions/${missionId}?error=${encodeURIComponent("Cette tâche est déjà terminée ou en cours d’exécution.")}`,
    );
  }

  const team = await listAgentWorkspaces(company.id);
  const assigneeId = task.assignees[0]?.companyAgentId;
  const assignedAgent = assigneeId
    ? team.find((a) => a.companyAgentId === assigneeId)
    : undefined;
  if (assignedAgent && !assignedAgent.isActive) {
    redirect(
      `/missions/${missionId}?error=${encodeURIComponent(`${assignedAgent.name} est en pause. Réactivez cet agent avant d’exécuter sa tâche.`)}`,
    );
  }
  const agent = assignedAgent ?? team.find((a) => a.isActive);
  if (!agent) {
    redirect(`/missions/${missionId}?error=` + encodeURIComponent("Aucun agent actif assigné à cette tâche."));
    return;
  }

  const claimed = await claimTaskForExecutionRow({ companyId: company.id, taskId });
  if (!claimed) {
    redirect(
      `/missions/${missionId}?error=${encodeURIComponent("Cette tâche vient d’être prise en charge ou n’est plus relançable.")}`,
    );
  }
  let executionId: string | null = null;
  let failureMessage: string | null = null;
  try {
    if (detail.status !== "IN_PROGRESS") {
      await setMissionStatusRow({ companyId: company.id, missionId, status: "IN_PROGRESS" });
    }
    executionId = await startTaskExecutionRow({
      companyId: company.id,
      taskId,
      companyAgentId: agent.companyAgentId,
    });

    const context = await loadCompanyContext(company.id, company.name);
    const text = await executeMissionTask({
      agent: {
        slug: agent.slug,
        name: agent.name,
        role: agent.role,
        department: agent.department,
        capabilities: agent.capabilities,
      },
      context,
      missionObjective: detail.objective,
      taskTitle: task.title,
      taskDescription: task.description,
    });
    if (!text?.trim()) throw new Error("Le service IA n'a pas produit de livrable.");

    await completeTaskExecutionRow({
      companyId: company.id,
      executionId,
      taskId,
      missionId,
      companyAgentId: agent.companyAgentId,
      title: task.title,
      content: text,
    });
  } catch (error) {
    console.error("[missions] exécution de tâche échouée", error);
    failureMessage = "L’exécution a échoué. La tâche a été libérée pour pouvoir être relancée.";
    await failTaskExecutionRow({
      companyId: company.id,
      taskId,
      executionId,
      error: failureMessage,
    });
  }

  if (failureMessage) {
    await recordAuditLog({
      companyId: company.id,
      actorKind: "user",
      actorUserId: user.id,
      action: "mission.task_failed",
      entityType: "task",
      entityId: taskId,
      metadata: { missionId, agentSlug: agent.slug },
    });
    revalidatePath(`/missions/${missionId}`);
    revalidatePath("/missions");
    revalidatePath("/dashboard");
    redirect(`/missions/${missionId}?error=${encodeURIComponent(failureMessage)}`);
  }

  await recordAuditLog({
    companyId: company.id,
    actorKind: "user",
    actorUserId: user.id,
    action: "mission.task_succeeded",
    entityType: "task",
    entityId: taskId,
    metadata: { missionId, agentSlug: agent.slug },
  });

  const refreshed = await getMission(company.id, missionId);
  if (
    refreshed &&
    refreshed.tasks.length > 0 &&
    refreshed.tasks.every((t) => t.status === "COMPLETED") &&
    refreshed.status !== "REVIEW" &&
    canTransition(refreshed.status, "REVIEW")
  ) {
    await setMissionStatusRow({ companyId: company.id, missionId, status: "REVIEW" });
  }

  revalidatePath(`/missions/${missionId}`);
  revalidatePath("/missions");
  revalidatePath("/dashboard");
  redirect(`/missions/${missionId}`);
}
