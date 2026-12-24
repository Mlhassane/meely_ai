import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  applicationName: "Meely",
  title: {
    default: "Meely — Votre équipe IA au travail",
    template: "%s | Meely",
  },
  description:
    "Construisez votre équipe d’agents IA : marketing, finance, ventes et opérations collaborent pour faire avancer votre entreprise.",
  keywords: [
    "agents IA",
    "équipe IA",
    "intelligence artificielle pour entreprise",
    "automatisation PME",
    "orchestration multi-agents",
    "assistant IA professionnel",
  ],
  authors: [{ name: "Meely" }],
  creator: "Meely",
  publisher: "Meely",
  formatDetection: { email: false, address: false, telephone: false },
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "512x512" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Meely",
    title: "Meely — Votre équipe IA au travail",
    description:
      "Des agents spécialisés collaborent pour analyser vos objectifs, préparer des missions et faire avancer votre entreprise.",
    images: [
      {
        url: "/brand/meely-logo.png",
        width: 1254,
        height: 1254,
        alt: "Logo Meely",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Meely — Votre équipe IA au travail",
    description:
      "Des agents spécialisés collaborent pour faire avancer votre entreprise.",
    images: ["/brand/meely-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
