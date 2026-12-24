
"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUp,
  Building2,
  Check,
  ChevronRight,
  Compass,
  ListChecks,
  MoreHorizontal,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

import { sendAgentMessageAction } from "@/app/agents/actions";
import { AgentAvatar as AgentPortrait } from "@/components/agents/agent-avatar";
import type { AgentChatMessage } from "@/lib/conversations";
import type { Department } from "@/modules/agents";
import {
  AGENT_DEPARTMENT_LABELS,
  agentAccent,
} from "@/modules/agents/visual";

export interface AgentChatProps {
  slug: string;
  name: string;
  role: string;
  department: Department;
  isActive: boolean;
  companyName: string;
  capabilities: string[];
  facts: { label: string; value: string }[];
  messages: AgentChatMessage[];
  greeting: string;
  llmReady: boolean;
}

const SUGGESTIONS: Record<Department, string[]> = {
  marketing: [
    "Propose-moi 3 idées de contenus pour cette semaine.",
    "Comment améliorer notre positionnement ?",
    "Quel plan de lancement pour notre offre ?",
  ],
  finance: [
    "Analyse la rentabilité de notre offre actuelle.",
    "Sur quels postes puis-je réduire les coûts ?",
    "Prépare un point trésorerie simple.",
  ],
  sales: [
    "Comment qualifier mes meilleurs prospects ?",
    "Aide-moi à structurer mon pipeline.",
    "Prépare l’ossature d’une proposition commerciale.",
  ],
  operations: [
    "Priorise mes tâches de la semaine.",
    "Propose un process simple pour suivre nos délais.",
    "Prépare un point d’avancement opérationnel.",
  ],
};

const THINKING_STEPS = [
  "Analyse le contexte de l’entreprise",
  "Réfléchit à la meilleure approche",
  "Prépare sa réponse",
];

const SUGGESTION_ICONS = [Sparkles, Compass, Rocket] as const;

const timeFormatter = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});

function mergeMessages(
  current: AgentChatMessage[],
  incoming: AgentChatMessage[],
) {
  const map = new Map(current.map((message) => [message.id, message]));

  for (const message of incoming) {
    map.set(message.id, message);
  }

  return [...map.values()].sort((a, b) => {
    if (a.createdAt === b.createdAt) {
      return a.id.localeCompare(b.id);
    }

    return a.createdAt < b.createdAt ? -1 : 1;
  });
}

function formatTime(value?: string) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return timeFormatter.format(date);
}

