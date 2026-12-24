import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/database/client";
import { integrationAccounts, integrationCredentials, integrationOAuthStates, integrationPermissions, integrations } from "@/lib/database/schema";
import { encryptSecret } from "@/lib/integrations/crypto";
import { gmailRedirectUri, hashOAuthState } from "@/lib/integrations/gmail/oauth";

const settingsUrl = (status: string) => new URL(`/settings/integrations?gmail=${encodeURIComponent(status)}`, process.env.BETTER_AUTH_URL ?? "http://localhost:3000");

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.has("error")) return NextResponse.redirect(settingsUrl("cancelled"));
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const user = await getCurrentUser();
  if (!code || !state || !user) return NextResponse.redirect(settingsUrl("invalid_callback"));

  const db = getDb();
  const [oauthState] = await db.delete(integrationOAuthStates).where(and(
    eq(integrationOAuthStates.stateHash, hashOAuthState(state)),
    eq(integrationOAuthStates.userId, user.id),
    gt(integrationOAuthStates.expiresAt, new Date()),
  )).returning();
  if (!oauthState) return NextResponse.redirect(settingsUrl("expired_state"));

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: gmailRedirectUri(), grant_type: "authorization_code" }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) throw new Error("Échange OAuth refusé");
    const token = await tokenResponse.json() as { access_token?: string; refresh_token?: string; scope?: string };
    if (!token.access_token) throw new Error("Jeton d'accès absent");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${token.access_token}` }, cache: "no-store" });
    if (!profileResponse.ok) throw new Error("Profil Google inaccessible");
    const profile = await profileResponse.json() as { sub?: string; email?: string; email_verified?: boolean };
    if (!profile.sub || !profile.email || !profile.email_verified) throw new Error("Compte Google non vérifié");

    await db.transaction(async (tx) => {
      const [integration] = await tx.insert(integrations).values({ companyId: oauthState.companyId, provider: "gmail", status: "CONNECTED", connectedByUserId: user.id, connectedAt: new Date() })
        .onConflictDoUpdate({ target: [integrations.companyId, integrations.provider], set: { status: "CONNECTED", connectedByUserId: user.id, connectedAt: new Date(), updatedAt: new Date() } }).returning();
      const [account] = await tx.insert(integrationAccounts).values({ integrationId: integration.id, providerAccountId: profile.sub!, email: profile.email!, grantedScopes: (token.scope ?? "").split(" ").filter(Boolean) })
        .onConflictDoUpdate({ target: integrationAccounts.integrationId, set: { providerAccountId: profile.sub!, email: profile.email!, grantedScopes: (token.scope ?? "").split(" ").filter(Boolean), updatedAt: new Date() } }).returning();
      if (token.refresh_token) {
        await tx.insert(integrationCredentials).values({ integrationAccountId: account.id, encryptedRefreshToken: encryptSecret(token.refresh_token) })
          .onConflictDoUpdate({ target: integrationCredentials.integrationAccountId, set: { encryptedRefreshToken: encryptSecret(token.refresh_token), keyVersion: "v1", updatedAt: new Date() } });
      }
      if (oauthState.mode === "READ") {
        await tx.delete(integrationPermissions).where(and(eq(integrationPermissions.integrationAccountId, account.id), eq(integrationPermissions.permission, "gmail:draft")));
      }
    });
    return NextResponse.redirect(settingsUrl("connected"));
  } catch (error) {
    console.error("[gmail-oauth] callback failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.redirect(settingsUrl("connection_error"));
  }
}
