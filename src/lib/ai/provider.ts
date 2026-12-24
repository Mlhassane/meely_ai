import Groq from "groq-sdk";
import type { ChatMessage, ModelConfig } from "./types";

/**
 * Abstraction provider LLM (agent.md §14).
 * Groq en réel si GROQ_API_KEY est présent, sinon provider non configuré
 * (les appelants retombent proprement sur leurs chemins déterministes).
 * Serveur uniquement — ne jamais importer depuis un composant client.
 */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

export interface CompleteOptions {
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface LlmProvider {
  readonly config: ModelConfig;
  complete(messages: readonly ChatMessage[], options?: CompleteOptions): Promise<string>;
}

/** Config lue depuis l'environnement — aucun nom de modèle imposé à la logique métier. */
export function getModelConfig(): ModelConfig {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  return {
    provider: apiKey ? "groq" : "unconfigured",
    model: process.env.GROQ_MODEL?.trim() || (apiKey ? DEFAULT_GROQ_MODEL : ""),
  };
}

export function isLlmConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function createGroqProvider(config: ModelConfig = getModelConfig()): LlmProvider {
  return {
    config,
    async complete(messages, options) {
      const client = new Groq({
        apiKey: process.env.GROQ_API_KEY,
        timeout: 20_000,
      });
      const groqMessages = messages.map((message) => {
        if (message.role === "tool") {
          return { role: "tool" as const, content: message.content, tool_call_id: "" };
        }
        return { role: message.role, content: message.content };
      });
      const completion = await client.chat.completions.create({
        model: config.model,
        messages: groqMessages,
        temperature: options?.temperature ?? config.temperature ?? 0.4,
        ...(options?.maxTokens
          ? {
              // GPT-OSS uses part of its completion budget for reasoning tokens.
              // Reserve headroom so a small visible-output limit cannot truncate
              // the answer before the final response is generated.
              max_completion_tokens: options.maxTokens + (config.model.startsWith("openai/gpt-oss-") ? 1400 : 0),
            }
          : {}),
        ...(config.model.startsWith("openai/gpt-oss-")
          ? { reasoning_effort: "low" as const, include_reasoning: false }
          : {}),
        ...(options?.jsonMode ? { response_format: { type: "json_object" as const } } : {}),
      });
      return completion.choices[0]?.message?.content ?? "";
    },
  };
}

export function getProvider(): LlmProvider {
  return isLlmConfigured() ? createGroqProvider() : unconfiguredProvider;
}

export const unconfiguredProvider: LlmProvider = {
  config: getModelConfig(),
  async complete() {
    throw new Error(
      "Provider IA non configuré — renseigner GROQ_API_KEY dans .env.local (voir .env.example).",
    );
  },
};

/** Complétion en mode JSON : parse la réponse (tolère les fences markdown), lève si invalide. */
export async function completeJson(
  provider: LlmProvider,
  messages: readonly ChatMessage[],
): Promise<unknown> {
  const text = await provider.complete(messages, {
    jsonMode: true,
    temperature: 0.1,
    maxTokens: 1200,
  });
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as unknown;
}
