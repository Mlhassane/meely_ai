import type { ReactNode } from "react";
import { MeelyLogo, LogoMark } from "@/components/brand/meely-logo";

const STEPS = ["Créer un compte", "Onboarding conversationnel", "Discuter avec l’équipe IA"];

export { LogoMark };

interface AuthShellProps {
  children: ReactNode;
}

/** Coque des pages /login et /signup : panneau à gauche, formulaire à droite. */
export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen w-full bg-black p-2 text-white lg:h-screen lg:overflow-hidden lg:p-4">
      {/* Panneau de marque (visible sur lg+) */}
      <section className="relative hidden h-full w-[52%] flex-col items-center justify-end overflow-hidden rounded-3xl px-12 pb-32 shadow-2xl lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(124,92,255,0.35),transparent_60%)]"
        />
        <div className="relative z-10 flex w-full max-w-xs flex-col items-center space-y-8">
          <MeelyLogo size="lg" wordmarkClassName="text-xl font-semibold tracking-tight" />
          <div className="space-y-3 text-center">
            <h1 className="whitespace-nowrap text-4xl font-medium tracking-tight">
              Rejoignez Meely
            </h1>
            <p className="px-4 text-sm leading-relaxed text-white/60">
              Follow these 3 quick phases to activate your space.
            </p>
          </div>
          <div className="w-full space-y-3">
            {STEPS.map((step, index) => (
              <StepItem key={step} number={index + 1} text={step} active={index === 0} />
            ))}
          </div>
        </div>
      </section>

      {/* Formulaire */}
      <section className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-12 sm:px-12 sm:py-10 lg:overflow-hidden lg:px-16 lg:py-6">
        <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)] sm:p-8">
          {children}
        </div>
      </section>
    </div>
  );
}

type StepItemProps = {
  number: number;
  text: string;
  active?: boolean;
};

function StepItem({ number, text, active = false }: StepItemProps) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm ${
        active
          ? "border border-white bg-white text-black"
          : "border-none bg-white/5 text-white"
      }`}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          active ? "bg-black text-white" : "bg-white/10 text-white/40"
        }`}
      >
        {number}
      </span>
      <span className="font-medium">{text}</span>
    </div>
  );
}
