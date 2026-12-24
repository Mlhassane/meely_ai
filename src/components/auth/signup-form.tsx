"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { TextField } from "@/components/auth/text-field";
import { signUpWithEmail } from "@/lib/auth/client";

const signupSchema = z
  .object({
    name: z.string().trim().min(2, "Indiquez votre nom (2 caractères minimum)"),
    email: z.email("Adresse email invalide"),
    password: z.string().min(8, "8 caractères minimum"),
    confirmPassword: z.string().min(1, "Confirmez votre mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupValues = z.infer<typeof signupSchema>;
type FieldErrors = Partial<Record<keyof SignupValues, string>>;

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

const SCORE_LABELS = ["", "Faible", "Moyen", "Fort", "Excellent"] as const;

export function SignupForm() {
  const router = useRouter();
  const [values, setValues] = useState<SignupValues>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const score = passwordScore(values.password);

  const update =
    (field: keyof SignupValues) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [field]: event.target.value }));
      setErrors((e) => ({ ...e, [field]: undefined }));
      setNotice(null);
    };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = signupSchema.safeParse(values);
    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof SignupValues | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const { name, email, password } = result.data;
      await signUpWithEmail({ name, email, password });
      router.push("/onboarding");
      router.refresh();
      return;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-white">Créer votre entreprise</h1>
      <p className="mt-2 text-sm text-white/50">
        Un compte CEO, puis l’onboarding conversationnel configure votre workforce.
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
          id="name"
          label="Nom complet"
          type="text"
          autoComplete="name"
          placeholder="Votre nom"
          value={values.name}
          onChange={update("name")}
          error={errors.name}
        />
        <TextField
          id="email"
          label="Email professionnel"
          type="email"
          autoComplete="email"
          placeholder="vous@entreprise.com"
          value={values.email}
          onChange={update("email")}
          error={errors.email}
        />
        <div>
          <TextField
            id="password"
            label="Mot de passe"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="8 caractères minimum"
            value={values.password}
            onChange={update("password")}
            error={errors.password}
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
          {values.password ? (
            <div className="mt-2.5 flex items-center gap-3">
              <div className="flex flex-1 gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 flex-1 rounded-full ${i <= score ? "bg-[#b6f56a]" : "bg-white/15"}`}
                  />
                ))}
              </div>
              <span className="text-xs text-zinc-500">{SCORE_LABELS[score]}</span>
            </div>
          ) : null}
        </div>
        <TextField
          id="confirmPassword"
          label="Confirmer le mot de passe"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Répétez le mot de passe"
          value={values.confirmPassword}
          onChange={update("confirmPassword")}
          error={errors.confirmPassword}
        />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Création…" : "Créer mon compte"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs leading-relaxed text-zinc-500">
        En créant un compte, vous acceptez d’utiliser Meely pour votre entreprise.
        Vos données restent isolées par entreprise.
      </p>

      <p className="mt-6 text-center text-sm text-white/50">
        Déjà un compte ?{" "}
        <Link href="/login" className="font-medium text-white underline-offset-4 hover:text-white/70">
          Se connecter
        </Link>
      </p>
    </div>
  );
}
