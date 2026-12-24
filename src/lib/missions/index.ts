import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/database/client";
import {
  agentDefinitions,
  companyAgents,
  missionDeliverables,
  missions,
  taskAssignments,
  taskExecutions,
  tasks,
} from "@/lib/database/schema/index";
import { MISSION_TRANSITIONS } from "@/modules/missions/lifecycle";
import type { MissionStatus } from "@/modules/missions/types";

export type TaskStatusValue =
  | "TODO"
  | "IN_PROGRESS"
  | "REVIEW"
  | "COMPLETED"
  | "BLOCKED"
  | "FAILED"
  | "CANCELLED";

export interface MissionTaskRow {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatusValue;
  dueAt: Date | null;
  assignees: { companyAgentId: string; slug: string; name: string }[];
}

export interface MissionDeliverableRow {
  id: string;
  taskId: string | null;
  title: string;
  content: string | null;
  kind: string;
  producedByName: string | null;
  createdAt: Date;
}

export interface MissionDetail {
  id: string;
  title: string;
  objective: string;
  status: MissionStatus;
  dueAt: Date | null;
  createdAt: Date;
  tasks: MissionTaskRow[];
  deliverables: MissionDeliverableRow[];
}

export interface MissionSummary {
  id: string;
  title: string;
  objective: string;
  status: MissionStatus;
  createdAt: Date;
  totalTasks: number;
  completedTasks: number;
}

export function canTransition(from: MissionStatus, to: MissionStatus): boolean {
  if (from === to) return true;
  const allowed = MISSION_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

export async function createMissionRow(input: {
  companyId: string;
  userId: string;
  title: string;
  objective: string;
}): Promise<string> {
  const db = getDb();
  const [mission] = await db
    .insert(missions)
    .values({
      companyId: input.companyId,
      title: input.title,
      objective: input.objective,
      status: "CREATED",
      createdByUserId: input.userId,
    })
    .returning();
  if (!mission) throw new Error("Création de la mission échouée");
  return mission.id;
}

const uuidSchema = z.string().uuid();

export async function createTaskRow(input: {
  companyId: string;
  missionId: string;
  title: string;
  description: string | null;
  assigneeCompanyAgentIds: readonly string[];
  assignedByUserId: string;
}): Promise<string> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [task] = await tx
      .insert(tasks)
      .values({
        companyId: input.companyId,
        missionId: input.missionId,
        title: input.title,
        description: input.description,
        status: "TODO",
      })
      .returning();
    if (!task) throw new Error("Création de la tâche échouée");
    if (input.assigneeCompanyAgentIds.length > 0) {
      await tx.insert(taskAssignments).values(
        input.assigneeCompanyAgentIds.map((companyAgentId) => ({
          companyId: input.companyId,
          taskId: task.id,
          companyAgentId,
          assignedByUserId: input.assignedByUserId,
        })),
      );
    }
    return task.id;
  });
}

export async function setMissionStatusRow(input: {
  companyId: string;
  missionId: string;
  status: MissionStatus;
}): Promise<void> {
  const db = getDb();
  await db
    .update(missions)
    .set({ status: input.status })
    .where(and(eq(missions.id, input.missionId), eq(missions.companyId, input.companyId)));
}

export async function setTaskStatusRow(input: {
  companyId: string;
  taskId: string;
  status: TaskStatusValue;
}): Promise<void> {
  const db = getDb();
  await db
    .update(tasks)
    .set({ status: input.status })
    .where(and(eq(tasks.id, input.taskId), eq(tasks.companyId, input.companyId)));
}

/** Réserve atomiquement une tâche pour éviter deux exécutions concurrentes. */
export async function claimTaskForExecutionRow(input: {
  companyId: string;
  taskId: string;
}): Promise<boolean> {
  const [claimed] = await getDb()
    .update(tasks)
    .set({ status: "IN_PROGRESS" })
    .where(
      and(
        eq(tasks.id, input.taskId),
        eq(tasks.companyId, input.companyId),
        inArray(tasks.status, ["TODO", "FAILED"]),
      ),
    )
    .returning({ id: tasks.id });
  return Boolean(claimed);
}

