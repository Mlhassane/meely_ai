import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getUserCompanyMembership } from "@/lib/companies/create-company";
import { getCompanyProducts, getCompanyProfile } from "@/lib/companies/profile";
import { listCompanyFacts } from "@/modules/agents/facts";
import { getDb } from "@/lib/database/client";
import { companies } from "@/lib/database/schema";
import { hasPermission } from "@/lib/permissions";
import { saveCompanySettings } from "./actions";

export const metadata: Metadata = { title: "Profil de connaissance | Meely", robots: { index: false, follow: false } };
type PageProps = { searchParams: Promise<{ saved?: string; error?: string }> };

function Field({ label, name, value, multiline = false, placeholder, type = "text" }: { label: string; name: string; value?: string | number | null; multiline?: boolean; placeholder?: string; type?: string }) {
  const common = "mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100";
  return <label className="block text-sm font-medium text-zinc-700">{label}{multiline ? <textarea name={name} defaultValue={value ?? ""} placeholder={placeholder} rows={3} className={common} /> : <input name={name} type={type} defaultValue={value ?? ""} placeholder={placeholder} className={common} />}</label>;
}

function SettingsBlock({ number, title, subtitle, children }: { number: string; title: string; subtitle: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-zinc-200 bg-white p-6"><div className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-50 text-sm font-semibold text-violet-700">{number}</span><div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p></div></div><div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div></section>;
}

async function CompanySettingsContent({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  const membership = user ? await getUserCompanyMembership(user.id) : null;
  const params = await searchParams;
  const canEdit = Boolean(membership && hasPermission(membership.role, "company:write"));
  const [company] = membership ? await getDb().select().from(companies).where(eq(companies.id, membership.id)).limit(1) : [];
  const [profile, products, facts] = membership ? await Promise.all([
    getCompanyProfile(membership.id), getCompanyProducts(membership.id), listCompanyFacts(membership.id),
  ]) : [null, [], []];

  if (!user) return null;
  if (!membership || !company) return <main className="mx-auto max-w-5xl px-6 py-12"><h1 className="text-3xl font-semibold">Profil de connaissance</h1><p className="mt-3 text-zinc-600">Crée une entreprise pour configurer le contexte de ton équipe.</p></main>;

  const known = [
    ["Identité", [company.name, profile?.activity, profile?.businessModel, profile?.websiteUrl, profile?.location, profile?.foundedYear, profile?.defaultCurrency].filter(Boolean).length, 7],
    ["Offre", [profile?.offer, profile?.targetCustomers, profile?.salesChannels].filter(Boolean).length + (products.length ? 1 : 0), 4],
    ["Stratégie", [profile?.objectives, profile?.mainChallenge, profile?.positioning, profile?.competitors, profile?.opportunities].filter(Boolean).length, 5],
    ["Ressources", [profile?.teamInfo, profile?.financialInfo, profile?.availableBudgetAmount, profile?.operationalInfo].filter(Boolean).length, 4],
  ] as const;
  const missing: string[] = [];
  if (!profile?.activity) missing.push("Secteur d’activité");
  if (!profile?.businessModel) missing.push("Modèle économique");
  if (!profile?.offer && products.length === 0) missing.push("Produits et services");
  if (!profile?.targetCustomers) missing.push("Clients cibles");
  if (!profile?.objectives) missing.push("Objectifs prioritaires");
  if (!profile?.positioning) missing.push("Positionnement");
  if (!profile?.teamInfo) missing.push("Composition de l’équipe");
  if (!profile?.availableBudgetAmount) missing.push("Budget disponible");
  if (!profile?.operationalInfo) missing.push("Ressources et limites opérationnelles");
  const budgetFacts = facts.filter((fact) => ["available_budget", "budget_available"].includes(fact.key));
  const budgetConflict = profile?.availableBudgetAmount && budgetFacts.find((fact) => {
    const factAmount = fact.value.replace(/\s/g, "").replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0];
    return factAmount && Number(factAmount) !== Number(profile.availableBudgetAmount);
  });
  const stale = profile?.updatedAt && Date.now() - profile.updatedAt.getTime() > 90 * 24 * 60 * 60 * 1000;

  return <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Mémoire partagée</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Profil de connaissance</h1><p className="mt-2 max-w-2xl text-sm text-zinc-600">Le contexte de référence que les agents consultent pour adapter leurs analyses à {company.name}.</p></div><Link href="/settings/integrations" className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Intégrations →</Link></header>
    {params.saved ? <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Le profil partagé a été mis à jour. Tes agents utiliseront ces informations à leur prochaine tâche.</p> : null}
    {params.error ? <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-900">{params.error === "forbidden" ? "Seul le CEO peut modifier ces informations." : "Certaines informations sont invalides. Vérifie les champs et réessaie."}</p> : null}

    <section className="mt-7 rounded-2xl border border-violet-200 bg-violet-50/70 p-5"><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold text-zinc-900">Ce que Meely sait de l’entreprise</h2><p className="mt-1 text-sm text-zinc-600">Les informations enregistrées sont partagées avec les agents selon leurs autorisations.</p></div><div className="flex flex-wrap gap-2">{known.map(([label, filled, total]) => <span key={label} className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-zinc-700">{label} · {filled}/{total}</span>)}</div></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">À compléter</p><p className="mt-1 text-sm font-medium">{missing.length ? `${missing.length} information(s)` : "Profil essentiel renseigné"}</p>{missing.length ? <p className="mt-1 text-xs leading-5 text-zinc-500">{missing.slice(0, 5).join(" · ")}{missing.length > 5 ? " · …" : ""}</p> : null}</div><div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">À vérifier</p><p className="mt-1 text-sm font-medium">{budgetConflict ? "Budget possiblement contradictoire" : "Aucune contradiction détectée"}</p>{budgetConflict ? <p className="mt-1 text-xs text-zinc-500">Profil : {profile?.availableBudgetAmount} {profile?.budgetCurrency ?? ""} · conversation : {budgetConflict.value}</p> : <p className="mt-1 text-xs text-zinc-500">La vérification automatique porte sur les faits de budget structurés.</p>}</div><div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Actualisation</p><p className="mt-1 text-sm font-medium">{stale ? "Profil à réactualiser" : profile?.updatedAt ? `Mis à jour le ${profile.updatedAt.toLocaleDateString("fr-FR")}` : "Profil jamais enregistré"}</p><p className="mt-1 text-xs text-zinc-500">Les informations du profil sont considérées anciennes après 90 jours.</p></div></div>
      {facts.length ? <details className="mt-4 rounded-xl bg-white p-4"><summary className="cursor-pointer text-sm font-medium">Faits récents mémorisés en conversation ({facts.length})</summary><ul className="mt-3 divide-y divide-zinc-100">{facts.slice(0, 10).map((fact) => <li key={fact.key} className="py-2 text-sm"><span className="font-medium">{fact.label} :</span> {fact.value}<span className="ml-2 text-xs text-zinc-400">{new Date(fact.updatedAt).toLocaleDateString("fr-FR")}</span></li>)}</ul></details> : <p className="mt-4 rounded-xl bg-white p-4 text-sm text-zinc-500">Aucun fait durable n’a encore été mémorisé depuis les conversations.</p>}
    </section>

    <form action={saveCompanySettings} className="mt-7 space-y-5">
      <SettingsBlock number="1" title="Identité de l’entreprise" subtitle="Les repères communs pour toute l’équipe IA."><Field label="Nom de l’entreprise" name="companyName" value={company.name} /><Field label="Secteur d’activité" name="activity" value={profile?.activity} /><Field label="Modèle économique" name="businessModel" value={profile?.businessModel} multiline /><Field label="Site web" name="websiteUrl" value={profile?.websiteUrl} placeholder="https://exemple.com" /><Field label="Localisation" name="location" value={profile?.location} /><Field label="Année de création" name="foundedYear" value={profile?.foundedYear} type="number" /><Field label="Devise par défaut (code ISO)" name="defaultCurrency" value={profile?.defaultCurrency} placeholder="XAF" /></SettingsBlock>
      <SettingsBlock number="2" title="Offre commerciale" subtitle="Ce que l’entreprise vend, à qui, et comment."><Field label="Produits, services et proposition de valeur" name="offer" value={profile?.offer} multiline /><Field label="Clients cibles" name="targetCustomers" value={profile?.targetCustomers} multiline /><Field label="Canaux de vente" name="salesChannels" value={profile?.salesChannels} multiline /><div className="sm:col-span-2"><p className="text-sm font-medium text-zinc-700">Produits et services structurés</p>{products.length ? <ul className="mt-2 flex flex-wrap gap-2">{products.map((product) => <li key={product.id} className="rounded-full bg-zinc-100 px-3 py-1.5 text-sm">{product.name}{product.priceAmount ? ` · ${product.priceAmount} ${product.currency ?? ""}` : ""}</li>)}</ul> : <p className="mt-1 text-sm text-zinc-500">Aucun produit structuré enregistré pour le moment.</p>}<p className="mt-1 text-xs text-zinc-500">Les produits peuvent être renseignés pendant l’onboarding. La gestion détaillée sera ajoutée à cet espace.</p></div></SettingsBlock>
      <SettingsBlock number="3" title="Contexte stratégique" subtitle="Ambitions, défis, différenciation et pistes repérées."><Field label="Objectifs prioritaires" name="objectives" value={profile?.objectives} multiline /><Field label="Défi principal" name="mainChallenge" value={profile?.mainChallenge} multiline /><Field label="Positionnement" name="positioning" value={profile?.positioning} multiline placeholder="Comment l’entreprise veut être perçue, et pourquoi les clients la choisissent." /><Field label="Concurrents connus" name="competitors" value={profile?.competitors} multiline /><Field label="Opportunités identifiées" name="opportunities" value={profile?.opportunities} multiline /></SettingsBlock>
      <SettingsBlock number="4" title="Ressources et contraintes" subtitle="Les agents doivent respecter ces limites et vérifier les montants avant de recommander une dépense."><Field label="Équipe actuelle" name="teamInfo" value={profile?.teamInfo} multiline /><Field label="Budget disponible" name="availableBudgetAmount" value={profile?.availableBudgetAmount} type="number" placeholder="Ex. 50000" /><Field label="Devise du budget" name="budgetCurrency" value={profile?.budgetCurrency ?? profile?.defaultCurrency} placeholder="XAF" /><Field label="Contexte financier" name="financialInfo" value={profile?.financialInfo} multiline /><Field label="Ressources opérationnelles" name="operationalInfo" value={profile?.operationalInfo} multiline /></SettingsBlock>
      <section className="rounded-2xl border border-zinc-200 bg-white p-6"><h2 className="text-lg font-semibold">Compte CEO</h2><div className="mt-4 grid gap-5 sm:grid-cols-2"><Field label="Nom affiché" name="ceoName" value={user.name} /><label className="block text-sm font-medium text-zinc-700">E-mail du compte<input value={user.email} readOnly className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-500" /></label></div></section>
      {canEdit ? <div className="flex justify-end"><button type="submit" className="rounded-xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800">Enregistrer le profil partagé</button></div> : <p className="text-sm text-zinc-500">Seul le CEO peut modifier ces informations.</p>}
    </form>
  </main>;
}

export default function CompanySettingsPage(props: PageProps) {
  return <Suspense fallback={<main className="mx-auto max-w-5xl px-6 py-10"><div className="h-8 w-64 animate-pulse rounded bg-zinc-200" /><div className="mt-6 h-96 animate-pulse rounded-2xl bg-zinc-100" /></main>}><CompanySettingsContent {...props} /></Suspense>;
}
