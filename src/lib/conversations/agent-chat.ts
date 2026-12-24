import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import {
  agentCapabilities,
  agentDefinitions,
  companyAgents,
  conversationParticipants,
  conversations,
  messages,
} from "@/lib/database/schema/index";
import type { Department } from "@/modules/agents";

/**
 * Conversations individuelles CEO ↔ agent (agent.md §5, PHASE 2).
 * Une conversation par couple (utilisateur, agent d'entreprise), instanciée
 * au premier message. Toute lecture est scopée par company_id (multi-tenant).
 */
export interface AgentWorkspace {
  companyAgentId: string;
  slug: string;
  name: string;
  role: string;
  department: Department;
  isActive: boolean;
  capabilities: string[];
}

export type ChatMessageSender = "user" | "agent" | "system";

export interface ChatMessageAgent {
  name: string;
  slug: string;
  department: Department;
}

export interface AgentChatMessage {
  id: string;
  sender: ChatMessageSender;
  content: string;
  createdAt: string;
  /** Renseigné pour un message écrit par un agent (éventuellement un collègue). */
  agent?: ChatMessageAgent;
}

function orderTeam(agents: AgentWorkspace[]): AgentWorkspace[] {
  const order: Department[] = ["marketing", "finance", "sales", "operations"];
  return [...agents].sort((a, b) => order.indexOf(a.department) - order.indexOf(b.department));
}

async function loadCapabilitiesMap(definitionIds: readonly string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (definitionIds.length === 0) return map;
  const rows = await getDb()
    .select({
      definitionId: agentCapabilities.definitionId,
      label: agentCapabilities.label,
    })
    .from(agentCapabilities)
    .where(inArray(agentCapabilities.definitionId, [...definitionIds]));
  for (const row of rows) {
    const list = map.get(row.definitionId) ?? [];
    list.push(row.label);
    map.set(row.definitionId, list);
  }
  return map;
}

/** Agents instanciés pour l'entreprise, avec leurs compétences catalogue. */
export async function listAgentWorkspaces(companyId: string): Promise<AgentWorkspace[]> {
  const db = getDb();
  const rows = await db
    .select({
      companyAgentId: companyAgents.id,
      definitionId: agentDefinitions.id,
      isActive: companyAgents.isActive,
      displayName: companyAgents.displayName,
      slug: agentDefinitions.slug,
      name: agentDefinitions.name,
      role: agentDefinitions.role,
      department: agentDefinitions.department,
    })
    .from(companyAgents)
    .innerJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
    .where(eq(companyAgents.companyId, companyId));

  const capabilitiesMap = await loadCapabilitiesMap(rows.map((row) => row.definitionId));
  const workspaces = rows.map((row) => ({
    companyAgentId: row.companyAgentId,
    slug: row.slug,
    name: row.displayName ?? row.name,
    role: row.role,
    department: row.department as Department,
    isActive: row.isActive,
    capabilities: capabilitiesMap.get(row.definitionId) ?? [],
  }));
  return orderTeam(workspaces);
}

/** Un agent précis de l'entreprise, ou null si le slug n'est pas instancié. */
export async function getAgentWorkspace(
  companyId: string,
  slug: string,
): Promise<AgentWorkspace | null> {
  const agents = await listAgentWorkspaces(companyId);
  return agents.find((agent) => agent.slug === slug) ?? null;
}

/** Conversation existante pour ce couple (user, agent), sans écrire en base. */
export async function findAgentConversation(input: {
  companyId: string;
  userId: string;
  companyAgentId: string;
}): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: conversations.id })
    .from(conversations)
    .innerJoin(
      conversationParticipants,
      eq(conversationParticipants.conversationId, conversations.id),
    )
    .where(
      and(
        eq(conversations.companyId, input.companyId),
        eq(conversations.createdByUserId, input.userId),
        eq(conversationParticipants.kind, "agent"),
        eq(conversationParticipants.companyAgentId, input.companyAgentId),
      ),
    )
    .orderBy(asc(conversations.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/** Conversation du couple, créée au premier message si absente. */
export async function getOrCreateAgentConversation(input: {
  companyId: string;
  userId: string;
  companyAgentId: string;
  title: string;
}): Promise<string> {
  const existing = await findAgentConversation(input);
  if (existing) return existing;

  const db = getDb();
  const [conversation] = await db
    .insert(conversations)
    .values({
      companyId: input.companyId,
      createdByUserId: input.userId,
      title: input.title,
    })
    .returning();

  await db.insert(conversationParticipants).values([
    {
      companyId: input.companyId,
      conversationId: conversation.id,
      kind: "user",
      userId: input.userId,
    },
    {
      companyId: input.companyId,
      conversationId: conversation.id,
      kind: "agent",
      companyAgentId: input.companyAgentId,
    },
  ]);

  return conversation.id;
}

export async function listConversationMessages(
  conversationId: string,
  companyId: string,
): Promise<AgentChatMessage[]> {
  const rows = await getDb()
    .select({
      id: messages.id,
      senderKind: messages.senderKind,
      content: messages.content,
      createdAt: messages.createdAt,
      agentName: agentDefinitions.name,
      agentDisplayName: companyAgents.displayName,
      agentSlug: agentDefinitions.slug,
      agentDepartment: agentDefinitions.department,
    })
    .from(messages)
    .leftJoin(companyAgents, eq(messages.senderCompanyAgentId, companyAgents.id))
    .leftJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
    .where(and(eq(messages.conversationId, conversationId), eq(messages.companyId, companyId)))
    .orderBy(asc(messages.createdAt), asc(messages.id));

  return rows.map((row) => ({
    id: row.id,
    sender: row.senderKind,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    agent:
      row.agentSlug && row.agentName && row.agentDepartment
        ? {
            name: row.agentDisplayName ?? row.agentName,
            slug: row.agentSlug,
            department: row.agentDepartment as Department,
          }
        : undefined,
  }));
}

export async function appendConversationMessage(input: {
  companyId: string;
  conversationId: string;
  sender: ChatMessageSender;
  content: string;
  userId?: string;
  companyAgentId?: string;
  agentMeta?: ChatMessageAgent;
}): Promise<AgentChatMessage> {
  const db = getDb();
  const [conv] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.id, input.conversationId),
        eq(conversations.companyId, input.companyId),
      ),
    )
    .limit(1);
  if (!conv) {
    throw new Error("Conversation introuvable pour cette entreprise.");
  }

  const [row] = await db
    .insert(messages)
    .values({
      companyId: input.companyId,
      conversationId: input.conversationId,
      senderKind: input.sender,
      senderUserId: input.sender === "user" ? (input.userId ?? null) : null,
      senderCompanyAgentId: input.sender === "agent" ? (input.companyAgentId ?? null) : null,
      content: input.content,
    })
    .returning();

  return {
    id: row.id,
    sender: input.sender,
    content: input.content,
    createdAt: row.createdAt.toISOString(),
    agent: input.agentMeta,
  };
}

/** Dernier message d'une conversation (aperçu dans la liste des agents, scopé par entreprise). */
export async function getLatestConversationMessage(
  conversationId: string,
  companyId: string,
): Promise<{ content: string; createdAt: string } | null> {
  const [row] = await getDb()
    .select({ content: messages.content, createdAt: messages.createdAt })
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.companyId, companyId)))
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return row ? { content: row.content, createdAt: row.createdAt.toISOString() } : null;
}
