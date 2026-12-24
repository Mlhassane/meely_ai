import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import {
  users,
  sessions,
  accounts,
  verifications,
  companyMembers,
} from "@/lib/database/schema/index";

const authBaseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const trustedOrigins = new Set([authBaseURL]);
if (process.env.NODE_ENV !== "production") {
  // Next peut choisir 3001, 3002, etc. si le port local par défaut est occupé.
  // Limiter le wildcard aux hôtes loopback évite d'élargir les origines de dev au réseau.
  trustedOrigins.add("http://localhost:*");
  trustedOrigins.add("http://127.0.0.1:*");
  try {
    const localOrigin = new URL(authBaseURL);
    if (localOrigin.hostname === "localhost" || localOrigin.hostname === "127.0.0.1") {
      const alternateOrigin = new URL(authBaseURL);
      alternateOrigin.hostname = localOrigin.hostname === "localhost" ? "127.0.0.1" : "localhost";
      trustedOrigins.add(alternateOrigin.origin);
    }
  } catch {
    // Better Auth reports invalid base URLs during initialization.
  }
}

/**
 * Better Auth (serveur) — branché sur PostgreSQL local via Drizzle (agent.md §4).
 * Secret/baseURL lus depuis l'environnement (.env.local, jamais côté client).
 * Ids générés en uuid pour correspondre à nos colonnes uuid.
 */
export const auth = betterAuth({
  appName: "Meely",
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: authBaseURL,
  session: {
    // Session persistante renouvelée quand l'utilisateur revient dans l'application.
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  trustedOrigins: [...trustedOrigins],
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
    },
  }),
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      // Dev local : le lien est journalisé (pas d'envoi d'email configuré pour l'instant).
      console.info(`[auth] Lien de réinitialisation pour ${user.email} : ${url}`);
    },
  },
});

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
}

/** Utilisateur de la session courante, ou null. Dédupliqué par requête via React cache(). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  return { id: session.user.id, name: session.user.name, email: session.user.email };
});

/** Exige une session : redirige vers /login sinon. Serveur uniquement. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export interface SessionLike {
  userId: string;
  companyId: string | null;
}

/** Session + première entreprise de l'utilisateur (compatibilité avec l'ancien stub). */
export async function getSession(): Promise<SessionLike | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const [membership] = await getDb()
    .select({ companyId: companyMembers.companyId })
    .from(companyMembers)
    .where(eq(companyMembers.userId, user.id))
    .orderBy(asc(companyMembers.createdAt))
    .limit(1);
  return { userId: user.id, companyId: membership?.companyId ?? null };
}
