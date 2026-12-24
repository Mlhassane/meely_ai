import { createHash, randomBytes } from "node:crypto";

export type GmailOAuthMode = "READ" | "DRAFTS";
export const GMAIL_SCOPES = {
  READ: ["openid", "email", "profile", "https://www.googleapis.com/auth/gmail.readonly"],
  DRAFTS: ["openid", "email", "profile", "https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/gmail.compose"],
} as const;

export function oauthState(): string { return randomBytes(32).toString("base64url"); }
export function hashOAuthState(state: string): string { return createHash("sha256").update(state).digest("hex"); }
export function gmailRedirectUri(): string {
  return process.env.GOOGLE_REDIRECT_URI ?? `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/integrations/gmail/callback`;
}

export function googleAuthorizeUrl(state: string, mode: GmailOAuthMode): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID manquant");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: gmailRedirectUri(),
    response_type: "code",
    scope: GMAIL_SCOPES[mode].join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  }).toString();
  return url.toString();
}
