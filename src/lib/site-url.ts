/** URL publique du site, configurée pour chaque environnement. */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000",
);
