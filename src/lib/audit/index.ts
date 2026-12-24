import { getDb, type Database } from "@/lib/database/client";
import { auditLogs } from "@/lib/database/schema/index";

export type AuditActorKind = "user" | "agent" | "system";

export interface RecordAuditLogInput {
  companyId: string;
  actorKind: AuditActorKind;
  actorUserId?: string | null;
  actorCompanyAgentId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Enregistre une entrée immuable dans le journal d'audit (AGENTS.md §11 & §15).
 * Ne lève pas d'exception hors transaction pour ne jamais bloquer le flux métier
 * en cas d'erreur transitoire de journalisation.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput,
  executor?: Pick<Database, "insert">,
): Promise<void> {
  const target = executor ?? getDb();
  const write = target.insert(auditLogs).values({
    companyId: input.companyId,
    actorKind: input.actorKind,
    actorUserId: input.actorKind === "user" ? (input.actorUserId ?? null) : null,
    actorCompanyAgentId: input.actorKind === "agent" ? (input.actorCompanyAgentId ?? null) : null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    metadata: input.metadata ?? null,
  });

  if (executor) {
    await write;
    return;
  }

  try {
    await write;
  } catch (error) {
    console.error("[audit] échec d'écriture dans audit_logs", error);
  }
}
