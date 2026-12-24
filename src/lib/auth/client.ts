"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Client Better Auth (même origine) + wrappers utilisés par les formulaires.
 * Les wrappers traduisent les erreurs Better Auth en messages français affichables.
 */
export const authClient = createAuthClient();

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

type AuthErrorLike = { code?: string; message?: string } | null | undefined;

function toFrenchError(error: AuthErrorLike): Error {
  const code = error?.code ?? "";
  if (code.includes("INVALID_EMAIL_OR_PASSWORD") || code.includes("INVALID_PASSWORD")) {
    return new Error("Email ou mot de passe invalide.");
  }
  if (code.includes("ALREADY") || code.includes("EXISTS")) {
    return new Error("Un compte existe déjà avec cet email. Connectez-vous.");
  }
  if (code.includes("PASSWORD")) {
    return new Error("Mot de passe trop court (8 caractères minimum).");
  }
  return new Error(error?.message ?? "Une erreur est survenue. Réessayez.");
}

export async function signInWithEmail(input: SignInInput): Promise<void> {
  const { error } = await authClient.signIn.email({
    email: input.email,
    password: input.password,
    rememberMe: true,
  });
  if (error) throw toFrenchError(error);
}

export async function signUpWithEmail(input: SignUpInput): Promise<void> {
  const { error } = await authClient.signUp.email({
    name: input.name,
    email: input.email,
    password: input.password,
  });
  if (error) throw toFrenchError(error);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await authClient.requestPasswordReset({
    email,
    redirectTo: "/login",
  });
  if (error) throw toFrenchError(error);
}

export async function signOut(): Promise<void> {
  await authClient.signOut();
}
