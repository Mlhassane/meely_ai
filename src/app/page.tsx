import type { Metadata } from "next";
import WorkforceLanding from "@/components/landing/workforce-landing";
import { SITE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Votre équipe IA au travail",
  description:
    "Réunissez marketing, finance, ventes et opérations dans une équipe d’agents IA qui collabore sous votre direction.",
  alternates: {
    canonical: new URL("/", SITE_URL),
    languages: { "fr-FR": new URL("/", SITE_URL) },
  },
  openGraph: {
    url: new URL("/", SITE_URL),
    title: "Meely — Votre équipe IA au travail",
    description:
      "Réunissez marketing, finance, ventes et opérations dans une équipe d’agents IA qui collabore sous votre direction.",
    images: [
      {
        url: "/brand/meely-logo.png",
        width: 1254,
        height: 1254,
        alt: "Logo Meely",
      },
    ],
  },
};

export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Meely",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: new URL("/", SITE_URL).toString(),
    description:
      "Plateforme d’équipe IA où des agents spécialisés collaborent sous la direction de l’entrepreneur.",
    featureList: [
      "Agents IA spécialisés en marketing, finance, ventes et opérations",
      "Conversations individuelles avec les agents",
      "Boardroom pour analyser les décisions de l’entreprise",
      "Missions avec suivi et validation par le CEO",
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <WorkforceLanding />
    </>
  );
}
