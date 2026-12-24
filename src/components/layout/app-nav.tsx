import Link from "next/link";
import { MeelyLogo } from "@/components/brand/meely-logo";
import { getCurrentUser } from "@/lib/auth";
import { signOutAction } from "@/lib/auth/actions";

const LINKS = [
  { href: "/", label: "Accueil" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/agents", label: "Agents" },
  { href: "/boardroom", label: "Boardroom" },
  { href: "/missions", label: "Missions" },
  { href: "/calendar", label: "Calendrier" },
  { href: "/settings/company", label: "Paramètres" },
  { href: "/settings/integrations", label: "Intégrations" },
] as const;

/** Nav des sections connectées — rendue dans le gate de session des layouts (serveur). */
export async function AppNav() {
  const user = await getCurrentUser();

  return (
    <header className="border-b border-black/[.08] dark:border-white/[.145]">
      <nav className="mx-auto flex w-full max-w-5xl items-center gap-6 px-6 py-4 text-sm font-medium">
        <Link href="/" aria-label="Accueil Meely">
          <MeelyLogo size="sm" wordmarkClassName="font-semibold tracking-tight" />
        </Link>
        {LINKS.slice(1).map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            {link.label}
          </Link>
        ))}

        {user ? (
          <div className="ml-auto flex items-center gap-4">
            <span
              className="hidden max-w-44 truncate text-zinc-500 sm:block"
              title={user.email}
            >
              {user.email}
            </span>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-lg border border-black/[.12] px-3.5 py-2 transition hover:border-black/[.3] dark:border-white/[.2] dark:hover:border-white/[.4]"
              >
                Déconnexion
              </button>
            </form>
          </div>
        ) : (
          <Link
            href="/login"
            className="ml-auto rounded-lg bg-[#b6f56a] px-3.5 py-2 font-medium text-zinc-950 transition hover:brightness-95"
          >
            Se connecter
          </Link>
        )}
      </nav>
    </header>
  );
}