export function AgentChat({
  slug,
  name,
  role,
  department,
  isActive,
  companyName,
  capabilities,
  facts,
  messages: initialMessages,
  greeting,
  llmReady,
}: AgentChatProps) {
  const reduceMotion = useReducedMotion();

  const [messages, setMessages] =
    useState<AgentChatMessage[]>(initialMessages);

  const [draft, setDraft] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(false);

  const [isPending, startTransition] = useTransition();

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const accent = agentAccent(slug);
  const departmentLabel = AGENT_DEPARTMENT_LABELS[department];

  const suggestions = useMemo(
    () => SUGGESTIONS[department],
    [department],
  );

  const busy = isPending || pendingText !== null;
  const canSend = isActive && !busy && llmReady;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, pendingText, reduceMotion]);

  function resizeInput(field: HTMLTextAreaElement) {
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  }

  function submit(text: string) {
    const content = text.trim();

    if (!content || busy || !isActive || !llmReady) return;

    setError(null);
    setDraft("");
    setPendingText(content);

    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }

    startTransition(async () => {
      try {
        const result = await sendAgentMessageAction(slug, content);

        if (result.messages) {
          setMessages((current) =>
            mergeMessages(current, result.messages ?? []),
          );
        }

        if (result.error) {
          setError(result.error);
        }
      } catch {
        setError(
          "Une erreur est survenue pendant l’envoi. Réessayez dans un instant.",
        );
      } finally {
        setPendingText(null);
      }
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(draft);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit(draft);
    }
  }

  function applySuggestion(text: string) {
    setDraft(text);

    const field = inputRef.current;

    if (field) {
      field.value = text;
      resizeInput(field);
      field.focus();
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#fafafa]">
      {/* Zone principale */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="relative z-20 flex h-[76px] shrink-0 items-center justify-between border-b border-neutral-200/70 bg-white/90 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/agents"
              aria-label="Retour à mon équipe"
              className="group flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 shadow-sm transition-all hover:-translate-x-0.5 hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            >
              <ArrowLeft className="size-[17px] transition-transform group-hover:-translate-x-0.5" />
            </Link>

            <div className="h-8 w-px bg-neutral-200" />

            <AgentAvatar
              name={name}
              slug={slug}
              size="md"
            />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-[14px] font-semibold tracking-tight text-neutral-950 sm:text-[15px]">
                  {name}
                </h1>

                <span
                  className="hidden rounded-md px-2 py-1 text-[10px] font-semibold sm:inline-flex"
                  style={{
                    color: accent,
                    backgroundColor: `${accent}12`,
                  }}
                >
                  {departmentLabel}
                </span>
              </div>

              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`size-1.5 rounded-full ${
                    isActive ? "bg-emerald-500" : "bg-neutral-300"
                  }`}
                />
                <p className="truncate text-[11px] text-neutral-500">
                  {isActive ? "Disponible" : "En pause"}
                  <span className="mx-1.5 text-neutral-300">·</span>
                  {role}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowContext((value) => !value)}
              className="flex size-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 transition hover:bg-neutral-50 lg:hidden"
              aria-label="Afficher le contexte"
            >
              {showContext ? (
                <X className="size-[17px]" />
              ) : (
                <Building2 className="size-[17px]" />
              )}
            </button>

            <span className="hidden items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-2 text-[11px] font-medium text-neutral-500 sm:flex">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Espace privé
            </span>

            <button
              type="button"
              aria-label="Informations sur l’agent"
              onClick={() => setShowContext((value) => !value)}
              className="hidden size-10 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 lg:flex"
            >
              <MoreHorizontal className="size-5" />
            </button>
          </div>
        </header>

        {/* Conversation */}
        <div className="scrollbar-elegant relative min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-8 sm:py-10">
          <div className="mx-auto flex w-full max-w-[790px] flex-col gap-7">
            {/* Date / contexte */}
            <div className="flex items-center justify-center">
              <span className="rounded-full border border-neutral-200/80 bg-white px-3 py-1.5 text-[10px] font-medium tracking-wide text-neutral-400 shadow-sm">
                CONVERSATION PRIVÉE
              </span>
            </div>

            {/* État vide */}
            {messages.length === 0 && !pendingText ? (
              <EmptyConversation
                name={name}
                greeting={greeting}
                accent={accent}
                suggestions={suggestions}
                onSuggestion={applySuggestion}
                reduceMotion={Boolean(reduceMotion)}
              />
            ) : null}

            {/* Messages */}
            {messages.map((message) => {
              if (message.sender === "user") {
                return (
                  <UserBubble
                    key={message.id}
                    createdAt={message.createdAt}
                    reduceMotion={Boolean(reduceMotion)}
                  >
                    {message.content}
                  </UserBubble>
                );
              }

              const colleague =
                message.agent && message.agent.slug !== slug
                  ? message.agent
                  : null;

              const bubbleAccent = colleague
                ? agentAccent(colleague.slug)
                : accent;

              const bubbleName = colleague?.name ?? name;

              const label = colleague
                ? `${colleague.name} · ${
                    AGENT_DEPARTMENT_LABELS[colleague.department]
                  }`
                : undefined;

              return (
                <AgentBubble
                  key={message.id}
                  accent={bubbleAccent}
                  name={bubbleName}
                  label={label}
                  createdAt={message.createdAt}
                  reduceMotion={Boolean(reduceMotion)}
                >
                  {message.content}
                </AgentBubble>
              );
            })}

            {/* Message en cours */}
            {pendingText ? (
              <>
                <UserBubble reduceMotion={Boolean(reduceMotion)}>
                  {pendingText}
                </UserBubble>

                <ThinkingBubble
                  name={name}
                  reduceMotion={Boolean(reduceMotion)}
                />
              </>
            ) : null}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Zone de saisie */}
        <footer className="relative z-10 shrink-0 border-t border-neutral-200/70 bg-white px-4 pb-4 pt-4 sm:px-8 sm:pb-5">
          <div className="mx-auto w-full max-w-[790px]">
            <AnimatePresence>
              {error ? (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  role="alert"
                  className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <p>{error}</p>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label="Fermer le message d’erreur"
                  >
                    <X className="size-4" />
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {!llmReady ? (
              <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
                Le service IA n’est pas configuré. Ajoutez{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5">
                  GROQ_API_KEY
                </code>{" "}
                dans votre fichier{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5">
                  .env.local
                </code>{" "}
                pour activer les réponses.
              </div>
            ) : null}

            {!isActive ? (
              <div className="mb-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
                {name} est actuellement en pause. Réactivez cet agent depuis
                votre équipe pour reprendre la conversation.
              </div>
            ) : null}

            <form onSubmit={handleSubmit}>
              <div className="group rounded-[22px] border border-neutral-200 bg-[#fafafa] p-2 shadow-[0_3px_16px_rgba(0,0,0,0.035)] transition-all duration-200 focus-within:border-neutral-400 focus-within:bg-white focus-within:shadow-[0_8px_30px_rgba(0,0,0,0.07)]">
                <label htmlFor="agent-message" className="sr-only">
                  Votre message à {name}
                </label>

                <textarea
                  id="agent-message"
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    resizeInput(event.currentTarget);
                  }}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={4000}
                  disabled={!isActive || !llmReady}
                  placeholder={
                    isActive
                      ? `Écrivez à ${name}...`
                      : `${name} est en pause`
                  }
                  className="max-h-40 min-h-[46px] w-full resize-none border-0 bg-transparent px-3 py-3 text-[13px] leading-relaxed text-neutral-900 outline-none placeholder:text-neutral-400 disabled:cursor-not-allowed"
                />

                <div className="flex items-center justify-between px-2 pb-1">
                  <div className="flex items-center gap-2 text-[10px] text-neutral-400">
                    <Sparkles className="size-3.5" />
                    <span>Votre équipe IA est à votre écoute</span>
                  </div>

                  <motion.button
                    type="submit"
                    disabled={!canSend || draft.trim().length === 0}
                    whileTap={
                      reduceMotion ? undefined : { scale: 0.92 }
                    }
                    aria-label={`Envoyer à ${name}`}
                    className="flex size-9 items-center justify-center rounded-xl text-white shadow-sm transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
                    style={{ backgroundColor: "#171717" }}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={busy ? "busy" : "send"}
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.15 }}
                      >
                        {busy ? (
                          <Sparkles className="size-4 animate-pulse" />
                        ) : (
                          <ArrowUp className="size-[17px]" />
                        )}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                </div>
              </div>
            </form>

            <p className="mt-3 text-center text-[10px] text-neutral-400">
              Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne
              <span className="mx-1.5">·</span>
              Les actions sensibles nécessitent votre validation.
            </p>
          </div>
        </footer>
      </section>

      {/* Panneau de contexte desktop */}
      <aside className="hidden w-[300px] shrink-0 flex-col border-l border-neutral-200/70 bg-white xl:flex">
        <ContextPanel
          name={name}
          role={role}
          departmentLabel={departmentLabel}
          companyName={companyName}
          capabilities={capabilities}
          facts={facts}
          accent={accent}
        />
      </aside>

      {/* Panneau de contexte mobile */}
      <AnimatePresence>
        {showContext ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 bg-black/20 backdrop-blur-[2px] xl:hidden"
            onClick={() => setShowContext(false)}
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              onClick={(event) => event.stopPropagation()}
              className="absolute bottom-0 right-0 top-0 flex w-[min(88%,360px)] flex-col overflow-y-auto border-l border-neutral-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-5">
                <h2 className="text-sm font-semibold text-neutral-900">
                  Informations
                </h2>

                <button
                  type="button"
                  onClick={() => setShowContext(false)}
                  className="flex size-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100"
                  aria-label="Fermer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <ContextPanel
                name={name}
                role={role}
                departmentLabel={departmentLabel}
                companyName={companyName}
                capabilities={capabilities}
                facts={facts}
                accent={accent}
              />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Avatar                                                                     */
/* -------------------------------------------------------------------------- */

function AgentAvatar({
  name,
  slug,
  size = "lg",
}: {
  name: string;
  slug: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <AgentPortrait
      name={name}
      slug={slug.toLowerCase()}
      size={size === "lg" ? "xl" : size}
      className="ring-1 ring-black/5"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Empty conversation                                                        */
/* -------------------------------------------------------------------------- */

function EmptyConversation({
  name,
  greeting,
  accent,
  suggestions,
  onSuggestion,
  reduceMotion,
}: {
  name: string;
  greeting: string;
  accent: string;
  suggestions: string[];
  onSuggestion: (text: string) => void;
  reduceMotion: boolean;
}) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="relative mx-auto flex w-full max-w-[620px] flex-col items-center px-2 pb-10 pt-8 text-center sm:pt-16"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-0 size-64 -translate-x-1/2 rounded-full opacity-20 blur-[90px]"
        style={{ backgroundColor: accent }}
      />

      <div className="relative">
        <div
          className="absolute -inset-3 rounded-[30px] opacity-10 blur-xl"
          style={{ backgroundColor: accent }}
        />

        <div
          className="relative rounded-[26px] border border-white bg-white p-3 shadow-[0_12px_40px_-14px_rgba(0,0,0,0.18)]"
        >
          <AgentAvatar
            name={name}
            slug={name}
            size="lg"
          />
        </div>

        <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border-[3px] border-[#fafafa] bg-neutral-900 text-white">
          <Sparkles className="size-3.5" />
        </span>
      </div>

      <p className="mt-9 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
        Votre collaborateur IA
      </p>

      <h2 className="mt-3 text-balance text-[30px] font-semibold tracking-[-0.055em] text-neutral-950 sm:text-[38px]">
        Bonjour, je suis {name}.
      </h2>

      <p className="mt-4 max-w-[460px] text-pretty text-[13px] leading-7 text-neutral-500 sm:text-sm">
        {greeting}
      </p>

      <div className="mt-10 w-full text-left">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-neutral-400">
            Pour commencer
          </p>
          <span className="text-[10px] text-neutral-400">
            Quelques idées
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {suggestions.map((suggestion, index) => {
            const Icon =
              SUGGESTION_ICONS[index % SUGGESTION_ICONS.length];

            return (
              <motion.button
                key={suggestion}
                type="button"
                onClick={() => onSuggestion(suggestion)}
                whileHover={reduceMotion ? undefined : { y: -2 }}
                whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                className="group flex min-h-[66px] items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white px-4 py-3 text-left shadow-[0_2px_8px_rgba(0,0,0,0.02)] transition-all hover:border-neutral-300 hover:shadow-[0_8px_22px_rgba(0,0,0,0.055)]"
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `${accent}12`,
                    color: accent,
                  }}
                >
                  <Icon className="size-4" />
                </span>

                <span className="flex-1 text-[11px] font-medium leading-5 text-neutral-700 sm:text-xs">
                  {suggestion}
                </span>

                <ChevronRight className="size-3.5 shrink-0 text-neutral-300 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-600" />
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* User message                                                               */
/* -------------------------------------------------------------------------- */

function UserBubble({
  children,
  createdAt,
  reduceMotion,
}: {
  children: ReactNode;
  createdAt?: string;
  reduceMotion: boolean;
}) {
  const time = formatTime(createdAt);

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2 }}
      className="flex justify-end"
    >
      <div className="max-w-[88%] sm:max-w-[78%]">
        <div className="rounded-[20px] rounded-tr-[5px] bg-[#171717] px-4 py-3.5 text-[13px] leading-7 text-white shadow-[0_5px_18px_rgba(0,0,0,0.09)] sm:px-5">
          <p className="whitespace-pre-wrap break-words">{children}</p>
        </div>

        {time ? (
          <time
            className="mt-1.5 block pr-1 text-right text-[10px] text-neutral-400"
            suppressHydrationWarning
          >
            {time}
          </time>
        ) : null}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Agent message                                                              */
/* -------------------------------------------------------------------------- */

function AgentBubble({
  children,
  accent,
  name,
  label,
  createdAt,
  reduceMotion,
}: {
  children: ReactNode;
  accent: string;
  name: string;
  label?: string;
  createdAt?: string;
  reduceMotion: boolean;
}) {
  const time = formatTime(createdAt);

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="flex items-start gap-3"
    >
      <AgentAvatar
        name={name}
        slug={name}
        size="sm"
      />

      <div className="min-w-0 max-w-[90%] sm:max-w-[82%]">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-neutral-900">
            {name}
          </span>

          {label ? (
            <span
              className="rounded-md px-1.5 py-0.5 text-[9px] font-medium"
              style={{
                backgroundColor: `${accent}12`,
                color: accent,
              }}
            >
              {label}
            </span>
          ) : (
            <span className="text-[10px] text-neutral-400">
              Votre collaborateur
            </span>
          )}
        </div>

        <div className="rounded-[20px] rounded-tl-[5px] border border-neutral-200/80 bg-white px-4 py-3.5 shadow-[0_3px_12px_rgba(0,0,0,0.025)] sm:px-5">
          <div className="whitespace-pre-wrap break-words text-[13px] leading-7 text-neutral-700">
            {children}
          </div>
        </div>

        {time ? (
          <time
            className="mt-1.5 block pl-1 text-[10px] text-neutral-400"
            suppressHydrationWarning
          >
            {time}
          </time>
        ) : null}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Thinking indicator                                                         */
/* -------------------------------------------------------------------------- */

function ThinkingBubble({
  name,
  reduceMotion,
}: {
  name: string;
  reduceMotion: boolean;
}) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;

    const id = window.setInterval(() => {
      setSeconds((value) => value + 1);
    }, 1000);

    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const step =
    THINKING_STEPS[
      Math.min(
        THINKING_STEPS.length - 1,
        Math.floor(seconds / 3),
      )
    ];

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-start gap-3"
    >
      <AgentAvatar
        name={name}
        slug={name}
        size="sm"
      />

      <div>
        <p className="mb-1.5 text-xs font-semibold text-neutral-900">
          {name}
        </p>

        <div className="rounded-[18px] rounded-tl-[5px] border border-neutral-200/80 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] text-neutral-500">
            <Sparkles className="size-3.5 text-neutral-700" />

            <span>{reduceMotion ? "Prépare sa réponse" : step}</span>

            {!reduceMotion ? (
              <span className="tabular-nums text-neutral-400">
                {seconds}s
              </span>
            ) : null}
          </div>

          <div className="mt-2.5 flex items-center gap-1">
            {[0, 1, 2].map((index) => (
              <motion.span
                key={index}
                className="size-1.5 rounded-full bg-neutral-400"
                animate={
                  reduceMotion
                    ? undefined
                    : {
                        opacity: [0.3, 1, 0.3],
                        y: [0, -2, 0],
                      }
                }
                transition={{
                  duration: 1.1,
                  repeat: Infinity,
                  delay: index * 0.15,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Company context panel                                                      */
/* -------------------------------------------------------------------------- */

function ContextPanel({
  name,
  role,
  departmentLabel,
  companyName,
  capabilities,
  facts,
  accent,
}: {
  name: string;
  role: string;
  departmentLabel: string;
  companyName: string;
  capabilities: string[];
  facts: { label: string; value: string }[];
  accent: string;
}) {
  return (
    <div className="flex flex-col gap-8 p-6">
      {/* Profil */}
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
            Collaborateur
          </p>
          <span className="size-1.5 rounded-full bg-emerald-500" />
        </div>

        <div className="mt-5 flex items-center gap-3">
          <AgentAvatar
            name={name}
            slug={name}
            size="md"
          />

          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-neutral-950">
              {name}
            </h2>
            <p className="mt-0.5 text-[11px] text-neutral-500">
              {departmentLabel}
            </p>
          </div>
        </div>

        <p className="mt-4 text-xs leading-6 text-neutral-500">
          {role}
        </p>
      </div>

      <div className="h-px bg-neutral-100" />

      {/* Responsabilités */}
      <div>
        <h3 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
          <ListChecks className="size-3.5" style={{ color: accent }} />
          Responsabilités
        </h3>

        {capabilities.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {capabilities.map((capability) => (
              <li
                key={capability}
                className="flex items-start gap-2.5 text-xs leading-5 text-neutral-600"
              >
                <Check
                  className="mt-0.5 size-3.5 shrink-0"
                  style={{ color: accent }}
                />
                {capability}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs leading-5 text-neutral-400">
            Aucune responsabilité renseignée.
          </p>
        )}
      </div>

      <div className="h-px bg-neutral-100" />

      {/* Entreprise */}
      <div>
        <h3 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
          <Building2 className="size-3.5" style={{ color: accent }} />
          Contexte partagé
        </h3>

        <p className="mt-2 text-xs font-medium text-neutral-800">
          {companyName}
        </p>

        {facts.length > 0 ? (
          <dl className="mt-5 space-y-4">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-[10px] font-medium text-neutral-400">
                  {fact.label}
                </dt>
                <dd className="mt-1 text-xs leading-5 text-neutral-700">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-3 text-xs leading-5 text-neutral-400">
            Le profil de votre entreprise est encore incomplet.
            Complétez votre onboarding pour enrichir le contexte de
            vos agents.
          </p>
        )}
      </div>

      {/* Confidentialité */}
      <div className="mt-auto rounded-2xl border border-neutral-200/70 bg-[#fafafa] p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-600" />
          <p className="text-[11px] font-semibold text-neutral-800">
            Vos données restent privées
          </p>
        </div>

        <p className="mt-2 text-[11px] leading-5 text-neutral-500">
          {name} s’appuie sur le contexte de votre entreprise.
          Toute action sensible comme un envoi, une publication
          ou un paiement nécessite votre validation.
        </p>
      </div>
    </div>
  );
}
