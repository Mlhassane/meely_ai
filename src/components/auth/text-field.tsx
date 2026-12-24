import type { InputHTMLAttributes, ReactNode } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id: string;
  label: string;
  error?: string;
  /** Élément affiché à droite du label (ex. lien « Mot de passe oublié ? »). */
  labelRight?: ReactNode;
  /** Élément affiché dans le champ, à droite (ex. bouton afficher/masquer). */
  insideRight?: ReactNode;
}

export function TextField({ id, label, error, labelRight, insideRight, ...props }: TextFieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white shadow-none transition outline-none placeholder:text-white/20 focus:border-white/20 focus:ring-2 focus:ring-white/10"
          {...props}
        />
        {insideRight}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
