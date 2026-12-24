"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/brand/meely-logo";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import {
  finishOnboardingAction,
  saveTeamConfigAction,
  skipQuestionAction,
  submitAnswerAction,
} from "@/app/onboarding/actions";
import { CHALLENGE_OPTIONS, type QuestionKind } from "@/modules/orchestrator/onboarding";

export interface ChatEntry {
  id: string;
  role: "orchestrator" | "user";
  text: string;
  skipped?: boolean;
}

export interface TeamAgentView {
  slug: string;
  name: string;
  role: string;
  isActive: boolean;
}

export interface ReviewRow {
  label: string;
  value: string;
}

export interface ReviewView {
  confirmed: ReviewRow[];
  verify: ReviewRow[];
  unknown: string[];
}

interface OnboardingChatProps {
  entries: ChatEntry[];
  currentKind: QuestionKind;
  currentPlaceholder: string;
  currentSkippable: boolean;
  stageTitle: string;
  completionPercent: number;
  teamAgents: TeamAgentView[];
  review: ReviewView | null;
}

/* ---------- Styles de motion (inclus dans ce fichier) ---------- */

const MOTION_CSS = `
/* Motion de l'onboarding — importé par onboarding-chat.tsx */

.ob-root {
  --ob-ease: cubic-bezier(0.22, 1, 0.36, 1); /* sortie douce */
  --ob-spring: cubic-bezier(0.34, 1.56, 0.64, 1); /* léger rebond */
  --ob-lime: #b6f56a;
}

/* Arrivée des messages : chacun vient de son côté */
@keyframes ob-in-left {
  from { opacity: 0; transform: translateX(-14px) scale(0.96); }
  to   { opacity: 1; transform: none; }
}
@keyframes ob-in-right {
  from { opacity: 0; transform: translateX(14px) scale(0.96); }
  to   { opacity: 1; transform: none; }
}
.ob-in-left  { animation: ob-in-left 480ms var(--ob-ease) both; transform-origin: left top; }
.ob-in-right { animation: ob-in-right 420ms var(--ob-ease) both; transform-origin: right bottom; }

/* Blocs interactifs (équipe, récap, puces) : montée légère, en cascade */
@keyframes ob-rise {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: none; }
}
.ob-rise { animation: ob-rise 520ms var(--ob-ease) both; }

/* Indicateur « l'Orchestrateur réfléchit » */
@keyframes ob-dot {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.35; }
  30%           { transform: translateY(-4px); opacity: 1; }
}
.ob-dot { animation: ob-dot 1.1s ease-in-out infinite; }

/* Halo sur le logo pendant que l'Orchestrateur travaille */
@keyframes ob-halo {
  0%   { box-shadow: 0 0 0 0 rgba(182, 245, 106, 0.65); }
  100% { box-shadow: 0 0 0 12px rgba(182, 245, 106, 0); }
}
.ob-halo { animation: ob-halo 1.3s ease-out infinite; }

/* Curseur de la machine à écrire */
@keyframes ob-caret {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0; }
}
.ob-caret {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.15em;
  background: currentColor;
  animation: ob-caret 0.9s steps(1) infinite;
}

/* Coche qui « claque » quand un agent est activé */
@keyframes ob-pop {
  0%   { transform: scale(0.6); }
  60%  { transform: scale(1.18); }
  100% { transform: scale(1); }
}
.ob-pop { animation: ob-pop 360ms var(--ob-spring) both; }

/* Erreur : petite secousse */
@keyframes ob-shake {
  0%, 100% { transform: translateX(0); }
  20%      { transform: translateX(-6px); }
  40%      { transform: translateX(5px); }
  60%      { transform: translateX(-3px); }
  80%      { transform: translateX(2px); }
}
.ob-shake { animation: ob-shake 420ms ease-in-out both; }

/* Barre de progression : reflet qui passe une fois la valeur atteinte */
@keyframes ob-sheen {
  from { transform: translateX(-100%); }
  to   { transform: translateX(100%); }
}
.ob-bar-fill {
  position: relative;
  overflow: hidden;
  transition: width 900ms var(--ob-ease);
}
.ob-bar-fill::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.7), transparent);
  animation: ob-sheen 2.4s ease-in-out infinite;
}

/* Retour tactile sur tout ce qui se clique */
.ob-press {
  transition: transform 160ms var(--ob-ease), background-color 200ms, border-color 200ms,
    opacity 200ms, filter 200ms;
}
.ob-press:not(:disabled):active { transform: scale(0.97); }
.ob-press:not(:disabled):hover { transform: translateY(-1px); }

/* Accessibilité : on coupe tout si l'utilisateur le demande */
@media (prefers-reduced-motion: reduce) {
  .ob-root *,
  .ob-root *::before,
  .ob-root *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;

/* ---------- Hooks de motion ---------- */

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onStoreChange);
  return () => query.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot() {
  return false;
}

/** Abonnement à `prefers-reduced-motion` (snapshot serveur : pas de décalage d'hydratation). */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot,
  );
}

/** Fait monter un nombre jusqu'à sa valeur cible (le pourcentage du header). */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const prefersReduced = usePrefersReducedMotion();

  useEffect(() => {
    if (prefersReduced) {
      fromRef.current = target;
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, prefersReduced]);

  // En mode réduit, la valeur cible s'affiche directement (dérivée au rendu,
  // sans setState dans l'effet) ; le snapshot serveur vaut `target` au départ,
  // donc aucune divergence d'hydratation.
  return prefersReduced ? target : value;
}

/** Révèle le texte caractère par caractère. Cliquer sur la bulle l'affiche en entier. */
function useTypewriter(text: string, enabled: boolean, onTick?: () => void) {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  const onTickRef = useRef(onTick);
  const prefersReduced = usePrefersReducedMotion();

  // Dernier callback connu, mis à jour après le commit (jamais pendant le rendu).
  useEffect(() => {
    onTickRef.current = onTick;
  });

  // Réinitialisation quand le texte ou l'activation change : ajustement
  // d'état pendant le rendu (pattern React), pas de setState synchrone en effet.
  const [prevText, setPrevText] = useState(text);
  const [prevEnabled, setPrevEnabled] = useState(enabled);
  if (text !== prevText || enabled !== prevEnabled) {
    setPrevText(text);
    setPrevEnabled(enabled);
    setCount(enabled && !prefersReduced ? 0 : text.length);
  }

  useEffect(() => {
    if (!enabled || prefersReduced) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      setCount(Math.min(i, text.length));
      onTickRef.current?.();
      if (i >= text.length) window.clearInterval(id);
    }, 18);
    return () => window.clearInterval(id);
  }, [text, enabled, prefersReduced]);

  const shownCount = !enabled || prefersReduced ? text.length : count;
  return {
    shown: text.slice(0, shownCount),
    done: shownCount >= text.length,
    skip: () => setCount(text.length),
  };
}

/* ---------- Petits composants ---------- */

function OrchestratorAvatar({ size = "md", working = false }: { size?: "sm" | "md"; working?: boolean }) {
  const box = size === "md" ? "h-9 w-9" : "mt-1 h-7 w-7 flex-none";
  return (
    <span
      className={`grid ${box} place-items-center rounded-full bg-zinc-950 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-950 ${
        working ? "ob-halo" : ""
      }`}
    >
      {size === "sm" ? (
        <span className="scale-75">
          <LogoMark />
        </span>
      ) : (
        <LogoMark />
      )}
    </span>
  );
}

function OrchestratorBubble({
  entry,
  typewriter,
  onTick,
}: {
  entry: ChatEntry;
  typewriter: boolean;
  onTick: () => void;
}) {
  const { shown, done, skip } = useTypewriter(entry.text, typewriter, onTick);
  return (
    <div className="ob-in-left flex max-w-[85%] gap-2.5">
      <OrchestratorAvatar size="sm" />
      <div
        onClick={done ? undefined : skip}
        className="rounded-2xl rounded-tl-sm border border-black/[.08] bg-white px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line dark:border-white/[.145] dark:bg-zinc-900"
      >
        {shown}
        {!done && <span className="ob-caret" aria-hidden />}
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="ob-in-left flex max-w-[85%] gap-2.5" role="status" aria-label="L’Orchestrateur réfléchit">
      <OrchestratorAvatar size="sm" working />
      <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-black/[.08] bg-white px-4 py-4 dark:border-white/[.145] dark:bg-zinc-900">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="ob-dot h-1.5 w-1.5 rounded-full bg-zinc-400"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

/* ---------- Composant principal ---------- */

export function OnboardingChat(props: OnboardingChatProps) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [teamState, setTeamState] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(props.teamAgents.map((agent) => [agent.slug, agent.isActive])),
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const percent = useCountUp(props.completionPercent);

  function scrollToBottom(smooth = true) {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  useEffect(() => {
    scrollToBottom();
  }, [props.entries.length, props.currentKind, pending]);

  async function run(action: Promise<{ error?: string } | void>, fallback: string) {
    setPending(true);
    setError(null);
    try {
      const outcome = await action;
      if (outcome && "error" in outcome && outcome.error) {
        setError(outcome.error);
        setErrorKey((k) => k + 1);
      } else {
        router.refresh();
      }
    } catch {
      setError(fallback);
      setErrorKey((k) => k + 1);
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!input.trim()) return;
    const text = input;
    setInput("");
    void run(submitAnswerAction(text), "Impossible d’envoyer votre réponse.");
  }

  const showTextInput = props.currentKind === "text" || props.currentKind === "challenge";
  const lastIndex = props.entries.length - 1;

  return (
    <div className="ob-root flex h-full min-h-0 flex-col">
      <style dangerouslySetInnerHTML={{ __html: MOTION_CSS }} />
      <header className="relative border-b border-black/[.08] px-5 py-4 dark:border-white/[.145]">
        <div className="flex items-center gap-3">
          <OrchestratorAvatar working={pending} />
          <div>
            <p className="text-sm font-semibold">L’Orchestrateur</p>
            <p className="text-xs text-zinc-500">
              {props.stageTitle} · <span className="tabular-nums">{percent}%</span> de votre entreprise compris
            </p>
          </div>
        </div>
        {/* Barre de progression */}
        <div
          className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-transparent"
          role="progressbar"
          aria-valuenow={props.completionPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="ob-bar-fill h-full bg-[#b6f56a]" style={{ width: `${props.completionPercent}%` }} />
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-6">
        {props.entries.map((entry, index) =>
          entry.role === "orchestrator" ? (
            <OrchestratorBubble
              key={entry.id}
              entry={entry}
              typewriter={index === lastIndex}
              onTick={() => scrollToBottom(false)}
            />
          ) : (
            <div key={entry.id} className="ob-in-right flex justify-end">
              <div
                className={`max-w-[85%] rounded-2xl rounded-br-sm px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line ${
                  entry.skipped
                    ? "border border-dashed border-zinc-300 text-zinc-500 italic dark:border-zinc-700"
                    : "bg-[#b6f56a] font-medium text-zinc-950"
                }`}
              >
                {entry.text}
              </div>
            </div>
          ),
        )}

        {pending && <TypingBubble />}

        {props.currentKind === "team" && (
          <div className="space-y-2.5 pt-1">
            {props.teamAgents.map((agent, index) => {
              const active = teamState[agent.slug] ?? agent.isActive;
              return (
                <button
                  key={agent.slug}
                  type="button"
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => setTeamState((prev) => ({ ...prev, [agent.slug]: !active }))}
                  style={{ animationDelay: `${300 + index * 80}ms` }}
                  className={`ob-rise ob-press flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left ${
                    active
                      ? "border-zinc-900 bg-white dark:border-zinc-100 dark:bg-zinc-900"
                      : "border-zinc-200 bg-white/50 opacity-70 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 flex-none place-items-center rounded-md border text-[11px] transition-colors duration-200 ${
                      active
                        ? "ob-pop border-[#b6f56a] bg-[#b6f56a] text-zinc-950"
                        : "border-zinc-300 text-transparent dark:border-zinc-600"
                    }`}
                  >
                    ✓
                  </span>
                  <span className="flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <AgentAvatar slug={agent.slug} name={agent.name} size="sm" />
                      {agent.name}
                    </span>
                    <span className="block text-xs text-zinc-500">{agent.role}</span>
                  </span>
                  <span className="text-xs font-medium text-zinc-500">{active ? "Actif" : "En pause"}</span>
                </button>
              );
            })}
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                void run(
                  saveTeamConfigAction(
                    props.teamAgents.map((agent) => ({
                      slug: agent.slug,
                      isActive: teamState[agent.slug] ?? agent.isActive,
                    })),
                  ),
                  "Impossible d’enregistrer l’équipe.",
                )
              }
              style={{ animationDelay: `${300 + props.teamAgents.length * 80 + 60}ms` }}
              className="ob-rise ob-press rounded-lg bg-[#b6f56a] px-5 py-3 text-sm font-medium text-zinc-950 hover:brightness-95 disabled:opacity-60"
            >
              {pending ? "Enregistrement…" : "Valider mon équipe"}
            </button>
            <p
              className="ob-rise text-xs text-zinc-500"
              style={{ animationDelay: `${300 + props.teamAgents.length * 80 + 140}ms` }}
            >
              Tous démarrent actifs par défaut — mettez en pause ce qui n’est pas utile maintenant.
              Vous pourrez ajuster leurs autorisations plus tard.
            </p>
          </div>
        )}

        {props.currentKind === "review" && props.review && (
          <div className="space-y-3 pt-1">
            <section
              className="ob-rise rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.145] dark:bg-zinc-900"
              style={{ animationDelay: "300ms" }}
            >
              <h3 className="text-sm font-semibold">✓ Confirmé</h3>
              <dl className="mt-2 space-y-1.5">
                {props.review.confirmed.map((row, i) => (
                  <div
                    key={row.label}
                    className="ob-rise flex justify-between gap-4 text-sm"
                    style={{ animationDelay: `${420 + i * 60}ms` }}
                  >
                    <dt className="text-zinc-500">{row.label}</dt>
                    <dd className="text-right font-medium">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {props.review.verify.length > 0 && (
              <section
                className="ob-rise rounded-xl border border-amber-300/70 bg-amber-50 p-4 dark:border-amber-800/70 dark:bg-amber-950/40"
                style={{ animationDelay: `${480 + props.review.confirmed.length * 60}ms` }}
              >
                <h3 className="text-sm font-semibold">À vérifier</h3>
                {props.review.verify.map((row) => (
                  <p key={row.label} className="mt-1.5 text-sm">
                    <span className="text-zinc-500">{row.label} : </span>
                    {row.value}
                  </p>
                ))}
                <p className="mt-2 text-xs text-zinc-500">
                  Déduit de vos réponses libres — corrigez-le depuis le dashboard si besoin.
                </p>
              </section>
            )}
            {props.review.unknown.length > 0 && (
              <section
                className="ob-rise rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700"
                style={{ animationDelay: `${600 + props.review.confirmed.length * 60}ms` }}
              >
                <h3 className="text-sm font-semibold">Pas encore connu</h3>
                <p className="mt-1.5 text-sm text-zinc-500">{props.review.unknown.join(" · ")}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Laissez-en, c’est normal : je n’invente rien, je demanderai au fil du temps.
                </p>
              </section>
            )}
            <div
              className="ob-rise flex flex-wrap gap-3 pt-1"
              style={{ animationDelay: `${720 + props.review.confirmed.length * 60}ms` }}
            >
              <form action={finishOnboardingAction}>
                <button
                  type="submit"
                  className="ob-press rounded-lg bg-[#b6f56a] px-5 py-3 text-sm font-medium text-zinc-950 hover:brightness-95"
                >
                  C’est exact — entrer dans mon entreprise
                </button>
              </form>
              <Link
                href="/dashboard"
                className="ob-press rounded-lg border border-zinc-300 px-5 py-3 text-sm font-medium hover:border-zinc-500 dark:border-zinc-700 dark:hover:border-zinc-500"
              >
                Terminer plus tard
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-black/[.08] px-5 py-4 dark:border-white/[.145]">
        {error ? (
          <p
            key={errorKey}
            role="alert"
            className="ob-shake mb-3 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        ) : null}

        {props.currentKind === "challenge" && (
          <div className="mb-3 flex flex-wrap gap-2">
            {CHALLENGE_OPTIONS.map((option, index) => (
              <button
                key={option.label}
                type="button"
                disabled={pending}
                onClick={() => void run(submitAnswerAction(option.label), "Impossible d’envoyer.")}
                style={{ animationDelay: `${350 + index * 70}ms` }}
                className="ob-rise ob-press rounded-full border border-zinc-300 px-3.5 py-2 text-sm hover:border-zinc-900 hover:bg-[#b6f56a] disabled:opacity-60 dark:border-zinc-700 dark:hover:border-zinc-100"
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {showTextInput ? (
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              rows={2}
              placeholder={props.currentPlaceholder}
              disabled={pending}
              aria-label="Votre réponse"
              className="flex-1 resize-none rounded-xl border border-zinc-300 bg-white px-4 py-3 text-[15px] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-4 focus:ring-[#b6f56a]/40 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
            />
            <button
              type="submit"
              disabled={pending || !input.trim()}
              className="ob-press rounded-xl bg-[#b6f56a] px-5 py-3 text-sm font-medium text-zinc-950 hover:brightness-95 disabled:scale-95 disabled:opacity-40"
            >
              Envoyer
            </button>
          </form>
        ) : null}

        {props.currentSkippable && showTextInput ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => void run(skipQuestionAction(), "Impossible de passer.")}
            className="mt-3 text-xs font-medium text-zinc-500 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline disabled:opacity-60 dark:hover:text-zinc-100"
          >
            Je préfère passer cette question
          </button>
        ) : null}
      </div>
    </div>
  );
}