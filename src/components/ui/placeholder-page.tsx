interface PlaceholderPageProps {
  title: string;
  description: string;
  modulePath: string;
  nextSteps?: readonly string[];
}

export function PlaceholderPage({
  title,
  description,
  modulePath,
  nextSteps,
}: PlaceholderPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-16">
      <div className="flex flex-col gap-3">
        <p className="font-mono text-xs tracking-wide text-zinc-500 uppercase">
          {modulePath}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">{description}</p>
      </div>
      {nextSteps && nextSteps.length > 0 ? (
        <section className="rounded-2xl border border-black/[.08] p-6 dark:border-white/[.145]">
          <h2 className="mb-3 font-medium">Prochaines étapes</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
            {nextSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
