import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { integrationAccounts, integrationCredentials, integrationLogs, integrationPermissions, integrations } from "@/lib/database/schema";
import { decryptSecret } from "@/lib/integrations/crypto";

type GmailMessage = { id: string; threadId: string; payload?: { headers?: { name: string; value: string }[]; mimeType?: string; body?: { data?: string }; parts?: GmailMessage["payload"][] }; internalDate?: string; snippet?: string };
export interface GmailSearchResult { threadId: string; messageId: string; rfcMessageId: string; from: string; subject: string; date: string; body: string }

async function accountForAgent(companyId: string, companyAgentId: string, permission: "gmail:read" | "gmail:draft") {
  const [row] = await getDb().select({ companyId: integrations.companyId, integrationId: integrations.id, accountId: integrationAccounts.id, accountEmail: integrationAccounts.email, refreshToken: integrationCredentials.encryptedRefreshToken })
    .from(integrations).innerJoin(integrationAccounts, eq(integrationAccounts.integrationId, integrations.id))
    .innerJoin(integrationCredentials, eq(integrationCredentials.integrationAccountId, integrationAccounts.id))
    .innerJoin(integrationPermissions, eq(integrationPermissions.integrationAccountId, integrationAccounts.id))
    .where(and(eq(integrations.companyId, companyId), eq(integrations.provider, "gmail"), eq(integrations.status, "CONNECTED"), eq(integrationPermissions.companyAgentId, companyAgentId), eq(integrationPermissions.permission, permission))).limit(1);
  return row ?? null;
}

async function accessToken(refreshToken: string): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", refresh_token: decryptSecret(refreshToken), grant_type: "refresh_token" }), cache: "no-store" });
  const data = await response.json() as { access_token?: string };
  if (!response.ok || !data.access_token) throw new Error("La session Gmail a expiré ou le renouvellement a échoué.");
  return data.access_token;
}

async function gmail<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
  if (!response.ok) throw new Error(`Gmail API indisponible (${response.status}).`);
  return response.json() as Promise<T>;
}

function header(message: GmailMessage, name: string): string {
  return message.payload?.headers?.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}
function textBody(payload: GmailMessage["payload"]): string {
  if (!payload) return "";
  if (payload.mimeType === "text/plain" && payload.body?.data) return Buffer.from(payload.body.data, "base64url").toString("utf8");
  for (const part of payload.parts ?? []) { const found = textBody(part); if (found) return found; }
  return "";
}

export async function searchGmailForAgent(input: { companyId: string; companyAgentId: string; actorUserId: string; query: string }): Promise<{ accountEmail: string; messages: GmailSearchResult[] }> {
  const account = await accountForAgent(input.companyId, input.companyAgentId, "gmail:read");
  if (!account) throw new Error("Gmail n’est pas connecté ou cet agent n’a pas reçu l’autorisation de lecture.");
  const token = await accessToken(account.refreshToken);
  const query = input.query.trim().slice(0, 180);
  const list = await gmail<{ messages?: { id: string; threadId: string }[] }>(token, `messages?q=${encodeURIComponent(query || "in:inbox newer_than:30d")}&maxResults=5`);
  const messages: GmailSearchResult[] = [];
  for (const item of list.messages ?? []) {
    const message = await gmail<GmailMessage>(token, `messages/${encodeURIComponent(item.id)}?format=full`);
    messages.push({ threadId: message.threadId, messageId: message.id, rfcMessageId: header(message, "Message-ID").slice(0, 500), from: header(message, "From").slice(0, 220), subject: header(message, "Subject").slice(0, 220), date: header(message, "Date").slice(0, 100), body: textBody(message.payload).replace(/\s+/g, " ").trim().slice(0, 900) || message.snippet?.slice(0, 300) || "[Contenu non disponible en texte brut]" });
  }
  await getDb().insert(integrationLogs).values({ companyId: input.companyId, integrationId: account.integrationId, integrationAccountId: account.accountId, actorUserId: input.actorUserId, actorCompanyAgentId: input.companyAgentId, action: "gmail.search", status: "SUCCEEDED", metadata: { resultCount: messages.length } });
  return { accountEmail: account.accountEmail, messages };
}

export async function createGmailDraft(input: { companyId: string; companyAgentId: string; actorUserId: string; result: GmailSearchResult; body: string }): Promise<void> {
  const account = await accountForAgent(input.companyId, input.companyAgentId, "gmail:draft");
  if (!account) throw new Error("Cet agent n’a pas l’autorisation de créer des brouillons Gmail.");
  const token = await accessToken(account.refreshToken);
  const references = input.result.rfcMessageId.replace(/[\r\n]/g, "");
  if (!references) throw new Error("L’e-mail Gmail ne contient pas de Message-ID exploitable pour le brouillon.");
  const mime = [`To: ${input.result.from.replace(/[\r\n]/g, "")}`, `Subject: ${input.result.subject.replace(/[\r\n]/g, "").startsWith("Re:") ? input.result.subject.replace(/[\r\n]/g, "") : `Re: ${input.result.subject.replace(/[\r\n]/g, "")}`}`, `In-Reply-To: ${references}`, `References: ${references}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", input.body.slice(0, 12_000)].join("\r\n");
  await gmail(token, "drafts", { method: "POST", body: JSON.stringify({ message: { threadId: input.result.threadId, raw: Buffer.from(mime, "utf8").toString("base64url") } }) });
  await getDb().insert(integrationLogs).values({ companyId: input.companyId, integrationId: account.integrationId, integrationAccountId: account.accountId, actorUserId: input.actorUserId, actorCompanyAgentId: input.companyAgentId, action: "gmail.draft.create", status: "SUCCEEDED", resourceId: input.result.threadId, metadata: { subject: input.result.subject.slice(0, 200) } });
}
