import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies/create-company";
import { getDb } from "@/lib/database/client";
import { integrationOAuthStates } from "@/lib/database/schema";
import { googleAuthorizeUrl, hashOAuthState, oauthState, type GmailOAuthMode } from "@/lib/integrations/gmail/oauth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  const access = await requireCompanyPermission(user.id, "integrations:manage");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.reason === "forbidden" ? 403 : 400 });
  const mode: GmailOAuthMode = new URL(request.url).searchParams.get("mode") === "drafts" ? "DRAFTS" : "READ";
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY) {
    return NextResponse.redirect(new URL("/settings/integrations?gmail=setup_required", request.url));
  }
  const state = oauthState();
  await getDb().insert(integrationOAuthStates).values({
    stateHash: hashOAuthState(state), companyId: access.company.id, userId: user.id,
    provider: "gmail", mode, expiresAt: new Date(Date.now() + 10 * 60_000),
  });
  return NextResponse.redirect(googleAuthorizeUrl(state, mode));
}
