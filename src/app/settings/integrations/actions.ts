"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies/create-company";
import { getDb } from "@/lib/database/client";
import { companyAgents, integrationAccounts, integrationCredentials, integrationPermissions, integrations } from "@/lib/database/schema";
import { decryptSecret } from "@/lib/integrations/crypto";

export async function saveGmailAgentAccess(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await requireCompanyPermission(user.id, "integrations:manage");
  if (!access.ok) redirect("/settings/integrations?error=forbidden");
  const accountId = String(formData.get("accountId") ?? "");
  const db = getDb();
  const [account] = await db.select({ id: integrationAccounts.id }).from(integrationAccounts)
    .innerJoin(integrations, eq(integrationAccounts.integrationId, integrations.id))
    .where(and(eq(integrationAccounts.id, accountId), eq(integrations.companyId, access.company.id), eq(integrations.provider, "gmail"), eq(integrations.status, "CONNECTED"))).limit(1);
  if (!account) redirect("/settings/integrations?error=not_connected");

  const requested = [...new Set(formData.getAll("agentId").map(String))];
  const validAgents = requested.length ? await db.select({ id: companyAgents.id }).from(companyAgents)
    .where(and(eq(companyAgents.companyId, access.company.id), inArray(companyAgents.id, requested))) : [];
  const allowedIds = validAgents.map((agent) => agent.id);
  await db.transaction(async (tx) => {
    await tx.delete(integrationPermissions).where(eq(integrationPermissions.integrationAccountId, account.id));
    if (allowedIds.length) await tx.insert(integrationPermissions).values(allowedIds.flatMap((companyAgentId) => [
      { integrationAccountId: account.id, companyAgentId, permission: "gmail:read" },
      ...(formData.getAll("draftAgentId").map(String).includes(companyAgentId) ? [{ integrationAccountId: account.id, companyAgentId, permission: "gmail:draft" }] : []),
    ]));
  });
  revalidatePath("/settings/integrations");
  redirect("/settings/integrations?saved=1");
}

export async function disconnectGmail() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await requireCompanyPermission(user.id, "integrations:manage");
  if (!access.ok) redirect("/settings/integrations?error=forbidden");
  const db = getDb();
  const [row] = await db.select({ integrationId: integrations.id, accountId: integrationAccounts.id, encryptedRefreshToken: integrationCredentials.encryptedRefreshToken })
    .from(integrations).leftJoin(integrationAccounts, eq(integrationAccounts.integrationId, integrations.id))
    .leftJoin(integrationCredentials, eq(integrationCredentials.integrationAccountId, integrationAccounts.id))
    .where(and(eq(integrations.companyId, access.company.id), eq(integrations.provider, "gmail"))).limit(1);
  if (row?.encryptedRefreshToken) {
    try {
      await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: decryptSecret(row.encryptedRefreshToken) }), cache: "no-store" });
    } catch { /* Les jetons locaux seront supprimés même si Google est temporairement injoignable. */ }
  }
  if (row?.integrationId) {
    await db.transaction(async (tx) => {
      if (row.accountId) await tx.delete(integrationCredentials).where(eq(integrationCredentials.integrationAccountId, row.accountId));
      await tx.update(integrations).set({ status: "DISCONNECTED", connectedAt: null, updatedAt: new Date() }).where(eq(integrations.id, row.integrationId));
    });
  }
  revalidatePath("/settings/integrations");
  redirect("/settings/integrations?gmail=disconnected");
}
