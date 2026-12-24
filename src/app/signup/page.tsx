import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";
import { redirectAuthenticatedUser } from "@/components/auth/redirect-authenticated-user";

export const metadata: Metadata = {
  title: "Inscription · Meely",
  description: "Créer un compte CEO et votre entreprise sur Meely.",
  robots: { index: false, follow: false },
};

async function SignupContent() {
  await redirectAuthenticatedUser();
  return <AuthShell><SignupForm /></AuthShell>;
}

export default function SignupPage() {
  return <Suspense fallback={<AuthShell><p className="text-sm text-white/60">Chargement de votre session…</p></AuthShell>}><SignupContent /></Suspense>;
}
