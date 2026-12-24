"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, CalendarDays, LayoutDashboard, LogOut, MessagesSquare, Settings2, Target, Users } from "lucide-react";
import { MeelyLogo } from "@/components/brand/meely-logo";
import { signOutAction } from "@/lib/auth/actions";

const LINKS = [
  { href: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard },
  { href: "/agents", label: "Mon équipe IA", icon: Users },
  { href: "/missions", label: "Missions", icon: Target },
  { href: "/calendar", label: "Calendrier", icon: CalendarDays },
  { href: "/boardroom", label: "AI Boardroom", icon: MessagesSquare },
  { href: "/settings/company", label: "Paramètres", icon: Settings2 },
  { href: "/settings/integrations", label: "Intégrations", icon: Settings2 },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(email: string) {
  return (email.split("@")[0] ?? "").replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase() || "?";
}

export function WorkspaceSidebar({ email }: { email: string }) {
  const pathname = usePathname();
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0c0c14] px-5 py-6 lg:flex">
        <Link href="/dashboard" className="mb-10 flex items-center gap-3 px-2" aria-label="Meely, tableau de bord">
          <MeelyLogo size="md" wordmarkClassName="text-lg font-semibold tracking-tight text-white" />
        </Link>
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-600">Espace de travail</p>
        <nav className="space-y-1" aria-label="Sections de l’espace de travail">
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${active ? "bg-violet-500/15 text-violet-300" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"}`}>
              <link.icon className="size-[18px]" aria-hidden />{link.label}
              {active ? <span className="ml-auto size-1.5 rounded-full bg-violet-400" aria-hidden /> : null}
            </Link>;
          })}
        </nav>
        <div className="mt-auto rounded-2xl border border-violet-500/20 bg-violet-500/[0.07] p-4">
          <span className="mb-2 grid size-8 place-items-center rounded-lg bg-violet-500/15 text-violet-300"><Users className="size-4" aria-hidden /></span>
          <p className="text-sm font-medium text-white">Votre équipe est prête.</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">Donnez un objectif à vos agents et laissez-les travailler ensemble.</p>
          <Link href="/boardroom" className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-violet-300 transition hover:text-violet-200">Réunir le Boardroom<ArrowRight className="size-3.5" aria-hidden /></Link>
        </div>
        <div className="mt-5 flex items-center gap-3 border-t border-white/[0.07] pt-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200 ring-1 ring-white/10">{initials(email)}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">Mon compte</p><p className="truncate text-xs text-zinc-500" title={email}>{email}</p></div>
          <form action={signOutAction}><button type="submit" aria-label="Déconnexion" title="Déconnexion" className="rounded-lg p-2 text-zinc-500 hover:bg-white/5 hover:text-white"><LogOut className="size-4" aria-hidden /></button></form>
        </div>
      </aside>
      <div className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0c0c14] px-4 py-3 lg:hidden">
        <div className="mb-3 flex items-center justify-between">
          <Link href="/dashboard" aria-label="Meely, tableau de bord"><MeelyLogo size="sm" wordmarkClassName="font-semibold text-white" /></Link>
          <span className="text-xs text-zinc-500">{email}</span>
        </div>
        <nav className="scrollbar-elegant flex gap-1 overflow-x-auto" aria-label="Sections de l’espace de travail">
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${active ? "bg-violet-500/15 text-violet-300" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"}`}>
              <link.icon className="size-3.5" aria-hidden />{link.label}
            </Link>;
          })}
          <form action={signOutAction} className="ml-auto"><button type="submit" className="rounded-full px-3 py-1.5 text-xs text-zinc-500 hover:text-white">Déconnexion</button></form>
        </nav>
      </div>
    </>
  );
}
