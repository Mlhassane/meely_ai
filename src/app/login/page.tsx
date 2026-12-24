import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { redirectAuthenticatedUser } from "@/components/auth/redirect-authenticated-user";

export const metadata: Metadata = {
  title: "Connexion · Meely",
  description: "Se connecter à votre espace CEO Meely.",
  robots: { index: false, follow: false },
};

async function LoginContent() {
  await redirectAuthenticatedUser();
  return <AuthShell><LoginForm /></AuthShell>;
}

export default function LoginPage() {
  return <Suspense fallback={<AuthShell><p className="text-sm text-white/60">Chargement de votre session…</p></AuthShell>}><LoginContent /></Suspense>;
}
