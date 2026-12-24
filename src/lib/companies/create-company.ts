import { asc, eq } from "drizzle-orm";
import { recordAuditLog } from "@/lib/audit";
import { getDb } from "@/lib/database/client";
import {
  agentDefinitions,
  agentPermissions,
  companies,
  companyAgents,
  companyMembers,
  companyProfiles,
} from "@/lib/database/schema/index";
import { hasPermission, type Permission, type Role } from "@/lib/permissions";

/**
 * Création d'entreprise pour un CEO fraîchement inscrit (onboarding §8, version minimale) :
 * entreprise + profil + membership CEO + instances des agents du catalogue + leurs permissions.
 * Transactionnel : tout ou rien.
 */
const AGENT_PERMISSION_DEFAULTS: Record<string, readonly string[]> = {
  mira: ["knowledge:read", "knowledge:write", "missions:create"],
  nadiya: ["knowledge:read", "missions:create"],
  adam: ["knowledge:read", "knowledge:write", "missions:create"],
  samir: ["knowledge:read", "knowledge:write", "missions:create"],
};

export interface CreateCompanyInput {
  name: string;
  activity?: string;
}

export async function createCompanyForUser(
  userId: string,
  input: CreateCompanyInput,
): Promise<string> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [company] = await tx
      .insert(companies)
      .values({ name: input.name.trim() })
      .returning({ id: companies.id });

    await tx.insert(companyProfiles).values({
      companyId: company.id,
      activity: input.activity?.trim() ? input.activity.trim() : null,
    });

    await tx.insert(companyMembers).values({
      companyId: company.id,
      userId,
      role: "ceo",
    });

    const definitions = await tx.select().from(agentDefinitions);
    if (definitions.length > 0) {
      const instances = await tx
        .insert(companyAgents)
        .values(
          definitions.map((definition) => ({
            companyId: company.id,
            definitionId: definition.id,
          })),
        )
        .returning({ id: companyAgents.id, definitionId: companyAgents.definitionId });

      const definitionById = new Map(definitions.map((d) => [d.id, d]));
      const permissionRows = instances.flatMap((instance) => {
        const slug = definitionById.get(instance.definitionId)?.slug ?? "";
        const permissions = AGENT_PERMISSION_DEFAULTS[slug] ?? ["knowledge:read"];
        return permissions.map((permission) => ({
          companyId: company.id,
          companyAgentId: instance.id,
          permission,
        }));
      });
      if (permissionRows.length > 0) {
        await tx.insert(agentPermissions).values(permissionRows);
      }
    }

    await recordAuditLog(
      {
        companyId: company.id,
        actorKind: "user",
        actorUserId: userId,
        action: "company.created",
        entityType: "company",
        entityId: company.id,
        metadata: { name: input.name.trim() },
      },
      tx,
    );

    return company.id;
  });
}

export interface CompanyMembership {
  id: string;
  name: string;
  role: Role;
}

/** Première entreprise et rôle de l'utilisateur, ou null. */
export async function getUserCompanyMembership(
  userId: string,
): Promise<CompanyMembership | null> {
  const [row] = await getDb()
    .select({
      id: companies.id,
      name: companies.name,
      role: companyMembers.role,
    })
    .from(companyMembers)
    .innerJoin(companies, eq(companyMembers.companyId, companies.id))
    .where(eq(companyMembers.userId, userId))
    .orderBy(asc(companyMembers.createdAt))
    .limit(1);
  return row ? { id: row.id, name: row.name, role: row.role as Role } : null;
}

/** Première entreprise de l'utilisateur (celle de son membership), ou null. */
export async function getUserCompany(
  userId: string,
): Promise<{ id: string; name: string } | null> {
  const membership = await getUserCompanyMembership(userId);
  return membership ? { id: membership.id, name: membership.name } : null;
}

export type CompanyAccessResult =
  | { ok: true; company: CompanyMembership }
  | { ok: false; reason: "no_company" | "forbidden"; error: string };

/** Vérifie l'appartenance à l'entreprise ET la permission RBAC requise. */
export async function requireCompanyPermission(
  userId: string,
  permission: Permission,
): Promise<CompanyAccessResult> {
  const company = await getUserCompanyMembership(userId);
  if (!company) {
    return {
      ok: false,
      reason: "no_company",
      error: "Crée d’abord ton entreprise pour effectuer cette action.",
    };
  }
  if (!hasPermission(company.role, permission)) {
    return {
      ok: false,
      reason: "forbidden",
      error: "Permission insuffisante : cette action est réservée aux rôles autorisés.",
    };
  }
  return { ok: true, company };
}