export async function addDeliverableRow(input: {
  companyId: string;
  missionId: string;
  taskId: string | null;
  producedByCompanyAgentId: string | null;
  kind: "document" | "report" | "file" | "other";
  title: string;
  content: string | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(missionDeliverables).values({
    companyId: input.companyId,
    missionId: input.missionId,
    taskId: input.taskId,
    producedByCompanyAgentId: input.producedByCompanyAgentId,
    kind: input.kind,
    title: input.title,
    content: input.content,
  });
}

export async function startTaskExecutionRow(input: {
  companyId: string;
  taskId: string;
  companyAgentId: string | null;
}): Promise<string> {
  const [row] = await getDb()
    .insert(taskExecutions)
    .values({
      companyId: input.companyId,
      taskId: input.taskId,
      companyAgentId: input.companyAgentId,
      status: "RUNNING",
      startedAt: new Date(),
    })
    .returning({ id: taskExecutions.id });
  if (!row) throw new Error("Création du journal d'exécution échouée");
  return row.id;
}

export async function finishTaskExecutionRow(input: {
  companyId: string;
  executionId: string;
  status: "SUCCEEDED" | "FAILED";
  result: string | null;
  error: string | null;
}): Promise<void> {
  await getDb()
    .update(taskExecutions)
    .set({
      status: input.status,
      result: input.result,
      error: input.error,
      finishedAt: new Date(),
    })
    .where(
      and(
        eq(taskExecutions.id, input.executionId),
        eq(taskExecutions.companyId, input.companyId),
      ),
    );
}

/** Enregistre livrable et succès ensemble : aucune tâche ne finit sans son résultat. */
export async function completeTaskExecutionRow(input: {
  companyId: string;
  executionId: string;
  taskId: string;
  missionId: string;
  companyAgentId: string;
  title: string;
  content: string;
}): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [task] = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.id, input.taskId),
          eq(tasks.missionId, input.missionId),
          eq(tasks.companyId, input.companyId),
          eq(tasks.status, "IN_PROGRESS"),
        ),
      )
      .limit(1);
    if (!task) throw new Error("La tâche n'est plus disponible pour cette exécution.");

    await tx.insert(missionDeliverables).values({
      companyId: input.companyId,
      missionId: input.missionId,
      taskId: input.taskId,
      producedByCompanyAgentId: input.companyAgentId,
      kind: "document",
      title: input.title,
      content: input.content,
    });

    const [execution] = await tx
      .update(taskExecutions)
      .set({ status: "SUCCEEDED", result: input.content.slice(0, 500), error: null, finishedAt: new Date() })
      .where(
        and(
          eq(taskExecutions.id, input.executionId),
          eq(taskExecutions.companyId, input.companyId),
          eq(taskExecutions.taskId, input.taskId),
          eq(taskExecutions.status, "RUNNING"),
        ),
      )
      .returning({ id: taskExecutions.id });
    if (!execution) throw new Error("L'exécution n'est plus active.");

    await tx
      .update(tasks)
      .set({ status: "COMPLETED" })
      .where(and(eq(tasks.id, input.taskId), eq(tasks.companyId, input.companyId)));
  });
}

/** Clôture proprement une tentative en échec et permet de relancer la tâche. */
export async function failTaskExecutionRow(input: {
  companyId: string;
  taskId: string;
  executionId: string | null;
  error: string;
}): Promise<void> {
  await getDb().transaction(async (tx) => {
    if (input.executionId) {
      await tx
        .update(taskExecutions)
        .set({ status: "FAILED", error: input.error, finishedAt: new Date() })
        .where(
          and(
            eq(taskExecutions.id, input.executionId),
            eq(taskExecutions.companyId, input.companyId),
            eq(taskExecutions.taskId, input.taskId),
            eq(taskExecutions.status, "RUNNING"),
          ),
        );
    }
    await tx
      .update(tasks)
      .set({ status: "FAILED" })
      .where(
        and(
          eq(tasks.id, input.taskId),
          eq(tasks.companyId, input.companyId),
          eq(tasks.status, "IN_PROGRESS"),
        ),
      );
  });
}

