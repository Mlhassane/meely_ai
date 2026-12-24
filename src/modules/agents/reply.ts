import { getProvider, isLlmConfigured } from "@/lib/ai/provider";
import type { ChatMessage } from "@/lib/ai/types";
import {
  buildAgentSystemPrompt,
  type AgentPromptAgent,
  type CompanyContext,
} from "./prompt";

export { buildAgentGreeting, buildAgentSystemPrompt } from "./prompt";
export type {
  AgentPromptAgent,
  CompanyContext,
} from "./prompt";

export interface AgentHistoryMessage {
  sender: "user" | "agent" | "system";
  content: string;
  /** Nom de l'agent auteur, pour attribuer une réponse de collègue. */
  agentName?: string;
}

export interface AgentReplyInput {
  agent: AgentPromptAgent;
  context: CompanyContext;
  history: readonly AgentHistoryMessage[];
  userMessage: string;
  /** Contexte interne transitoire (ex. réponse d'un collègue consulté). */
  extraContext?: string;
}

export type AgentReplyResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

const HISTORY_WINDOW = 16;

/**
 * Réplique d'un agent via le provider LLM abstrait (agent.md §14).
 * Échec = résultat typé, jamais une exception qui casse l'action serveur.
 */
export async function generateAgentReply(input: AgentReplyInput): Promise<AgentReplyResult> {
  if (!isLlmConfigured()) {
    return {
      ok: false,
      error: "Le service IA n’est pas configuré (GROQ_API_KEY manquante dans .env.local).",
    };
  }

  const history: ChatMessage[] = input.history
    .filter((message) => message.sender !== "system")
    .slice(-HISTORY_WINDOW)
    .map((message) => {
      const isColleague =
        message.sender === "agent" &&
        Boolean(message.agentName) &&
        message.agentName !== input.agent.name;
      return isColleague
        ? { role: "user" as const, content: `[${message.agentName}] ${message.content}` }
        : {
            role: (message.sender === "user" ? "user" : "assistant") as "user" | "assistant",
            content: message.content,
          };
    });

  const systemPrompt = [
    buildAgentSystemPrompt(input.agent, input.context),
    input.extraContext,
  ]
    .filter(Boolean)
    .join("\n\n");

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: input.userMessage },
  ];

  try {
    const text = (await getProvider().complete(messages, {
      temperature: 0.5,
      maxTokens: 700,
    })).trim();

    if (!text) {
      return { ok: false, error: "Le modèle a renvoyé une réponse vide. Réessayez." };
    }
    return { ok: true, text };
  } catch (error) {
    console.error("[agents] génération de réplique échouée", error);
    return {
      ok: false,
      error: "Le service IA est momentanément indisponible. Réessayez dans quelques instants.",
    };
  }
}
