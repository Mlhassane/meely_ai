"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { TextField } from "@/components/auth/text-field";
import { requestPasswordReset, signInWithEmail } from "@/lib/auth/client";

const loginSchema = z.object({
  email: z.email("Adresse email invalide"),
  password: z.string().min(1, "Entrez votre mot de passe"),
});

type LoginValues = z.infer<typeof loginSchema>;
type FieldErrors = Partial<Record<keyof LoginValues, string>>;

export function LoginForm() {
  const router = useRouter();
  const [values, setValues] = useState<LoginValues>({ email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const update =
    (field: keyof LoginValues) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [field]: event.target.value }));
      setErrors((e) => ({ ...e, [field]: undefined }));
      setNotice(null);
    };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = loginSchema.safeParse(values);
    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof LoginValues | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      await signInWithEmail(result.data);
      // Redirection intelligente : sans entreprise -> onboarding, sinon dashboard.
      let target = "/dashboard";
      try {
        const res = await fetch("/api/me/company");
        if (res.ok) {
          const data = (await res.json()) as { company: unknown };
          if (!data.company) target = "/onboarding";
        }
      } catch {
        target = "/dashboard";
      }
      router.push(target);
      router.refresh();
      return;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  async function handleForgotPassword() {
    const result = z.email().safeParse(values.email);
    if (!result.success) {
      setErrors((e) => ({ ...e, email: "Entrez d’abord votre email ci-dessus." }));
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      await requestPasswordReset(values.email);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-white">Bon retour</h1>
      <p className="mt-2 text-sm text-white/50">
        Connectez-vous pour retrouver votre entreprise et votre équipe d’IA.
      </p>

      {notice ? (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {notice}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <TextField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="vous@entreprise.com"
          value={values.email}
          onChange={update("email")}
          error={errors.email}
        />
        <TextField
          id="password"
          label="Mot de passe"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="••••••••"
          value={values.password}
          onChange={update("password")}
          error={errors.password}
          labelRight={
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-xs font-medium text-zinc-500 underline-offset-4 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
            >
              Mot de passe oublié ?
            </button>
          }
          insideRight={
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {showPassword ? "Masquer" : "Afficher"}
            </button>
          }
        />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Connexion…" : "Se connecter"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-white/50">
        Pas encore de compte ?{" "}
        <Link href="/signup" className="font-medium text-white underline-offset-4 hover:text-white/70">
          Créer un compte
        </Link>
      </p>
    </div>
  );
}