export async function addTaskExecutionRow(input: {
  companyId: string;
  taskId: string;
  companyAgentId: string | null;
  status: "SUCCEEDED" | "FAILED" | "RUNNING";
  result: string | null;
  error: string | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(taskExecutions).values({
    companyId: input.companyId,
    taskId: input.taskId,
    companyAgentId: input.companyAgentId,
    status: input.status,
    result: input.result,
    error: input.error,
    finishedAt: input.status === "RUNNING" ? null : new Date(),
  });
}

export async function listMissions(companyId: string): Promise<MissionSummary[]> {
  const db = getDb();
  const missionRows = await db
    .select({
      id: missions.id,
      title: missions.title,
      objective: missions.objective,
      status: missions.status,
      createdAt: missions.createdAt,
    })
    .from(missions)
    .where(eq(missions.companyId, companyId))
    .orderBy(desc(missions.createdAt))
    .limit(50);

  if (missionRows.length === 0) return [];

  const missionIds = missionRows.map((m) => m.id);
  const taskRows = await db
    .select({ missionId: tasks.missionId, status: tasks.status })
    .from(tasks)
    .where(and(inArray(tasks.missionId, missionIds), eq(tasks.companyId, companyId)));

  const statsByMission = new Map<string, { total: number; completed: number }>();
  for (const row of taskRows) {
    const stat = statsByMission.get(row.missionId) ?? { total: 0, completed: 0 };
    stat.total += 1;
    if (row.status === "COMPLETED") stat.completed += 1;
    statsByMission.set(row.missionId, stat);
  }

  return missionRows.map((mission) => {
    const stat = statsByMission.get(mission.id) ?? { total: 0, completed: 0 };
    return {
      id: mission.id,
      title: mission.title,
      objective: mission.objective,
      status: mission.status as MissionStatus,
      createdAt: mission.createdAt,
      totalTasks: stat.total,
      completedTasks: stat.completed,
    };
  });
}

export async function getMission(
  companyId: string,
  missionId: string,
): Promise<MissionDetail | null> {
  if (!uuidSchema.safeParse(missionId).success) return null;
  const db = getDb();
  const [mission] = await db
    .select({
      id: missions.id,
      title: missions.title,
      objective: missions.objective,
      status: missions.status,
      dueAt: missions.dueAt,
      createdAt: missions.createdAt,
    })
    .from(missions)
    .where(and(eq(missions.id, missionId), eq(missions.companyId, companyId)))
    .limit(1);
  if (!mission) return null;

  const [taskRows, deliverableRows] = await Promise.all([
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        dueAt: tasks.dueAt,
      })
      .from(tasks)
      .where(and(eq(tasks.missionId, missionId), eq(tasks.companyId, companyId)))
      .orderBy(asc(tasks.createdAt)),
    db
      .select({
        id: missionDeliverables.id,
        taskId: missionDeliverables.taskId,
        title: missionDeliverables.title,
        content: missionDeliverables.content,
        kind: missionDeliverables.kind,
        producedByName: agentDefinitions.name,
        createdAt: missionDeliverables.createdAt,
      })
      .from(missionDeliverables)
      .leftJoin(companyAgents, eq(missionDeliverables.producedByCompanyAgentId, companyAgents.id))
      .leftJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
      .where(and(eq(missionDeliverables.missionId, missionId), eq(missionDeliverables.companyId, companyId)))
      .orderBy(desc(missionDeliverables.createdAt)),
  ]);

  const taskIds = taskRows.map((t) => t.id);
  const assigneesByTask = new Map<string, { companyAgentId: string; slug: string; name: string }[]>();
  if (taskIds.length > 0) {
    const assigneeRows = await db
      .select({
        taskId: taskAssignments.taskId,
        companyAgentId: taskAssignments.companyAgentId,
        slug: agentDefinitions.slug,
        name: agentDefinitions.name,
      })
      .from(taskAssignments)
      .innerJoin(companyAgents, eq(taskAssignments.companyAgentId, companyAgents.id))
      .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
      .where(
        and(inArray(taskAssignments.taskId, taskIds), eq(taskAssignments.companyId, companyId)),
      );

    for (const row of assigneeRows) {
      const list = assigneesByTask.get(row.taskId) ?? [];
      list.push({
        companyAgentId: row.companyAgentId,
        slug: row.slug,
        name: row.name,
      });
      assigneesByTask.set(row.taskId, list);
    }
  }

  const missionTasks: MissionTaskRow[] = taskRows.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status as TaskStatusValue,
    dueAt: task.dueAt,
    assignees: assigneesByTask.get(task.id) ?? [],
  }));

  return {
    id: mission.id,
    title: mission.title,
    objective: mission.objective,
    status: mission.status as MissionStatus,
    dueAt: mission.dueAt,
    createdAt: mission.createdAt,
    tasks: missionTasks,
    deliverables: deliverableRows as MissionDeliverableRow[],
  };
}
